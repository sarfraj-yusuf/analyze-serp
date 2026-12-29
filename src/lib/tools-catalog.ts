import React from 'react';
import {
  ShieldCheck,
  Gauge,
  GitFork,
  Network,
  Eye,
  Target,
  FileEdit,
  FileCheck,
  Palette,
  Link2,
} from 'lucide-react';

export type ToolCategory = 'all' | 'content' | 'technical' | 'accessibility';

export interface StandaloneToolItem {
  id: string;
  title: string;
  description: string;
  href: string;
  category: 'content' | 'technical' | 'accessibility';
  icon: React.ComponentType<{ className?: string }>;
  iconBg: string;
  iconText: string;
  iconBorder: string;
  hoverBorder: string;
  hoverText: string;
  actionText: string;
}

export const TOOL_CATEGORIES = [
  { id: 'all', label: 'All Tools', count: 10 },
  { id: 'content', label: 'On-Page & Content', count: 4 },
  { id: 'technical', label: 'Technical SEO', count: 4 },
  { id: 'accessibility', label: 'Accessibility & UX', count: 2 },
] as const;

export const STANDALONE_TOOLS: StandaloneToolItem[] = [
  {
    id: 'technical-health',
    title: 'Technical Health',
    description: 'DOM depth, SSL cipher validation, status codes, and robots indexation directives.',
    href: '/technical-health',
    category: 'technical',
    icon: ShieldCheck,
    iconBg: 'bg-blue-500/10',
    iconText: 'text-blue-600 dark:text-blue-400',
    iconBorder: 'border-blue-500/20',
    hoverBorder: 'hover:border-blue-500/40',
    hoverText: 'group-hover:text-blue-600 dark:group-hover:text-blue-400',
    actionText: 'Launch audit',
  },
  {
    id: 'site-speed',
    title: 'Site Speed & TTFB',
    description: 'Server response latency, DNS timing breakdown, and Core Web Vitals readiness.',
    href: '/site-speed-checker',
    category: 'technical',
    icon: Gauge,
    iconBg: 'bg-amber-500/10',
    iconText: 'text-amber-600 dark:text-amber-400',
    iconBorder: 'border-amber-500/20',
    hoverBorder: 'hover:border-amber-500/40',
    hoverText: 'group-hover:text-amber-600 dark:group-hover:text-amber-400',
    actionText: 'Test speed',
  },
  {
    id: 'redirect-tracer',
    title: 'Redirect Chain Tracer',
    description: 'Trace multi-hop HTTP redirect pathways and detect infinite redirection loops.',
    href: '/redirect-checker',
    category: 'technical',
    icon: GitFork,
    iconBg: 'bg-sky-500/10',
    iconText: 'text-sky-600 dark:text-sky-400',
    iconBorder: 'border-sky-500/20',
    hoverBorder: 'hover:border-sky-500/40',
    hoverText: 'group-hover:text-sky-600 dark:group-hover:text-sky-400',
    actionText: 'Trace chain',
  },
  {
    id: 'internal-link-checker',
    title: 'Internal Link Checker',
    description: 'Map on-page destination hubs, inspect internal link density, and audit anchor text distribution.',
    href: '/internal-link-mapper',
    category: 'technical',
    icon: Network,
    iconBg: 'bg-purple-500/10',
    iconText: 'text-purple-600 dark:text-purple-400',
    iconBorder: 'border-purple-500/20',
    hoverBorder: 'hover:border-purple-500/40',
    hoverText: 'group-hover:text-purple-600 dark:group-hover:text-purple-400',
    actionText: 'Check internal links',
  },
  {
    id: 'serp-snippet-preview',
    title: 'SERP Snippet Simulator',
    description: 'Preview Google desktop and mobile title & meta snippet truncation boundaries in real-time.',
    href: '/serp-snippet-preview',
    category: 'content',
    icon: Eye,
    iconBg: 'bg-violet-500/10',
    iconText: 'text-violet-600 dark:text-violet-400',
    iconBorder: 'border-violet-500/20',
    hoverBorder: 'hover:border-violet-500/40',
    hoverText: 'group-hover:text-violet-600 dark:group-hover:text-violet-400',
    actionText: 'Preview SERP',
  },
  {
    id: 'featured-snippet-optimizer',
    title: 'Snippet Optimizer',
    description: 'Format definition bait, comparison tables, and ordered step lists to win Google Position 0.',
    href: '/featured-snippet-optimizer',
    category: 'content',
    icon: Target,
    iconBg: 'bg-cyan-500/10',
    iconText: 'text-cyan-600 dark:text-cyan-400',
    iconBorder: 'border-cyan-500/20',
    hoverBorder: 'hover:border-cyan-500/40',
    hoverText: 'group-hover:text-cyan-600 dark:group-hover:text-cyan-400',
    actionText: 'Optimize snippets',
  },
  {
    id: 'content-scratchpad',
    title: 'Content Scratchpad',
    description: 'Real-time drafting canvas with live keyword density, heading distribution, and word metrics.',
    href: '/content-scratchpad',
    category: 'content',
    icon: FileEdit,
    iconBg: 'bg-emerald-500/10',
    iconText: 'text-emerald-600 dark:text-emerald-400',
    iconBorder: 'border-emerald-500/20',
    hoverBorder: 'hover:border-emerald-500/40',
    hoverText: 'group-hover:text-emerald-600 dark:group-hover:text-emerald-400',
    actionText: 'Draft content',
  },
  {
    id: 'readability-tone',
    title: 'Readability & Tone',
    description: 'Calculate Flesch Reading Ease, grade level complexity, and sentence syllable rhythm.',
    href: '/readability',
    category: 'content',
    icon: FileCheck,
    iconBg: 'bg-teal-500/10',
    iconText: 'text-teal-600 dark:text-teal-400',
    iconBorder: 'border-teal-500/20',
    hoverBorder: 'hover:border-teal-500/40',
    hoverText: 'group-hover:text-teal-600 dark:group-hover:text-teal-400',
    actionText: 'Analyze tone',
  },
  {
    id: 'contrast-checker',
    title: 'Color Contrast Studio',
    description: 'Validate text and UI contrast ratios against official W3C accessibility compliance.',
    href: '/contrast-checker',
    category: 'accessibility',
    icon: Palette,
    iconBg: 'bg-emerald-500/10',
    iconText: 'text-emerald-600 dark:text-emerald-400',
    iconBorder: 'border-emerald-500/20',
    hoverBorder: 'hover:border-emerald-500/40',
    hoverText: 'group-hover:text-emerald-600 dark:group-hover:text-emerald-400',
    actionText: 'Check contrast',
  },
  {
    id: 'affiliate-link-checker',
    title: 'Affiliate Link Validator',
    description: 'Audit rel="sponsored" and rel="nofollow" attributes for FTC & search safety.',
    href: '/affiliate-link-checker',
    category: 'accessibility',
    icon: Link2,
    iconBg: 'bg-indigo-500/10',
    iconText: 'text-indigo-600 dark:text-indigo-400',
    iconBorder: 'border-indigo-500/20',
    hoverBorder: 'hover:border-indigo-500/40',
    hoverText: 'group-hover:text-indigo-600 dark:group-hover:text-indigo-400',
    actionText: 'Audit tags',
  },
];
