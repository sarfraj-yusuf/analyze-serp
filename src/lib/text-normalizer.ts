import { STOP_WORDS } from './stopwords';
import { computeMapCosineSimilarity } from './math-stats';

const IRREGULAR_SEO_LEMMAS: Record<string, string> = {
  analyses: 'analysi',
  analysis: 'analysi',
  analyze: 'analyz',
  analyzing: 'analyz',
  analyzed: 'analyz',
  pricing: 'price',
  prices: 'price',
  priced: 'price',
  costs: 'cost',
  costing: 'cost',
  rankings: 'rank',
  ranked: 'rank',
  ranking: 'rank',
  ranks: 'rank',
  optimizers: 'optim',
  optimizer: 'optim',
  optimize: 'optim',
  optimizing: 'optim',
  optimized: 'optim',
  optimization: 'optim',
  comparisons: 'compar',
  comparison: 'compar',
  compare: 'compar',
  comparing: 'compar',
  compared: 'compar',
  indices: 'index',
  indexes: 'index',
  indexing: 'index',
  indexed: 'index',
  criteria: 'criterion',
  strategies: 'strategi',
  strategy: 'strategi',
  strategic: 'strategi',
  audits: 'audit',
  auditing: 'audit',
  audited: 'audit',
  tools: 'tool',
  guides: 'guid',
  guided: 'guid',
  guiding: 'guid',
  reviews: 'review',
  reviewed: 'review',
  reviewing: 'review',
  benefits: 'benefit',
  advantages: 'advantag',
  drawbacks: 'drawback',
  alternatives: 'altern',
  competitors: 'competitor',
  questions: 'question',
  answers: 'answer',
  features: 'featur',
  tutorials: 'tutori',
  examples: 'exampl',
  metrics: 'metric',
  keywords: 'keyword',
  headings: 'head',
  backlinks: 'backlink',
  templates: 'templat',
  reports: 'report',
  checklists: 'checklist',
  workflows: 'workflow',
  platforms: 'platform',
  solutions: 'solut',
  services: 'servic',
  products: 'product',
};

/**
 * Lightweight zero-dependency English morphological stemmer tuned for SEO terminology.
 */
export function stemWord(raw: string): string {
  const w = raw.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (w.length <= 2) return w;
  if (IRREGULAR_SEO_LEMMAS[w]) return IRREGULAR_SEO_LEMMAS[w];

  let s = w;

  // Step 1: Plurals & -ing/-ed
  if (s.endsWith('ies') && s.length > 4) {
    s = `${s.slice(0, -3)}i`;
  } else if (s.endsWith('es') && s.length > 4 && /(?:sh|ch|x|z|s)es$/.test(s)) {
    s = s.slice(0, -2);
  } else if (s.endsWith('s') && !s.endsWith('ss') && s.length > 3) {
    s = s.slice(0, -1);
  }

  if (s.endsWith('ingly') && s.length > 6) {
    s = s.slice(0, -5);
  } else if (s.endsWith('ing') && s.length > 5) {
    s = s.slice(0, -3);
  } else if (s.endsWith('ed') && s.length > 4) {
    s = s.slice(0, -2);
  }

  // Step 2: Common derivational SEO suffixes
  const suffixes = ['ization', 'ational', 'fulness', 'ousness', 'iveness', 'ability', 'ibility', 'ations', 'ation', 'ments', 'ment', 'ness', 'less', 'able', 'ible', 'ally', 'ical', 'ions', 'ion', 'ity', 'ize', 'ise', 'ive', 'ous', 'ly'];
  for (const suf of suffixes) {
    if (s.endsWith(suf) && s.length - suf.length >= 3) {
      s = s.slice(0, -suf.length);
      break;
    }
  }

  if (s.endsWith('e') && s.length > 4) {
    s = s.slice(0, -1);
  }

  return s;
}

/**
 * Produces a canonical stem key for a phrase (preserving word order while normalizing morphology).
 */
export function buildStemmedPhraseKey(phrase: string): string {
  return phrase
    .toLowerCase()
    .replace(/[''ʼ`]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t))
    .map(stemWord)
    .filter((t) => t.length > 1)
    .join(' ');
}

/**
 * Character 3-gram cosine similarity (0-1) for robust fuzzy string matching.
 */
export function computeCharTrigramCosine(strA: string, strB: string): number {
  const buildVec = (input: string) => {
    const clean = `  ${input.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()}  `;
    const map = new Map<string, number>();
    if (clean.length < 3) return map;
    for (let i = 0; i <= clean.length - 3; i++) {
      const tri = clean.slice(i, i + 3);
      map.set(tri, (map.get(tri) || 0) + 1);
    }
    return map;
  };

  return computeMapCosineSimilarity(buildVec(strA), buildVec(strB));
}

/**
 * Curated SEO section concept clusters so synonymous headings match cleanly without an LLM.
 */
const SEO_CONCEPT_CLUSTERS: Record<string, string[]> = {
  PRICING_COST: ['pricing', 'price', 'cost', 'plan', 'plans', 'fee', 'fees', 'budget', 'tier', 'subscription'],
  PROS_CONS: ['pros', 'cons', 'benefit', 'benefits', 'advantage', 'advantages', 'drawback', 'drawbacks', 'limitation', 'verdict'],
  FAQ_QA: ['faq', 'faqs', 'frequently asked', 'question', 'questions', 'answers'],
  COMPARISON_ALT: ['alternative', 'alternatives', 'competitor', 'competitors', 'comparison', 'compare', 'versus', 'vs'],
  HOWTO_STEPS: ['how to', 'step by step', 'steps', 'tutorial', 'setup', 'getting started', 'workflow', 'guide'],
  FEATURES_SPECS: ['feature', 'features', 'capability', 'capabilities', 'specification', 'specs', 'functionality'],
  SECURITY_PRIVACY: ['security', 'privacy', 'compliance', 'gdpr', 'soc2', 'encryption', 'safety'],
  INTEGRATIONS: ['integration', 'integrations', 'plugin', 'plugins', 'api', 'extension', 'extensions', 'webhook'],
  CONCLUSION: ['conclusion', 'summary', 'final thoughts', 'takeaway', 'takeaways', 'wrap up'],
};

const STEMMED_CONCEPT_TRIGGERS: Array<{ cluster: string; triggers: string[] }> = Object.entries(
  SEO_CONCEPT_CLUSTERS
).map(([cluster, words]) => ({
  cluster,
  triggers: words.map((w) => (w.includes(' ') ? w : stemWord(w))),
}));

function extractConceptClusters(text: string): Set<string> {
  const lower = text.toLowerCase();
  const stems = new Set(
    lower
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(Boolean)
      .map(stemWord)
  );

  const matched = new Set<string>();
  for (const { cluster, triggers } of STEMMED_CONCEPT_TRIGGERS) {
    for (const trig of triggers) {
      if (trig.includes(' ') ? lower.includes(trig) : stems.has(trig)) {
        matched.add(cluster);
        break;
      }
    }
  }
  return matched;
}

/**
 * Hybrid heading similarity (0-1):
 * Combines Stemmed Token Jaccard (0.45) + Char Trigram Cosine (0.25) + SEO Concept Cluster Match (0.30).
 */
export function computeHybridHeadingSimilarity(headingA: string, headingB: string): number {
  const tokensA = new Set(
    headingA
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2 && !STOP_WORDS.has(w))
      .map(stemWord)
  );
  const tokensB = new Set(
    headingB
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2 && !STOP_WORDS.has(w))
      .map(stemWord)
  );

  let jaccard = 0;
  if (tokensA.size > 0 && tokensB.size > 0) {
    let intersection = 0;
    tokensA.forEach((t) => {
      if (tokensB.has(t)) intersection++;
    });
    const union = tokensA.size + tokensB.size - intersection;
    jaccard = union > 0 ? intersection / union : 0;
  }

  const trigramSim = computeCharTrigramCosine(headingA, headingB);

  const clustersA = extractConceptClusters(headingA);
  const clustersB = extractConceptClusters(headingB);
  let conceptBoost = 0;
  if (clustersA.size > 0 && clustersB.size > 0) {
    let shared = 0;
    clustersA.forEach((c) => {
      if (clustersB.has(c)) shared++;
    });
    if (shared > 0) {
      conceptBoost = shared / Math.max(clustersA.size, clustersB.size);
    }
  }

  const lexicalScore = jaccard * 0.45 + trigramSim * 0.25 + conceptBoost * 0.3;

  // Structural SEO section archetypes (Pricing, Pros/Cons, FAQ, Alternatives, Conclusion)
  // legitimately represent the same section even with zero word overlap.
  const STRUCTURAL_CLUSTERS = new Set([
    'PRICING_COST',
    'PROS_CONS',
    'FAQ_QA',
    'COMPARISON_ALT',
    'SECURITY_PRIVACY',
    'INTEGRATIONS',
    'CONCLUSION',
  ]);
  let structuralShared = 0;
  clustersA.forEach((c) => {
    if (clustersB.has(c) && STRUCTURAL_CLUSTERS.has(c)) structuralShared++;
  });
  const structuralFloor =
    structuralShared > 0 && clustersA.size === 1 && clustersB.size === 1 ? 0.56 : 0;

  return Math.min(1, Math.max(lexicalScore, structuralFloor));
}
