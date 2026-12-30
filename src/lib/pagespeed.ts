import type { LighthouseContrastAudit, LighthouseContrastItem } from '@/lib/contrast-analyzer';

export interface CoreWebVitalsMetric {
  value: number | null;
  displayValue: string;
  category: 'FAST' | 'AVERAGE' | 'SLOW' | 'UNAVAILABLE'; // Good, Needs Improvement, Poor, Unavailable
  score: number; // 0 - 1
  source?: 'field' | 'origin' | 'lab' | 'unavailable';
  label?: string;
  available?: boolean;
}

export interface SpeedOpportunityItem {
  url?: string;
  totalBytes?: number;
  wastedBytes?: number;
  wastedMs?: number;
  label?: string;
}

export interface SpeedOpportunity {
  id: string;
  title: string;
  description: string;
  displayValue?: string;
  score: number;
  wastedMs?: number;
  wastedBytes?: number;
  items?: SpeedOpportunityItem[];
}

export interface SpeedDiagnostic {
  id: string;
  title: string;
  description: string;
  displayValue?: string;
  score?: number | null;
}

export interface PassedAudit {
  id: string;
  title: string;
  description?: string;
}

export interface CoreWebVitalsData {
  url: string;
  strategy: 'mobile' | 'desktop';
  performanceScore: number; // 0 - 100
  seoScore?: number; // 0 - 100
  accessibilityScore?: number; // 0 - 100
  bestPracticesScore?: number; // 0 - 100
  coreWebVitalsPassed: boolean;
  lcp: CoreWebVitalsMetric; // Largest Contentful Paint (s)
  inp: CoreWebVitalsMetric; // Interaction to Next Paint (ms)
  cls: CoreWebVitalsMetric; // Cumulative Layout Shift
  fcp: CoreWebVitalsMetric; // First Contentful Paint (s)
  ttfb: CoreWebVitalsMetric; // Time to First Byte (ms)
  speedIndex?: CoreWebVitalsMetric; // Speed Index (s)
  opportunities: SpeedOpportunity[];
  diagnostics: SpeedDiagnostic[];
  passedAudits: PassedAudit[];
  timestamp: string;
  isCached?: boolean;
}

function classifyByThresholds(
  val: number,
  goodMax: number,
  avgMax: number
): 'FAST' | 'AVERAGE' | 'SLOW' {
  return val <= goodMax ? 'FAST' : val <= avgMax ? 'AVERAGE' : 'SLOW';
}

function mapCruxCategory(
  cruxCat: unknown,
  fallbackVal: number,
  goodMax: number,
  avgMax: number
): 'FAST' | 'AVERAGE' | 'SLOW' {
  if (cruxCat === 'FAST' || cruxCat === 'AVERAGE' || cruxCat === 'SLOW') {
    return cruxCat;
  }
  return classifyByThresholds(fallbackVal, goodMax, avgMax);
}

/**
 * Resolves a CWV metric prioritizing real-user URL CrUX -> Origin CrUX -> Lighthouse Lab,
 * without ever synthesizing fake values or overwriting valid 0 measurements.
 */
function resolveCruxOrLabMetric(params: {
  cruxMetrics: any;
  originMetrics: any;
  cruxKey: string;
  labAudit: any;
  valueScale: number; // divide raw value by this (1000 for ms->s, 100 for CrUX CLS, 1 otherwise)
  labScale?: number; // divide lab numericValue by this if different from CrUX scale
  goodMax: number;
  avgMax: number;
  decimals: number;
  unitSuffix: string;
  labLabelPrefix?: string;
}): CoreWebVitalsMetric {
  const {
    cruxMetrics,
    originMetrics,
    cruxKey,
    labAudit,
    valueScale,
    labScale = valueScale,
    goodMax,
    avgMax,
    decimals,
    unitSuffix,
    labLabelPrefix,
  } = params;

  const urlCrux = cruxMetrics?.[cruxKey];
  if (urlCrux && typeof urlCrux.percentile === 'number') {
    const val = Number((urlCrux.percentile / valueScale).toFixed(decimals));
    const category = mapCruxCategory(urlCrux.category, val, goodMax, avgMax);
    return {
      value: val,
      displayValue: unitSuffix ? `${val.toFixed(decimals)}${unitSuffix}` : `${val}`,
      category,
      score: category === 'FAST' ? 1 : category === 'AVERAGE' ? 0.65 : 0.2,
      source: 'field',
      label: 'CrUX Field Data',
      available: true,
    };
  }

  const origCrux = originMetrics?.[cruxKey];
  if (origCrux && typeof origCrux.percentile === 'number') {
    const val = Number((origCrux.percentile / valueScale).toFixed(decimals));
    const category = mapCruxCategory(origCrux.category, val, goodMax, avgMax);
    return {
      value: val,
      displayValue: unitSuffix ? `${val.toFixed(decimals)}${unitSuffix}` : `${val}`,
      category,
      score: category === 'FAST' ? 1 : category === 'AVERAGE' ? 0.65 : 0.2,
      source: 'origin',
      label: 'Origin CrUX Field',
      available: true,
    };
  }

  if (labAudit && typeof labAudit.numericValue === 'number' && !Number.isNaN(labAudit.numericValue)) {
    const val = Number((labAudit.numericValue / labScale).toFixed(decimals));
    const category = classifyByThresholds(val, goodMax, avgMax);
    const baseDisplay = unitSuffix ? `${val.toFixed(decimals)}${unitSuffix}` : `${val}`;
    return {
      value: val,
      displayValue: labLabelPrefix ? `${baseDisplay} ${labLabelPrefix}` : labAudit.displayValue || baseDisplay,
      category,
      score: typeof labAudit.score === 'number' ? labAudit.score : category === 'FAST' ? 1 : category === 'AVERAGE' ? 0.65 : 0.2,
      source: 'lab',
      label: labLabelPrefix ? 'TBT Lab Proxy (No CrUX Field Data)' : 'Lighthouse Lab',
      available: true,
    };
  }

  return {
    value: null,
    displayValue: 'N/A',
    category: 'UNAVAILABLE',
    score: 0,
    source: 'unavailable',
    label: 'Unavailable',
    available: false,
  };
}

/**
 * Fetches Google PageSpeed Insights API v5 data with CrUX Field & Lighthouse metrics.
 * Runs multi-pillar audit: Performance, SEO, Accessibility, Best Practices.
 */
export async function fetchGooglePageSpeedData(
  url: string,
  strategy: 'mobile' | 'desktop' = 'mobile'
): Promise<CoreWebVitalsData | null> {
  try {
    const apiKey = process.env.PAGESPEED_API_KEY || process.env.GOOGLE_PAGESPEED_API_KEY || '';
    const encodedUrl = encodeURIComponent(url);
    const apiUrl = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodedUrl}&strategy=${strategy}&category=performance&category=seo&category=accessibility&category=best-practices${
      apiKey ? `&key=${apiKey}` : ''
    }`;

    const res = await fetch(apiUrl, {
      headers: {
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(18000),
      cache: 'no-store',
    });

    if (!res.ok) {
      console.warn(`PageSpeed API returned status ${res.status} for ${url}`);
      return null;
    }

    const json = await res.json();
    const lighthouse = json.lighthouseResult;
    const crux = json.loadingExperience;
    const originCrux = json.originLoadingExperience;

    if (!lighthouse) return null;

    const categories = lighthouse.categories || {};
    const performanceScore = Math.round(
      (categories.performance?.score || 0) * 100
    );
    const seoScore = typeof categories.seo?.score === 'number'
      ? Math.round(categories.seo.score * 100)
      : undefined;
    const accessibilityScore = typeof categories.accessibility?.score === 'number'
      ? Math.round(categories.accessibility.score * 100)
      : undefined;
    const bestPracticesScore = typeof categories['best-practices']?.score === 'number'
      ? Math.round(categories['best-practices'].score * 100)
      : undefined;

    const audits = lighthouse.audits || {};
    const cruxMetrics = crux?.metrics;
    const originMetrics = originCrux?.metrics;

    // 1. LCP (CrUX -> Origin CrUX -> Lighthouse Lab)
    const lcp = resolveCruxOrLabMetric({
      cruxMetrics,
      originMetrics,
      cruxKey: 'LARGEST_CONTENTFUL_PAINT_MS',
      labAudit: audits['largest-contentful-paint'],
      valueScale: 1000,
      goodMax: 2.5,
      avgMax: 4.0,
      decimals: 2,
      unitSuffix: ' s',
    });

    // 2. INP (CrUX -> Origin CrUX -> Lighthouse TBT Lab Proxy)
    const inp = resolveCruxOrLabMetric({
      cruxMetrics,
      originMetrics,
      cruxKey: 'INTERACTION_TO_NEXT_PAINT',
      labAudit: audits['total-blocking-time'],
      valueScale: 1,
      goodMax: 200,
      avgMax: 500,
      decimals: 0,
      unitSuffix: ' ms',
      labLabelPrefix: '(Lab TBT)',
    });

    // 3. CLS (CrUX percentile is scaled x100 -> Lighthouse Lab is already unitless; never overwrite 0!)
    const cls = resolveCruxOrLabMetric({
      cruxMetrics,
      originMetrics,
      cruxKey: 'CUMULATIVE_LAYOUT_SHIFT_SCORE',
      labAudit: audits['cumulative-layout-shift'],
      valueScale: 100,
      labScale: 1,
      goodMax: 0.1,
      avgMax: 0.25,
      decimals: 3,
      unitSuffix: '',
    });

    // 4. FCP (CrUX -> Origin CrUX -> Lighthouse Lab)
    const fcp = resolveCruxOrLabMetric({
      cruxMetrics,
      originMetrics,
      cruxKey: 'FIRST_CONTENTFUL_PAINT_MS',
      labAudit: audits['first-contentful-paint'],
      valueScale: 1000,
      goodMax: 1.8,
      avgMax: 3.0,
      decimals: 2,
      unitSuffix: ' s',
    });

    // 5. TTFB (CrUX -> Origin CrUX -> Lighthouse Lab)
    const ttfb = resolveCruxOrLabMetric({
      cruxMetrics,
      originMetrics,
      cruxKey: 'EXPERIMENTAL_TIME_TO_FIRST_BYTE',
      labAudit: audits['server-response-time'],
      valueScale: 1,
      goodMax: 200,
      avgMax: 600,
      decimals: 0,
      unitSuffix: ' ms',
    });

    // 6. Speed Index (Lab metric only; unavailable if omitted)
    const speedIndexAudit = audits['speed-index'];
    const speedIndex: CoreWebVitalsMetric | undefined =
      speedIndexAudit && typeof speedIndexAudit.numericValue === 'number'
        ? (() => {
            const val = Number((speedIndexAudit.numericValue / 1000).toFixed(2));
            const cat = classifyByThresholds(val, 3.4, 5.8);
            return {
              value: val,
              displayValue: speedIndexAudit.displayValue || `${val.toFixed(1)} s`,
              category: cat,
              score: typeof speedIndexAudit.score === 'number' ? speedIndexAudit.score : 0,
              source: 'lab',
              available: true,
            };
          })()
        : undefined;

    // Official Core Web Vitals Pass / Fail evaluation (LCP <= 2.5s, INP <= 200ms, CLS <= 0.1)
    const coreWebVitalsPassed =
      lcp.category === 'FAST' &&
      inp.category === 'FAST' &&
      cls.category === 'FAST';

    // Extract Speed Opportunities & Itemized Details
    const opportunities: SpeedOpportunity[] = [];
    const diagnostics: SpeedDiagnostic[] = [];
    const passedAudits: PassedAudit[] = [];

    Object.keys(audits).forEach((key) => {
      const audit = audits[key];
      if (!audit) return;

      // Opportunities (score < 0.9 and opportunity details)
      if (
        audit.details &&
        audit.details.type === 'opportunity' &&
        audit.score !== null &&
        audit.score < 0.9
      ) {
        const items: SpeedOpportunityItem[] = [];
        if (Array.isArray(audit.details.items)) {
          audit.details.items.slice(0, 5).forEach((item: any) => {
            items.push({
              url: item.url,
              totalBytes: item.totalBytes,
              wastedBytes: item.wastedBytes,
              wastedMs: item.wastedMs,
              label: item.label,
            });
          });
        }

        opportunities.push({
          id: key,
          title: audit.title,
          description: audit.description,
          displayValue: audit.displayValue,
          score: audit.score,
          wastedMs: audit.details.overallSavingsMs,
          wastedBytes: audit.details.overallSavingsBytes,
          items,
        });
      }
      // Diagnostics (informational audits with scores or metrics)
      else if (
        audit.details &&
        audit.details.type === 'table' &&
        audit.score !== null &&
        audit.score < 0.9 &&
        !['largest-contentful-paint', 'total-blocking-time', 'cumulative-layout-shift', 'first-contentful-paint', 'speed-index'].includes(key)
      ) {
        diagnostics.push({
          id: key,
          title: audit.title,
          description: audit.description,
          displayValue: audit.displayValue,
          score: audit.score,
        });
      }
      // Passed Audits
      else if (audit.score === 1 && audit.title) {
        passedAudits.push({
          id: key,
          title: audit.title,
          description: audit.description,
        });
      }
    });

    // Sort opportunities by largest impact (wastedMs or wastedBytes)
    opportunities.sort((a, b) => {
      const aImpact = (a.wastedMs || 0) * 10 + (a.wastedBytes || 0) / 1024;
      const bImpact = (b.wastedMs || 0) * 10 + (b.wastedBytes || 0) / 1024;
      return bImpact - aImpact;
    });

    return {
      url,
      strategy,
      performanceScore,
      seoScore,
      accessibilityScore,
      bestPracticesScore,
      coreWebVitalsPassed,
      lcp,
      inp,
      cls,
      fcp,
      ttfb,
      speedIndex,
      opportunities: opportunities.slice(0, 10),
      diagnostics: diagnostics.slice(0, 8),
      passedAudits: passedAudits.slice(0, 20),
      timestamp: new Date().toISOString(),
    };
  } catch (error) {
    console.error('Error in fetchGooglePageSpeedData:', error);
    return null;
  }
}

/**
 * Queries Google PageSpeed Insights (Lighthouse Accessibility) to extract real
 * headless-Chrome computed `color-contrast` violations for a live URL.
 */
export async function fetchLighthouseContrastAudit(
  url: string
): Promise<LighthouseContrastAudit> {
  try {
    const apiKey = process.env.PAGESPEED_API_KEY || process.env.GOOGLE_PAGESPEED_API_KEY || '';
    const encodedUrl = encodeURIComponent(url);
    const apiUrl = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodedUrl}&strategy=mobile&category=accessibility${
      apiKey ? `&key=${apiKey}` : ''
    }`;

    const res = await fetch(apiUrl, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(18000),
    });

    if (!res.ok) {
      return {
        status: 'unavailable',
        score: null,
        failingCount: 0,
        items: [],
        errorMessage: `Google Lighthouse API returned HTTP ${res.status}.`,
      };
    }

    const json = await res.json();
    const lighthouse = json.lighthouseResult;
    const contrastAudit = lighthouse?.audits?.['color-contrast'];
    const a11yScore =
      typeof lighthouse?.categories?.accessibility?.score === 'number'
        ? Math.round(lighthouse.categories.accessibility.score * 100)
        : null;

    if (!contrastAudit) {
      return {
        status: 'unavailable',
        score: a11yScore,
        failingCount: 0,
        items: [],
        errorMessage: 'Lighthouse did not return a color-contrast audit for this page.',
      };
    }

    const rawItems = Array.isArray(contrastAudit.details?.items)
      ? contrastAudit.details.items
      : [];

    const items: LighthouseContrastItem[] = rawItems.slice(0, 15).map((item: any) => {
      const node = item?.node || {};
      return {
        selector: String(node.selector || 'element'),
        snippet: String(node.snippet || ''),
        explanation: String(node.explanation || item.explanation || 'Insufficient color contrast'),
        nodeLabel: node.nodeLabel ? String(node.nodeLabel) : undefined,
      };
    });

    const isPass = contrastAudit.score === 1 && items.length === 0;

    return {
      status: isPass ? 'pass' : items.length > 0 || contrastAudit.score === 0 ? 'fail' : 'unavailable',
      score: a11yScore,
      failingCount: items.length,
      items,
    };
  } catch (err: any) {
    return {
      status: 'unavailable',
      score: null,
      failingCount: 0,
      items: [],
      errorMessage:
        err?.name === 'TimeoutError' || err?.name === 'AbortError'
          ? 'Google Lighthouse Chrome scan timed out.'
          : 'Unable to reach Google Lighthouse API.',
    };
  }
}
