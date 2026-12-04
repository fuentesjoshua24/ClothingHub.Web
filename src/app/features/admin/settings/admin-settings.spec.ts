import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { API } from '../../../../testing/test-users';
import { StoreSetting } from '../../../core/auth/permissions';
import { AdminSettings } from './admin-settings';

const settings: StoreSetting[] = [
  {
    key: 'returns.window-days', group: 'Returns', label: 'Return window (days)', description: 'Days after delivery.',
    type: 'Integer', value: '7', defaultValue: '7', min: 0, max: 90, updatedAt: null, updatedByEmail: null,
  },
  {
    key: 'payments.cod-enabled', group: 'Payments', label: 'Cash on delivery', description: 'Offer COD.',
    type: 'Boolean', value: 'true', defaultValue: 'true', min: null, max: null,
    updatedAt: '2026-12-01T02:00:00Z', updatedByEmail: 'owner@example.test',
  },
];

describe('AdminSettings', () => {
  let fixture: ComponentFixture<AdminSettings>;
  let http: HttpTestingController;
  let el: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminSettings);
    el = fixture.nativeElement;
    fixture.detectChanges();
    http.expectOne(`${API}/admin/settings`).flush(settings);
    await settle();
  });

  afterEach(() => http.verify());

  async function settle() {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const form = (label: string) => el.querySelector<HTMLFormElement>(`form[aria-label="${label}"]`)!;
  const saveButton = (label: string) => form(label).querySelector<HTMLButtonElement>('button[type="submit"]')!;

  it('shows settings by group with defaults and who changed them last', () => {
    expect([...el.querySelectorAll('h2')].map((h) => h.textContent)).toEqual(['Returns', 'Payments']);
    expect(form('Return window (days)').textContent).toContain('Default: 7');
    expect(form('Cash on delivery').textContent).toContain('owner@example.test');
    expect(saveButton('Return window (days)').disabled).toBe(true); // nothing changed yet
  });

  it('saves a changed number and shows the saved value', async () => {
    const input = el.querySelector<HTMLInputElement>('#setting-returns\\.window-days')!;
    input.value = '14';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    saveButton('Return window (days)').click();

    const request = http.expectOne(`${API}/admin/settings/returns.window-days`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ value: '14' });
    request.flush({ ...settings[0], value: '14', updatedAt: '2026-12-01T03:00:00Z', updatedByEmail: 'owner@example.test' });
    await settle();

    expect(form('Return window (days)').querySelector('[role="status"]')?.textContent).toContain('Saved.');
    expect(saveButton('Return window (days)').disabled).toBe(true);
  });

  it('sends booleans as true/false and shows the API validation message on the row', async () => {
    el.querySelector<HTMLInputElement>('#setting-payments\\.cod-enabled')!.click();
    fixture.detectChanges();
    saveButton('Cash on delivery').click();

    const request = http.expectOne(`${API}/admin/settings/payments.cod-enabled`);
    expect(request.request.body).toEqual({ value: 'false' });
    request.flush({ title: 'Cash on delivery must be true or false.' }, { status: 400, statusText: 'Bad Request' });
    await settle();

    expect(form('Cash on delivery').querySelector('[role="alert"]')?.textContent).toContain('must be true or false');
  });
});
