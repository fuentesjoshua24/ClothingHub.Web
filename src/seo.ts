/**
 * Search-engine support for the Cloudflare Worker (PRD Q7: no server-side rendering). For product, category,
 * collection and information pages the Worker asks the API for the page's title, description and image and writes
 * them into index.html's head before the Angular app starts, so crawlers and link previews see real content. Pure
 * functions only (no Worker APIs), so they are unit-tested.
 */

export interface SeoProduct {
  price: number;
  maxPrice: number;
  currency: string;
  inStock: boolean;
  brand: string | null;
  rating: number | null;
  reviewCount: number;
}

export interface SeoPage {
  path: string;
  title: string;
  description: string;
  imageUrl: string | null;
  type: string;
  product: SeoProduct | null;
}

export interface SitemapEntry {
  path: string;
  lastModified: string | null;
}

export const SITE_NAME = 'ClothingHub';

/** Paths the Worker enriches: /p/slug, /c/slug, /collections/slug, /pages/slug. */
const SEO_PATH = /^\/(p|c|collections|pages)\/[a-z0-9]+(?:-[a-z0-9]+)*\/?$/;

export function isSeoPath(pathname: string): boolean {
  return SEO_PATH.test(pathname);
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/** JSON inside a script tag: "<" is escaped so the content can never close the tag. */
function jsonForScript(value: unknown): string {
  // Also escape U+2028/U+2029, which some older parsers treat as line ends inside strings.
  const separators = new RegExp(`[${String.fromCharCode(0x2028)}${String.fromCharCode(0x2029)}]`, 'g');
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(separators, (c) => (c.charCodeAt(0) === 0x2028 ? '\\u2028' : '\\u2029'));
}

/** schema.org Product data (offers, availability, rating only when there are reviews). */
export function productJsonLd(page: SeoPage, origin: string): Record<string, unknown> | null {
  const p = page.product;
  if (!p) return null;
  const url = origin + page.path;
  const availability = `https://schema.org/${p.inStock ? 'InStock' : 'OutOfStock'}`;
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: page.title,
    description: page.description,
    url,
    ...(page.imageUrl ? { image: [origin + page.imageUrl] } : {}),
    ...(p.brand ? { brand: { '@type': 'Brand', name: p.brand } } : {}),
    offers: p.price === p.maxPrice
      ? { '@type': 'Offer', price: p.price.toFixed(2), priceCurrency: p.currency, availability, url }
      : { '@type': 'AggregateOffer', lowPrice: p.price.toFixed(2), highPrice: p.maxPrice.toFixed(2), priceCurrency: p.currency, availability, url },
    ...(p.rating !== null && p.reviewCount > 0
      ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: p.rating.toFixed(2), reviewCount: p.reviewCount } }
      : {}),
  };
}

/** The tags written into the head (all values escaped). */
export function headTags(page: SeoPage, origin: string): string {
  const url = origin + page.path;
  const tags = [
    `<meta name="description" content="${escapeHtml(page.description)}">`,
    `<link rel="canonical" href="${escapeHtml(url)}">`,
    `<meta property="og:site_name" content="${SITE_NAME}">`,
    `<meta property="og:type" content="${escapeHtml(page.type === 'product' ? 'product' : page.type === 'article' ? 'article' : 'website')}">`,
    `<meta property="og:title" content="${escapeHtml(page.title)}">`,
    `<meta property="og:description" content="${escapeHtml(page.description)}">`,
    `<meta property="og:url" content="${escapeHtml(url)}">`,
  ];
  if (page.imageUrl) tags.push(`<meta property="og:image" content="${escapeHtml(origin + page.imageUrl)}">`);
  tags.push(`<meta name="twitter:card" content="${page.imageUrl ? 'summary_large_image' : 'summary'}">`);
  const ld = productJsonLd(page, origin);
  if (ld) tags.push(`<script type="application/ld+json">${jsonForScript(ld)}</script>`);
  return tags.join('\n  ');
}

/** index.html with the page's title and head tags; the default description is replaced. */
export function injectHead(html: string, page: SeoPage, origin: string): string {
  return html
    .replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(`${page.title} · ${SITE_NAME}`)}</title>`)
    .replace(/\s*<meta name="description"[^>]*>/, '')
    .replace('</head>', `  ${headTags(page, origin)}\n</head>`);
}

/** index.html for a page that does not exist: the app shows "not found"; search engines drop the URL. */
export function notFoundHead(html: string): string {
  return html.replace('</head>', '  <meta name="robots" content="noindex">\n</head>');
}

export function sitemapXml(entries: SitemapEntry[], origin: string): string {
  const urls = entries.map((e) => {
    const lastmod = e.lastModified ? `<lastmod>${escapeHtml(e.lastModified.slice(0, 10))}</lastmod>` : '';
    return `  <url><loc>${escapeHtml(origin + e.path)}</loc>${lastmod}</url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

/** Private areas are not crawled; the sitemap is announced. */
export function robotsTxt(origin: string): string {
  return [
    'User-agent: *',
    'Disallow: /admin',
    'Disallow: /account',
    'Disallow: /cart',
    'Disallow: /checkout',
    'Disallow: /orders/',
    'Disallow: /print/',
    'Disallow: /login',
    'Disallow: /reset-password',
    'Disallow: /verify-email',
    'Disallow: /newsletter/',
    'Disallow: /api/',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
}
