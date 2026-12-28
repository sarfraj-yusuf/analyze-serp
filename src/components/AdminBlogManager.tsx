'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Plus,
  Search,
  Edit3,
  Trash2,
  Eye,
  ExternalLink,
  Save,
  Send,
  FileText,
  Image as ImageIcon,
  Bold,
  Italic,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Quote,
  Code,
  Link as LinkIcon,
  Table,
  Sparkles,
  Wrench,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  Loader2,
  Lock,
  Unlock,
  Globe,
  Star,
  Maximize2,
  Minimize2,
  PanelRightClose,
  PanelRightOpen,
  CalendarClock,
  Wand2,
  RotateCcw,
} from 'lucide-react';
import type { DbBlogMedia, DbBlogPost } from '@/lib/db';
import {
  evaluateBlogSeoChecklist,
  normalizeBlogTags,
  slugifyBlogTitle,
} from '@/lib/blog-utils';
import { AdminMediaModal } from '@/components/AdminMediaModal';

interface AdminBlogManagerProps {
  adminKey: string;
}

const DEFAULT_CATEGORIES = [
  'Technical SEO',
  'On-Page SEO',
  'Competitor Analysis',
  'Content Strategy',
  'Core Web Vitals',
  'Tool Guides',
];

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const tokenRegex =
    /(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`|~~[^~]+~~|\[[^\]]+\]\([^)]+\))/g;
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={`b-${keyIdx++}`} className="font-bold text-slate-800 dark:text-slate-100">
          {renderInlineMarkdown(token.slice(2, -2))}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={`i-${keyIdx++}`} className="italic">
          {renderInlineMarkdown(token.slice(1, -1))}
        </em>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={`c-${keyIdx++}`}
          className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-white/10 text-emerald-700 dark:text-emerald-300 font-mono text-[11px]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      parts.push(
        <del key={`s-${keyIdx++}`} className="line-through text-slate-400">
          {renderInlineMarkdown(token.slice(2, -2))}
        </del>
      );
    } else if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch) {
        const href = linkMatch[2].trim();
        const isSafeHref = /^(https?:\/\/|\/|#)/i.test(href);
        parts.push(
          <a
            key={`a-${keyIdx++}`}
            href={isSafeHref ? href : '#'}
            target={href.startsWith('http') ? '_blank' : undefined}
            rel={href.startsWith('http') ? 'noreferrer' : undefined}
            className="text-emerald-600 dark:text-emerald-400 underline font-medium"
          >
            {linkMatch[1]}
          </a>
        );
      } else {
        parts.push(token);
      }
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts;
}

function renderSimpleMarkdownPreview(mdx: string): React.ReactNode[] {
  const lines = mdx.split('\n');
  const nodes: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      nodes.push(
        <pre
          key={`code-${i}`}
          className="my-3 p-3 rounded-xl bg-slate-900 text-slate-100 text-xs font-mono overflow-x-auto"
        >
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      i++;
      continue;
    }

    // <BlogCallout ...>...</BlogCallout>
    if (trimmed.startsWith('<BlogCallout')) {
      const titleMatch = trimmed.match(/title="([^"]*)"/);
      const bodyLines: string[] = [];
      if (!trimmed.includes('</BlogCallout>')) {
        i++;
        while (i < lines.length && !lines[i].includes('</BlogCallout>')) {
          bodyLines.push(lines[i]);
          i++;
        }
      }
      nodes.push(
        <div
          key={`callout-${i}`}
          className="my-3 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 space-y-1"
        >
          <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
            {titleMatch?.[1] || 'SEO Callout'}
          </div>
          <div className="text-xs text-slate-700 dark:text-slate-300">
            {renderInlineMarkdown(bodyLines.join(' ').trim())}
          </div>
        </div>
      );
      i++;
      continue;
    }

    // <ToolCTAWidget ... />
    if (trimmed.startsWith('<ToolCTAWidget')) {
      const toolName = trimmed.match(/toolName="([^"]*)"/)?.[1] || 'SEO Tool';
      const desc = trimmed.match(/description="([^"]*)"/)?.[1] || 'Try this interactive SEO diagnostic tool.';
      nodes.push(
        <div
          key={`cta-${i}`}
          className="my-3 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-between gap-3"
        >
          <div>
            <div className="text-xs font-bold text-slate-800 dark:text-slate-100">{toolName}</div>
            <div className="text-[11px] text-slate-600 dark:text-slate-300">{desc}</div>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-amber-500 text-white text-[11px] font-bold shrink-0">
            Open Tool
          </span>
        </div>
      );
      i++;
      continue;
    }

    // Markdown pipe table
    if (trimmed.startsWith('|') && i + 1 < lines.length && /^\|\s*[-:| ]+\|/.test(lines[i + 1].trim())) {
      const headerCells = trimmed
        .split('|')
        .slice(1, -1)
        .map((c) => c.trim());
      i += 2; // skip header + separator
      const bodyRows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        bodyRows.push(
          lines[i]
            .trim()
            .split('|')
            .slice(1, -1)
            .map((c) => c.trim())
        );
        i++;
      }
      nodes.push(
        <div key={`tbl-${i}`} className="my-3 overflow-x-auto rounded-xl border border-slate-200 dark:border-white/10">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-100 dark:bg-white/5 text-slate-800 dark:text-slate-100 font-bold">
              <tr>
                {headerCells.map((cell, ci) => (
                  <th key={ci} className="px-3 py-2 border-b border-slate-200 dark:border-white/10">
                    {renderInlineMarkdown(cell)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-white/5">
              {bodyRows.map((row, ri) => (
                <tr key={ri}>
                  {row.map((cell, ci) => (
                    <td key={ci} className="px-3 py-2 text-slate-700 dark:text-slate-300">
                      {renderInlineMarkdown(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Bullet list group
    if (/^[-*]\s+/.test(trimmed)) {
      const listItems: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        listItems.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i++;
      }
      nodes.push(
        <ul key={`ul-${i}`} className="my-2 list-disc pl-5 space-y-1 text-xs text-slate-700 dark:text-slate-300">
          {listItems.map((item, li) => (
            <li key={li}>{renderInlineMarkdown(item)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list group
    if (/^\d+\.\s+/.test(trimmed)) {
      const listItems: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        listItems.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      nodes.push(
        <ol key={`ol-${i}`} className="my-2 list-decimal pl-5 space-y-1 text-xs text-slate-700 dark:text-slate-300">
          {listItems.map((item, li) => (
            <li key={li}>{renderInlineMarkdown(item)}</li>
          ))}
        </ol>
      );
      continue;
    }

    if (trimmed === '---' || trimmed === '***') {
      nodes.push(<hr key={`hr-${i}`} className="my-4 border-slate-200 dark:border-white/10" />);
    } else if (trimmed.startsWith('#### ')) {
      nodes.push(
        <h4 key={i} className="text-sm font-bold text-slate-800 dark:text-slate-100 mt-3 mb-1">
          {renderInlineMarkdown(trimmed.slice(5))}
        </h4>
      );
    } else if (trimmed.startsWith('### ')) {
      nodes.push(
        <h3 key={i} className="text-base font-bold text-slate-800 dark:text-slate-100 mt-4 mb-1.5">
          {renderInlineMarkdown(trimmed.slice(4))}
        </h3>
      );
    } else if (trimmed.startsWith('## ')) {
      nodes.push(
        <h2 key={i} className="text-lg font-bold text-slate-800 dark:text-slate-100 mt-5 mb-2">
          {renderInlineMarkdown(trimmed.slice(3))}
        </h2>
      );
    } else if (trimmed.startsWith('> ')) {
      nodes.push(
        <blockquote
          key={i}
          className="my-3 pl-3 border-l-2 border-emerald-500 text-xs text-slate-600 dark:text-slate-300 italic"
        >
          {renderInlineMarkdown(trimmed.slice(2))}
        </blockquote>
      );
    } else if (/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]+)")?\)/.test(trimmed)) {
      const m = trimmed.match(/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]+)")?\)/);
      if (m) {
        nodes.push(
          <figure key={i} className="my-4 space-y-1.5">
            <img
              src={m[2]}
              alt={m[1]}
              className="rounded-xl border border-slate-200 dark:border-white/10 max-h-64 object-cover"
            />
            {(m[3] || m[1]) && (
              <figcaption className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                {m[3] || m[1]}
              </figcaption>
            )}
          </figure>
        );
      }
    } else if (trimmed === '') {
      nodes.push(<div key={i} className="h-2" />);
    } else {
      nodes.push(
        <p key={i} className="text-xs sm:text-[13px] text-slate-700 dark:text-slate-300 leading-relaxed">
          {renderInlineMarkdown(line)}
        </p>
      );
    }

    i++;
  }

  return nodes;
}

interface MdxBlogItem {
  slug: string;
  title: string;
  description: string;
  content_mdx: string;
  category: string;
  tags: string[];
  image: string;
  image_alt: string;
  author: string;
  author_role: string;
  date: string;
}

interface AutosaveDraft {
  editingId: number | null;
  title: string;
  slug: string;
  seoTitle: string;
  description: string;
  contentMdx: string;
  category: string;
  tagsInput: string;
  image: string;
  imageAlt: string;
  author: string;
  authorRole: string;
  status: 'draft' | 'published' | 'scheduled';
  scheduledAt: string;
  featured: boolean;
  savedAt: string;
}

const AUTOSAVE_STORAGE_KEY = 'analyzeserp_blog_studio_autosave';

function toLocalDateTimeInput(isoOrNull?: string | null): string {
  if (!isoOrNull) return '';
  const d = new Date(isoOrNull);
  if (isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function AdminBlogManager({ adminKey }: AdminBlogManagerProps) {
  const [posts, setPosts] = useState<DbBlogPost[]>([]);
  const [mdxPosts, setMdxPosts] = useState<MdxBlogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Dashboard filters
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'scheduled' | 'draft' | 'mdx'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Studio view
  const [view, setView] = useState<'list' | 'editor'>('list');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editorMode, setEditorMode] = useState<'write' | 'split' | 'preview'>('split');
  const [saving, setSaving] = useState(false);
  const [slugLocked, setSlugLocked] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showSeoSidebar, setShowSeoSidebar] = useState(true);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [savedBackup, setSavedBackup] = useState<AutosaveDraft | null>(null);

  // AI Co-Pilot
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiH2Suggestions, setAiH2Suggestions] = useState<string[]>([]);

  // Form fields
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [seoTitle, setSeoTitle] = useState('');
  const [description, setDescription] = useState('');
  const [contentMdx, setContentMdx] = useState('');
  const [category, setCategory] = useState('Technical SEO');
  const [tagsInput, setTagsInput] = useState('SEO, On-Page SEO');
  const [image, setImage] = useState('/og-image.jpg');
  const [imageAlt, setImageAlt] = useState('');
  const [author, setAuthor] = useState('Sarfraj Yusuf');
  const [authorRole, setAuthorRole] = useState('Founder & Senior SEO Strategist');
  const [status, setStatus] = useState<'draft' | 'published' | 'scheduled'>('draft');
  const [scheduledAt, setScheduledAt] = useState('');
  const [featured, setFeatured] = useState(false);

  // Media modal
  const [mediaModalOpen, setMediaModalOpen] = useState(false);
  const [mediaModalMode, setMediaModalMode] = useState<'cover' | 'inline' | 'manage'>('manage');

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const skipNextAutosaveRef = useRef(false);

  const loadPosts = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/blogs', {
        headers: { 'x-admin-key': adminKey },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load blog posts.');
      setPosts(data.posts || []);
      setMdxPosts(data.mdxPosts || []);
    } catch (err: any) {
      setError(err.message || 'Could not load blog posts.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (adminKey) {
      loadPosts();
    }
  }, [adminKey]);

  // Load any unsaved localStorage backup on mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(AUTOSAVE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AutosaveDraft;
        if (parsed && (parsed.title?.trim() || parsed.contentMdx?.trim())) {
          setSavedBackup(parsed);
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  // Auto-save active editor draft to localStorage (only after real user edits)
  useEffect(() => {
    if (view !== 'editor') return;
    if (skipNextAutosaveRef.current) {
      skipNextAutosaveRef.current = false;
      return;
    }
    if (!title.trim() && !contentMdx.trim()) return;

    const timer = setTimeout(() => {
      try {
        const draft: AutosaveDraft = {
          editingId,
          title,
          slug,
          seoTitle,
          description,
          contentMdx,
          category,
          tagsInput,
          image,
          imageAlt,
          author,
          authorRole,
          status,
          scheduledAt,
          featured,
          savedAt: new Date().toISOString(),
        };
        localStorage.setItem(AUTOSAVE_STORAGE_KEY, JSON.stringify(draft));
        setHasUnsavedChanges(true);
      } catch {
        // ignore quota errors
      }
    }, 600);

    return () => clearTimeout(timer);
  }, [
    view,
    editingId,
    title,
    slug,
    seoTitle,
    description,
    contentMdx,
    category,
    tagsInput,
    image,
    imageAlt,
    author,
    authorRole,
    status,
    scheduledAt,
    featured,
  ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (view !== 'editor') return;
      if (e.key === 'Escape' && isFullscreen) {
        setIsFullscreen(false);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (!saving) {
          handleSave(status);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [view, isFullscreen, saving, status, title, slug, seoTitle, description, contentMdx, category, tagsInput, image, imageAlt, author, authorRole, featured]);

  const startNewPost = () => {
    skipNextAutosaveRef.current = true;
    setEditingId(null);
    setTitle('');
    setSlug('');
    setSlugLocked(false);
    setSeoTitle('');
    setDescription('');
    setContentMdx(
      '## Introduction\n\nWrite your actionable SEO guide here...\n\n## Step-by-Step Framework\n\n1. First step\n2. Second step\n'
    );
    setCategory('Technical SEO');
    setTagsInput('SEO, Technical SEO');
    setImage('/og-image.jpg');
    setImageAlt('');
    setAuthor('Sarfraj Yusuf');
    setAuthorRole('Founder & Senior SEO Strategist');
    setStatus('draft');
    setScheduledAt('');
    setFeatured(false);
    setAiH2Suggestions([]);
    setHasUnsavedChanges(false);
    setError(null);
    setNotice(null);
    setView('editor');
  };

  const startEditPost = (post: DbBlogPost) => {
    skipNextAutosaveRef.current = true;
    setEditingId(post.id);
    setTitle(post.title);
    setSlug(post.slug);
    setSlugLocked(true);
    setSeoTitle(post.seo_title || '');
    setDescription(post.description || '');
    setContentMdx(post.content_mdx || '');
    setCategory(post.category || 'Technical SEO');
    setTagsInput((post.tags || ['SEO']).join(', '));
    setImage(post.image || '/og-image.jpg');
    setImageAlt(post.image_alt || '');
    setAuthor(post.author || 'Sarfraj Yusuf');
    setAuthorRole(post.author_role || 'Founder & Senior SEO Strategist');
    setStatus(post.status);
    setScheduledAt(toLocalDateTimeInput(post.scheduled_at));
    setFeatured(Boolean(post.featured));
    setAiH2Suggestions([]);
    setHasUnsavedChanges(false);
    setError(null);
    setNotice(null);
    setView('editor');
  };

  const importMdxToStudio = (mdx: MdxBlogItem) => {
    setEditingId(null);
    setTitle(mdx.title);
    setSlug(mdx.slug);
    setSlugLocked(true);
    setSeoTitle('');
    setDescription(mdx.description || '');
    setContentMdx(mdx.content_mdx || '');
    setCategory(mdx.category || 'Technical SEO');
    setTagsInput((mdx.tags || ['SEO']).join(', '));
    setImage(mdx.image || '/og-image.jpg');
    setImageAlt(mdx.image_alt || '');
    setAuthor(mdx.author || 'Sarfraj Yusuf');
    setAuthorRole(mdx.author_role || 'Founder & Senior SEO Strategist');
    setStatus('draft');
    setScheduledAt('');
    setFeatured(false);
    setAiH2Suggestions([]);
    setHasUnsavedChanges(true);
    setError(null);
    setNotice(`Imported "${mdx.slug}.mdx" into Studio. Save Draft or Publish to store in database.`);
    setView('editor');
  };

  const restoreAutosaveDraft = () => {
    if (!savedBackup) return;
    setEditingId(savedBackup.editingId);
    setTitle(savedBackup.title);
    setSlug(savedBackup.slug);
    setSlugLocked(Boolean(savedBackup.slug));
    setSeoTitle(savedBackup.seoTitle);
    setDescription(savedBackup.description);
    setContentMdx(savedBackup.contentMdx);
    setCategory(savedBackup.category || 'Technical SEO');
    setTagsInput(savedBackup.tagsInput || 'SEO');
    setImage(savedBackup.image || '/og-image.jpg');
    setImageAlt(savedBackup.imageAlt || '');
    setAuthor(savedBackup.author || 'Sarfraj Yusuf');
    setAuthorRole(savedBackup.authorRole || 'Founder & Senior SEO Strategist');
    setStatus(savedBackup.status || 'draft');
    setScheduledAt(savedBackup.scheduledAt || '');
    setFeatured(Boolean(savedBackup.featured));
    setHasUnsavedChanges(true);
    setSavedBackup(null);
    setNotice('Restored unsaved local draft backup.');
    setView('editor');
  };

  const clearAutosaveBackup = () => {
    try {
      localStorage.removeItem(AUTOSAVE_STORAGE_KEY);
    } catch {
      // ignore
    }
    setSavedBackup(null);
    setHasUnsavedChanges(false);
  };

  const handleBackToList = () => {
    if (hasUnsavedChanges && !confirm('You have unsaved changes (backed up locally). Return to posts list?')) {
      return;
    }
    setIsFullscreen(false);
    setView('list');
  };

  const handleAiSeoSuggest = async () => {
    setAiGenerating(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/blogs/ai-seo', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify({ title, content_mdx: contentMdx }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI SEO suggestion failed.');

      const s = data.suggestions;
      if (s.seo_title) setSeoTitle(s.seo_title);
      if (s.description) setDescription(s.description);
      if (Array.isArray(s.tags) && s.tags.length > 0) setTagsInput(s.tags.join(', '));
      if (Array.isArray(s.suggested_h2s)) setAiH2Suggestions(s.suggested_h2s);
      setNotice('AI SEO suggestions applied to Title, Meta Description & Tags.');
    } catch (err: any) {
      setError(err.message || 'Could not generate AI SEO suggestions.');
    } finally {
      setAiGenerating(false);
    }
  };

  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (!slugLocked && !editingId) {
      setSlug(slugifyBlogTitle(val));
    }
  };

  const insertFormatting = (before: string, after: string = '', fallbackText: string = '') => {
    const el = textareaRef.current;
    if (!el) {
      setContentMdx((prev) => `${prev}\n${before}${fallbackText}${after}`);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = contentMdx.slice(start, end) || fallbackText;
    const nextValue =
      contentMdx.slice(0, start) + before + selected + after + contentMdx.slice(end);
    setContentMdx(nextValue);

    requestAnimationFrame(() => {
      el.focus();
      const cursorPos = start + before.length + selected.length;
      el.setSelectionRange(cursorPos, cursorPos);
    });
  };

  const handleSave = async (targetStatus: 'draft' | 'published' | 'scheduled') => {
    if (targetStatus === 'scheduled' && !scheduledAt) {
      setError('Please pick a Schedule Date & Time in the SEO sidebar first.');
      return;
    }

    setSaving(true);
    setError(null);
    setNotice(null);

    const payload = {
      title,
      slug: slug || slugifyBlogTitle(title),
      seo_title: seoTitle || null,
      description,
      content_mdx: contentMdx,
      category,
      tags: normalizeBlogTags(tagsInput),
      image: image || '/og-image.jpg',
      image_alt: imageAlt,
      author,
      author_role: authorRole,
      status: targetStatus,
      scheduled_at: targetStatus === 'scheduled' && scheduledAt ? new Date(scheduledAt).toISOString() : null,
      featured,
    };

    try {
      const url = editingId ? `/api/admin/blogs/${editingId}` : '/api/admin/blogs';
      const method = editingId ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save blog post.');

      const savedPost: DbBlogPost = data.post;
      setEditingId(savedPost.id);
      setStatus(savedPost.status);
      setScheduledAt(toLocalDateTimeInput(savedPost.scheduled_at));
      setSlug(savedPost.slug);
      setSlugLocked(true);
      clearAutosaveBackup();

      setPosts((prev) => {
        const exists = prev.some((p) => p.id === savedPost.id);
        return exists
          ? prev.map((p) => (p.id === savedPost.id ? savedPost : p))
          : [savedPost, ...prev];
      });
      setMdxPosts((prev) => prev.filter((m) => m.slug !== savedPost.slug));

      setNotice(
        targetStatus === 'published'
          ? `Published live at /blog/${savedPost.slug}`
          : targetStatus === 'scheduled'
            ? `Scheduled for ${new Date(savedPost.scheduled_at || '').toLocaleString()}`
            : 'Saved as draft successfully.'
      );
    } catch (err: any) {
      setError(err.message || 'Failed to save post.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (post: DbBlogPost) => {
    const nextStatus = post.status === 'published' ? 'draft' : 'published';
    try {
      const res = await fetch(`/api/admin/blogs/${post.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Status update failed.');
      setPosts((prev) => prev.map((p) => (p.id === post.id ? data.post : p)));
    } catch (err: any) {
      setError(err.message || 'Could not update post status.');
    }
  };

  const handleDeletePost = async (post: DbBlogPost) => {
    if (!confirm(`Delete "${post.title}" permanently?`)) return;
    try {
      const res = await fetch(`/api/admin/blogs/${post.id}`, {
        method: 'DELETE',
        headers: { 'x-admin-key': adminKey },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Delete failed.');
      setPosts((prev) => prev.filter((p) => p.id !== post.id));
    } catch (err: any) {
      setError(err.message || 'Could not delete post.');
    }
  };

  const handleMediaSelected = (media: DbBlogMedia) => {
    if (mediaModalMode === 'cover') {
      setImage(media.url);
      if (media.alt_text && !imageAlt.trim()) {
        setImageAlt(media.alt_text);
      }
    } else if (mediaModalMode === 'inline') {
      const alt = media.alt_text || 'Blog illustration';
      const captionPart = media.caption ? ` "${media.caption.replace(/"/g, '\\"')}"` : '';
      insertFormatting(`\n![${alt}](${media.url}${captionPart})\n`);
    }
  };

  const seoReport = useMemo(
    () =>
      evaluateBlogSeoChecklist({
        title,
        seoTitle,
        description,
        slug: slug || slugifyBlogTitle(title),
        contentMdx,
        image,
        imageAlt,
      }),
    [title, seoTitle, description, slug, contentMdx, image, imageAlt]
  );

  const filteredPosts = posts.filter((p) => {
    if (statusFilter === 'mdx') return false;
    if (statusFilter !== 'all' && p.status !== statusFilter) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      p.title.toLowerCase().includes(q) ||
      p.slug.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q)
    );
  });

  const filteredMdxPosts = mdxPosts.filter((m) => {
    if (statusFilter !== 'all' && statusFilter !== 'mdx') return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      m.title.toLowerCase().includes(q) ||
      m.slug.toLowerCase().includes(q) ||
      m.category.toLowerCase().includes(q)
    );
  });

  const statusBanners = (
    <>
      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
          {status === 'published' && slug && (
            <a
              href={`/blog/${slug}`}
              target="_blank"
              rel="noreferrer"
              className="font-bold underline flex items-center gap-1"
            >
              <span>View Live</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      )}
    </>
  );

  return (
    <div className="space-y-5">
      {view === 'list' ? (
        <div className="space-y-4">
          {statusBanners}
          {savedBackup && (
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-amber-800 dark:text-amber-200">
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span>
                  Unsaved local draft found: <strong>{savedBackup.title || 'Untitled Draft'}</strong> (saved {new Date(savedBackup.savedAt).toLocaleTimeString()})
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={restoreAutosaveDraft}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold cursor-pointer"
                >
                  Restore Draft
                </button>
                <button
                  type="button"
                  onClick={clearAutosaveBackup}
                  className="px-2.5 py-1.5 rounded-lg bg-white/70 dark:bg-white/10 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
                >
                  Discard
                </button>
              </div>
            </div>
          )}

          {/* Top Action Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl glass-panel border border-slate-200/80 dark:border-white/10">
            <div className="flex flex-wrap items-center gap-2">
              {(['all', 'published', 'scheduled', 'draft', 'mdx'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wide transition-colors cursor-pointer ${
                    statusFilter === tab
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10'
                  }`}
                >
                  {tab === 'mdx' ? `MDX Files (${mdxPosts.length})` : tab}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search posts..."
                  className="pl-8 pr-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setMediaModalMode('manage');
                  setMediaModalOpen(true);
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10 flex items-center gap-1.5 cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5 text-emerald-500" />
                <span>Media Library</span>
              </button>

              <button
                type="button"
                onClick={startNewPost}
                className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Blog Post</span>
              </button>
            </div>
          </div>

          {/* Posts List */}
          {loading ? (
            <div className="py-12 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-emerald-500" />
              <span>Loading database blog posts...</span>
            </div>
          ) : filteredPosts.length === 0 ? (
            <div className="p-10 rounded-2xl glass-panel border border-dashed border-slate-300 dark:border-white/10 text-center space-y-2">
              <FileText className="w-7 h-7 text-slate-400 mx-auto" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                No Admin Blog Posts Yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Click <strong>New Blog Post</strong> to write, format, upload images with SEO metadata, save drafts, or publish directly. (Existing <code className="font-mono">content/blogs/*.mdx</code> files continue working automatically.)
              </p>
            </div>
          ) : (
            <div className="rounded-2xl glass-panel border border-slate-200/80 dark:border-white/10 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-white/[0.03] border-b border-slate-200 dark:border-white/10 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3 font-bold">Title &amp; Slug</th>
                      <th className="px-4 py-3 font-bold">Category</th>
                      <th className="px-4 py-3 font-bold">Status</th>
                      <th className="px-4 py-3 font-bold">Updated</th>
                      <th className="px-4 py-3 font-bold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                    {filteredPosts.map((post) => (
                      <tr key={post.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                            <span>{post.title}</span>
                            {post.featured && <Star className="w-3 h-3 text-amber-500 fill-amber-500" />}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400">/blog/{post.slug}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{post.category}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              post.status === 'published'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                                : post.status === 'scheduled'
                                  ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30'
                                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                            }`}
                          >
                            {post.status === 'scheduled' && post.scheduled_at
                              ? `Scheduled (${new Date(post.scheduled_at).toLocaleDateString()})`
                              : post.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {post.updated_at.slice(0, 10)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(post)}
                              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 cursor-pointer"
                            >
                              {post.status === 'published' ? 'Unpublish' : 'Publish'}
                            </button>
                            <button
                              type="button"
                              onClick={() => startEditPost(post)}
                              className="p-1.5 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 cursor-pointer"
                              title="Edit"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            {post.status === 'published' && (
                              <a
                                href={`/blog/${post.slug}`}
                                target="_blank"
                                rel="noreferrer"
                                className="p-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400"
                                title="View Live"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeletePost(post)}
                              className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 cursor-pointer"
                              title="Delete"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Existing MDX Files Section */}
          {filteredMdxPosts.length > 0 && (
            <div className="rounded-2xl glass-panel border border-slate-200/80 dark:border-white/10 overflow-hidden">
              <div className="px-4 py-3 bg-slate-50/70 dark:bg-white/[0.02] border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Existing MDX Blog Files (content/blogs/*.mdx)
                </span>
                <span className="text-[11px] text-slate-400">
                  Click &quot;Import to Studio&quot; to edit &amp; manage in Database
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                    {filteredMdxPosts.map((mdx) => (
                      <tr key={mdx.slug} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-800 dark:text-slate-100">{mdx.title}</div>
                          <div className="text-[11px] font-mono text-slate-400">/blog/{mdx.slug}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{mdx.category}</td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-200/70 dark:bg-white/10 text-slate-700 dark:text-slate-300">
                            MDX File
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => importMdxToStudio(mdx)}
                              className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 cursor-pointer"
                            >
                              Import to Studio
                            </button>
                            <a
                              href={`/blog/${mdx.slug}`}
                              target="_blank"
                              rel="noreferrer"
                              className="p-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400"
                              title="View Live"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Editor Studio */
        <div
          className={
            isFullscreen
              ? 'fixed inset-0 z-[80] bg-[var(--bg-main)] p-4 sm:p-6 overflow-y-auto space-y-4'
              : 'space-y-4'
          }
        >
          {statusBanners}
          {/* Top Studio Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl glass-panel border border-slate-200/80 dark:border-white/10">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleBackToList}
                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>All Posts</span>
              </button>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                  status === 'published'
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                }`}
              >
                {status}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg bg-slate-100 dark:bg-white/5 p-0.5 border border-slate-200 dark:border-white/10">
                {(['write', 'split', 'preview'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setEditorMode(m)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold capitalize cursor-pointer ${
                      editorMode === m
                        ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 shadow-xs'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowSeoSidebar((v) => !v)}
                title={showSeoSidebar ? 'Hide SEO Sidebar' : 'Show SEO Sidebar'}
                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10 flex items-center gap-1.5 cursor-pointer"
              >
                {showSeoSidebar ? <PanelRightClose className="w-3.5 h-3.5" /> : <PanelRightOpen className="w-3.5 h-3.5" />}
                <span className="hidden md:inline">SEO Panel</span>
              </button>

              <button
                type="button"
                onClick={() => setIsFullscreen((v) => !v)}
                title={isFullscreen ? 'Exit Full Page (Esc)' : 'Full Page Editor'}
                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10 flex items-center gap-1.5 cursor-pointer"
              >
                {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{isFullscreen ? 'Exit Full Page' : 'Full Page'}</span>
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave('draft')}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-white/10 flex items-center gap-1.5 cursor-pointer"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>Save Draft</span>
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave('published')}
                className="px-4 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>{status === 'published' ? 'Update Live' : 'Publish Now'}</span>
              </button>
            </div>
          </div>

          {/* 2-Column Studio */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            {/* Main Writing Column */}
            <div className={`${showSeoSidebar ? 'xl:col-span-8' : 'xl:col-span-12'} space-y-4`}>
              <div className="p-4 rounded-2xl glass-panel border border-slate-200/80 dark:border-white/10 space-y-3">
                <input
                  type="text"
                  value={title}
                  onChange={(e) => handleTitleChange(e.target.value)}
                  placeholder="Enter Blog Post Headline (H1)..."
                  className="w-full text-lg sm:text-xl font-extrabold bg-transparent text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
                />

                {/* Formatting Toolbar */}
                <div className="flex flex-wrap items-center gap-1 pt-2 border-t border-slate-200/70 dark:border-white/10">
                  {[
                    { icon: Heading2, label: 'H2', fn: () => insertFormatting('\n## ', '\n', 'Heading 2') },
                    { icon: Heading3, label: 'H3', fn: () => insertFormatting('\n### ', '\n', 'Heading 3') },
                    { icon: Bold, label: 'Bold', fn: () => insertFormatting('**', '**', 'bold text') },
                    { icon: Italic, label: 'Italic', fn: () => insertFormatting('*', '*', 'italic text') },
                    { icon: Quote, label: 'Quote', fn: () => insertFormatting('\n> ', '\n', 'Key takeaway') },
                    { icon: List, label: 'List', fn: () => insertFormatting('\n- ', '\n', 'List item') },
                    { icon: ListOrdered, label: '1. List', fn: () => insertFormatting('\n1. ', '\n', 'Step one') },
                    { icon: Code, label: 'Code', fn: () => insertFormatting('\n```\n', '\n```\n', 'code here') },
                    { icon: LinkIcon, label: 'Link', fn: () => insertFormatting('[', '](https://analyzeserp.com)', 'anchor text') },
                    {
                      icon: Table,
                      label: 'Table',
                      fn: () =>
                        insertFormatting(
                          '\n| Metric | Good | Needs Work |\n| --- | --- | --- |\n| Title | 50-60 chars | > 65 chars |\n'
                        ),
                    },
                  ].map((btn) => {
                    const Icon = btn.icon;
                    return (
                      <button
                        key={btn.label}
                        type="button"
                        onClick={btn.fn}
                        title={btn.label}
                        className="px-2 py-1.5 rounded-lg text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-1 cursor-pointer"
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">{btn.label}</span>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => {
                      setMediaModalMode('inline');
                      setMediaModalOpen(true);
                    }}
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center gap-1 cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Insert Image</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      insertFormatting(
                        '\n<BlogCallout type="tip" title="Pro SEO Tip">\nAdd your key recommendation here.\n</BlogCallout>\n'
                      )
                    }
                    className="px-2 py-1.5 rounded-lg text-[11px] font-semibold bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-300 flex items-center gap-1 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>+ Callout</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      insertFormatting(
                        '\n<ToolCTAWidget toolName="SERP Snippet Preview" toolHref="/serp-snippet-preview" description="Test your title tag pixel width live." />\n'
                      )
                    }
                    className="px-2 py-1.5 rounded-lg text-[11px] font-semibold bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center gap-1 cursor-pointer"
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    <span>+ Tool CTA</span>
                  </button>
                </div>

                {/* Write / Split / Preview Panes */}
                <div
                  className={`grid gap-4 ${
                    editorMode === 'split' ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'
                  }`}
                >
                  {editorMode !== 'preview' && (
                    <textarea
                      ref={textareaRef}
                      rows={isFullscreen ? 28 : 22}
                      value={contentMdx}
                      onChange={(e) => setContentMdx(e.target.value)}
                      onKeyDown={(e) => {
                        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
                          e.preventDefault();
                          insertFormatting('**', '**', 'bold text');
                        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i') {
                          e.preventDefault();
                          insertFormatting('*', '*', 'italic text');
                        }
                      }}
                      placeholder="Write your article in Markdown / MDX..."
                      className={`w-full p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 text-xs sm:text-sm font-mono text-slate-800 dark:text-slate-100 leading-relaxed focus:outline-none focus:border-emerald-500 resize-y ${
                        isFullscreen ? 'min-h-[68vh]' : ''
                      }`}
                    />
                  )}

                  {editorMode !== 'write' && (
                    <div
                      className={`p-4 rounded-xl bg-slate-50/70 dark:bg-white/[0.02] border border-slate-200 dark:border-white/10 overflow-y-auto ${
                        isFullscreen ? 'max-h-[68vh] min-h-[68vh]' : 'max-h-[560px]'
                      }`}
                    >
                      <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-1">
                        <Eye className="w-3 h-3" />
                        <span>Live Formatted Preview</span>
                      </div>
                      {renderSimpleMarkdownPreview(contentMdx)}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Right SEO & Metadata Sidebar */}
            {showSeoSidebar && (
            <div className="xl:col-span-4 space-y-4">
              {/* Live Google SERP Preview */}
              <div className="p-4 rounded-2xl glass-panel border border-slate-200/80 dark:border-white/10 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                  <Globe className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Google SERP Preview</span>
                </div>
                <div className="p-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 space-y-1">
                  <div className="text-[11px] text-emerald-700 dark:text-emerald-400 truncate">
                    analyzeserp.com/blog/{slug || 'your-post-slug'}
                  </div>
                  <div className="text-sm font-semibold text-blue-700 dark:text-blue-400 line-clamp-1">
                    {seoTitle || title || 'Your SEO Blog Title'}
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2">
                    {description || 'Write a compelling meta description (120–160 characters) to improve organic CTR...'}
                  </div>
                </div>
              </div>

              {/* Essential SEO Fields */}
              <div className="p-4 rounded-2xl glass-panel border border-slate-200/80 dark:border-white/10 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-800 dark:text-slate-100">
                    Essential SEO &amp; Publishing
                  </span>
                  <button
                    type="button"
                    disabled={aiGenerating}
                    onClick={handleAiSeoSuggest}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 flex items-center gap-1 cursor-pointer"
                  >
                    {aiGenerating ? <Loader2 className="w-3 h-3 animate-spin" /> : <Wand2 className="w-3 h-3" />}
                    <span>{aiGenerating ? 'Thinking...' : 'AI SEO Suggest'}</span>
                  </button>
                </div>

                {aiH2Suggestions.length > 0 && (
                  <div className="p-2.5 rounded-xl bg-indigo-500/5 border border-indigo-500/20 space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                      AI Suggested H2 Sections (Click to Insert)
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {aiH2Suggestions.map((h2, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => insertFormatting(`\n## ${h2}\n\n`)}
                          className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-white dark:bg-slate-900 border border-indigo-500/30 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/10 cursor-pointer text-left"
                        >
                          + {h2}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Scheduled Publishing */}
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200 dark:border-white/10 space-y-2">
                  <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    <CalendarClock className="w-3.5 h-3.5 text-indigo-500" />
                    <span>Schedule Auto-Publish (Optional)</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="datetime-local"
                      value={scheduledAt}
                      onChange={(e) => setScheduledAt(e.target.value)}
                      className="flex-1 px-2.5 py-1 rounded-lg text-[11px] font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                    />
                    <button
                      type="button"
                      disabled={saving || !scheduledAt}
                      onClick={() => handleSave('scheduled')}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white cursor-pointer shrink-0"
                    >
                      Schedule
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <label className="font-semibold text-slate-600 dark:text-slate-300">URL Slug</label>
                    <button
                      type="button"
                      onClick={() => setSlugLocked((v) => !v)}
                      className="text-slate-400 hover:text-slate-600 flex items-center gap-1 cursor-pointer"
                    >
                      {slugLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                      <span>{slugLocked ? 'Locked' : 'Auto'}</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    value={slug}
                    onChange={(e) => {
                      setSlugLocked(true);
                      setSlug(
                        e.target.value
                          .toLowerCase()
                          .replace(/[^a-z0-9-]+/g, '-')
                          .replace(/-{2,}/g, '-')
                      );
                    }}
                    onBlur={() => setSlug((prev) => slugifyBlogTitle(prev))}
                    placeholder="url-slug-here"
                    className="w-full px-3 py-1.5 rounded-lg font-mono text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <label className="font-semibold text-slate-600 dark:text-slate-300">
                      SEO Title Override (optional)
                    </label>
                    <span className="font-mono text-slate-400">{(seoTitle || title).length}/60</span>
                  </div>
                  <input
                    type="text"
                    value={seoTitle}
                    onChange={(e) => setSeoTitle(e.target.value)}
                    placeholder="Defaults to main headline if empty"
                    className="w-full px-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <label className="font-semibold text-slate-600 dark:text-slate-300">Meta Description</label>
                    <span className="font-mono text-slate-400">{description.length}/160</span>
                  </div>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Concise summary for Google Search & OpenGraph..."
                    className="w-full px-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-emerald-500 resize-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Category
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
                    >
                      {(DEFAULT_CATEGORIES.includes(category)
                        ? DEFAULT_CATEGORIES
                        : [category, ...DEFAULT_CATEGORIES]
                      ).map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Author
                    </label>
                    <input
                      type="text"
                      value={author}
                      onChange={(e) => setAuthor(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Tags (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={tagsInput}
                    onChange={(e) => setTagsInput(e.target.value)}
                    placeholder="SEO, Title Tags, CTR"
                    className="w-full px-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                {/* Cover Image + Media Library Picker */}
                <div className="space-y-2 pt-1 border-t border-slate-200/60 dark:border-white/10">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Featured / Cover Image
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setMediaModalMode('cover');
                        setMediaModalOpen(true);
                      }}
                      className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      Upload / Pick Image
                    </button>
                  </div>
                  <input
                    type="text"
                    value={image}
                    onChange={(e) => setImage(e.target.value)}
                    placeholder="/api/media/blog/..."
                    className="w-full px-3 py-1.5 rounded-lg font-mono text-[11px] bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
                  />
                  {image && (
                    <div className="aspect-[16/9] rounded-xl overflow-hidden border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-slate-950">
                      <img
                        src={
                          image.startsWith('/uploads/blog/')
                            ? image.replace('/uploads/blog/', '/api/media/blog/')
                            : image
                        }
                        alt={imageAlt || title || 'Cover preview'}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                  <input
                    type="text"
                    value={imageAlt}
                    onChange={(e) => setImageAlt(e.target.value)}
                    placeholder="Cover Image Alt Text (for SEO)"
                    className="w-full px-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <label className="flex items-center gap-2 pt-1 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={featured}
                    onChange={(e) => setFeatured(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Feature this article on /blog
                  </span>
                </label>
              </div>

              {/* Live SEO Checklist */}
              <div className="p-4 rounded-2xl glass-panel border border-slate-200/80 dark:border-white/10 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800 dark:text-slate-100">On-Page SEO Checklist</span>
                  <span className="font-mono text-[11px] text-slate-500">
                    {seoReport.wordCount} words • {seoReport.readingTimeMinutes} min
                  </span>
                </div>
                <div className="space-y-1.5">
                  {seoReport.items.map((item) => (
                    <div key={item.id} className="flex items-start justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-1.5">
                        <CheckCircle2
                          className={`w-3.5 h-3.5 shrink-0 ${
                            item.passed ? 'text-emerald-500' : 'text-slate-300 dark:text-slate-600'
                          }`}
                        />
                        <span className="font-semibold text-slate-700 dark:text-slate-300">{item.label}</span>
                      </div>
                      <span className="font-mono text-slate-400 text-right">{item.detail}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            )}
          </div>
        </div>
      )}

      <AdminMediaModal
        isOpen={mediaModalOpen}
        adminKey={adminKey}
        mode={mediaModalMode}
        onClose={() => setMediaModalOpen(false)}
        onSelectMedia={handleMediaSelected}
      />
    </div>
  );
}
