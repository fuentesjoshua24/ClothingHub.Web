import { parseResetPasswordFragment, safeReturnUrl } from './login';

describe('safeReturnUrl', () => {
  it('accepts in-app paths', () => {
    expect(safeReturnUrl('/admin/users')).toBe('/admin/users');
  });

  it('rejects external or protocol-relative URLs', () => {
    expect(safeReturnUrl('https://evil.example')).toBe('/');
    expect(safeReturnUrl('//evil.example')).toBe('/');
    expect(safeReturnUrl(null)).toBe('/');
    expect(safeReturnUrl(null, '/admin')).toBe('/admin');
  });
});

describe('parseResetPasswordFragment', () => {
  it('reads and decodes the API password reset link fragment', () => {
    expect(parseResetPasswordFragment('#email=user%2Btest%40example.com&token=token_value')).toEqual({
      email: 'user+test@example.com',
      token: 'token_value',
    });
  });

  it('returns null when the fragment does not contain both reset values', () => {
    expect(parseResetPasswordFragment('#email=user%40example.com')).toBeNull();
  });
});
