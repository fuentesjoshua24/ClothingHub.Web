import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { administrator, API, customer } from '../../../testing/test-users';
import { ApiUser } from '../../core/auth/auth.models';
import { AuthService } from '../../core/auth/auth.service';
import { Account } from './account';

@Component({ template: '' })
class Blank {}

describe('Account', () => {
  let fixture: ComponentFixture<Account>;
  let http: HttpTestingController;
  let el: HTMLElement;

  const setup = async (user: ApiUser, emailDeliveryEnabled = false) => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([{ path: 'login', component: Blank }])],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthService).currentUser.set(user);
    fixture = TestBed.createComponent(Account);
    el = fixture.nativeElement;
    fixture.detectChanges();
    http.expectOne(`${API}/auth/settings`).flush({ requireEmailVerification: false, emailDeliveryEnabled });
    await fixture.whenStable();
    fixture.detectChanges();
  };

  const forms = () => el.querySelectorAll<HTMLFormElement>('form');
  const passwordForm = () => forms()[1];
  const input = (selector: string) => el.querySelector<HTMLInputElement>(selector)!;
  const type = (selector: string, value: string) => {
    input(selector).value = value;
    input(selector).dispatchEvent(new Event('input'));
    input(selector).dispatchEvent(new Event('blur'));
  };
  const fillPassword = (current: string, next: string, confirm = next) => {
    type('#current-password', current);
    type('#new-password', next);
    type('#confirm-password', confirm);
    fixture.detectChanges();
  };
  const submitPassword = () => passwordForm().dispatchEvent(new Event('submit'));

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('greets the customer and shows their sign-in and personal details', async () => {
    await setup(customer);
    expect(el.querySelector('h1')?.textContent).toContain('Hello, Maria');
    expect(el.textContent).toContain(customer.email);
    expect(el.textContent).toContain('Not verified');
    expect(input('#first-name').value).toBe('Maria');
    expect(input('#last-name').value).toBe('Santos');
    expect(input('#phone').value).toBe('0917 123 4567'); // +639171234567 shown in local format
    expect(input('#marketing').checked).toBe(false);
  });

  it('explains that staff verify emails while delivery is not set up', async () => {
    await setup(customer, false);
    expect(el.textContent).toContain('Our team can verify your email address');
    expect(el.textContent).not.toContain('Send verification email');
  });

  it('offers to resend the verification code when delivery is configured', async () => {
    await setup(customer, true);
    [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Send verification code'))!.click();
    const request = http.expectOne(`${API}/auth/resend-verification`);
    expect(request.request.body).toEqual({ email: customer.email });
    request.flush({ message: 'If the account needs verification, a new code has been sent.' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('[role="status"]')?.textContent).toContain('a new code has been sent.');
  });

  it('saves names, mobile number and marketing consent and updates the session user', async () => {
    await setup(customer);
    type('#first-name', ' Maria Clara ');
    type('#phone', '');
    input('#marketing').click();
    fixture.detectChanges();
    forms()[0].dispatchEvent(new Event('submit'));

    const request = http.expectOne(`${API}/users/me`);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ firstName: 'Maria Clara', lastName: 'Santos', phoneNumber: null, marketingOptIn: true });
    request.flush({ ...customer, firstName: 'Maria Clara', phoneNumber: null, marketingOptIn: true });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(TestBed.inject(AuthService).currentUser()?.firstName).toBe('Maria Clara');
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Details saved.');
  });

  it('validates names and the mobile number locally', async () => {
    await setup(customer);
    type('#last-name', '');
    type('#phone', '0917');
    fixture.detectChanges();
    forms()[0].dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(el.textContent).toContain('Last name is required.');
    expect(el.textContent).toContain('Enter a Philippine mobile number');
    http.expectNone(`${API}/users/me`);
  });

  it.each([
    ['customer', customer],
    ['administrator', administrator],
  ])('lets a %s change their password, then signs them out', async (_label, user) => {
    await setup(user);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
    fillPassword('Password123', 'NewPassword456');

    submitPassword();
    const request = http.expectOne(`${API}/auth/change-password`);
    expect(request.request.body).toEqual({ currentPassword: 'Password123', newPassword: 'NewPassword456' });
    request.flush(null, { status: 204, statusText: 'No Content' });
    await fixture.whenStable();

    expect(TestBed.inject(AuthService).currentUser()).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/login'], { replaceUrl: true, queryParams: { passwordChanged: 'true' } });
  });

  it('shows the API message when the current password is wrong and stays signed in', async () => {
    await setup(customer);
    fillPassword('WrongPass1', 'NewPassword456');

    submitPassword();
    http.expectOne(`${API}/auth/change-password`)
      .flush({ title: 'The current password is incorrect.' }, { status: 400, statusText: 'Bad Request' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(el.querySelector('[role="alert"]')?.textContent).toContain('The current password is incorrect.');
    expect(TestBed.inject(AuthService).currentUser()).toEqual(customer);
  });

  it('validates mismatch and policy locally', async () => {
    await setup(customer);
    fillPassword('Password123', 'weakpassword', 'different1');

    submitPassword();
    fixture.detectChanges();

    expect(el.textContent).toContain('at least one letter and one number');
    expect(el.textContent).toContain('Passwords do not match.');
    http.expectNone(`${API}/auth/change-password`);
  });
});
