import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { customer } from '../../../testing/test-users';
import { ApiUser } from '../../core/auth/auth.models';
import { AuthService } from '../../core/auth/auth.service';
import { Home } from './home';

describe('Home', () => {
  const render = (user: ApiUser | null) => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    TestBed.inject(AuthService).currentUser.set(user);
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  const links = (el: HTMLElement) => [...el.querySelectorAll('a')].map((a) => [a.textContent?.trim(), a.getAttribute('href')]);

  it('invites guests to register or sign in', () => {
    const el = render(null);
    expect(links(el)).toEqual([
      ['Create an account', '/login?mode=register'],
      ['Sign in', '/login'],
    ]);
  });

  it('sends signed-in customers to their account', () => {
    expect(links(render(customer))).toEqual([['Go to my account', '/account']]);
  });

  it('shows no products, prices or other sample data before the catalogue exists', () => {
    const el = render(null);
    expect(el.textContent).toContain('No products are listed yet.');
    expect(el.textContent).not.toMatch(/₱|\bPHP\b|\d+%/);
  });
});
