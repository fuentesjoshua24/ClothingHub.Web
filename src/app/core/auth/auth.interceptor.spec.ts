import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { customer } from '../../../testing/test-users';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';

describe('authInterceptor', () => {
  let http: HttpTestingController;
  let client: HttpClient;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    client = TestBed.inject(HttpClient);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('sends API requests with cookies and no bearer token', () => {
    client.get('http://localhost:5000/api/users/me').subscribe();

    const request = http.expectOne('http://localhost:5000/api/users/me');
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({});
  });

  it('ends the session and goes to login when an authenticated call returns 401', () => {
    const auth = TestBed.inject(AuthService);
    auth.currentUser.set(customer);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    client.get('http://localhost:5000/api/admin/users').subscribe({ error: () => {} });
    http.expectOne('http://localhost:5000/api/admin/users').flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(auth.currentUser()).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/login'], { replaceUrl: true, queryParams: { sessionExpired: 'revoked' } });
  });

  it.each(['/api/auth/login', '/api/users/me', '/api/auth/logout'])(
    'leaves a 401 from %s to the caller',
    (path) => {
      const auth = TestBed.inject(AuthService);
      auth.currentUser.set(customer);
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');

      client.post(`http://localhost:5000${path}`, {}).subscribe({ error: () => {} });
      http.expectOne(`http://localhost:5000${path}`).flush(null, { status: 401, statusText: 'Unauthorized' });

      expect(auth.currentUser()).toEqual(customer);
      expect(navigate).not.toHaveBeenCalled();
    },
  );

  it('does not end the session on 403', () => {
    const auth = TestBed.inject(AuthService);
    auth.currentUser.set(customer);

    client.get('http://localhost:5000/api/admin/users').subscribe({ error: () => {} });
    http.expectOne('http://localhost:5000/api/admin/users').flush(null, { status: 403, statusText: 'Forbidden' });

    expect(auth.currentUser()).toEqual(customer);
  });

  it('does not send credentials to non-API origins', () => {
    client.get('https://other.example.com/data').subscribe();

    const request = http.expectOne('https://other.example.com/data');
    expect(request.request.withCredentials).toBe(false);
    request.flush({});
  });
});
