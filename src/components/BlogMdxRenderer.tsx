import React from 'react';
import { Hash } from 'lucide-react';
import { BlogCallout } from '@/components/BlogCallout';
import { BlogCodeBlock } from '@/components/BlogCodeBlock';
import { ToolCTAWidget } from '@/components/ToolCTAWidget';

interface BlogMdxRendererProps {
  content: string;
}

function headingSlug(text: string): string {
  return text
    .trim()
    .replace(/[*_~`]/g, '')
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalizeInlineImageSrc(rawSrc: string): string {
  let src = (rawSrc || '').trim();
  if (src.startsWith('./images/')) {
    src = src.replace('./images/', '/blog/images/');
  } else if (src.startsWith('images/')) {
    src = src.replace('images/', '/blog/images/');
  } else if (src.startsWith('blogs/images/')) {
    src = src.replace('blogs/images/', '/blog/images/');
  } else if (src.startsWith('/uploads/blog/')) {
    src = src.replace('/uploads/blog/', '/api/media/blog/');
  }
  return src;
}

function renderInlineNodes(text: string): React.ReactNode[] {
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
        <strong key={`b-${keyIdx++}`} className="font-semibold text-slate-900 dark:text-slate-100">
          {renderInlineNodes(token.slice(2, -2))}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={`i-${keyIdx++}`} className="italic">
          {renderInlineNodes(token.slice(1, -1))}
        </em>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={`c-${keyIdx++}`}
          className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-white/10 text-emerald-700 dark:text-emerald-400 font-mono text-xs sm:text-[13px] border border-slate-200/80 dark:border-white/10"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      parts.push(
        <del key={`s-${keyIdx++}`} className="line-through text-slate-400">
          {renderInlineNodes(token.slice(2, -2))}
        </del>
      );
    } else if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch) {
        const href = linkMatch[2].trim();
        const isSafeHref = /^(https?:\/\/|\/|#)/i.test(href);
        const isExternal = href.startsWith('http');
        parts.push(
          <a
            key={`a-${keyIdx++}`}
            href={isSafeHref ? href : '#'}
            target={isExternal ? '_blank' : undefined}
            rel={isExternal ? 'noopener noreferrer' : undefined}
            className="text-emerald-600 dark:text-emerald-400 font-medium underline underline-offset-4 decoration-emerald-500/40 hover:decoration-emerald-500 transition-colors"
          >
            {renderInlineNodes(linkMatch[1])}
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

function parseAttr(tag: string, name: string): string | undefined {
  const m = tag.match(new RegExp(`${name}=["']([^"']*)["']`));
  return m?.[1];
}

export function BlogMdxRenderer({ content }: BlogMdxRendererProps) {
  const lines = (content || '').split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  const seenHeadingIds = new Map<string, number>();
  let i = 0;

  const nextHeadingId = (rawText: string) => {
    let id = headingSlug(rawText);
    if (!id) return '';
    const count = seenHeadingIds.get(id) || 0;
    seenHeadingIds.set(id, count + 1);
    if (count > 0) id = `${id}-${count}`;
    return id;
  };

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code blocks
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      blocks.push(
        <BlogCodeBlock key={`pre-${i}`} className={lang ? `language-${lang}` : undefined}>
          {codeLines.join('\n')}
        </BlogCodeBlock>
      );
      i++;
      continue;
    }

    // Custom JSX Callouts (<BlogCallout>, <Callout>, <Tip>, <Warning>, <Takeaway>, <Note>)
    const calloutMatch = trimmed.match(/^<(BlogCallout|Callout|Tip|Warning|Takeaway|Note)\b/);
    if (calloutMatch) {
      const tagName = calloutMatch[1];
      const closingTag = `</${tagName}>`;
      const rawType = parseAttr(trimmed, 'type') as
        | 'tip'
        | 'warning'
        | 'takeaway'
        | 'note'
        | 'info'
        | undefined;
      const defaultType =
        tagName === 'Tip'
          ? 'tip'
          : tagName === 'Warning'
            ? 'warning'
            : tagName === 'Takeaway'
              ? 'takeaway'
              : tagName === 'Note'
                ? 'note'
                : 'tip';
      const title = parseAttr(trimmed, 'title');
      const bodyLines: string[] = [];

      if (trimmed.includes(closingTag)) {
        const inner = trimmed.replace(/^<[^>]+>/, '').replace(new RegExp(`${closingTag}$`), '');
        if (inner.trim()) bodyLines.push(inner.trim());
      } else {
        i++;
        while (i < lines.length && !lines[i].includes(closingTag)) {
          bodyLines.push(lines[i]);
          i++;
        }
      }

      blocks.push(
        <BlogCallout key={`callout-${i}`} type={rawType || defaultType} title={title}>
          <p>{renderInlineNodes(bodyLines.join(' ').trim())}</p>
        </BlogCallout>
      );
      i++;
      continue;
    }

    // <ToolCTAWidget ... />
    if (trimmed.startsWith('<ToolCTAWidget')) {
      const toolType = parseAttr(trimmed, 'toolType') as
        | 'competitor'
        | 'serp'
        | 'link'
        | 'speed'
        | undefined;
      const toolName = parseAttr(trimmed, 'toolName');
      const href = parseAttr(trimmed, 'toolHref') || '';
      const description = parseAttr(trimmed, 'description');
      const btnText = parseAttr(trimmed, 'btnText');
      const inferredType =
        toolType ||
        (href.includes('serp')
          ? 'serp'
          : href.includes('link')
            ? 'link'
            : href.includes('speed')
              ? 'speed'
              : 'competitor');
      blocks.push(
        <ToolCTAWidget
          key={`cta-${i}`}
          toolType={inferredType}
          toolName={toolName}
          toolHref={href || undefined}
          description={description}
          btnText={btnText}
        />
      );
      i++;
      continue;
    }

    // Pipe tables
    if (
      trimmed.startsWith('|') &&
      i + 1 < lines.length &&
      /^\|\s*[-:| ]+\|/.test(lines[i + 1].trim())
    ) {
      const headerCells = trimmed
        .split('|')
        .slice(1, -1)
        .map((c) => c.trim());
      i += 2;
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
      blocks.push(
        <div
          key={`tbl-${i}`}
          className="my-8 overflow-x-auto rounded-2xl glass-panel border border-slate-200/80 dark:border-white/10 shadow-xs not-prose"
        >
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead className="bg-slate-100 dark:bg-white/5 border-b border-slate-200/80 dark:border-white/10 text-slate-800 dark:text-slate-100 font-bold uppercase text-[11px] tracking-wider">
              <tr>
                {headerCells.map((cell, ci) => (
                  <th key={ci} className="px-5 py-3.5 font-bold text-slate-800 dark:text-slate-100 shrink-0">
                    {renderInlineNodes(cell)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-white/10 text-slate-700 dark:text-slate-300">
              {bodyRows.map((row, ri) => (
                <tr key={ri} className="hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors">
                  {row.map((cell, ci) => (
                    <td key={ci} className="px-5 py-3.5 leading-relaxed font-normal">
                      {renderInlineNodes(cell)}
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

    // Horizontal rule
    if (trimmed === '---' || trimmed === '***' || trimmed === '___') {
      blocks.push(<hr key={`hr-${i}`} className="my-8 border-slate-200/80 dark:border-white/10" />);
      i++;
      continue;
    }

    // Headings
    if (trimmed.startsWith('#### ')) {
      const text = trimmed.slice(5).trim();
      const id = headingSlug(text);
      blocks.push(
        <h4
          key={`h4-${i}`}
          id={id || undefined}
          className="text-base sm:text-lg font-bold text-slate-800 dark:text-slate-100 mt-7 mb-2.5 scroll-mt-28"
        >
          {renderInlineNodes(text)}
        </h4>
      );
      i++;
      continue;
    }
    if (trimmed.startsWith('### ')) {
      const text = trimmed.slice(4).trim();
      const id = headingSlug(text);
      blocks.push(
        <h3
          key={`h3-${i}`}
          id={id || undefined}
          className="text-xl sm:text-[1.375rem] font-semibold text-slate-800 dark:text-slate-100 mt-9 mb-3 tracking-tight scroll-mt-28 text-balance"
        >
          {renderInlineNodes(text)}
        </h3>
      );
      i++;
      continue;
    }
    if (trimmed.startsWith('## ')) {
      const text = trimmed.slice(3).trim();
      const id = nextHeadingId(text);
      blocks.push(
        <h2
          key={`h2-${i}`}
          id={id || undefined}
          className="group text-2xl sm:text-[1.75rem] font-bold text-slate-900 dark:text-slate-100 mt-14 mb-4 tracking-tight scroll-mt-28 pb-3 border-b border-slate-200/80 dark:border-white/10 text-balance flex items-center justify-between"
        >
          <span>{renderInlineNodes(text)}</span>
          {id && (
            <a
              href={`#${id}`}
              aria-label="Direct section link"
              className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-slate-400 hover:text-emerald-500 hover:bg-slate-100 dark:hover:bg-white/5 transition-all text-xs shrink-0 ml-2"
              title="Direct section link"
            >
              <Hash className="size-4" />
            </a>
          )}
        </h2>
      );
      i++;
      continue;
    }
    if (trimmed.startsWith('# ')) {
      const text = trimmed.slice(2).trim();
      const id = headingSlug(text);
      blocks.push(
        <h1
          key={`h1-${i}`}
          id={id || undefined}
          className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 mt-12 mb-4 tracking-tight border-b border-slate-200/80 dark:border-white/10 pb-3 text-balance"
        >
          {renderInlineNodes(text)}
        </h1>
      );
      i++;
      continue;
    }

    // Blockquotes
    if (trimmed.startsWith('> ')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        quoteLines.push(lines[i].trim().slice(2));
        i++;
      }
      blocks.push(
        <blockquote
          key={`bq-${i}`}
          className="border-l-4 border-emerald-500/80 bg-emerald-500/[0.04] dark:bg-emerald-500/[0.05] px-5 py-4 rounded-r-xl my-6 italic text-slate-700 dark:text-slate-300 text-base sm:text-[17px] leading-relaxed"
        >
          <p>{renderInlineNodes(quoteLines.join(' '))}</p>
        </blockquote>
      );
      continue;
    }

    // Unordered list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*+]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul
          key={`ul-${i}`}
          className="list-disc pl-6 space-y-2.5 text-slate-700 dark:text-slate-300 text-base sm:text-[17px] leading-[1.78] mb-5 marker:text-emerald-500"
        >
          {items.map((item, li) => (
            <li key={li} className="leading-relaxed">
              {renderInlineNodes(item)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      blocks.push(
        <ol
          key={`ol-${i}`}
          className="list-decimal pl-6 space-y-2.5 text-slate-700 dark:text-slate-300 text-base sm:text-[17px] leading-[1.78] mb-5 marker:text-emerald-500 marker:font-semibold"
        >
          {items.map((item, li) => (
            <li key={li} className="leading-relaxed">
              {renderInlineNodes(item)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Standalone image line
    const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]+)")?\)$/);
    if (imgMatch) {
      const alt = imgMatch[1] || '';
      const src = normalizeInlineImageSrc(imgMatch[2]);
      const caption = imgMatch[3] || alt;
      blocks.push(
        <figure key={`img-${i}`} className="my-8 space-y-2">
          <img
            src={src}
            alt={alt}
            className="rounded-2xl border border-slate-200/80 dark:border-white/10 shadow-sm max-w-full h-auto mx-auto"
            loading="lazy"
          />
          {caption && (
            <figcaption className="text-center text-xs text-slate-500 dark:text-slate-400 italic">
              {caption}
            </figcaption>
          )}
        </figure>
      );
      i++;
      continue;
    }

    // Paragraph (group consecutive non-empty plain lines)
    const paraLines: string[] = [trimmed];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('#') &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('>') &&
      !lines[i].trim().startsWith('|') &&
      !lines[i].trim().startsWith('<') &&
      !/^[-*+]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !/^!\[/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }

    blocks.push(
      <p
        key={`p-${i}`}
        className="text-slate-700 dark:text-slate-300 text-base sm:text-[17px] leading-[1.78] mb-5 font-normal"
      >
        {renderInlineNodes(paraLines.join(' '))}
      </p>
    );
  }

  return <>{blocks}</>;
}
