export interface DistributionStats {
  count: number;
  min: number;
  max: number;
  median: number;
  q1: number;
  q3: number;
  iqr: number;
  mean: number;
  trimmedMean: number;
}

/**
 * Computes linear-interpolated percentile (p in [0, 1]) on a pre-sorted ascending array.
 */
function percentileSorted(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  const frac = idx - lo;
  return sorted[lo] * (1 - frac) + sorted[hi] * frac;
}

/**
 * Outlier-resistant distribution statistics (Median, Q1, Q3, IQR, Trimmed Mean).
 */
export function computeDistributionStats(values: number[]): DistributionStats {
  const clean = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  const n = clean.length;
  if (n === 0) {
    return {
      count: 0,
      min: 0,
      max: 0,
      median: 0,
      q1: 0,
      q3: 0,
      iqr: 0,
      mean: 0,
      trimmedMean: 0,
    };
  }

  const min = clean[0];
  const max = clean[n - 1];
  const median = percentileSorted(clean, 0.5);
  const q1 = percentileSorted(clean, 0.25);
  const q3 = percentileSorted(clean, 0.75);
  const iqr = Math.max(0, q3 - q1);
  const sum = clean.reduce((acc, v) => acc + v, 0);
  const mean = sum / n;

  // Drop top & bottom extreme when n >= 4 for a robust trimmed mean
  const trimmedSlice = n >= 4 ? clean.slice(1, n - 1) : clean;
  const trimmedMean =
    trimmedSlice.reduce((acc, v) => acc + v, 0) / Math.max(1, trimmedSlice.length);

  return {
    count: n,
    min,
    max,
    median,
    q1,
    q3,
    iqr,
    mean,
    trimmedMean,
  };
}

/**
 * Continuous content depth score (0-100) calibrated against competitor Q1..Q3 range.
 * Avoids cliff penalties when a single outlier competitor inflates the average.
 */
export function computeContinuousDepthScore(
  targetWords: number,
  stats: DistributionStats
): number {
  if (stats.count === 0 || stats.median <= 0) {
    return targetWords >= 600 ? 85 : Math.min(80, Math.round((targetWords / 600) * 80));
  }

  const lowerBound = Math.max(250, Math.min(stats.q1, stats.median * 0.8));
  const upperBound = Math.max(lowerBound + 200, stats.q3 * 1.25);

  if (targetWords >= lowerBound && targetWords <= upperBound) {
    return 100;
  }

  if (targetWords < lowerBound) {
    const gapRatio = (lowerBound - targetWords) / Math.max(1, lowerBound);
    return Math.max(5, Math.round(100 * Math.exp(-2.4 * gapRatio * gapRatio)));
  }

  // Slightly excess length isn't heavily penalized, just gently tapered
  const excessRatio = (targetWords - upperBound) / Math.max(1, upperBound);
  return Math.max(75, Math.round(100 - Math.min(25, excessRatio * 18)));
}

/**
 * Length-normalized BM25 term-frequency saturation.
 * Prevents short pages from inflating phrase density and prevents long guides from hiding key entities.
 */
export function computeBm25Saturation(
  termFreq: number,
  docWordCount: number,
  avgDocWordCount: number,
  k1: number = 1.5,
  b: number = 0.65
): number {
  if (termFreq <= 0) return 0;
  const dl = Math.max(50, docWordCount);
  const avgdl = Math.max(100, avgDocWordCount);
  const lengthNorm = 1 - b + b * (dl / avgdl);
  return (termFreq * (k1 + 1)) / (termFreq + k1 * lengthNorm);
}

/**
 * Inverse log-rank weighting for Google SERP positions (Rank #1 = 1.0, #3 = 0.5, #10 = 0.29).
 */
export function computeSerpRankWeight(rank?: number): number {
  if (!rank || !Number.isFinite(rank) || rank < 1) return 1.0;
  return 1 / Math.log2(rank + 1);
}

/**
 * Generic sparse-vector cosine similarity (0-1).
 */
export function computeMapCosineSimilarity(
  vecA: Map<string, number>,
  vecB: Map<string, number>
): number {
  if (vecA.size === 0 || vecB.size === 0) return 0;

  let dot = 0;
  let magA = 0;
  let magB = 0;

  vecA.forEach((valA, key) => {
    magA += valA * valA;
    const valB = vecB.get(key);
    if (valB !== undefined) {
      dot += valA * valB;
    }
  });

  vecB.forEach((valB) => {
    magB += valB * valB;
  });

  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  if (denom === 0) return 0;
  return dot / denom;
}
