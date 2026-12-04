import { injectHead, isSeoPath, notFoundHead, robotsTxt, SeoPage, SitemapEntry, sitemapXml } from './seo';

export interface Env {
  ASSETS: {
    fetch(request: Request): Promise<Response>;
  };
  /** Public API origin (wrangler.jsonc "vars"). */
  API_ORIGIN: string;
  /** Shared secret (wrangler secret, never in wrangler.jsonc). Must equal the API's RateLimiting__ProxySecret. */
  PROXY_SECRET?: string;
}

const CLIENT_IP_HEADER = 'X-ClothingHub-Client-IP';
const PROXY_SECRET_HEADER = 'X-ClothingHub-Proxy-Secret';

function apiOriginOf(env: Env): URL | null {
  const apiOrigin = new URL(env.API_ORIGIN);
  return apiOrigin.protocol !== 'https:' || apiOrigin.username || apiOrigin.password ? null : apiOrigin;
}

/** Public store data for SEO, fetched without the visitor's cookies; null when the API cannot answer. */
async function apiJson<T>(apiOrigin: URL, path: string): Promise<{ status: number; body: T | null } | null> {
  try {
    const response = await fetch(new Request(new URL(path, apiOrigin), { headers: { Accept: 'application/json' } }));
    if (response.status === 404) return { status: 404, body: null };
    if (!response.ok) return null;
    return { status: response.status, body: (await response.json()) as T };
  } catch {
    return null;
  }
}

/**
 * Product, category, collection and information pages: index.html with the page's title, description, canonical
 * URL, Open Graph tags and product data. A page that does not exist gets status 404 and "noindex". When the API is
 * unreachable the plain app is served, so the store never breaks because of SEO.
 */
async function seoPage(request: Request, env: Env, apiOrigin: URL): Promise<Response> {
  const url = new URL(request.url);
  const shell = await env.ASSETS.fetch(new Request(new URL('/', url), { headers: { Accept: 'text/html' } }));
  if (!shell.ok || !(shell.headers.get('Content-Type') ?? '').includes('text/html')) return shell;
  const path = url.pathname.replace(/\/$/, '');
  const seo = await apiJson<SeoPage>(apiOrigin, `/api/store/seo?path=${encodeURIComponent(path)}`);
  const html = await shell.text();
  const headers = new Headers(shell.headers);
  headers.delete('Content-Length');
  headers.set('Content-Type', 'text/html; charset=utf-8');
  if (!seo) return new Response(html, { status: 200, headers });
  if (seo.status === 404 || !seo.body) return new Response(notFoundHead(html), { status: 404, headers });
  return new Response(injectHead(html, seo.body, url.origin), { status: 200, headers });
}

/**
 * Serves the Angular build and proxies /api/* to the API, so the auth cookie is first-party on the web
 * origin. Forwards the real client IP (with a shared secret) so the API can rate-limit per visitor
 * instead of per Cloudflare egress IP. Also writes SEO head tags and serves sitemap.xml and robots.txt (PRD Q7).
 */
const worker = {
  async fetch(request: Request, env: Env): Promise<Response> {
    const requestUrl = new URL(request.url);

    if (requestUrl.pathname === '/api' || requestUrl.pathname.startsWith('/api/')) {
      const apiOrigin = apiOriginOf(env);
      if (!apiOrigin) {
        return new Response('API_ORIGIN must be an HTTPS origin without credentials.', { status: 500 });
      }

      const headers = new Headers(request.headers);
      // Never let a browser supply these itself.
      headers.delete(CLIENT_IP_HEADER);
      headers.delete(PROXY_SECRET_HEADER);
      const clientIp = request.headers.get('CF-Connecting-IP');
      if (env.PROXY_SECRET && clientIp) {
        headers.set(CLIENT_IP_HEADER, clientIp);
        headers.set(PROXY_SECRET_HEADER, env.PROXY_SECRET);
      }

      const apiUrl = new URL(requestUrl.pathname + requestUrl.search, apiOrigin);
      return fetch(
        new Request(apiUrl, {
          method: request.method,
          headers,
          // API payloads are small JSON bodies; buffering avoids streaming/duplex differences between runtimes.
          body: request.method === 'GET' || request.method === 'HEAD' ? null : await request.arrayBuffer(),
          redirect: 'manual',
        }),
      );
    }

    const isRead = request.method === 'GET' || request.method === 'HEAD';
    if (isRead && requestUrl.pathname === '/robots.txt') {
      return new Response(robotsTxt(requestUrl.origin), {
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
      });
    }

    const apiOrigin = isRead ? apiOriginOf(env) : null;
    if (apiOrigin && requestUrl.pathname === '/sitemap.xml') {
      const entries = await apiJson<SitemapEntry[]>(apiOrigin, '/api/store/sitemap');
      if (!entries?.body) return new Response('Sitemap unavailable.', { status: 503, headers: { 'Retry-After': '300' } });
      return new Response(sitemapXml(entries.body, requestUrl.origin), {
        headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
      });
    }
    if (apiOrigin && isSeoPath(requestUrl.pathname)) return seoPage(request, env, apiOrigin);

    return env.ASSETS.fetch(request);
  },
};

export default worker;
