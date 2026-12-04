import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { administrator, API, productManager } from '../../../../testing/test-users';
import { ApiUser } from '../../../core/auth/auth.models';
import { AuthService } from '../../../core/auth/auth.service';
import { Permissions } from '../../../core/auth/permissions';
import { AdminReview, Banner, CmsPage, Collection } from '../../../core/engagement/engagement.models';
import { AdminNewsletter } from '../newsletter/admin-newsletter';
import { AdminReviews } from '../reviews/admin-reviews';
import { AdminBanners } from './admin-banners';
import { AdminCollections } from './admin-collections';
import { AdminPages } from './admin-pages';

let http: HttpTestingController;

async function settle(fixture: ComponentFixture<unknown>) {
  for (let i = 0; i < 2; i++) {
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
    fixture.detectChanges();
  }
}

function configure(user: ApiUser) {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
  http = TestBed.inject(HttpTestingController);
  TestBed.inject(AuthService).setAuthenticatedSession(user);
}

const button = (el: HTMLElement, text: string) => [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim().startsWith(text));

function setValue(el: HTMLElement, selector: string, value: string) {
  const input = el.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(selector)!;
  input.value = value;
  input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? 'change' : 'input'));
}

const submit = (el: HTMLElement, label: string) => el.querySelector<HTMLFormElement>(`form[aria-label="${label}"]`)!.dispatchEvent(new Event('submit'));

afterEach(() => {
  http.verify();
  vi.unstubAllGlobals();
});

function adminReview(overrides: Partial<AdminReview> = {}): AdminReview {
  return {
    id: 'r-1', productId: 'p-1', productName: 'Oversized Tee', productSlug: 'oversized-tee', rating: 2, title: 'Too thin', body: 'The fabric is see-through.',
    fit: 'RunsSmall', status: 'Pending', customerId: 'c-1', authorName: 'Ana R.', orderNumber: 'CH-261202-ABCDE', createdAt: '2026-12-02T01:00:00Z',
    moderationNote: '', moderatedAt: null, staffReply: null, repliedAt: null, helpfulCount: 0, nextStatuses: ['Approved', 'Rejected'], ...overrides,
  };
}

describe('AdminReviews', () => {
  const render = async (items: AdminReview[]) => {
    configure(productManager);
    const fixture = TestBed.createComponent(AdminReviews);
    fixture.detectChanges();
    const request = http.expectOne((r) => r.url === `${API}/admin/reviews`);
    expect(request.request.params.get('status')).toBe('Pending'); // the queue opens on what needs moderation
    request.flush({ items, page: 1, pageSize: 20, totalCount: items.length });
    await settle(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  };

  it('shows only the moderation actions the API allows and publishes a review', async () => {
    const { fixture, el } = await render([adminReview()]);
    expect([...el.querySelectorAll('.review .actions button')].map((b) => b.textContent?.trim())).toEqual(['Publish', 'Reject', 'Reply']);
    expect(el.querySelector('.meta')?.textContent).toContain('order CH-261202-ABCDE');
    button(el, 'Publish')!.click();
    const request = http.expectOne(`${API}/admin/reviews/r-1/moderate`);
    expect(request.request.body).toEqual({ status: 'Approved', note: null });
    request.flush(adminReview({ status: 'Approved', nextStatuses: ['Hidden'] }));
    await settle(fixture);
    expect(el.querySelector('.badge')?.textContent).toBe('Published');
    expect(button(el, 'Take down')).toBeDefined();
  });

  it('asks for a reason before rejecting, and saves a reply', async () => {
    const { fixture, el } = await render([adminReview()]);
    button(el, 'Reject')!.click();
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('.inline-form .btn-primary')!.click();
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Tell the customer why.');
    setValue(el, '#note-r-1', 'Please describe the product itself.');
    el.querySelector<HTMLButtonElement>('.inline-form .btn-primary')!.click();
    const reject = http.expectOne(`${API}/admin/reviews/r-1/moderate`);
    expect(reject.request.body).toEqual({ status: 'Rejected', note: 'Please describe the product itself.' });
    reject.flush(adminReview({ status: 'Rejected', moderationNote: 'Please describe the product itself.', nextStatuses: ['Approved'] }));
    await settle(fixture);
    expect(el.textContent).toContain('Reason given: Please describe the product itself.');

    button(el, 'Reply')!.click();
    fixture.detectChanges();
    setValue(el, '#reply-r-1', ' Thanks for the feedback. ');
    button(el, 'Save reply')!.click();
    const reply = http.expectOne(`${API}/admin/reviews/r-1/reply`);
    expect(reply.request.body).toEqual({ reply: 'Thanks for the feedback.' });
    reply.flush(adminReview({ status: 'Rejected', staffReply: 'Thanks for the feedback.', nextStatuses: ['Approved'] }));
    await settle(fixture);
    expect(el.querySelector('.reply')?.textContent).toContain('Thanks for the feedback.');
  });
});

function banner(overrides: Partial<Banner> = {}): Banner {
  return {
    id: 'b-1', headline: 'Linen season', subheading: '', linkUrl: '/collections/linen', buttonText: 'Shop linen', imageUrl: null, imageAlt: '',
    placement: 'HomeHero', startsAt: null, endsAt: null, sortOrder: 0, isActive: true, isLive: true, ...overrides,
  };
}

describe('AdminBanners', () => {
  it('checks the link, saves with Philippine days, then offers the image upload', async () => {
    configure(administrator);
    const fixture = TestBed.createComponent(AdminBanners);
    fixture.detectChanges();
    http.expectOne(`${API}/admin/content/banners`).flush([]);
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('No banners yet');

    button(el, 'New banner')!.click();
    fixture.detectChanges();
    setValue(el, '#bn-headline', 'Linen season');
    setValue(el, '#bn-link', 'javascript:alert(1)');
    submit(el, 'Banner');
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('store path');

    setValue(el, '#bn-link', '/collections/linen');
    submit(el, 'Banner');
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('button text');

    setValue(el, '#bn-button', 'Shop linen');
    setValue(el, '#bn-start', '2026-12-05');
    setValue(el, '#bn-end', '2026-12-31');
    submit(el, 'Banner');
    const save = http.expectOne(`${API}/admin/content/banners`);
    expect(save.request.method).toBe('POST');
    expect(save.request.body).toEqual(expect.objectContaining({
      headline: 'Linen season', linkUrl: '/collections/linen', buttonText: 'Shop linen', placement: 'HomeHero',
      startsAt: '2026-12-04T16:00:00.000Z', endsAt: '2026-12-31T16:00:00.000Z', isActive: true,
    }));
    save.flush(banner({ isLive: false, startsAt: '2026-12-04T16:00:00Z', endsAt: '2026-12-31T16:00:00Z' }));
    await settle(fixture);
    http.expectOne(`${API}/admin/content/banners`).flush([banner({ isLive: false })]);
    await settle(fixture);
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Add an image below');
    expect(el.querySelector('#bn-image')).not.toBeNull();

    const input = el.querySelector<HTMLInputElement>('#bn-image')!;
    Object.defineProperty(input, 'files', { value: [new File(['x'], 'linen.png', { type: 'image/png' })] });
    input.dispatchEvent(new Event('change'));
    const upload = http.expectOne(`${API}/admin/content/banners/b-1/image`);
    expect(upload.request.body instanceof FormData).toBe(true);
    upload.flush(banner({ imageUrl: '/api/media/banners/b-1/a.png' }));
    await settle(fixture);
    http.expectOne(`${API}/admin/content/banners`).flush([banner({ imageUrl: '/api/media/banners/b-1/a.png' })]);
    await settle(fixture);
    expect(el.querySelector('.panel-body .thumb')).not.toBeNull();
  });
});

describe('AdminCollections', () => {
  const collection = (overrides: Partial<Collection> = {}): Collection => ({
    id: 'c-1', name: 'Summer linen', slug: 'summer-linen', description: '', isActive: true, showOnHome: true, sortOrder: 0,
    products: [{ id: 'p-1', name: 'Linen Shirt', slug: 'linen-shirt', status: 'Active' }, { id: 'p-2', name: 'Linen Pants', slug: 'linen-pants', status: 'Draft' }],
    ...overrides,
  });

  it('adds, reorders and removes products, and saves them in order', async () => {
    configure(administrator);
    const fixture = TestBed.createComponent(AdminCollections);
    fixture.detectChanges();
    http.expectOne(`${API}/admin/content/collections`).flush([collection()]);
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    button(el, 'Edit')!.click();
    fixture.detectChanges();
    expect(el.querySelector('ol.results')?.textContent).toContain('Draft – not shown in the store');

    setValue(el, '#cl-search', 'tee');
    button(el, 'Search')!.click();
    http.expectOne((r) => r.url === `${API}/admin/products`).flush({
      items: [{ id: 'p-3', name: 'Oversized Tee', code: 'TS001', slug: 'oversized-tee', categoryName: 'Tops', brandName: null, status: 'Active',
        basePrice: 799, compareAtPrice: null, variantCount: 1, activeVariantCount: 1, imageUrl: null, updatedAt: '2026-12-01T00:00:00Z' }],
      page: 1, pageSize: 10, totalCount: 1,
    });
    await settle(fixture);
    el.querySelector<HTMLButtonElement>('[aria-label="Add Oversized Tee"]')!.click();
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('[aria-label="Move Oversized Tee up"]')!.click();
    el.querySelector<HTMLButtonElement>('[aria-label="Remove Linen Pants"]')!.click();
    fixture.detectChanges();
    setValue(el, '#cl-slug', 'Bad Slug');
    submit(el, 'Collection');
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('lower-case');

    setValue(el, '#cl-slug', 'summer-linen');
    submit(el, 'Collection');
    const save = http.expectOne(`${API}/admin/content/collections/c-1`);
    expect(save.request.body).toEqual(expect.objectContaining({ slug: 'summer-linen', showOnHome: true, productIds: ['p-1', 'p-3'] }));
    // p-3 was added last then moved up past p-2, which was then removed.
    save.flush(collection());
    await settle(fixture);
    http.expectOne(`${API}/admin/content/collections`).flush([collection()]);
    await settle(fixture);
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Collection “Summer linen” saved.');
  });
});

describe('AdminPages', () => {
  const page = (overrides: Partial<CmsPage> = {}): CmsPage => ({
    id: 'pg-1', slug: 'faq', title: 'FAQ', body: '', isPublished: false, showInFooter: false, sortOrder: 0, updatedAt: '2026-12-02T01:00:00Z', ...overrides,
  });

  it('previews the Markdown and refuses to publish an empty page', async () => {
    configure(administrator);
    const fixture = TestBed.createComponent(AdminPages);
    fixture.detectChanges();
    http.expectOne(`${API}/admin/content/pages`).flush([]);
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    button(el, 'New page')!.click();
    fixture.detectChanges();
    setValue(el, '#pg-title', 'FAQ');
    setValue(el, '#pg-slug', 'faq');
    const publish = [...el.querySelectorAll<HTMLInputElement>('.checkbox-field input')][0];
    publish.checked = true;
    publish.dispatchEvent(new Event('change'));
    submit(el, 'Page');
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Write the page before publishing it.');

    setValue(el, '#pg-body', '## Delivery\n**Fast** shipping');
    fixture.detectChanges();
    expect(el.querySelector('.preview h3')?.textContent?.trim()).toBe('Delivery');
    expect(el.querySelector('.preview strong')?.textContent).toBe('Fast');
    submit(el, 'Page');
    const save = http.expectOne(`${API}/admin/content/pages`);
    expect(save.request.body).toEqual({ title: 'FAQ', slug: 'faq', body: '## Delivery\n**Fast** shipping', isPublished: true, showInFooter: false, sortOrder: 0 });
    save.flush(page({ body: '## Delivery', isPublished: true }));
    await settle(fixture);
    http.expectOne(`${API}/admin/content/pages`).flush([page({ isPublished: true })]);
    await settle(fixture);
    expect(el.querySelector('[role="status"]')?.textContent).toContain('saved and published');
    expect(el.querySelector('td a')?.getAttribute('href')).toBe('/pages/faq');
  });
});

describe('AdminNewsletter', () => {
  const subscribers = {
    items: [{ id: 's-1', email: 'ana@example.test', status: 'Subscribed', subscribedAt: '2026-12-02T01:00:00Z', unsubscribedAt: null, hasAccount: false }],
    page: 1, pageSize: 50, totalCount: 1,
  };

  it('lets PROMOTION_MANAGE staff export and unsubscribe on request', async () => {
    configure(administrator);
    vi.stubGlobal('confirm', () => true);
    const fixture = TestBed.createComponent(AdminNewsletter);
    fixture.detectChanges();
    http.expectOne((r) => r.url === `${API}/admin/newsletter`).flush(subscribers);
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(button(el, 'Export subscribers')).toBeDefined();
    button(el, 'Unsubscribe')!.click();
    http.expectOne(`${API}/admin/newsletter/s-1/unsubscribe`).flush(null, { status: 204, statusText: 'No Content' });
    await settle(fixture);
    http.expectOne((r) => r.url === `${API}/admin/newsletter`).flush({ ...subscribers, items: [{ ...subscribers.items[0], status: 'Unsubscribed' }] });
    await settle(fixture);
    expect(el.querySelector('[role="status"]')?.textContent).toContain('ana@example.test is unsubscribed.');
    expect(button(el, 'Unsubscribe')).toBeUndefined();
  });

  it('shows the list read-only with PROMOTION_VIEW only', async () => {
    configure({ ...productManager, permissions: [Permissions.PromotionView] });
    const fixture = TestBed.createComponent(AdminNewsletter);
    fixture.detectChanges();
    http.expectOne((r) => r.url === `${API}/admin/newsletter`).flush(subscribers);
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('ana@example.test');
    expect(button(el, 'Export subscribers')).toBeUndefined();
    expect(button(el, 'Unsubscribe')).toBeUndefined();
  });
});
