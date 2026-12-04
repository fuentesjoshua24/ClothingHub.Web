/**
 * A small, safe Markdown subset for CMS pages (PRD §10). The source is parsed into plain data and rendered by
 * MarkdownView with Angular bindings only: no HTML from the page body ever reaches innerHTML, so pages cannot carry
 * scripts or styles. Supported: "#", "##", "###" headings (shown one level below the page title), paragraphs, "-"/"*"
 * and "1." lists, "---" rules, **bold**, *italic* / _italic_ and [links](/path | https://… | mailto:…). Anything else is
 * shown as text; links to other schemes keep only their label.
 */

export interface MdInline {
  text: string;
  strong?: boolean;
  em?: boolean;
  href?: string;
  /** A store path the router can open. */
  internal?: boolean;
}

export type MdBlock =
  | { kind: 'h2' | 'h3' | 'h4'; inlines: MdInline[] }
  | { kind: 'p'; inlines: MdInline[] }
  | { kind: 'ul' | 'ol'; items: MdInline[][] }
  | { kind: 'hr' };

/** Allowed link targets; null means "show the label only". */
export function safeHref(url: string): { href: string; internal: boolean } | null {
  if (url.startsWith('/') && !url.startsWith('//') && !url.includes('\\')) return { href: url, internal: !/[?#]/.test(url) };
  if (/^https:\/\/[^\s/]+/i.test(url) || /^mailto:[^\s]+@[^\s]+$/i.test(url)) return { href: url, internal: false };
  return null;
}

function emphasis(text: string): MdInline[] {
  const out: MdInline[] = [];
  for (const part of text.split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|_[^_\s][^_]*_)/)) {
    if (!part) continue;
    if (part.length > 4 && part.startsWith('**') && part.endsWith('**')) out.push({ text: part.slice(2, -2), strong: true });
    else if (part.length > 2 && ((part.startsWith('*') && part.endsWith('*')) || (part.startsWith('_') && part.endsWith('_'))))
      out.push({ text: part.slice(1, -1), em: true });
    else out.push({ text: part });
  }
  return out;
}

export function parseInline(text: string): MdInline[] {
  const out: MdInline[] = [];
  const link = /\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  for (let match = link.exec(text); match; match = link.exec(text)) {
    out.push(...emphasis(text.slice(last, match.index)));
    const target = safeHref(match[2]);
    out.push(...emphasis(match[1]).map((part) => (target ? { ...part, href: target.href, internal: target.internal } : part)));
    last = match.index + match[0].length;
  }
  out.push(...emphasis(text.slice(last)));
  return out;
}

export function parseMarkdown(source: string): MdBlock[] {
  const blocks: MdBlock[] = [];
  let paragraph: string[] = [];
  let list: { kind: 'ul' | 'ol'; items: MdInline[][] } | null = null;

  const flush = () => {
    if (paragraph.length) blocks.push({ kind: 'p', inlines: parseInline(paragraph.join(' ')) });
    paragraph = [];
    if (list) blocks.push(list);
    list = null;
  };

  for (const raw of source.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    const heading = /^(#{1,3})\s+(.+)$/.exec(line);
    const bullet = /^[-*]\s+(.+)$/.exec(line);
    const numbered = /^\d+[.)]\s+(.+)$/.exec(line);
    if (!line) {
      flush();
    } else if (/^(-{3,}|\*{3,})$/.test(line)) {
      flush();
      blocks.push({ kind: 'hr' });
    } else if (heading) {
      flush();
      blocks.push({ kind: (['h2', 'h3', 'h4'] as const)[heading[1].length - 1], inlines: parseInline(heading[2]) });
    } else if (bullet || numbered) {
      const kind = bullet ? 'ul' : 'ol';
      if (paragraph.length || (list && list.kind !== kind)) flush();
      list ??= { kind, items: [] };
      list.items.push(parseInline((bullet ?? numbered)![1]));
    } else {
      if (list) flush();
      paragraph.push(line);
    }
  }
  flush();
  return blocks;
}
