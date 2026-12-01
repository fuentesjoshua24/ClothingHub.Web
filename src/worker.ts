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

/**
 * Serves the Angular build and proxies /api/* to the API, so the auth cookie is first-party on the web
 * origin. Forwards the real client IP (with a shared secret) so the API can rate-limit per visitor
 * instead of per Cloudflare egress IP.
 */
const worker = {
  async fetch(request: Request, env: Env): Promise<Response> {
    const requestUrl = new URL(request.url);

    if (requestUrl.pathname === '/api' || requestUrl.pathname.startsWith('/api/')) {
      const apiOrigin = new URL(env.API_ORIGIN);
      if (apiOrigin.protocol !== 'https:' || apiOrigin.username || apiOrigin.password) {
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

    return env.ASSETS.fetch(request);
  },
};

export default worker;
