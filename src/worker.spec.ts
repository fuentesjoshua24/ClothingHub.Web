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
