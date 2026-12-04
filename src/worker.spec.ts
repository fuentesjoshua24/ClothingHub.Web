import worker, { Env } from './worker';

describe('Cloudflare worker', () => {
  let forwarded: Request | undefined;
  const assets = { fetch: vi.fn(async () => new Response('asset')) };
  const env = (overrides: Partial<Env> = {}): Env => ({
    ASSETS: assets,
    API_ORIGIN: 'https://api.example.test',
    PROXY_SECRET: 'proxy-secret',
    ...overrides,
  });

  beforeEach(() => {
    forwarded = undefined;
    assets.fetch.mockClear();
    vi.stubGlobal('fetch', vi.fn(async (request: Request) => {
      forwarded = request;
      return new Response('api');
    }));
  });

  afterEach(() => vi.unstubAllGlobals());

  it('serves non-API paths from static assets', async () => {
    await worker.fetch(new Request('https://web.example.test/account'), env());
    expect(assets.fetch).toHaveBeenCalled();
    expect(forwarded).toBeUndefined();
  });

  it('proxies /api requests to the API origin, keeping path and query', async () => {
    await worker.fetch(new Request('https://web.example.test/api/admin/users?page=2'), env());
    expect(forwarded?.url).toBe('https://api.example.test/api/admin/users?page=2');
  });

  it('forwards the visitor IP with the proxy secret and strips spoofed copies', async () => {
    const request = new Request('https://web.example.test/api/auth/login', {
      method: 'POST',
      body: '{}',
      headers: {
        'CF-Connecting-IP': '203.0.113.9',
        'X-ClothingHub-Client-IP': '1.2.3.4',
        'X-ClothingHub-Proxy-Secret': 'guess',
        Cookie: 'clothinghub_auth=abc',
      },
    });

    await worker.fetch(request, env());

    expect(forwarded?.method).toBe('POST');
    expect(forwarded?.headers.get('X-ClothingHub-Client-IP')).toBe('203.0.113.9');
    expect(forwarded?.headers.get('X-ClothingHub-Proxy-Secret')).toBe('proxy-secret');
    expect(forwarded?.headers.get('Cookie')).toBe('clothinghub_auth=abc');
  });

  it('does not send client IP headers when no proxy secret is configured', async () => {
    const request = new Request('https://web.example.test/api/users/me', {
      headers: { 'CF-Connecting-IP': '203.0.113.9', 'X-ClothingHub-Client-IP': '1.2.3.4' },
    });

    await worker.fetch(request, env({ PROXY_SECRET: undefined }));

    expect(forwarded?.headers.has('X-ClothingHub-Client-IP')).toBe(false);
    expect(forwarded?.headers.has('X-ClothingHub-Proxy-Secret')).toBe(false);
  });

  it('refuses a non-HTTPS API origin', async () => {
    const response = await worker.fetch(new Request('https://web.example.test/api/x'), env({ API_ORIGIN: 'http://api.example.test' }));
    expect(response.status).toBe(500);
    expect(forwarded).toBeUndefined();
  });
});

describe('Cloudflare worker – SEO (PRD Q7)', () => {
  const shell = '<!doctype html><html><head><title>ClothingHub</title>\n  <meta name="description" content="default"></head><body></body></html>';
  let apiResponse: Response | Error;
  let apiUrl: string | undefined;
  const assets = { fetch: vi.fn(async () => new Response(shell, { headers: { 'Content-Type': 'text/html', 'Content-Security-Policy': "default-src 'self'" } })) };
  const env: Env = { ASSETS: assets, API_ORIGIN: 'https://api.example.test' };

  beforeEach(() => {
    apiUrl = undefined;
    assets.fetch.mockClear();
    vi.stubGlobal('fetch', vi.fn(async (request: Request) => {
      apiUrl = request.url;
      expect(request.headers.has('Cookie')).toBe(false); // public data only
      if (apiResponse instanceof Error) throw apiResponse;
      return apiResponse.clone();
    }));
  });

  afterEach(() => vi.unstubAllGlobals());

  const product = {
    path: '/p/linen-shirt', title: 'Linen Shirt <Sale>', description: 'Breathable "linen".', imageUrl: '/api/media/products/a.png',
    type: 'product', product: { price: 1299, maxPrice: 1299, currency: 'PHP', inStock: true, brand: 'Hub', rating: 4.5, reviewCount: 2 },
  };

  it('writes the title, description, canonical URL, Open Graph tags and product data into the page', async () => {
    apiResponse = Response.json(product);
    const response = await worker.fetch(new Request('https://shop.example.test/p/linen-shirt', { headers: { Cookie: 'clothinghub_auth=abc' } }), env);
    expect(apiUrl).toBe('https://api.example.test/api/store/seo?path=%2Fp%2Flinen-shirt');
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Security-Policy')).toBe("default-src 'self'"); // asset headers kept
    const html = await response.text();
    expect(html).toContain('<title>Linen Shirt &lt;Sale&gt; · ClothingHub</title>');
    expect(html).toContain('<meta name="description" content="Breathable &quot;linen&quot;.">');
    expect(html).not.toContain('content="default"');
    expect(html).toContain('<link rel="canonical" href="https://shop.example.test/p/linen-shirt">');
    expect(html).toContain('<meta property="og:image" content="https://shop.example.test/api/media/products/a.png">');
    const ld = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/.exec(html)![1]);
    expect(ld.offers).toEqual(expect.objectContaining({ '@type': 'Offer', price: '1299.00', priceCurrency: 'PHP', availability: 'https://schema.org/InStock' }));
    expect(ld.aggregateRating).toEqual({ '@type': 'AggregateRating', ratingValue: '4.50', reviewCount: 2 });
    expect(html).not.toMatch(/<Sale>/); // "<" never reaches the HTML unescaped, not even inside the JSON
  });

  it('answers 404 with noindex for a page that does not exist, and serves the plain app when the API is down', async () => {
    apiResponse = new Response('{}', { status: 404 });
    const missing = await worker.fetch(new Request('https://shop.example.test/c/gone'), env);
    expect(missing.status).toBe(404);
    expect(await missing.text()).toContain('<meta name="robots" content="noindex">');

    apiResponse = new Error('network');
    const down = await worker.fetch(new Request('https://shop.example.test/pages/faq'), env);
    expect(down.status).toBe(200);
    expect(await down.text()).toBe(shell);
  });

  it('leaves other pages to the static assets', async () => {
    apiResponse = Response.json(product);
    await worker.fetch(new Request('https://shop.example.test/account'), env);
    await worker.fetch(new Request('https://shop.example.test/p/Bad_Slug'), env);
    expect(apiUrl).toBeUndefined();
    expect(assets.fetch).toHaveBeenCalledTimes(2);
  });

  it('builds sitemap.xml from the API and robots.txt that hides private areas', async () => {
    apiResponse = Response.json([{ path: '/', lastModified: null }, { path: '/p/linen-shirt', lastModified: '2026-12-02T08:00:00Z' }]);
    const sitemap = await worker.fetch(new Request('https://shop.example.test/sitemap.xml'), env);
    expect(sitemap.headers.get('Content-Type')).toContain('application/xml');
    const xml = await sitemap.text();
    expect(xml).toContain('<url><loc>https://shop.example.test/</loc></url>');
    expect(xml).toContain('<url><loc>https://shop.example.test/p/linen-shirt</loc><lastmod>2026-12-02</lastmod></url>');

    const robots = await (await worker.fetch(new Request('https://shop.example.test/robots.txt'), env)).text();
    expect(robots).toContain('Disallow: /admin');
    expect(robots).toContain('Disallow: /account');
    expect(robots).toContain('Sitemap: https://shop.example.test/sitemap.xml');

    apiResponse = new Response('', { status: 500 });
    expect((await worker.fetch(new Request('https://shop.example.test/sitemap.xml'), env)).status).toBe(503);
  });
});
