import type jsPDF from 'jspdf';
import { SinglePageAudit } from '@/types/seo';
import { computeCanonicalSeoScore } from './seo-score';

export interface WhiteLabelOptions {
  agencyName: string;
  clientName: string;
  auditorEmail: string;
  primaryColorHex: string;
  tagline?: string;
  logoDataUrl?: string;
  executiveNotes?: string;
  hideVendorAttribution?: boolean;
  targetKeyword?: string;
}

// ── Design Tokens & Page Geometry (A4 Portrait) ───────────────────────
const PAGE_WIDTH = 210;
const PAGE_HEIGHT = 297;
const MARGIN = 16;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2; // 178mm
const PAGE1_HEADER_H = 34;
const RUNNING_HEADER_H = 16;
const ACCENT_STRIPE_H = 1.2;
const PAGE1_START_Y = PAGE1_HEADER_H + ACCENT_STRIPE_H + 8;
const RUNNING_START_Y = RUNNING_HEADER_H + 8;
const FOOTER_SAFE_Y = PAGE_HEIGHT - 22;
const SECTION_GAP = 9;
const SUB_GAP = 6;

const FONT = {
  HERO: 16,
  H1: 12,
  SECTION: 10.5,
  CARD_VAL: 12,
  BODY: 9,
  SMALL: 8,
  MICRO: 7,
} as const;

type Rgb = { r: number; g: number; b: number };

const PALETTE = {
  navy: { r: 15, g: 23, b: 42 },
  slate800: { r: 30, g: 41, b: 59 },
  slate600: { r: 71, g: 85, b: 105 },
  slate500: { r: 100, g: 116, b: 139 },
  slate200: { r: 226, g: 232, b: 240 },
  slate100: { r: 241, g: 245, b: 249 },
  slate50: { r: 248, g: 250, b: 252 },
  white: { r: 255, g: 255, b: 255 },
  green: { r: 16, g: 185, b: 129 },
  greenSoft: { r: 236, g: 253, b: 245 },
  greenDark: { r: 4, g: 120, b: 87 },
  amber: { r: 217, g: 119, b: 6 },
  amberSoft: { r: 255, g: 251, b: 235 },
  red: { r: 220, g: 38, b: 38 },
  redSoft: { r: 254, g: 242, b: 242 },
  serpBlue: { r: 26, g: 13, b: 171 },
  serpGreen: { r: 0, g: 102, b: 33 },
} as const;

function hexToRgb(hex: string): Rgb {
  let clean = (hex || '#059669').replace('#', '').trim();
  if (clean.length === 3) {
    clean = clean
      .split('')
      .map((c) => c + c)
      .join('');
  }
  const num = parseInt(clean, 16);
  if (Number.isNaN(num)) return { r: 5, g: 150, b: 105 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function mixWithWhite(rgb: Rgb, ratioOfColor: number): Rgb {
  return {
    r: Math.round(255 * (1 - ratioOfColor) + rgb.r * ratioOfColor),
    g: Math.round(255 * (1 - ratioOfColor) + rgb.g * ratioOfColor),
    b: Math.round(255 * (1 - ratioOfColor) + rgb.b * ratioOfColor),
  };
}

/**
 * Strips non-Latin-1 glyphs so jsPDF's standard Helvetica WinAnsi font never renders mojibake.
 */
function sanitizePdfText(raw: string | null | undefined): string {
  if (!raw) return '';
  return String(raw)
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2192/g, '->')
    .replace(/\u2022/g, '-')
    .replace(/[^\x20-\xFF\r\n]/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function detectImageFormat(dataUrl: string): 'PNG' | 'JPEG' | null {
  if (/^data:image\/png;base64,/i.test(dataUrl)) return 'PNG';
  if (/^data:image\/jpe?g;base64,/i.test(dataUrl)) return 'JPEG';
  return null;
}

function drawArc(
  doc: jsPDF,
  cx: number,
  cy: number,
  r: number,
  startAngleDeg: number,
  endAngleDeg: number,
  color: Rgb,
  thickness: number
) {
  doc.setDrawColor(color.r, color.g, color.b);
  doc.setLineWidth(thickness);

  const steps = 48;
  const startRad = (startAngleDeg * Math.PI) / 180;
  const endRad = (endAngleDeg * Math.PI) / 180;
  const angleStep = (endRad - startRad) / steps;

  for (let i = 0; i < steps; i++) {
    const a1 = startRad + i * angleStep;
    const a2 = startRad + (i + 1) * angleStep;
    doc.line(
      cx + r * Math.cos(a1),
      cy + r * Math.sin(a1),
      cx + r * Math.cos(a2),
      cy + r * Math.sin(a2)
    );
  }
}

export async function generateWhiteLabelPdfReport(
  audit: SinglePageAudit,
  options: WhiteLabelOptions
): Promise<void> {
  const { default: jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const brandRgb = hexToRgb(options.primaryColorHex || '#059669');
  const brandTint = mixWithWhite(brandRgb, 0.08);
  const agencyNameClean = sanitizePdfText(options.agencyName) || 'SEO Agency';
  const clientNameClean = sanitizePdfText(options.clientName) || 'Client';
  const auditorEmailClean = sanitizePdfText(options.auditorEmail);
  const taglineClean = sanitizePdfText(options.tagline);
  const execNotesClean = sanitizePdfText(options.executiveNotes);
  const hideVendor = options.hideVendorAttribution !== false;
  const reportDate = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const effectiveTargetKeyword = sanitizePdfText(
    options.targetKeyword || audit.targetKeywordAnalysis?.keyword || ''
  );
  const canonicalScore = computeCanonicalSeoScore(audit, effectiveTargetKeyword || undefined);
  const overallScore = canonicalScore.overallScore;
  const techScore = canonicalScore.technicalScore;
  const onPageScore = canonicalScore.onPageScore;
  const keywordScore = canonicalScore.keywordScore;
  const gradeLabel = canonicalScore.letterGrade;
  const statusLabel = canonicalScore.status.toUpperCase();

  const scoreColor =
    overallScore >= 80 ? PALETTE.green : overallScore >= 60 ? PALETTE.amber : PALETTE.red;

  let domainLabel = audit.url;
  try {
    domainLabel = new URL(audit.url).hostname;
  } catch {}
  domainLabel = sanitizePdfText(domainLabel);

  const logoFmt = options.logoDataUrl ? detectImageFormat(options.logoDataUrl) : null;

  const drawCoverHeader = () => {
    doc.setFillColor(PALETTE.navy.r, PALETTE.navy.g, PALETTE.navy.b);
    doc.rect(0, 0, PAGE_WIDTH, PAGE1_HEADER_H, 'F');
    doc.setFillColor(brandRgb.r, brandRgb.g, brandRgb.b);
    doc.rect(0, PAGE1_HEADER_H, PAGE_WIDTH, ACCENT_STRIPE_H, 'F');

    let leftTextX = MARGIN;
    if (options.logoDataUrl && logoFmt) {
      try {
        doc.setFillColor(255, 255, 255);
        doc.roundedRect(MARGIN, 6.5, 21, 21, 2.5, 2.5, 'F');
        doc.addImage(options.logoDataUrl, logoFmt, MARGIN + 1.5, 8, 18, 18, undefined, 'FAST');
        leftTextX = MARGIN + 25;
      } catch {
        // Ignore invalid image data cleanly
      }
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(255, 255, 255);
    doc.text(agencyNameClean.slice(0, 38), leftTextX, 15.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(FONT.SMALL);
    doc.setTextColor(203, 213, 225);
    doc.text(
      taglineClean ? taglineClean.slice(0, 58) : 'Technical & On-Page SEO Audit Deliverable',
      leftTextX,
      21.5
    );
    doc.setFontSize(FONT.MICRO);
    doc.setTextColor(148, 163, 184);
    doc.text(`Prepared for ${clientNameClean.slice(0, 42)}`, leftTextX, 27.5);

    // Right metadata column
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(FONT.SMALL);
    doc.setTextColor(255, 255, 255);
    doc.text('WEBSITE SEO AUDIT', PAGE_WIDTH - MARGIN, 13.5, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(FONT.SMALL);
    doc.setTextColor(203, 213, 225);
    doc.text(reportDate, PAGE_WIDTH - MARGIN, 20, { align: 'right' });
    if (auditorEmailClean) {
      doc.text(auditorEmailClean.slice(0, 40), PAGE_WIDTH - MARGIN, 26, { align: 'right' });
    }
  };

  const drawRunningHeader = () => {
    doc.setFillColor(PALETTE.slate50.r, PALETTE.slate50.g, PALETTE.slate50.b);
    doc.rect(0, 0, PAGE_WIDTH, RUNNING_HEADER_H, 'F');
    doc.setFillColor(brandRgb.r, brandRgb.g, brandRgb.b);
    doc.rect(0, RUNNING_HEADER_H - 0.8, PAGE_WIDTH, 0.8, 'F');

    let leftX = MARGIN;
    if (options.logoDataUrl && logoFmt) {
      try {
        doc.addImage(options.logoDataUrl, logoFmt, MARGIN, 3.5, 8.5, 8.5, undefined, 'FAST');
        leftX = MARGIN + 11;
      } catch {}
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(FONT.BODY);
    doc.setTextColor(PALETTE.slate800.r, PALETTE.slate800.g, PALETTE.slate800.b);
    doc.text(agencyNameClean.slice(0, 40), leftX, 9.8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(FONT.SMALL);
    doc.setTextColor(PALETTE.slate500.r, PALETTE.slate500.g, PALETTE.slate500.b);
    doc.text(`${clientNameClean.slice(0, 26)}  |  ${domainLabel.slice(0, 36)}`, PAGE_WIDTH - MARGIN, 9.8, {
      align: 'right',
    });
  };

  const ensureSpace = (currentY: number, requiredHeight: number): number => {
    if (currentY + requiredHeight > FOOTER_SAFE_Y) {
      doc.addPage();
      drawRunningHeader();
      return RUNNING_START_Y;
    }
    return currentY;
  };

  const drawSectionHeader = (title: string, subtitle: string | undefined, y: number): number => {
    const startY = ensureSpace(y, subtitle ? 16 : 12);
    doc.setFillColor(brandRgb.r, brandRgb.g, brandRgb.b);
    doc.roundedRect(MARGIN, startY - 3.5, 2.5, 6, 0.8, 0.8, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(FONT.SECTION);
    doc.setTextColor(PALETTE.slate800.r, PALETTE.slate800.g, PALETTE.slate800.b);
    doc.text(title, MARGIN + 5.5, startY + 0.8);

    if (subtitle) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(FONT.SMALL);
      doc.setTextColor(PALETTE.slate500.r, PALETTE.slate500.g, PALETTE.slate500.b);
      doc.text(subtitle, MARGIN + 5.5, startY + 5.5);
      return startY + 10.5;
    }

    doc.setDrawColor(PALETTE.slate200.r, PALETTE.slate200.g, PALETTE.slate200.b);
    doc.setLineWidth(0.25);
    doc.line(MARGIN, startY + 4, PAGE_WIDTH - MARGIN, startY + 4);
    return startY + 8.5;
  };

  const drawBadge = (
    rightX: number,
    baselineY: number,
    label: string,
    tone: 'pass' | 'warn' | 'fail' | 'neutral'
  ) => {
    const colors =
      tone === 'pass'
        ? { bg: PALETTE.greenSoft, fg: PALETTE.greenDark }
        : tone === 'warn'
        ? { bg: PALETTE.amberSoft, fg: PALETTE.amber }
        : tone === 'fail'
        ? { bg: PALETTE.redSoft, fg: PALETTE.red }
        : { bg: PALETTE.slate100, fg: PALETTE.slate600 };

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(FONT.MICRO);
    const w = Math.max(15, doc.getTextWidth(label) + 5);
    const x = rightX - w;
    doc.setFillColor(colors.bg.r, colors.bg.g, colors.bg.b);
    doc.roundedRect(x, baselineY - 3.6, w, 4.8, 1.2, 1.2, 'F');
    doc.setTextColor(colors.fg.r, colors.fg.g, colors.fg.b);
    doc.text(label, x + w / 2, baselineY - 0.3, { align: 'center' });
  };

  const drawKpiTile = (
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    value: string,
    subtext?: string,
    accent?: Rgb
  ) => {
    doc.setFillColor(PALETTE.white.r, PALETTE.white.g, PALETTE.white.b);
    doc.setDrawColor(PALETTE.slate200.r, PALETTE.slate200.g, PALETTE.slate200.b);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, y, w, h, 2, 2, 'FD');

    const barColor = accent || brandRgb;
    doc.setFillColor(barColor.r, barColor.g, barColor.b);
    doc.roundedRect(x, y, w, 1.1, 0.8, 0.8, 'F');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(FONT.MICRO);
    doc.setTextColor(PALETTE.slate500.r, PALETTE.slate500.g, PALETTE.slate500.b);
    doc.text(label.toUpperCase(), x + 3.5, y + 5.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(FONT.CARD_VAL);
    doc.setTextColor(PALETTE.slate800.r, PALETTE.slate800.g, PALETTE.slate800.b);
    doc.text(value, x + 3.5, y + 12.2);

    if (subtext) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(FONT.MICRO);
      doc.setTextColor(PALETTE.slate500.r, PALETTE.slate500.g, PALETTE.slate500.b);
      doc.text(subtext.slice(0, 26), x + 3.5, y + 16.5);
    }
  };

  const drawProgressRow = (x: number, y: number, w: number, label: string, score: number) => {
    const color = score >= 80 ? PALETTE.green : score >= 60 ? PALETTE.amber : PALETTE.red;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(FONT.SMALL);
    doc.setTextColor(PALETTE.slate800.r, PALETTE.slate800.g, PALETTE.slate800.b);
    doc.text(label, x, y);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(color.r, color.g, color.b);
    doc.text(`${score}/100`, x + w, y, { align: 'right' });

    doc.setFillColor(PALETTE.slate200.r, PALETTE.slate200.g, PALETTE.slate200.b);
    doc.roundedRect(x, y + 2, w, 2.4, 1, 1, 'F');

    doc.setFillColor(color.r, color.g, color.b);
    doc.roundedRect(x, y + 2, Math.max(3, (Math.min(100, Math.max(0, score)) / 100) * w), 2.4, 1, 1, 'F');
  };

  // ══════════════════════════════════════════════════════════════════
  // PAGE 1: Executive Cover, Scorecard & Custom Agency Notes
  // ══════════════════════════════════════════════════════════════════
  drawCoverHeader();
  let y = PAGE1_START_Y;

  // Audited URL & Crawl Context Card
  const cleanUrlText = sanitizePdfText(audit.url);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(FONT.SMALL);
  const urlLines: string[] = doc.splitTextToSize(cleanUrlText, CONTENT_WIDTH - 46);
  const contextH = Math.max(16, urlLines.length * 4 + 10);

  doc.setFillColor(brandTint.r, brandTint.g, brandTint.b);
  doc.setDrawColor(brandRgb.r, brandRgb.g, brandRgb.b);
  doc.setLineWidth(0.35);
  doc.roundedRect(MARGIN, y, CONTENT_WIDTH, contextH, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(FONT.MICRO);
  doc.setTextColor(brandRgb.r, brandRgb.g, brandRgb.b);
  doc.text('AUDITED TARGET URL', MARGIN + 4, y + 4.8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(FONT.SMALL);
  doc.setTextColor(PALETTE.slate800.r, PALETTE.slate800.g, PALETTE.slate800.b);
  urlLines.forEach((ln, i) => {
    doc.text(ln, MARGIN + 4, y + 9.5 + i * 4);
  });

  const httpStatus = audit.technicalAudit?.httpStatusCode;
  drawBadge(
    PAGE_WIDTH - MARGIN - 4,
    y + 6.8,
    httpStatus ? `HTTP ${httpStatus}` : audit.technicalAudit?.hasHttps ? 'HTTPS OK' : 'NO HTTPS',
    httpStatus && httpStatus >= 400 ? 'fail' : audit.technicalAudit?.hasHttps ? 'pass' : 'warn'
  );

  y += contextH + 7;

  // Executive Scorecard Hero (Left Score Ring + Right Weighted Pillars)
  y = drawSectionHeader('Executive SEO Scorecard', 'Unified weighted health across On-Page, Technical Infrastructure & Keyword Alignment', y);

  const heroH = 44;
  const leftCardW = 66;
  const rightCardW = CONTENT_WIDTH - leftCardW - 5;

  // Left Card: Overall Score Ring
  doc.setFillColor(PALETTE.slate50.r, PALETTE.slate50.g, PALETTE.slate50.b);
  doc.setDrawColor(PALETTE.slate200.r, PALETTE.slate200.g, PALETTE.slate200.b);
  doc.setLineWidth(0.3);
  doc.roundedRect(MARGIN, y, leftCardW, heroH, 2.5, 2.5, 'FD');

  const cx = MARGIN + 22;
  const cy = y + 22;
  drawArc(doc, cx, cy, 14, 135, 405, PALETTE.slate200, 3.6);
  drawArc(doc, cx, cy, 14, 135, 135 + (overallScore / 100) * 270, scoreColor, 3.6);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(PALETTE.slate800.r, PALETTE.slate800.g, PALETTE.slate800.b);
  doc.text(`${overallScore}`, cx, cy + 1.5, { align: 'center' });
  doc.setFontSize(FONT.MICRO);
  doc.setTextColor(PALETTE.slate500.r, PALETTE.slate500.g, PALETTE.slate500.b);
  doc.text('/ 100', cx, cy + 6, { align: 'center' });

  doc.setFillColor(scoreColor.r, scoreColor.g, scoreColor.b);
  doc.roundedRect(MARGIN + 42, y + 12, 18, 9, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(255, 255, 255);
  doc.text(gradeLabel, MARGIN + 51, y + 18.2, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(FONT.MICRO);
  doc.setTextColor(scoreColor.r, scoreColor.g, scoreColor.b);
  doc.text(statusLabel, MARGIN + 51, y + 27.5, { align: 'center' });

  // Right Card: Pillar Breakdown Bars
  const rightX = MARGIN + leftCardW + 5;
  doc.setFillColor(PALETTE.white.r, PALETTE.white.g, PALETTE.white.b);
  doc.setDrawColor(PALETTE.slate200.r, PALETTE.slate200.g, PALETTE.slate200.b);
  doc.roundedRect(rightX, y, rightCardW, heroH, 2.5, 2.5, 'FD');

  drawProgressRow(rightX + 5, y + 9, rightCardW - 10, 'On-Page & Content SEO (60% weight)', onPageScore);
  drawProgressRow(rightX + 5, y + 21.5, rightCardW - 10, 'Technical Infrastructure (40% weight)', techScore);
  if (keywordScore !== null && effectiveTargetKeyword) {
    drawProgressRow(
      rightX + 5,
      y + 34,
      rightCardW - 10,
      `Target Keyword ("${effectiveTargetKeyword.slice(0, 26)}")`,
      keywordScore
    );
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(FONT.SMALL);
    doc.setTextColor(PALETTE.slate600.r, PALETTE.slate600.g, PALETTE.slate600.b);
    doc.text('Target Keyword Alignment', rightX + 5, y + 34);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(FONT.MICRO);
    doc.setTextColor(PALETTE.slate500.r, PALETTE.slate500.g, PALETTE.slate500.b);
    doc.text('No target keyword supplied for this run', rightX + 5, y + 38.5);
  }

  y += heroH + 6;

  // 6 KPI Snapshot Tiles (3 x 2 Grid)
  const tileW = (CONTENT_WIDTH - 8) / 3;
  const tileH = 19.5;
  const h1Count = audit.headings.filter((h) => h.level === 'h1').length;
  const missingAlt = audit.imageAudit.missingAltCount;
  const totalImages = audit.imageAudit.totalImages;

  drawKpiTile(
    MARGIN,
    y,
    tileW,
    tileH,
    'Content Volume',
    `${audit.wordCount.toLocaleString()} words`,
    `~${audit.readingTimeMinutes} min read`
  );
  drawKpiTile(
    MARGIN + tileW + 4,
    y,
    tileW,
    tileH,
    'Heading Outline',
    `${audit.headings.length} headings`,
    `H1 count: ${h1Count} (${h1Count === 1 ? 'Optimal' : 'Check'})`,
    h1Count === 1 ? PALETTE.green : PALETTE.amber
  );
  drawKpiTile(
    MARGIN + (tileW + 4) * 2,
    y,
    tileW,
    tileH,
    'Image Alt Text',
    `${totalImages - missingAlt}/${totalImages} tagged`,
    missingAlt > 0 ? `${missingAlt} missing alt` : 'Full alt coverage',
    missingAlt === 0 ? PALETTE.green : PALETTE.red
  );

  y += tileH + 4;

  const internalCnt = audit.linkAudit?.internalCount ?? 0;
  const externalCnt = audit.linkAudit?.externalCount ?? 0;
  const ttfbMs = audit.technicalAudit?.ttfbMs ?? 0;
  const dlMs = audit.technicalAudit?.totalDownloadTimeMs ?? 0;

  drawKpiTile(
    MARGIN,
    y,
    tileW,
    tileH,
    'Link Architecture',
    `${audit.linkAudit?.totalLinks ?? 0} links`,
    `${internalCnt} internal / ${externalCnt} external`
  );
  drawKpiTile(
    MARGIN + tileW + 4,
    y,
    tileW,
    tileH,
    'Server Response',
    `${ttfbMs} ms TTFB`,
    `Total fetch: ${dlMs} ms`,
    ttfbMs > 600 ? PALETTE.amber : PALETTE.green
  );
  drawKpiTile(
    MARGIN + (tileW + 4) * 2,
    y,
    tileW,
    tileH,
    'Crawlability',
    audit.robotsValidation?.status || 'UNKNOWN',
    audit.meta.canonicalUrl ? 'Canonical declared' : 'Missing canonical',
    audit.robotsValidation?.status === 'BLOCKED' ? PALETTE.red : PALETTE.green
  );

  y += tileH + SECTION_GAP;

  // Custom Agency Executive Notes (if provided by user)
  if (execNotesClean) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(FONT.BODY);
    const noteLines: string[] = doc.splitTextToSize(execNotesClean, CONTENT_WIDTH - 14);
    const noteBoxH = Math.max(22, noteLines.length * 4.5 + 14);
    y = ensureSpace(y, noteBoxH + 6);

    doc.setFillColor(PALETTE.slate50.r, PALETTE.slate50.g, PALETTE.slate50.b);
    doc.setDrawColor(brandRgb.r, brandRgb.g, brandRgb.b);
    doc.setLineWidth(0.35);
    doc.roundedRect(MARGIN, y, CONTENT_WIDTH, noteBoxH, 2, 2, 'FD');

    doc.setFillColor(brandRgb.r, brandRgb.g, brandRgb.b);
    doc.rect(MARGIN, y, 2.5, noteBoxH, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(FONT.SMALL);
    doc.setTextColor(brandRgb.r, brandRgb.g, brandRgb.b);
    doc.text('AGENCY EXECUTIVE NOTES', MARGIN + 6, y + 6.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(FONT.BODY);
    doc.setTextColor(PALETTE.slate800.r, PALETTE.slate800.g, PALETTE.slate800.b);
    noteLines.forEach((line, i) => {
      doc.text(line, MARGIN + 6, y + 12 + i * 4.5);
    });

    y += noteBoxH + SECTION_GAP;
  }

  // ── Actionable Priority Findings & Remediation Plan ─────────────────
  const actionItems: Array<{
    severity: 'HIGH' | 'MEDIUM' | 'PASS';
    area: string;
    detail: string;
    recommendation: string;
  }> = [];

  if (audit.meta.titleLength === 0) {
    actionItems.push({
      severity: 'HIGH',
      area: 'Title Tag Missing',
      detail: 'No <title> element was detected on the page.',
      recommendation: 'Add a unique 45-60 character title tag front-loading the primary topic or keyword.',
    });
  } else if (audit.meta.titleTruncated) {
    actionItems.push({
      severity: 'MEDIUM',
      area: 'Title Tag Truncation',
      detail: `Title measures ${audit.meta.titleLength} chars (~${audit.meta.titlePixelEstimate}px) and exceeds SERP width.`,
      recommendation: 'Trim the title to 50-60 characters while preserving the core keyword near the start.',
    });
  } else {
    actionItems.push({
      severity: 'PASS',
      area: 'Title Tag Length',
      detail: `Title measures ${audit.meta.titleLength} chars within SERP display limits.`,
      recommendation: 'Maintain current length; verify click-through appeal against top competitors.',
    });
  }

  if (audit.meta.descriptionLength === 0) {
    actionItems.push({
      severity: 'MEDIUM',
      area: 'Meta Description Missing',
      detail: 'No <meta name="description"> tag found.',
      recommendation: 'Write a compelling 125-155 character summary with a clear value proposition.',
    });
  } else if (audit.meta.descriptionTruncated) {
    actionItems.push({
      severity: 'MEDIUM',
      area: 'Meta Description Truncated',
      detail: `Description is ${audit.meta.descriptionLength} characters and may truncate in Google results.`,
      recommendation: 'Condense key takeaway into the first 150 characters.',
    });
  }

  if (h1Count !== 1) {
    actionItems.push({
      severity: h1Count === 0 ? 'HIGH' : 'MEDIUM',
      area: h1Count === 0 ? 'Missing H1 Heading' : 'Multiple H1 Headings',
      detail: `Detected ${h1Count} H1 element(s) in the document.`,
      recommendation: 'Use a single descriptive H1 heading summarizing the page topic and demote extra H1s to H2.',
    });
  }

  if (!audit.meta.canonicalUrl) {
    actionItems.push({
      severity: 'MEDIUM',
      area: 'Missing Canonical Tag',
      detail: 'No <link rel="canonical"> tag was found.',
      recommendation: 'Declare a self-referencing canonical URL to consolidate duplicate query-string variations.',
    });
  }

  if (audit.meta.robotsDirective && /\b(noindex|none)\b/i.test(audit.meta.robotsDirective)) {
    actionItems.push({
      severity: 'HIGH',
      area: 'Page Blocked from Indexing',
      detail: `Meta robots directive contains "${sanitizePdfText(audit.meta.robotsDirective)}".`,
      recommendation: 'Remove noindex if this page is intended to rank in organic search.',
    });
  }

  if (audit.technicalAudit?.xRobotsTag && /\b(noindex|none)\b/i.test(audit.technicalAudit.xRobotsTag)) {
    actionItems.push({
      severity: 'HIGH',
      area: 'X-Robots-Tag HTTP Noindex',
      detail: `Server header sends X-Robots-Tag: ${sanitizePdfText(audit.technicalAudit.xRobotsTag)}.`,
      recommendation: 'Update server/CDN response headers to allow search engine indexing.',
    });
  }

  if (audit.imageAudit.missingAltCount > 0) {
    actionItems.push({
      severity: 'HIGH',
      area: 'Missing Image Alt Text',
      detail: `${audit.imageAudit.missingAltCount} of ${audit.imageAudit.totalImages} images omit alt descriptions.`,
      recommendation: 'Add concise, descriptive alt attributes to improve image search visibility and WCAG compliance.',
    });
  }

  if (audit.wordCount < 450) {
    actionItems.push({
      severity: audit.wordCount < 250 ? 'HIGH' : 'MEDIUM',
      area: 'Thin Page Content',
      detail: `Extracted main copy contains ${audit.wordCount} words.`,
      recommendation: 'Expand topical coverage with structured H2/H3 answers, examples, and FAQs.',
    });
  }

  if (!audit.meta.hasJsonLdSchema) {
    actionItems.push({
      severity: 'MEDIUM',
      area: 'No JSON-LD Structured Data',
      detail: 'No Schema.org JSON-LD blocks detected.',
      recommendation: 'Deploy Article, Product, SoftwareApplication, or FAQPage schema matching page intent.',
    });
  }

  if (!audit.technicalAudit?.hasHttps) {
    actionItems.push({
      severity: 'HIGH',
      area: 'Insecure HTTP Protocol',
      detail: 'Page was served without HTTPS encryption.',
      recommendation: 'Enforce SSL/TLS and 301 redirect all HTTP traffic to HTTPS.',
    });
  }

  if (audit.targetKeywordAnalysis && audit.targetKeywordAnalysis.missingSignals.length > 0) {
    actionItems.push({
      severity: audit.targetKeywordAnalysis.keywordScore < 50 ? 'HIGH' : 'MEDIUM',
      area: `Target Keyword Gaps ("${effectiveTargetKeyword}")`,
      detail: `Keyword score ${audit.targetKeywordAnalysis.keywordScore}/100. Missing in: ${audit.targetKeywordAnalysis.missingSignals.join(', ')}.`,
      recommendation: 'Naturally place the target keyword in high-weight zones (Title, H1, opening paragraph, and meta description).',
    });
  }

  y = drawSectionHeader('Priority Findings & Action Plan', 'Issues ordered by SEO impact directly from audited page telemetry', y);

  actionItems.slice(0, 8).forEach((item, idx) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(FONT.SMALL);
    const bodyText = sanitizePdfText(`${item.detail} Fix: ${item.recommendation}`);
    const wrapped: string[] = doc.splitTextToSize(bodyText, CONTENT_WIDTH - 28);
    const rowH = Math.max(12, wrapped.length * 4 + 7.5);

    y = ensureSpace(y, rowH + 2);

    const rowBg = idx % 2 === 0 ? PALETTE.slate50 : PALETTE.white;
    doc.setFillColor(rowBg.r, rowBg.g, rowBg.b);
    doc.setDrawColor(PALETTE.slate200.r, PALETTE.slate200.g, PALETTE.slate200.b);
    doc.setLineWidth(0.25);
    doc.roundedRect(MARGIN, y, CONTENT_WIDTH, rowH, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(FONT.BODY);
    doc.setTextColor(PALETTE.slate800.r, PALETTE.slate800.g, PALETTE.slate800.b);
    doc.text(sanitizePdfText(item.area), MARGIN + 3.5, y + 5.2);

    drawBadge(
      PAGE_WIDTH - MARGIN - 3.5,
      y + 5.2,
      item.severity,
      item.severity === 'PASS' ? 'pass' : item.severity === 'HIGH' ? 'fail' : 'warn'
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(FONT.SMALL);
    doc.setTextColor(PALETTE.slate600.r, PALETTE.slate600.g, PALETTE.slate600.b);
    wrapped.forEach((line, li) => {
      doc.text(line, MARGIN + 3.5, y + 9.6 + li * 4);
    });

    y += rowH + 2.2;
  });

  // ══════════════════════════════════════════════════════════════════
  // PAGE 2+: Metadata, Google SERP Simulation & Target Keyword Audit
  // ══════════════════════════════════════════════════════════════════
  doc.addPage();
  drawRunningHeader();
  y = RUNNING_START_Y;

  y = drawSectionHeader('Google Search Snippet Preview', 'Estimated desktop search result appearance based on extracted tags', y);

  const serpTitleText = sanitizePdfText(audit.meta.title || '(Missing Title Tag)');
  const serpDescText = sanitizePdfText(audit.meta.description || 'No meta description declared; Google will auto-generate a snippet from page body copy.');
  const serpUrlText = sanitizePdfText(audit.meta.canonicalUrl || audit.url);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(FONT.BODY);
  const descWrapped: string[] = doc.splitTextToSize(serpDescText, CONTENT_WIDTH - 12).slice(0, 3);
  const serpBoxH = 20 + descWrapped.length * 4.3;

  y = ensureSpace(y, serpBoxH + 4);
  doc.setFillColor(PALETTE.white.r, PALETTE.white.g, PALETTE.white.b);
  doc.setDrawColor(PALETTE.slate200.r, PALETTE.slate200.g, PALETTE.slate200.b);
  doc.setLineWidth(0.35);
  doc.roundedRect(MARGIN, y, CONTENT_WIDTH, serpBoxH, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(FONT.MICRO);
  doc.setTextColor(PALETTE.serpGreen.r, PALETTE.serpGreen.g, PALETTE.serpGreen.b);
  doc.text(serpUrlText.slice(0, 90), MARGIN + 6, y + 6.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(PALETTE.serpBlue.r, PALETTE.serpBlue.g, PALETTE.serpBlue.b);
  doc.text(serpTitleText.slice(0, 70), MARGIN + 6, y + 12.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(FONT.SMALL);
  doc.setTextColor(PALETTE.slate600.r, PALETTE.slate600.g, PALETTE.slate600.b);
  descWrapped.forEach((ln, i) => {
    doc.text(ln, MARGIN + 6, y + 17.8 + i * 4.3);
  });

  y += serpBoxH + SECTION_GAP;

  // On-Page Metadata & Open Graph Table
  y = drawSectionHeader('Metadata & Social Markup Matrix', undefined, y);

  const metaRows: Array<{
    name: string;
    value: string;
    badge: string;
    tone: 'pass' | 'warn' | 'fail' | 'neutral';
  }> = [
    {
      name: 'Title Tag',
      value: sanitizePdfText(audit.meta.title) || '(Missing)',
      badge: audit.meta.titleLength === 0 ? 'MISSING' : audit.meta.titleTruncated ? `${audit.meta.titleLength}ch WARN` : `${audit.meta.titleLength}ch OK`,
      tone: audit.meta.titleLength === 0 ? 'fail' : audit.meta.titleTruncated ? 'warn' : 'pass',
    },
    {
      name: 'Meta Description',
      value: sanitizePdfText(audit.meta.description) || '(Missing)',
      badge: audit.meta.descriptionLength === 0 ? 'MISSING' : audit.meta.descriptionTruncated ? `${audit.meta.descriptionLength}ch WARN` : `${audit.meta.descriptionLength}ch OK`,
      tone: audit.meta.descriptionLength === 0 ? 'fail' : audit.meta.descriptionTruncated ? 'warn' : 'pass',
    },
    {
      name: 'Canonical Tag',
      value: sanitizePdfText(audit.meta.canonicalUrl) || 'Not declared',
      badge: audit.meta.canonicalUrl ? 'SET' : 'MISSING',
      tone: audit.meta.canonicalUrl ? 'pass' : 'warn',
    },
    {
      name: 'Meta Robots',
      value: sanitizePdfText(audit.meta.robotsDirective) || 'Default (index, follow)',
      badge: audit.meta.robotsDirective && /noindex|none/i.test(audit.meta.robotsDirective) ? 'NOINDEX' : 'INDEXABLE',
      tone: audit.meta.robotsDirective && /noindex|none/i.test(audit.meta.robotsDirective) ? 'fail' : 'pass',
    },
    {
      name: 'JSON-LD Schema',
      value: audit.meta.hasJsonLdSchema ? 'Structured data JSON-LD detected' : 'No Schema.org JSON-LD detected',
      badge: audit.meta.hasJsonLdSchema ? 'DETECTED' : 'NONE',
      tone: audit.meta.hasJsonLdSchema ? 'pass' : 'warn',
    },
    {
      name: 'Open Graph Title',
      value: sanitizePdfText(audit.meta.ogTitle) || 'Missing og:title',
      badge: audit.meta.ogTitle ? 'SET' : 'MISSING',
      tone: audit.meta.ogTitle ? 'pass' : 'warn',
    },
    {
      name: 'Open Graph Image',
      value: sanitizePdfText(audit.meta.ogImage) || 'Missing og:image',
      badge: audit.meta.ogImage ? 'SET' : 'MISSING',
      tone: audit.meta.ogImage ? 'pass' : 'warn',
    },
  ];

  metaRows.forEach((row, idx) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(FONT.SMALL);
    const wrappedVal: string[] = doc.splitTextToSize(row.value, CONTENT_WIDTH - 64);
    const rowH = Math.max(10, wrappedVal.length * 4 + 4.5);

    y = ensureSpace(y, rowH + 1);
    const bg = idx % 2 === 0 ? PALETTE.slate50 : PALETTE.white;
    doc.setFillColor(bg.r, bg.g, bg.b);
    doc.setDrawColor(PALETTE.slate200.r, PALETTE.slate200.g, PALETTE.slate200.b);
    doc.setLineWidth(0.2);
    doc.rect(MARGIN, y, CONTENT_WIDTH, rowH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(FONT.SMALL);
    doc.setTextColor(PALETTE.slate800.r, PALETTE.slate800.g, PALETTE.slate800.b);
    doc.text(row.name, MARGIN + 3, y + 5.5);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(PALETTE.slate600.r, PALETTE.slate600.g, PALETTE.slate600.b);
    wrappedVal.forEach((ln, li) => {
      doc.text(ln, MARGIN + 38, y + 5.5 + li * 4);
    });

    drawBadge(PAGE_WIDTH - MARGIN - 3, y + 5.5, row.badge, row.tone);
    y += rowH;
  });

  y += SECTION_GAP;

  // Target Keyword Placement Matrix (if evaluated)
  if (audit.targetKeywordAnalysis) {
    const tka = audit.targetKeywordAnalysis;
    y = drawSectionHeader(
      `Target Keyword Signals: "${sanitizePdfText(tka.keyword)}"`,
      `Keyword Optimization Score: ${tka.keywordScore}/100 (${tka.status}) · ${tka.bodyCount} mentions (${tka.bodyDensity.toFixed(2)}% density)`,
      y
    );

    const kwChecks = [
      { label: 'Page Title', ok: tka.inTitle, state: tka.titleMatch.toUpperCase() },
      { label: 'H1 Heading', ok: tka.inH1, state: tka.h1Match.toUpperCase() },
      { label: 'Meta Description', ok: tka.inMetaDescription, state: tka.descriptionMatch.toUpperCase() },
      { label: 'URL Slug', ok: tka.inUrlSlug, state: tka.inUrlSlug ? 'MATCH' : tka.isRootUrl ? 'ROOT' : 'MISSING' },
      { label: 'Subheadings (H2-H6)', ok: tka.inSubheadings, state: `${tka.subheadingMatches} MATCH` },
      { label: 'Opening Copy', ok: tka.inOpeningText, state: tka.openingMatch.toUpperCase() },
    ];

    const colW = (CONTENT_WIDTH - 4) / 2;
    for (let i = 0; i < kwChecks.length; i += 2) {
      y = ensureSpace(y, 10);
      const left = kwChecks[i];
      const right = kwChecks[i + 1];

      [left, right].forEach((cell, colIdx) => {
        if (!cell) return;
        const cxCell = MARGIN + colIdx * (colW + 4);
        doc.setFillColor(PALETTE.slate50.r, PALETTE.slate50.g, PALETTE.slate50.b);
        doc.setDrawColor(PALETTE.slate200.r, PALETTE.slate200.g, PALETTE.slate200.b);
        doc.setLineWidth(0.2);
        doc.roundedRect(cxCell, y, colW, 8.5, 1.5, 1.5, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(FONT.SMALL);
        doc.setTextColor(PALETTE.slate800.r, PALETTE.slate800.g, PALETTE.slate800.b);
        doc.text(cell.label, cxCell + 3, y + 5.4);

        drawBadge(
          cxCell + colW - 2.5,
          y + 5.6,
          cell.state,
          cell.ok ? 'pass' : 'warn'
        );
      });

      y += 10.5;
    }

    y += 4;
  }

  // ══════════════════════════════════════════════════════════════════
  // SECTION 3: Content Depth, Keywords & Heading Structure
  // ══════════════════════════════════════════════════════════════════
  y = drawSectionHeader('Readability & Content Quality', undefined, y);

  if (audit.readability) {
    const r = audit.readability;
    const rTileW = (CONTENT_WIDTH - 8) / 3;
    y = ensureSpace(y, 20);
    drawKpiTile(
      MARGIN,
      y,
      rTileW,
      18,
      'Flesch Reading Ease',
      `${r.fleschReadingEase.toFixed(1)} / 100`,
      r.gradeLabel
    );
    drawKpiTile(
      MARGIN + rTileW + 4,
      y,
      rTileW,
      18,
      'Writing Tone',
      sanitizePdfText(r.toneLabel),
      `${r.avgSentenceLength.toFixed(1)} words / sentence`
    );
    drawKpiTile(
      MARGIN + (rTileW + 4) * 2,
      y,
      rTileW,
      18,
      'Complex Vocabulary',
      `${r.complexWordsPercentage.toFixed(1)}%`,
      `${r.complexWordsCount} multi-syllable words`
    );
    y += 23;
  }

  y = drawSectionHeader('Top Keyword Frequency & Density', undefined, y);

  const topKeywords = [...audit.keywords.oneGram, ...audit.keywords.twoGram]
    .sort((a, b) => b.density - a.density)
    .slice(0, 8);

  if (topKeywords.length === 0) {
    y = ensureSpace(y, 8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(FONT.SMALL);
    doc.setTextColor(PALETTE.slate500.r, PALETTE.slate500.g, PALETTE.slate500.b);
    doc.text('No significant keyword tokens extracted from body copy.', MARGIN, y);
    y += 8;
  } else {
    const maxDensity = Math.max(4, ...topKeywords.map((k) => k.density));
    const barWMax = 76;
    const barStartX = MARGIN + 64;

    topKeywords.forEach((kw, idx) => {
      y = ensureSpace(y, 8.5);
      const rowBg = idx % 2 === 0 ? PALETTE.slate50 : PALETTE.white;
      doc.setFillColor(rowBg.r, rowBg.g, rowBg.b);
      doc.rect(MARGIN, y - 3.5, CONTENT_WIDTH, 7.5, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(FONT.SMALL);
      doc.setTextColor(PALETTE.slate800.r, PALETTE.slate800.g, PALETTE.slate800.b);
      const phrase = sanitizePdfText(kw.phrase);
      doc.text(phrase.length > 26 ? `${phrase.slice(0, 24)}..` : phrase, MARGIN + 2.5, y + 1);

      doc.setFillColor(PALETTE.slate200.r, PALETTE.slate200.g, PALETTE.slate200.b);
      doc.roundedRect(barStartX, y - 1.8, barWMax, 3.6, 1, 1, 'F');

      const fillW = Math.max(2.5, (kw.density / maxDensity) * barWMax);
      const barColor = kw.isStuffing || kw.density > 3 ? PALETTE.red : brandRgb;
      doc.setFillColor(barColor.r, barColor.g, barColor.b);
      doc.roundedRect(barStartX, y - 1.8, fillW, 3.6, 1, 1, 'F');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(FONT.SMALL);
      doc.setTextColor(PALETTE.slate600.r, PALETTE.slate600.g, PALETTE.slate600.b);
      doc.text(`${kw.density.toFixed(1)}% (${kw.count}x)`, PAGE_WIDTH - MARGIN - 2.5, y + 1, {
        align: 'right',
      });

      y += 7.5;
    });
    y += 4;
  }

  y = drawSectionHeader('Document Heading Hierarchy', undefined, y);

  if (audit.headings.length === 0) {
    y = ensureSpace(y, 8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(FONT.SMALL);
    doc.setTextColor(PALETTE.slate500.r, PALETTE.slate500.g, PALETTE.slate500.b);
    doc.text('No H1-H6 headings detected.', MARGIN, y);
    y += 8;
  } else {
    const headList = audit.headings.slice(0, 16);
    headList.forEach((h) => {
      y = ensureSpace(y, 7);
      const indent = Math.min(20, (h.depth - 1) * 4);

      doc.setFillColor(brandTint.r, brandTint.g, brandTint.b);
      doc.roundedRect(MARGIN + indent, y - 3.3, 9, 4.6, 1, 1, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(FONT.MICRO);
      doc.setTextColor(brandRgb.r, brandRgb.g, brandRgb.b);
      doc.text(h.level.toUpperCase(), MARGIN + indent + 4.5, y - 0.1, { align: 'center' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(FONT.SMALL);
      doc.setTextColor(PALETTE.slate800.r, PALETTE.slate800.g, PALETTE.slate800.b);
      const headingText = sanitizePdfText(h.text);
      const maxLen = Math.max(40, 82 - indent);
      doc.text(
        headingText.length > maxLen ? `${headingText.slice(0, maxLen - 3)}...` : headingText,
        MARGIN + indent + 11.5,
        y
      );

      y += 6.2;
    });

    if (audit.headings.length > 16) {
      y = ensureSpace(y, 6);
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(FONT.MICRO);
      doc.setTextColor(PALETTE.slate500.r, PALETTE.slate500.g, PALETTE.slate500.b);
      doc.text(`+ ${audit.headings.length - 16} additional headings omitted for brevity`, MARGIN, y);
      y += 7;
    }
  }

  y += SECTION_GAP;

  // ══════════════════════════════════════════════════════════════════
  // SECTION 4: Link Architecture & Technical Crawl Diagnostics
  // ══════════════════════════════════════════════════════════════════
  y = drawSectionHeader('Link Architecture & Anchor Distribution', undefined, y);

  if (audit.linkAudit) {
    const la = audit.linkAudit;
    const dofollowPct =
      la.totalLinks > 0 ? Math.round(((la.totalLinks - la.nofollowCount) / la.totalLinks) * 100) : 100;

    const lTileW = (CONTENT_WIDTH - 8) / 3;
    y = ensureSpace(y, 26);
    drawKpiTile(MARGIN, y, lTileW, 18, 'Internal Links', `${la.internalCount}`, 'Same-origin links');
    drawKpiTile(MARGIN + lTileW + 4, y, lTileW, 18, 'External Links', `${la.externalCount}`, `${la.nofollowCount} nofollow`);
    drawKpiTile(MARGIN + (lTileW + 4) * 2, y, lTileW, 18, 'Dofollow Ratio', `${dofollowPct}%`, `${la.affiliateCount} affiliate links`);
    y += 22;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(FONT.SMALL);
    doc.setTextColor(PALETTE.slate600.r, PALETTE.slate600.g, PALETTE.slate600.b);
    doc.text(
      `Anchor Mix: ${la.anchorBreakdown.keywordRichCount} Keyword-Rich  |  ${la.anchorBreakdown.brandedCount} Branded  |  ${la.anchorBreakdown.genericCount} Generic`,
      MARGIN,
      y
    );
    y += 8;
  }

  y = drawSectionHeader('Technical Infrastructure & Crawl Signals', undefined, y);

  const tech = audit.technicalAudit;
  if (tech) {
    const techRows: Array<{ label: string; value: string; badge: string; tone: 'pass' | 'warn' | 'fail' }> = [
      { label: 'Time to First Byte (TTFB)', value: `${tech.ttfbMs} ms`, badge: tech.ttfbMs <= 600 ? 'FAST' : 'SLOW', tone: tech.ttfbMs <= 600 ? 'pass' : 'warn' },
      { label: 'Total HTML Download Time', value: `${tech.totalDownloadTimeMs} ms`, badge: tech.totalDownloadTimeMs <= 2000 ? 'OK' : 'HIGH', tone: tech.totalDownloadTimeMs <= 2000 ? 'pass' : 'warn' },
      { label: 'HTML Payload Size', value: `${tech.htmlSizeKb.toFixed(1)} KB`, badge: tech.htmlSizeKb <= 150 ? 'LIGHT' : 'HEAVY', tone: tech.htmlSizeKb <= 150 ? 'pass' : 'warn' },
      { label: 'DOM Nodes / Max Depth', value: `${tech.domNodeCount.toLocaleString()} nodes (${tech.maxDomDepth} levels)`, badge: tech.domNodeCount <= 1500 ? 'CLEAN' : 'LARGE', tone: tech.domNodeCount <= 1500 ? 'pass' : 'warn' },
      { label: 'Compression & HSTS', value: `${sanitizePdfText(tech.contentEncoding) || 'None'} | HSTS: ${tech.hasHsts ? 'Enabled' : 'Not detected'}`, badge: tech.contentEncoding ? 'COMPRESSED' : 'CHECK', tone: tech.contentEncoding ? 'pass' : 'warn' },
      { label: 'Hreflang Localization', value: tech.hreflangTags?.length ? `${tech.hreflangTags.length} alternate tag(s)` : 'None declared', badge: tech.hreflangTags?.length ? 'PRESENT' : 'N/A', tone: 'pass' },
      { label: 'Robots.txt Status', value: audit.robotsValidation ? `${audit.robotsValidation.status}${audit.robotsValidation.matchedRule ? ` (${sanitizePdfText(audit.robotsValidation.matchedRule)})` : ''}` : 'Not checked', badge: audit.robotsValidation?.status === 'BLOCKED' ? 'BLOCKED' : 'ALLOWED', tone: audit.robotsValidation?.status === 'BLOCKED' ? 'fail' : 'pass' },
    ];

    techRows.forEach((row, idx) => {
      y = ensureSpace(y, 9);
      const bg = idx % 2 === 0 ? PALETTE.slate50 : PALETTE.white;
      doc.setFillColor(bg.r, bg.g, bg.b);
      doc.setDrawColor(PALETTE.slate200.r, PALETTE.slate200.g, PALETTE.slate200.b);
      doc.setLineWidth(0.2);
      doc.rect(MARGIN, y, CONTENT_WIDTH, 8.2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(FONT.SMALL);
      doc.setTextColor(PALETTE.slate800.r, PALETTE.slate800.g, PALETTE.slate800.b);
      doc.text(row.label, MARGIN + 3, y + 5.3);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(PALETTE.slate600.r, PALETTE.slate600.g, PALETTE.slate600.b);
      doc.text(row.value.slice(0, 56), MARGIN + 60, y + 5.3);

      drawBadge(PAGE_WIDTH - MARGIN - 3, y + 5.3, row.badge, row.tone);
      y += 8.2;
    });
  }

  y += SECTION_GAP;

  // ══════════════════════════════════════════════════════════════════
  // SECTION 5: Verification Checklist
  // ══════════════════════════════════════════════════════════════════
  y = drawSectionHeader('15-Point SEO Verification Checklist', undefined, y);

  const h2Count = audit.headings.filter((h) => h.level === 'h2').length;
  const checklist = [
    { task: 'Title tag present and within 40-60 characters', pass: audit.meta.titleLength >= 40 && audit.meta.titleLength <= 60 },
    { task: 'Meta description present and within 120-155 characters', pass: audit.meta.descriptionLength >= 120 && audit.meta.descriptionLength <= 155 },
    { task: 'Single descriptive H1 heading on page', pass: h1Count === 1 },
    { task: 'Structured H2 subheadings (at least 2)', pass: h2Count >= 2 },
    { task: 'Descriptive alt text on all images', pass: audit.imageAudit.missingAltCount === 0 },
    { task: 'Modern image formats (WebP / SVG)', pass: audit.imageAudit.webpOrSvgCount > 0 || audit.imageAudit.totalImages === 0 },
    { task: 'Natural keyword density (no keyword stuffing >= 3%)', pass: audit.keywords.oneGram.every((k) => !k.isStuffing) },
    { task: 'Substantial editorial depth (500+ words)', pass: audit.wordCount >= 500 },
    { task: 'HTTPS SSL/TLS protocol enforced', pass: audit.technicalAudit?.hasHttps ?? false },
    { task: 'Mobile viewport meta tag declared', pass: audit.technicalAudit?.hasViewportMeta ?? false },
    { task: 'UTF-8 charset meta declared', pass: audit.technicalAudit?.hasCharsetMeta ?? false },
    { task: 'Self-referencing or canonical URL declared', pass: !!audit.meta.canonicalUrl },
    { task: 'Schema.org JSON-LD structured data detected', pass: audit.meta.hasJsonLdSchema },
    { task: 'Open Graph social preview tags configured', pass: !!audit.meta.ogTitle && !!audit.meta.ogImage },
    { task: 'Crawlable via robots.txt & HTTP headers', pass: (!audit.robotsValidation || audit.robotsValidation.status !== 'BLOCKED') && !/\bnoindex\b/i.test(audit.technicalAudit?.xRobotsTag || '') },
  ];

  checklist.forEach((item, idx) => {
    y = ensureSpace(y, 8);
    const bg = idx % 2 === 0 ? PALETTE.slate50 : PALETTE.white;
    doc.setFillColor(bg.r, bg.g, bg.b);
    doc.setDrawColor(PALETTE.slate200.r, PALETTE.slate200.g, PALETTE.slate200.b);
    doc.setLineWidth(0.2);
    doc.rect(MARGIN, y, CONTENT_WIDTH, 7.6, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(FONT.SMALL);
    doc.setTextColor(PALETTE.slate800.r, PALETTE.slate800.g, PALETTE.slate800.b);
    doc.text(`${idx + 1}. ${item.task}`, MARGIN + 3, y + 5);

    drawBadge(PAGE_WIDTH - MARGIN - 3, y + 5, item.pass ? 'PASS' : 'FIX NEEDED', item.pass ? 'pass' : 'fail');
    y += 7.6;
  });

  // ── Stamp Clean Page X of Y Footer Across Every Page ───────────────
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(PALETTE.slate200.r, PALETTE.slate200.g, PALETTE.slate200.b);
    doc.setLineWidth(0.25);
    doc.line(MARGIN, PAGE_HEIGHT - 14, PAGE_WIDTH - MARGIN, PAGE_HEIGHT - 14);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(FONT.MICRO);
    doc.setTextColor(PALETTE.slate500.r, PALETTE.slate500.g, PALETTE.slate500.b);
    doc.text(`Confidential SEO Audit · Prepared for ${clientNameClean.slice(0, 36)}`, MARGIN, PAGE_HEIGHT - 8.5);

    const rightAttribution = hideVendor
      ? `${agencyNameClean.slice(0, 34)}  |  Page ${p} of ${totalPages}`
      : `${agencyNameClean.slice(0, 24)} · Powered by AnalyzeSERP  |  Page ${p} of ${totalPages}`;
    doc.text(rightAttribution, PAGE_WIDTH - MARGIN, PAGE_HEIGHT - 8.5, { align: 'right' });
  }

  const cleanFilename = (clientNameClean || 'seo-audit')
    .toLowerCase()
    .replace(/[^\w-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  doc.save(`${cleanFilename || 'seo-audit'}-executive-audit.pdf`);
}
