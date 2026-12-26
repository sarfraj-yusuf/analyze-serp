import * as cheerio from 'cheerio';

export type ColorResolutionMethod = 'explicit' | 'inherited' | 'partial';

export interface ColorPairAudit {
  element: string;
  selector: string;
  fgColor: string; // Hex e.g. "#FFFFFF"
  bgColor: string; // Hex e.g. "#059669"
  ratio: number; // e.g. 7.4
  isLargeText?: boolean;
  resolution?: ColorResolutionMethod;
  sourceNote?: string;
  wcagAaNormal: boolean; // >= 4.5:1
  wcagAaLarge: boolean; // >= 3.0:1
  wcagAaaNormal: boolean; // >= 7.0:1
  suggestedFgColor: string;
  suggestedBgColor: string;
  recommendation: string;
}

export interface LighthouseContrastItem {
  selector: string;
  snippet: string;
  explanation: string;
  nodeLabel?: string;
}

export interface LighthouseContrastAudit {
  status: 'pass' | 'fail' | 'unavailable';
  score: number | null;
  failingCount: number;
  items: LighthouseContrastItem[];
  errorMessage?: string;
}

export interface ContrastReportData {
  url: string;
  overallScore: number; // 0 - 100
  totalPairsAudited: number;
  passedAaCount: number;
  passedAaaCount: number;
  failedCount: number;
  pairs: ColorPairAudit[];
  brandPalette: string[]; // Discovered dominant Hex colors
  lighthouseAudit?: LighthouseContrastAudit;
  timestamp: string;
}

export interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number; // 0..1
}

// ── Standard Tailwind Color Token Map (v3 + v4 core palette) ──
export const TAILWIND_COLORS: Record<string, string> = {
  'slate-50': '#F8FAFC', 'slate-100': '#F1F5F9', 'slate-200': '#E2E8F0', 'slate-300': '#CBD5E1',
  'slate-400': '#94A3B8', 'slate-500': '#64748B', 'slate-600': '#475569', 'slate-700': '#334155',
  'slate-800': '#1E293B', 'slate-900': '#0F172A', 'slate-950': '#020617',
  'gray-50': '#F9FAFB', 'gray-100': '#F3F4F6', 'gray-200': '#E5E7EB', 'gray-300': '#D1D5DB',
  'gray-400': '#9CA3AF', 'gray-500': '#6B7280', 'gray-600': '#4B5563', 'gray-700': '#374151',
  'gray-800': '#1F2937', 'gray-900': '#111827', 'gray-950': '#030712',
  'zinc-50': '#FAFAFA', 'zinc-100': '#F4F4F5', 'zinc-200': '#E4E4E7', 'zinc-300': '#D4D4D8',
  'zinc-400': '#A1A1AA', 'zinc-500': '#71717A', 'zinc-600': '#52525B', 'zinc-700': '#3F3F46',
  'zinc-800': '#27272A', 'zinc-900': '#18181B', 'zinc-950': '#09090B',
  'neutral-50': '#FAFAFA', 'neutral-100': '#F5F5F5', 'neutral-200': '#E5E5E5', 'neutral-300': '#D4D4D4',
  'neutral-400': '#A3A3A3', 'neutral-500': '#737373', 'neutral-600': '#525252', 'neutral-700': '#404040',
  'neutral-800': '#262626', 'neutral-900': '#171717', 'neutral-950': '#0A0A0A',
  'stone-50': '#FAFAF9', 'stone-100': '#F5F5F4', 'stone-800': '#292524', 'stone-900': '#1C1917', 'stone-950': '#0C0A09',
  'red-400': '#F87171', 'red-500': '#EF4444', 'red-600': '#DC2626', 'red-700': '#B91C1C', 'red-800': '#991B1B',
  'orange-400': '#FB923C', 'orange-500': '#F97316', 'orange-600': '#EA580C', 'orange-700': '#C2410C',
  'amber-100': '#FEF3C7', 'amber-400': '#FBBF24', 'amber-500': '#F59E0B', 'amber-600': '#D97706', 'amber-700': '#B45309', 'amber-800': '#92400E',
  'yellow-300': '#FDE047', 'yellow-400': '#FACC15', 'yellow-500': '#EAB308', 'yellow-600': '#CA8A04',
  'lime-400': '#A3E635', 'lime-500': '#84CC16', 'lime-600': '#65A30D',
  'green-400': '#4ADE80', 'green-500': '#22C55E', 'green-600': '#16A34A', 'green-700': '#15803D', 'green-800': '#166534',
  'emerald-300': '#6EE7B7', 'emerald-400': '#34D399', 'emerald-500': '#10B981', 'emerald-600': '#059669', 'emerald-700': '#047857', 'emerald-800': '#065F46', 'emerald-950': '#022C22',
  'teal-400': '#2DD4BF', 'teal-500': '#14B8A6', 'teal-600': '#0D9488', 'teal-700': '#0F766E',
  'cyan-400': '#22D3EE', 'cyan-500': '#06B6D4', 'cyan-600': '#0891B2', 'cyan-700': '#0E7490',
  'sky-400': '#38BDF8', 'sky-500': '#0EA5E9', 'sky-600': '#0284C7', 'sky-700': '#0369A1',
  'blue-400': '#60A5FA', 'blue-500': '#3B82F6', 'blue-600': '#2563EB', 'blue-700': '#1D4ED8', 'blue-800': '#1E40AF',
  'indigo-400': '#818CF8', 'indigo-500': '#6366F1', 'indigo-600': '#4F46E5', 'indigo-700': '#4338CA', 'indigo-800': '#3730A3',
  'violet-400': '#A78BFA', 'violet-500': '#8B5CF6', 'violet-600': '#7C3AED', 'violet-700': '#6D28D9',
  'purple-400': '#C084FC', 'purple-500': '#A855F7', 'purple-600': '#9333EA', 'purple-700': '#7E22CE',
  'fuchsia-500': '#D946EF', 'fuchsia-600': '#C026D3',
  'pink-500': '#EC4899', 'pink-600': '#DB2777',
  'rose-400': '#FB7185', 'rose-500': '#F43F5E', 'rose-600': '#E11D48', 'rose-700': '#BE123C',
  'white': '#FFFFFF',
  'black': '#000000',
};

const NAMED_COLORS: Record<string, string> = {
  white: '#FFFFFF',
  black: '#000000',
  red: '#FF0000',
  green: '#008000',
  blue: '#0000FF',
  yellow: '#FFFF00',
  purple: '#800080',
  gray: '#808080',
  grey: '#808080',
  silver: '#C0C0C0',
  maroon: '#800000',
  olive: '#808000',
  lime: '#00FF00',
  aqua: '#00FFFF',
  teal: '#008080',
  navy: '#000080',
  fuchsia: '#FF00FF',
  orange: '#FFA500',
  pink: '#FFC0CB',
  cyan: '#00FFFF',
  indigo: '#4B0082',
  violet: '#EE82EE',
  rebeccapurple: '#663399',
  coral: '#FF7F50',
  crimson: '#DC143C',
  gold: '#FFD700',
  ivory: '#FFFFF0',
  khaki: '#F0E68C',
  lavender: '#E6E6FA',
  linen: '#FAF0E6',
  mintcream: '#F5FFFA',
  plum: '#DDA0DD',
  salmon: '#FA8072',
  seagreen: '#2E8B57',
  sienna: '#A0522D',
  skyblue: '#87CEEB',
  slateblue: '#6A5ACD',
  slategray: '#708090',
  slategrey: '#708090',
  snow: '#FFFAFA',
  steelblue: '#4682B4',
  tan: '#D2B48C',
  thistle: '#D8BFD8',
  tomato: '#FF6347',
  turquoise: '#40E0D0',
  wheat: '#F5DEB3',
  whitesmoke: '#F5F5F5',
  aliceblue: '#F0F8FF',
  antiquewhite: '#FAEBD7',
  beige: '#F5F5DC',
  brown: '#A52A2A',
  chocolate: '#D2691E',
  darkblue: '#00008B',
  darkcyan: '#008B8B',
  darkgray: '#A9A9A9',
  darkgrey: '#A9A9A9',
  darkgreen: '#006400',
  darkred: '#8B0000',
  darkslategray: '#2F4F4F',
  darkslategrey: '#2F4F4F',
  dimgray: '#696969',
  dimgrey: '#696969',
  dodgerblue: '#1E90FF',
  firebrick: '#B22222',
  forestgreen: '#228B22',
  gainsboro: '#DCDCDC',
  ghostwhite: '#F8F8FF',
  goldenrod: '#DAA520',
  honeydew: '#F0FFF0',
  hotpink: '#FF69B4',
  indianred: '#CD5C5C',
  lightblue: '#ADD8E6',
  lightcoral: '#F08080',
  lightcyan: '#E0FFFF',
  lightgray: '#D3D3D3',
  lightgrey: '#D3D3D3',
  lightgreen: '#90EE90',
  lightyellow: '#FFFFE0',
  midnightblue: '#191970',
  moccasin: '#FFE4B5',
  navajowhite: '#FFDEAD',
  oldlace: '#FDF5E6',
  orangered: '#FF4500',
  orchid: '#DA70D6',
  palegreen: '#98FB98',
  paleturquoise: '#AFEEEE',
  royalblue: '#4169E1',
  sandybrown: '#F4A460',
  seashell: '#FFF5EE',
  springgreen: '#00FF7F',
  yellowgreen: '#9ACD32',
};

/**
 * Calculates official W3C relative luminance for an RGB color.
 * Formula: L = 0.2126 * R + 0.7152 * G + 0.0722 * B
 */
export function getRelativeLuminance(r: number, g: number, b: number): number {
  const rs = r / 255;
  const gs = g / 255;
  const bs = b / 255;

  const R = rs <= 0.03928 ? rs / 12.92 : Math.pow((rs + 0.055) / 1.055, 2.4);
  const G = gs <= 0.03928 ? gs / 12.92 : Math.pow((gs + 0.055) / 1.055, 2.4);
  const B = bs <= 0.03928 ? bs / 12.92 : Math.pow((bs + 0.055) / 1.055, 2.4);

  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

/**
 * Computes WCAG 2.1 Contrast Ratio between two RGB colors.
 * Formula: (L1 + 0.05) / (L2 + 0.05)
 */
export function calculateContrastRatio(
  rgb1: [number, number, number],
  rgb2: [number, number, number]
): number {
  const l1 = getRelativeLuminance(rgb1[0], rgb1[1], rgb1[2]);
  const l2 = getRelativeLuminance(rgb2[0], rgb2[1], rgb2[2]);

  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);

  const ratio = (lighter + 0.05) / (darker + 0.05);
  return Number(ratio.toFixed(2));
}

/**
 * Converts Hex string to RGB tuple
 */
export function hexToRgb(hex: string): [number, number, number] {
  let cleanHex = hex.replace('#', '').trim();
  if (cleanHex.length === 3) {
    cleanHex = cleanHex
      .split('')
      .map((c) => c + c)
      .join('');
  }
  if (cleanHex.length === 8) {
    cleanHex = cleanHex.substring(0, 6);
  }
  if (cleanHex.length !== 6) return [255, 255, 255];

  const r = parseInt(cleanHex.substring(0, 2), 16);
  const g = parseInt(cleanHex.substring(2, 4), 16);
  const b = parseInt(cleanHex.substring(4, 6), 16);

  return [isNaN(r) ? 255 : r, isNaN(g) ? 255 : g, isNaN(b) ? 255 : b];
}

/**
 * Converts RGB tuple to Hex string
 */
export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => {
    const clamped = Math.max(0, Math.min(255, Math.round(n)));
    return clamped.toString(16).padStart(2, '0');
  };
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

/**
 * Converts RGB (0-255) to HSL (h: 0-360, s: 0-100, l: 0-100)
 */
export function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;

  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  const l = (max + min) / 2;

  let h = 0;
  let s = 0;

  if (d !== 0) {
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      case bn:
        h = (rn - gn) / d + 4;
        break;
    }
    h *= 60;
  }

  return [Math.round(h), Math.round(s * 100), Math.round(l * 100)];
}

/**
 * Converts HSL color values to RGB tuple
 */
export function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(1, s / 100));
  const light = Math.max(0, Math.min(1, l / 100));
  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = light - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (0 <= hue && hue < 60) { r = c; g = x; b = 0; }
  else if (60 <= hue && hue < 120) { r = x; g = c; b = 0; }
  else if (120 <= hue && hue < 180) { r = 0; g = c; b = x; }
  else if (180 <= hue && hue < 240) { r = 0; g = x; b = c; }
  else if (240 <= hue && hue < 300) { r = x; g = 0; b = c; }
  else { r = c; g = 0; b = x; }
  return [
    Math.round((r + m) * 255),
    Math.round((g + m) * 255),
    Math.round((b + m) * 255),
  ];
}

/**
 * Alpha-composites a semi-transparent foreground RGBA color over an opaque RGB backdrop.
 */
export function blendRgbaOverRgb(fg: RgbaColor, bg: [number, number, number]): [number, number, number] {
  const a = Math.max(0, Math.min(1, fg.a));
  return [
    Math.round(fg.r * a + bg[0] * (1 - a)),
    Math.round(fg.g * a + bg[1] * (1 - a)),
    Math.round(fg.b * a + bg[2] * (1 - a)),
  ];
}

function parseAlphaToken(raw: string | undefined): number {
  if (!raw) return 1;
  const t = raw.trim();
  if (t.endsWith('%')) {
    const pct = parseFloat(t.slice(0, -1));
    return Number.isFinite(pct) ? Math.max(0, Math.min(1, pct / 100)) : 1;
  }
  const val = parseFloat(t);
  return Number.isFinite(val) ? Math.max(0, Math.min(1, val)) : 1;
}

function resolveCssVarValue(
  str: string,
  cssVars?: Record<string, string>,
  depth: number = 0
): string {
  if (!str || !str.includes('var(') || depth > 4) return str;
  const varMatch = str.match(/var\(\s*(--[a-zA-Z0-9_-]+)(?:\s*,\s*([^)]+))?\s*\)/);
  if (!varMatch) return str;

  const varName = varMatch[1];
  const fallback = varMatch[2]?.trim();
  if (cssVars && cssVars[varName]) {
    return resolveCssVarValue(cssVars[varName], cssVars, depth + 1);
  }
  if (fallback) {
    return resolveCssVarValue(fallback, cssVars, depth + 1);
  }
  return str;
}

/**
 * Parses a CSS color string into an RGBA object (preserving alpha), or null if unparseable.
 * Supports Hex (3/4/6/8), rgb/rgba (comma and CSS Color 4 space/slash syntax),
 * hsl/hsla (comma and space/slash syntax), named colors, `transparent`, and `var(--...)`.
 */
export function parseColorToRgba(
  colorStr: string,
  cssVars?: Record<string, string>
): RgbaColor | null {
  if (!colorStr) return null;
  let str = resolveCssVarValue(colorStr.trim(), cssVars).trim().toLowerCase();

  // Strip !important if accidentally included
  str = str.replace(/\s*!important\s*$/i, '').trim();

  if (!str || str === 'inherit' || str === 'initial' || str === 'unset' || str === 'currentcolor' || str === 'none') {
    return null;
  }

  if (str === 'transparent') {
    return { r: 0, g: 0, b: 0, a: 0 };
  }

  // Hex (#RGB, #RGBA, #RRGGBB, #RRGGBBAA)
  if (str.startsWith('#')) {
    const clean = str.slice(1).trim();
    if (/^[0-9a-f]{3}$/i.test(clean)) {
      const r = parseInt(clean[0] + clean[0], 16);
      const g = parseInt(clean[1] + clean[1], 16);
      const b = parseInt(clean[2] + clean[2], 16);
      return { r, g, b, a: 1 };
    }
    if (/^[0-9a-f]{4}$/i.test(clean)) {
      const r = parseInt(clean[0] + clean[0], 16);
      const g = parseInt(clean[1] + clean[1], 16);
      const b = parseInt(clean[2] + clean[2], 16);
      const a = parseInt(clean[3] + clean[3], 16) / 255;
      return { r, g, b, a };
    }
    if (/^[0-9a-f]{6}$/i.test(clean)) {
      const r = parseInt(clean.slice(0, 2), 16);
      const g = parseInt(clean.slice(2, 4), 16);
      const b = parseInt(clean.slice(4, 6), 16);
      return { r, g, b, a: 1 };
    }
    if (/^[0-9a-f]{8}$/i.test(clean)) {
      const r = parseInt(clean.slice(0, 2), 16);
      const g = parseInt(clean.slice(2, 4), 16);
      const b = parseInt(clean.slice(4, 6), 16);
      const a = parseInt(clean.slice(6, 8), 16) / 255;
      return { r, g, b, a };
    }
    return null;
  }

  // RGB / RGBA (supports both comma `rgba(0, 0, 0, 0.5)` and CSS Color 4 `rgb(0 0 0 / 0.5)`)
  const rgbMatch = str.match(/^rgba?\(\s*([^)]+)\s*\)$/);
  if (rgbMatch) {
    const inner = rgbMatch[1].trim();
    const [rgbPart, alphaPart] = inner.split('/').map((s) => s.trim());
    const channels = rgbPart.includes(',')
      ? rgbPart.split(',').map((s) => s.trim())
      : rgbPart.split(/\s+/).filter(Boolean);

    if (channels.length >= 3) {
      const parseChannel = (val: string): number | null => {
        if (val.endsWith('%')) {
          const p = parseFloat(val.slice(0, -1));
          return Number.isFinite(p) ? Math.max(0, Math.min(255, Math.round((p / 100) * 255))) : null;
        }
        const n = parseFloat(val);
        return Number.isFinite(n) ? Math.max(0, Math.min(255, Math.round(n))) : null;
      };

      const r = parseChannel(channels[0]);
      const g = parseChannel(channels[1]);
      const b = parseChannel(channels[2]);
      if (r !== null && g !== null && b !== null) {
        const a = alphaPart !== undefined
          ? parseAlphaToken(alphaPart)
          : channels[3] !== undefined
          ? parseAlphaToken(channels[3])
          : 1;
        return { r, g, b, a };
      }
    }
  }

  // HSL / HSLA (supports both comma and space/slash syntax)
  const hslMatch = str.match(/^hsla?\(\s*([^)]+)\s*\)$/);
  if (hslMatch) {
    const inner = hslMatch[1].trim();
    const [hslPart, alphaPart] = inner.split('/').map((s) => s.trim());
    const parts = hslPart.includes(',')
      ? hslPart.split(',').map((s) => s.trim())
      : hslPart.split(/\s+/).filter(Boolean);

    if (parts.length >= 3) {
      const h = parseFloat(parts[0].replace(/deg$/i, ''));
      const s = parseFloat(parts[1].replace(/%$/, ''));
      const l = parseFloat(parts[2].replace(/%$/, ''));
      if (Number.isFinite(h) && Number.isFinite(s) && Number.isFinite(l)) {
        const [r, g, b] = hslToRgb(h, s, l);
        const a = alphaPart !== undefined
          ? parseAlphaToken(alphaPart)
          : parts[3] !== undefined
          ? parseAlphaToken(parts[3])
          : 1;
        return { r, g, b, a };
      }
    }
  }

  // Named colors
  if (NAMED_COLORS[str]) {
    const [r, g, b] = hexToRgb(NAMED_COLORS[str]);
    return { r, g, b, a: 1 };
  }

  return null;
}

/**
 * Parses CSS color string (Hex, RGB, RGBA, HSL, HSLA, named, var(--)) into Hex string
 */
export function parseColorToHex(
  colorStr: string,
  defaultHex: string = '#FFFFFF',
  cssVars?: Record<string, string>
): string {
  const rgba = parseColorToRgba(colorStr, cssVars);
  if (!rgba || rgba.a === 0) return defaultHex;
  return rgbToHex(rgba.r, rgba.g, rgba.b);
}

/**
 * Extracts a color token from a shorthand `background:` declaration while checking for images/gradients.
 */
function parseBackgroundDeclaration(
  declVal: string,
  cssVars?: Record<string, string>
): { color?: RgbaColor; hasBgImage: boolean } {
  const val = declVal.trim();
  const lower = val.toLowerCase();
  const hasBgImage = /url\(|linear-gradient\(|radial-gradient\(|conic-gradient\(/i.test(lower);

  // Direct parse first (covers `#fff`, `rgb(...)`, `var(--bg)`, `transparent`, named colors)
  const direct = parseColorToRgba(val, cssVars);
  if (direct) {
    return { color: direct, hasBgImage };
  }

  // Extract color token inside shorthand e.g. `#0f172a url(...) no-repeat center` or `rgb(0 0 0 / 0.5) none`
  const tokenMatches = val.match(/(?:#[0-9a-fA-F]{3,8}|(?:rgba?|hsla?)\([^)]+\)|var\([^)]+\)|[a-zA-Z]+)/g) || [];
  for (const token of tokenMatches) {
    if (['url', 'no-repeat', 'repeat', 'center', 'top', 'bottom', 'left', 'right', 'cover', 'contain', 'fixed', 'scroll', 'none'].includes(token.toLowerCase())) {
      continue;
    }
    const parsed = parseColorToRgba(token, cssVars);
    if (parsed) {
      return { color: parsed, hasBgImage };
    }
  }

  return { hasBgImage };
}

/**
 * Resolves Tailwind or utility classes on an element into FG and BG RGBA values.
 * Ignores pseudo-variant prefixes (`hover:`, `dark:`, `md:`, etc.) so base light-state styling is evaluated accurately.
 */
export function resolveTailwindClass(className: string | undefined): {
  fg?: string;
  bg?: string;
  fgRgba?: RgbaColor;
  bgRgba?: RgbaColor;
} {
  if (!className) return {};
  const tokens = className.split(/\s+/).filter(Boolean);
  let fgRgba: RgbaColor | undefined;
  let bgRgba: RgbaColor | undefined;

  for (const token of tokens) {
    // Skip state/responsive/dark-mode prefixes so base rendered state isn't polluted
    if (token.includes(':')) continue;

    // Split optional Tailwind opacity modifier e.g. bg-slate-900/80 or text-white/90
    const slashIdx = token.lastIndexOf('/');
    let baseToken = token;
    let opacityOverride: number | undefined;
    if (slashIdx > 0 && !token.includes('[')) {
      const alphaRaw = token.slice(slashIdx + 1);
      if (/^\d{1,3}$/.test(alphaRaw)) {
        opacityOverride = Math.max(0, Math.min(1, parseInt(alphaRaw, 10) / 100));
        baseToken = token.slice(0, slashIdx);
      }
    }

    // 1. Arbitrary Hex / RGB classes e.g. bg-[#10b981] or text-[#ffffff]
    const arbitraryBg = baseToken.match(/^bg-\[([#a-zA-Z0-9(),./%\s-]+)\]$/);
    if (arbitraryBg && arbitraryBg[1]) {
      const parsed = parseColorToRgba(arbitraryBg[1].replace(/_/g, ' '));
      if (parsed) {
        bgRgba = opacityOverride !== undefined ? { ...parsed, a: parsed.a * opacityOverride } : parsed;
      }
      continue;
    }

    const arbitraryText = baseToken.match(/^text-\[([#a-zA-Z0-9(),./%\s-]+)\]$/);
    if (arbitraryText && arbitraryText[1]) {
      const parsed = parseColorToRgba(arbitraryText[1].replace(/_/g, ' '));
      if (parsed) {
        fgRgba = opacityOverride !== undefined ? { ...parsed, a: parsed.a * opacityOverride } : parsed;
      }
      continue;
    }

    // 2. Standard Tailwind classes e.g. bg-emerald-500, text-slate-800
    const bgMatch = baseToken.match(/^bg-([a-z]+(?:-[0-9]+)?)$/);
    if (bgMatch) {
      if (bgMatch[1] === 'transparent') {
        bgRgba = { r: 0, g: 0, b: 0, a: 0 };
      } else if (TAILWIND_COLORS[bgMatch[1]]) {
        const [r, g, b] = hexToRgb(TAILWIND_COLORS[bgMatch[1]]);
        bgRgba = { r, g, b, a: opacityOverride ?? 1 };
      }
      continue;
    }

    const textMatch = baseToken.match(/^text-([a-z]+(?:-[0-9]+)?)$/);
    if (textMatch && TAILWIND_COLORS[textMatch[1]]) {
      const [r, g, b] = hexToRgb(TAILWIND_COLORS[textMatch[1]]);
      fgRgba = { r, g, b, a: opacityOverride ?? 1 };
    }
  }

  return {
    fg: fgRgba ? rgbToHex(fgRgba.r, fgRgba.g, fgRgba.b) : undefined,
    bg: bgRgba && bgRgba.a > 0 ? rgbToHex(bgRgba.r, bgRgba.g, bgRgba.b) : undefined,
    fgRgba,
    bgRgba,
  };
}

export interface CssSelectorRule {
  selector: string;
  specificity: number; // (id * 10000 + class/attr * 100 + tag)
  order: number;
  fg?: string;
  bg?: string;
  fgRgba?: RgbaColor;
  bgRgba?: RgbaColor;
  hasBgImage?: boolean;
}

export interface ExtractedCSSData {
  cssVars: Record<string, string>;
  selectorRules: CssSelectorRule[];
  allColors: string[];
}

/**
 * Strips non-default @media blocks (`print`, `prefers-color-scheme: dark`) and `@keyframes`
 * while preserving top-level rules inside standard `@media screen` / `@layer` blocks.
 */
function preprocessCssForLightDesktop(cssText: string): string {
  const noComments = cssText.replace(/\/\*[\s\S]*?\*\//g, '');
  let result = '';
  let i = 0;

  while (i < noComments.length) {
    if (noComments[i] === '@') {
      const braceOpen = noComments.indexOf('{', i);
      const semicolon = noComments.indexOf(';', i);

      // Statement at-rule like @import or @charset
      if (semicolon !== -1 && (braceOpen === -1 || semicolon < braceOpen)) {
        i = semicolon + 1;
        continue;
      }

      if (braceOpen === -1) break;

      const header = noComments.slice(i, braceOpen).trim().toLowerCase();
      // Find matching closing brace
      let depth = 1;
      let j = braceOpen + 1;
      while (j < noComments.length && depth > 0) {
        if (noComments[j] === '{') depth++;
        else if (noComments[j] === '}') depth--;
        j++;
      }

      const inner = noComments.slice(braceOpen + 1, j - 1);
      const shouldSkipBlock =
        header.startsWith('@keyframes') ||
        header.startsWith('@-webkit-keyframes') ||
        header.startsWith('@font-face') ||
        header.startsWith('@page') ||
        (header.startsWith('@media') && (header.includes('print') || header.includes('prefers-color-scheme: dark')));

      if (!shouldSkipBlock) {
        // Unwrap @layer / @supports / regular @media blocks so their rules are parsed
        result += '\n' + (header.startsWith('@media') || header.startsWith('@layer') || header.startsWith('@supports')
          ? preprocessCssForLightDesktop(inner)
          : '');
      }

      i = j;
      continue;
    }

    result += noComments[i];
    i++;
  }

  return result;
}

function computeSelectorSpecificity(selector: string): number {
  const clean = selector.replace(/\[[^\]]*\]/g, '.__attr__');
  const ids = (clean.match(/#[a-zA-Z0-9_-]+/g) || []).length;
  const classes = (clean.match(/\.[a-zA-Z0-9_-]+/g) || []).length;
  const tags = (clean.replace(/#[a-zA-Z0-9_-]+|\.[a-zA-Z0-9_-]+/g, ' ').match(/\b[a-zA-Z][a-zA-Z0-9]*\b/g) || []).length;
  return ids * 10000 + classes * 100 + tags;
}

/**
 * Extracts CSS variables and selector rules from full CSS text accurately.
 */
export function extractCssData(cssText: string): ExtractedCSSData {
  const cssVars: Record<string, string> = {};
  const selectorRules: CssSelectorRule[] = [];
  const allColorsSet = new Set<string>();

  if (!cssText) return { cssVars, selectorRules, allColors: [] };

  // 1. Extract CSS custom properties: --name: value; (preserve raw value so var() & rgba() resolve accurately)
  const noComments = cssText.replace(/\/\*[\s\S]*?\*\//g, '');
  const varRegex = /(--[a-zA-Z0-9_-]+)\s*:\s*([^;!}]+)/g;
  let varMatch: RegExpExecArray | null;
  while ((varMatch = varRegex.exec(noComments)) !== null) {
    const name = varMatch[1].trim();
    const rawVal = varMatch[2].trim();
    if (!cssVars[name]) {
      cssVars[name] = rawVal;
    }
    const parsed = parseColorToRgba(rawVal);
    if (parsed && parsed.a > 0) {
      allColorsSet.add(rgbToHex(parsed.r, parsed.g, parsed.b));
    }
  }

  // 2. Preprocess CSS to drop print/dark-mode/@keyframes blocks and unwrap @layer/@media
  const cleanCss = preprocessCssForLightDesktop(noComments);
  const ruleRegex = /([^{}]+)\{([^{}]+)\}/g;
  let ruleMatch: RegExpExecArray | null;
  let orderCounter = 0;

  while ((ruleMatch = ruleRegex.exec(cleanCss)) !== null) {
    const rawSelectorGroup = ruleMatch[1].trim();
    const decls = ruleMatch[2];

    let fgRgba: RgbaColor | undefined;
    let bgRgba: RgbaColor | undefined;
    let hasBgImage = false;

    const colorMatch = decls.match(/(?:^|;)\s*color\s*:\s*([^;!}]+)/i);
    if (colorMatch) {
      const parsed = parseColorToRgba(colorMatch[1].trim(), cssVars);
      if (parsed && parsed.a > 0) {
        fgRgba = parsed;
        allColorsSet.add(rgbToHex(parsed.r, parsed.g, parsed.b));
      }
    }

    const bgColorMatch = decls.match(/(?:^|;)\s*background-color\s*:\s*([^;!}]+)/i);
    const bgShorthandMatch = decls.match(/(?:^|;)\s*background\s*:\s*([^;!}]+)/i);

    if (bgColorMatch) {
      const parsed = parseColorToRgba(bgColorMatch[1].trim(), cssVars);
      if (parsed) {
        bgRgba = parsed;
        if (parsed.a > 0) allColorsSet.add(rgbToHex(parsed.r, parsed.g, parsed.b));
      }
    } else if (bgShorthandMatch) {
      const bgInfo = parseBackgroundDeclaration(bgShorthandMatch[1], cssVars);
      hasBgImage = bgInfo.hasBgImage;
      if (bgInfo.color) {
        bgRgba = bgInfo.color;
        if (bgInfo.color.a > 0) allColorsSet.add(rgbToHex(bgInfo.color.r, bgInfo.color.g, bgInfo.color.b));
      }
    }

    if (!fgRgba && !bgRgba && !hasBgImage) continue;

    // Split comma-separated selectors cleanly and skip interactive pseudo-states
    const selectors = rawSelectorGroup.split(',').map((s) => s.trim()).filter(Boolean);
    for (const sel of selectors) {
      const lowerSel = sel.toLowerCase();
      if (
        lowerSel.includes(':hover') ||
        lowerSel.includes(':focus') ||
        lowerSel.includes(':active') ||
        lowerSel.includes(':visited') ||
        lowerSel.includes('::before') ||
        lowerSel.includes('::after') ||
        lowerSel.includes('::placeholder') ||
        lowerSel.includes('.dark') ||
        lowerSel.includes('[data-theme="dark"]')
      ) {
        continue;
      }

      orderCounter++;
      selectorRules.push({
        selector: lowerSel,
        specificity: computeSelectorSpecificity(lowerSel),
        order: orderCounter,
        fg: fgRgba ? rgbToHex(fgRgba.r, fgRgba.g, fgRgba.b) : undefined,
        bg: bgRgba && bgRgba.a > 0 ? rgbToHex(bgRgba.r, bgRgba.g, bgRgba.b) : undefined,
        fgRgba,
        bgRgba,
        hasBgImage,
      });
    }
  }

  // 3. Gather raw hex colors from CSS for palette discovery
  const hexMatches = noComments.match(/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g) || [];
  for (const h of hexMatches) {
    const clean = parseColorToHex(h, '');
    if (clean) allColorsSet.add(clean);
  }

  return {
    cssVars,
    selectorRules,
    allColors: Array.from(allColorsSet),
  };
}

/**
 * Matches a simple compound selector (e.g. `a.btn.primary#cta`) against a Cheerio element
 * using exact tag, class, id, and attribute matching (never substring `sel.includes(tag)`).
 */
function matchesSimpleSelector(
  $: cheerio.CheerioAPI,
  el: any,
  simpleSelector: string
): boolean {
  const s = simpleSelector.trim().replace(/:not\([^)]*\)/g, '').replace(/:[a-zA-Z0-9_-]+(?:\([^)]*\))?/g, '');
  if (!s || s === '*') return Boolean(el?.tagName);

  const elTag = (el?.tagName || '').toLowerCase();
  const elId = ($(el).attr('id') || '').trim().toLowerCase();
  const elClasses = new Set(
    ($(el).attr('class') || '')
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean)
  );

  // Extract tag name at start if present (not starting with . # [)
  const tagMatch = s.match(/^([a-zA-Z][a-zA-Z0-9-]*)/);
  if (tagMatch && tagMatch[1].toLowerCase() !== elTag) {
    return false;
  }

  // Extract #id selectors
  const idMatches = s.match(/#([a-zA-Z0-9_-]+)/g) || [];
  for (const idTok of idMatches) {
    if (elId !== idTok.slice(1).toLowerCase()) return false;
  }

  // Extract .class selectors
  const classMatches = s.match(/\.([a-zA-Z0-9_-]+)/g) || [];
  for (const clsTok of classMatches) {
    if (!elClasses.has(clsTok.slice(1).toLowerCase())) return false;
  }

  // Extract [attr] or [attr="val"] selectors
  const attrMatches = s.match(/\[([^\]]+)\]/g) || [];
  for (const attrTok of attrMatches) {
    const inner = attrTok.slice(1, -1).trim();
    const eqIdx = inner.indexOf('=');
    if (eqIdx === -1) {
      if ($(el).attr(inner) === undefined) return false;
    } else {
      const attrName = inner.slice(0, eqIdx).replace(/[~|^$*]$/, '').trim();
      const expected = inner.slice(eqIdx + 1).trim().replace(/^['"]|['"]$/g, '').toLowerCase();
      const actual = ($(el).attr(attrName) || '').toLowerCase();
      if (!actual) return false;
      if (inner[eqIdx - 1] === '*') {
        if (!actual.includes(expected)) return false;
      } else if (actual !== expected) {
        return false;
      }
    }
  }

  return true;
}

/**
 * Evaluates a CSS selector (including descendant/child combinators like `.hero > h1`) against an element.
 */
function doesSelectorMatchElement(
  $: cheerio.CheerioAPI,
  el: any,
  selector: string
): boolean {
  if (!el || !el.tagName) return false;

  // Normalize combinators
  const normalized = selector.replace(/\s*>\s*/g, ' > ').replace(/\s+/g, ' ').trim();
  if (!normalized || normalized.includes('+') || normalized.includes('~')) return false;

  const parts = normalized.split(' ').filter(Boolean);
  if (parts.length === 0) return false;

  const subjectPart = parts[parts.length - 1];
  if (!matchesSimpleSelector($, el, subjectPart)) return false;
  if (parts.length === 1) return true;

  // Verify ancestor chain right-to-left
  let currentNode: any = el;
  let idx = parts.length - 2;

  while (idx >= 0) {
    const token = parts[idx];
    if (token === '>') {
      idx--;
      if (idx < 0) return false;
      const parentEl = $(currentNode).parent().get(0);
      if (!parentEl || !matchesSimpleSelector($, parentEl, parts[idx])) return false;
      currentNode = parentEl;
      idx--;
    } else {
      // Descendant combinator: walk up until a matching ancestor is found
      let matchedAncestor: any = null;
      let cursor = $(currentNode).parent().get(0);
      while (cursor && cursor.tagName) {
        if (matchesSimpleSelector($, cursor, token)) {
          matchedAncestor = cursor;
          break;
        }
        cursor = $(cursor).parent().get(0);
      }
      if (!matchedAncestor) return false;
      currentNode = matchedAncestor;
      idx--;
    }
  }

  return true;
}

/**
 * Generates brand-preserving contrast recommendations by adjusting HSL lightness
 * before falling back to high-contrast neutrals.
 */
export function generateSuggestedColors(
  fgHex: string,
  bgHex: string,
  targetRatio: number = 4.5
): { suggestedFg: string; suggestedBg: string; tip: string } {
  const fgRgb = hexToRgb(fgHex);
  const bgRgb = hexToRgb(bgHex);
  const currentRatio = calculateContrastRatio(fgRgb, bgRgb);

  if (currentRatio >= targetRatio) {
    return {
      suggestedFg: fgHex,
      suggestedBg: bgHex,
      tip: 'Meets WCAG contrast threshold cleanly.',
    };
  }

  const bgLuminance = getRelativeLuminance(bgRgb[0], bgRgb[1], bgRgb[2]);
  const [h, s, origL] = rgbToHsl(fgRgb[0], fgRgb[1], fgRgb[2]);
  const moveDarker = bgLuminance > 0.18;

  let bestCandidateHex: string | null = null;

  if (s > 8) {
    // Preserve hue and saturation while stepping lightness toward compliance
    if (moveDarker) {
      for (let l = origL - 2; l >= 4; l -= 2) {
        const candidateRgb = hslToRgb(h, s, l);
        if (calculateContrastRatio(candidateRgb, bgRgb) >= targetRatio) {
          bestCandidateHex = rgbToHex(...candidateRgb);
          break;
        }
      }
    } else {
      for (let l = origL + 2; l <= 98; l += 2) {
        const candidateRgb = hslToRgb(h, s, l);
        if (calculateContrastRatio(candidateRgb, bgRgb) >= targetRatio) {
          bestCandidateHex = rgbToHex(...candidateRgb);
          break;
        }
      }
    }
  }

  if (bestCandidateHex) {
    return {
      suggestedFg: bestCandidateHex,
      suggestedBg: bgHex,
      tip: `Adjust text shade to ${bestCandidateHex} to hit ${targetRatio}:1 while preserving your brand hue.`,
    };
  }

  const whiteRatio = calculateContrastRatio([255, 255, 255], bgRgb);
  const slateRatio = calculateContrastRatio([15, 23, 42], bgRgb);

  if (whiteRatio >= slateRatio) {
    return {
      suggestedFg: '#FFFFFF',
      suggestedBg: bgHex,
      tip: `Switch foreground text to crisp #FFFFFF (${whiteRatio}:1 contrast on ${bgHex}).`,
    };
  }

  return {
    suggestedFg: '#0F172A',
    suggestedBg: bgHex,
    tip: `Darken foreground text to #0F172A (${slateRatio}:1 contrast on ${bgHex}).`,
  };
}

interface SingleNodeStyle {
  fg?: RgbaColor;
  bg?: RgbaColor;
  hasBgImage: boolean;
}

/**
 * Extracts inline styles, Tailwind classes, and matched CSS rules for a single DOM element (without inheritance).
 */
function resolveSingleNodeStyles(
  $: cheerio.CheerioAPI,
  el: any,
  cssData: ExtractedCSSData
): SingleNodeStyle {
  let fg: RgbaColor | undefined;
  let bg: RgbaColor | undefined;
  let hasBgImage = false;

  // 1. Matched CSS rules (lowest-to-highest specificity + source order)
  const matchedRules = cssData.selectorRules
    .filter((rule) => doesSelectorMatchElement($, el, rule.selector))
    .sort((a, b) => (a.specificity !== b.specificity ? a.specificity - b.specificity : a.order - b.order));

  for (const rule of matchedRules) {
    if (rule.fgRgba) fg = rule.fgRgba;
    if (rule.bgRgba) bg = rule.bgRgba;
    if (rule.hasBgImage) hasBgImage = true;
  }

  // 2. Tailwind / utility classes override base stylesheet rules
  const classAttr = $(el).attr('class') || '';
  const tw = resolveTailwindClass(classAttr);
  if (tw.fgRgba) fg = tw.fgRgba;
  if (tw.bgRgba) bg = tw.bgRgba;

  // 3. Inline style attribute has highest precedence
  const styleAttr = $(el).attr('style');
  if (styleAttr) {
    const parts = styleAttr.split(';');
    for (const part of parts) {
      const colonIdx = part.indexOf(':');
      if (colonIdx === -1) continue;
      const key = part.slice(0, colonIdx).trim().toLowerCase();
      const val = part.slice(colonIdx + 1).trim();
      if (!val) continue;

      if (key === 'color') {
        const parsed = parseColorToRgba(val, cssData.cssVars);
        if (parsed && parsed.a > 0) fg = parsed;
      } else if (key === 'background-color') {
        const parsed = parseColorToRgba(val, cssData.cssVars);
        if (parsed) bg = parsed;
      } else if (key === 'background') {
        const bgInfo = parseBackgroundDeclaration(val, cssVarsSafe(cssData));
        if (bgInfo.hasBgImage) hasBgImage = true;
        if (bgInfo.color) bg = bgInfo.color;
      } else if (key === 'background-image' && /url\(|gradient\(/i.test(val)) {
        hasBgImage = true;
      }
    }
  }

  return { fg, bg, hasBgImage };
}

function cssVarsSafe(cssData: ExtractedCSSData): Record<string, string> {
  return cssData.cssVars || {};
}

interface ResolvedElementContrast {
  fg: string;
  bg: string;
  resolution: ColorResolutionMethod;
  sourceNote: string;
}

/**
 * Resolves effective foreground and background colors by walking the full DOM ancestor chain
 * (`html` -> `body` -> ... -> target element) and alpha-compositing layered backgrounds.
 */
function resolveElementColors(
  $: cheerio.CheerioAPI,
  el: any,
  cssData: ExtractedCSSData,
  fallbackBg: string,
  fallbackFg: string
): ResolvedElementContrast {
  // Build ancestor chain from root (html/body) down to target element
  const chain: any[] = [];
  let cursor: any = el;
  while (cursor && cursor.tagName) {
    chain.unshift(cursor);
    cursor = $(cursor).parent().get(0);
  }

  let currentBgRgb: [number, number, number] = hexToRgb(fallbackBg);
  let hasExplicitElementBg = false;
  let hasAnyAncestorBg = false;
  let hasBgImageOnChain = false;

  let effectiveFgRgba: RgbaColor | undefined;
  let hasExplicitElementFg = false;
  let hasInheritedFg = false;

  chain.forEach((node, idx) => {
    const isTarget = idx === chain.length - 1;
    const nodeStyle = resolveSingleNodeStyles($, node, cssData);

    if (nodeStyle.hasBgImage) {
      hasBgImageOnChain = true;
    }

    if (nodeStyle.bg && nodeStyle.bg.a > 0) {
      currentBgRgb =
        nodeStyle.bg.a >= 0.99
          ? [nodeStyle.bg.r, nodeStyle.bg.g, nodeStyle.bg.b]
          : blendRgbaOverRgb(nodeStyle.bg, currentBgRgb);

      if (isTarget) hasExplicitElementBg = true;
      else hasAnyAncestorBg = true;
    }

    if (nodeStyle.fg && nodeStyle.fg.a > 0) {
      effectiveFgRgba = nodeStyle.fg;
      if (isTarget) hasExplicitElementFg = true;
      else hasInheritedFg = true;
    }
  });

  const finalFgRgb: [number, number, number] = effectiveFgRgba
    ? effectiveFgRgba.a >= 0.99
      ? [effectiveFgRgba.r, effectiveFgRgba.g, effectiveFgRgba.b]
      : blendRgbaOverRgb(effectiveFgRgba, currentBgRgb)
    : hexToRgb(fallbackFg);

  let resolution: ColorResolutionMethod = 'inherited';
  let sourceNote = 'Inherited from page defaults';

  if (hasBgImageOnChain) {
    resolution = 'partial';
    sourceNote = 'Background uses image/gradient; contrast against background pixels may vary';
  } else if (hasExplicitElementFg && hasExplicitElementBg) {
    resolution = 'explicit';
    sourceNote = 'Explicit foreground and background matched from CSS/classes';
  } else if (hasExplicitElementFg || hasExplicitElementBg || hasInheritedFg || hasAnyAncestorBg) {
    resolution = 'inherited';
    sourceNote = hasExplicitElementFg
      ? 'Text color matched; background inherited from ancestor/page'
      : 'Resolved via ancestor CSS cascade';
  } else {
    resolution = 'partial';
    sourceNote = 'No explicit CSS rule matched; using browser default colors';
  }

  return {
    fg: rgbToHex(...finalFgRgb),
    bg: rgbToHex(...currentBgRgb),
    resolution,
    sourceNote,
  };
}

function isElementVisuallyHidden($: cheerio.CheerioAPI, el: any): boolean {
  const node = $(el);
  if (node.attr('hidden') !== undefined || node.attr('aria-hidden') === 'true') return true;
  const cls = (node.attr('class') || '').toLowerCase();
  if (/\bsr-only\b|\bvisually-hidden\b|\bhidden\b/.test(cls)) return true;
  const style = (node.attr('style') || '').toLowerCase();
  if (/display\s*:\s*none|visibility\s*:\s*hidden/.test(style)) return true;
  return false;
}

/**
 * Analyzes HTML DOM content and stylesheets for authentic WCAG 2.1 color contrast pairs.
 * Never fabricates or auto-corrects failing foreground/background colors before reporting.
 */
export function analyzePageContrast(
  html: string,
  targetUrl: string,
  externalCss: string = ''
): ContrastReportData {
  const $ = cheerio.load(html);

  // 1. Combine inline styles and external stylesheets
  let inlineCss = '';
  $('style').each((_, el) => {
    inlineCss += '\n' + $(el).text();
  });
  const combinedCss = (externalCss + '\n' + inlineCss).slice(0, 900000);
  const cssData = extractCssData(combinedCss);

  // 2. Discover brand palette from meta tags, SVG fills, and CSS
  const brandColorCandidates: string[] = [];

  const themeColor = $('meta[name="theme-color"]').attr('content');
  if (themeColor) {
    const parsed = parseColorToHex(themeColor, '');
    if (parsed) brandColorCandidates.push(parsed);
  }

  const msTileColor = $('meta[name="msapplication-TileColor"]').attr('content');
  if (msTileColor) {
    const parsed = parseColorToHex(msTileColor, '');
    if (parsed) brandColorCandidates.push(parsed);
  }

  $('svg [fill]').slice(0, 5).each((_, el) => {
    const fill = $(el).attr('fill');
    if (fill && fill !== 'none' && fill !== 'currentColor') {
      const parsed = parseColorToHex(fill, '');
      if (parsed) brandColorCandidates.push(parsed);
    }
  });

  brandColorCandidates.push(...cssData.allColors);

  const colorFrequency: Record<string, number> = {};
  for (const c of brandColorCandidates) {
    const hex = c.toUpperCase();
    colorFrequency[hex] = (colorFrequency[hex] || 0) + 1;
  }

  const sortedColors = Object.entries(colorFrequency)
    .filter(([hex]) => {
      return hex !== '#FFFFFF' && hex !== '#000000' && hex !== '#020617' && hex !== '#F8FAFC';
    })
    .sort((a, b) => b[1] - a[1])
    .map(([hex]) => hex);

  const brandPalette = sortedColors.slice(0, 6);

  // 3. Detect root/body base colors (default browser canvas is #FFFFFF / #000000)
  const bodyEl = $('body').get(0);
  const htmlEl = $('html').get(0);
  const htmlStyle = htmlEl ? resolveSingleNodeStyles($, htmlEl, cssData) : { hasBgImage: false };
  const bodyStyle = bodyEl ? resolveSingleNodeStyles($, bodyEl, cssData) : { hasBgImage: false };

  let rootBgRgb: [number, number, number] = [255, 255, 255];
  if (htmlStyle.bg && htmlStyle.bg.a > 0) {
    rootBgRgb = blendRgbaOverRgb(htmlStyle.bg, rootBgRgb);
  }
  if (bodyStyle.bg && bodyStyle.bg.a > 0) {
    rootBgRgb = blendRgbaOverRgb(bodyStyle.bg, rootBgRgb);
  }

  const defaultBodyBg = rgbToHex(...rootBgRgb);
  const defaultBodyFg = bodyStyle.fg && bodyStyle.fg.a > 0
    ? rgbToHex(...blendRgbaOverRgb(bodyStyle.fg, rootBgRgb))
    : htmlStyle.fg && htmlStyle.fg.a > 0
    ? rgbToHex(...blendRgbaOverRgb(htmlStyle.fg, rootBgRgb))
    : '#000000';

  const pairs: ColorPairAudit[] = [];

  const pushPair = (
    elementLabel: string,
    selectorLabel: string,
    resolved: ResolvedElementContrast,
    isLargeText: boolean
  ) => {
    const ratio = calculateContrastRatio(hexToRgb(resolved.fg), hexToRgb(resolved.bg));
    const requiredAa = isLargeText ? 3.0 : 4.5;
    const suggestions = generateSuggestedColors(resolved.fg, resolved.bg, requiredAa);

    pairs.push({
      element: elementLabel,
      selector: selectorLabel,
      fgColor: resolved.fg,
      bgColor: resolved.bg,
      ratio,
      isLargeText,
      resolution: resolved.resolution,
      sourceNote: resolved.sourceNote,
      wcagAaNormal: ratio >= 4.5,
      wcagAaLarge: ratio >= 3.0,
      wcagAaaNormal: ratio >= 7.0,
      suggestedFgColor: suggestions.suggestedFg,
      suggestedBgColor: suggestions.suggestedBg,
      recommendation: suggestions.tip,
    });
  };

  // 4. Button / CTA Audit (up to 3 visible buttons; normal text requires 4.5:1)
  const buttonSelectors = 'button, a.btn, a[class*="button"], a[class*="btn"], input[type="submit"], [role="button"]';
  const auditedButtons = new Set<string>();

  $(buttonSelectors).each((idx, el) => {
    if (pairs.length >= 3) return;
    if (isElementVisuallyHidden($, el)) return;
    const text = ($(el).text() || $(el).attr('value') || '').replace(/\s+/g, ' ').trim();
    if (!text || text.length > 40 || auditedButtons.has(text.toLowerCase())) return;
    auditedButtons.add(text.toLowerCase());

    const resolved = resolveElementColors($, el, cssData, defaultBodyBg, defaultBodyFg);
    pushPair(
      `Action Button ("${text.slice(0, 24)}")`,
      el.tagName ? el.tagName.toLowerCase() : 'button',
      resolved,
      false
    );
  });

  // 5. Heading Audit (H1 / H2 — large text requires 3.0:1 AA)
  let headingAudited = 0;
  $('h1, h2').each((idx, el) => {
    if (headingAudited >= 2) return;
    if (isElementVisuallyHidden($, el)) return;
    const text = $(el).text().replace(/\s+/g, ' ').trim() || `Heading #${idx + 1}`;
    if (!text || text.length > 80) return;
    headingAudited++;

    const resolved = resolveElementColors($, el, cssData, defaultBodyBg, defaultBodyFg);
    pushPair(
      `Heading (${el.tagName.toUpperCase()} "${text.slice(0, 24)}")`,
      el.tagName.toLowerCase(),
      resolved,
      true
    );
  });

  // 6. Body Paragraph Text Audit (normal text requires 4.5:1 AA)
  let paraAudited = 0;
  $('p').each((_, el) => {
    if (paraAudited >= 2) return;
    if (isElementVisuallyHidden($, el)) return;
    const text = $(el).text().replace(/\s+/g, ' ').trim();
    if (!text || text.length < 15) return;
    paraAudited++;

    const resolved = resolveElementColors($, el, cssData, defaultBodyBg, defaultBodyFg);
    pushPair(
      `Body Copy ("${text.slice(0, 24)}...")`,
      'p',
      resolved,
      false
    );
  });

  // 7. Anchor Hyperlink Audit (normal text requires 4.5:1 AA)
  let linkAudited = 0;
  $('a[href]:not([class*="btn"]):not([class*="button"])').each((_, el) => {
    if (linkAudited >= 2) return;
    if (isElementVisuallyHidden($, el)) return;
    const text = $(el).text().replace(/\s+/g, ' ').trim();
    if (!text || text.length > 40) return;
    linkAudited++;

    // Browser default unstyled link color is #0000EE if no CSS rule sets color
    const resolved = resolveElementColors($, el, cssData, defaultBodyBg, '#0000EE');
    pushPair(
      `Link ("${text.slice(0, 22)}")`,
      'a',
      resolved,
      false
    );
  });

  // Calculate strict WCAG 2.1 AA pass count (Large text >= 3.0:1, Normal text >= 4.5:1)
  const isPairPassingAa = (p: ColorPairAudit) => (p.isLargeText ? p.wcagAaLarge : p.wcagAaNormal);
  const passedAaCount = pairs.filter(isPairPassingAa).length;
  const passedAaaCount = pairs.filter((p) => p.wcagAaaNormal).length;
  const failedCount = pairs.length - passedAaCount;
  const overallScore = pairs.length > 0 ? Math.round((passedAaCount / pairs.length) * 100) : 0;

  return {
    url: targetUrl,
    overallScore,
    totalPairsAudited: pairs.length,
    passedAaCount,
    passedAaaCount,
    failedCount,
    pairs,
    brandPalette,
    timestamp: new Date().toISOString(),
  };
}
