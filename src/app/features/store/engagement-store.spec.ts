import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { card } from '../../../testing/store-fixtures';
import { API, customer } from '../../../testing/test-users';
import { ApiUser } from '../../core/auth/auth.models';
import { AuthService } from '../../core/auth/auth.service';
import { AppNotification, MyReview, ProductReviews as ReviewsData, Review } from '../../core/engagement/engagement.models';
import { StoreHome } from '../../core/store/store.models';
import { AccountNotifications } from '../account/account-notifications';
import { AccountReviews } from '../account/account-reviews';
import { Home } from '../home/home';
import { CmsPageView } from './cms-page';
import { CollectionPage } from './collection-page';
import { NewsletterSignup } from './newsletter-signup';
import { ProductCard } from './product-card';
import { ProductReviews } from './product-reviews';
import { UnsubscribePage } from './unsubscribe-page';

let http: HttpTestingController;

async function settle(fixture: ComponentFixture<unknown>) {
  for (let i = 0; i < 2; i++) {
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
    fixture.detectChanges();
  }
}

function configure(user: ApiUser | null = null, route: object = {}) {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), ...(Object.keys(route).length ? [{ provide: ActivatedRoute, useValue: route }] : [])],
  });
  http = TestBed.inject(HttpTestingController);
  const auth = TestBed.inject(AuthService);
  if (user) auth.setAuthenticatedSession(user);
  else auth.clearSession();
}

const button = (el: HTMLElement, text: string) => [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim().startsWith(text));

function setValue(el: HTMLElement, selector: string, value: string) {
  const input = el.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(selector)!;
  input.value = value;
  input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? 'change' : 'input'));
}

function review(overrides: Partial<Review> = {}): Review {
  return {
    id: 'r-1', rating: 5, title: 'Great tee', body: 'Soft cotton, fits as expected.', fit: 'TrueToSize', authorName: 'Ana R.',
    createdAt: '2026-12-02T01:00:00Z', helpfulCount: 0, votedByMe: false, isMine: false, staffReply: null, repliedAt: null, ...overrides,
  };
}

function reviewsData(overrides: Partial<ReviewsData> = {}): ReviewsData {
  return {
    summary: { average: 4.5, count: 2, distribution: [1, 1, 0, 0, 0], runsSmall: 0, trueToSize: 2, runsLarge: 0 },
    reviews: { items: [review(), review({ id: 'r-2', rating: 4, title: 'Nice', staffReply: 'Thank you!' })], page: 1, pageSize: 10, totalCount: 2 },
    me: { signedIn: false, canReview: false, reason: 'Sign in to write a review.', myReview: null },
    ...overrides,
  };
}

const reviewsRequest = () => http.expectOne((r) => r.url === `${API}/store/products/oversized-tee/reviews`);

afterEach(() => http?.verify());

describe('ProductReviews', () => {
  const render = async (user: ApiUser | null, data: ReviewsData) => {
    configure(user);
    const fixture = TestBed.createComponent(ProductReviews);
    fixture.componentRef.setInput('productId', 'p-1');
    fixture.componentRef.setInput('slug', 'oversized-tee');
    fixture.detectChanges();
    const request = reviewsRequest();
    expect(request.request.params.get('page')).toBe('1');
    request.flush(data);
    await settle(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  };

  it('shows the summary, the breakdown, fit and approved reviews with store replies', async () => {
    const { el } = await render(null, reviewsData());
    expect(el.querySelector('.score')?.textContent).toBe('4.5');
    expect(el.querySelector('.average [role="img"]')?.getAttribute('aria-label')).toBe('4.5 out of 5 stars');
    expect([...el.querySelectorAll('.bars li')].map((li) => [li.querySelector('.bar-label')?.textContent, li.querySelector('.bar-count')?.textContent])).toEqual([
      ['5 stars', '1'], ['4 stars', '1'], ['3 stars', '0'], ['2 stars', '0'], ['1 star', '0'],
    ]);
    expect(el.querySelector('.fit-summary')?.textContent).toContain('most say true to size (2 of 2)');
    expect(el.querySelectorAll('.review')).toHaveLength(2);
    expect(el.querySelector('.reply')?.textContent).toContain('Thank you!');
    expect(el.textContent).toContain('Verified buyer');
    expect(button(el, 'Helpful')).toBeUndefined(); // guests cannot vote
    expect(el.querySelector('.write a')?.getAttribute('href')).toBe('/login?returnUrl=%2Fp%2Foversized-tee');
  });

  it('says when there are no reviews yet', async () => {
    const { el } = await render(null, reviewsData({
      summary: { average: null, count: 0, distribution: [0, 0, 0, 0, 0], runsSmall: 0, trueToSize: 0, runsLarge: 0 },
      reviews: { items: [], page: 1, pageSize: 10, totalCount: 0 },
    }));
    expect(el.textContent).toContain('No reviews yet.');
    expect(el.querySelector('#review-sort')).toBeNull();
  });

  it('lets a verified buyer write a review, checking it first', async () => {
    const { fixture, el } = await render(customer, reviewsData({ me: { signedIn: true, canReview: true, reason: null, myReview: null } }));
    button(el, 'Write a review')!.click();
    fixture.detectChanges();
    el.querySelector<HTMLFormElement>('.review-form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Choose a rating');

    el.querySelectorAll<HTMLInputElement>('.star-choice input')[3].dispatchEvent(new Event('change'));
    setValue(el, '#review-title', 'Lovely');
    setValue(el, '#review-body', 'Short');
    el.querySelector<HTMLFormElement>('.review-form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('at least 10 characters');
    expect(el.querySelector('.chosen')?.textContent).toBe('4 of 5');

    setValue(el, '#review-body', 'Soft and true to size.');
    setValue(el, '#review-fit', 'RunsSmall');
    el.querySelector<HTMLFormElement>('.review-form')!.dispatchEvent(new Event('submit'));
    const post = http.expectOne(`${API}/account/reviews`);
    expect(post.request.body).toEqual({ productId: 'p-1', rating: 4, title: 'Lovely', body: 'Soft and true to size.', fit: 'RunsSmall' });
    post.flush({});
    await settle(fixture);
    reviewsRequest().flush(reviewsData({ me: { signedIn: true, canReview: false, reason: 'You have already reviewed this product.', myReview: myReview() } }));
    await settle(fixture);
    expect(el.querySelector('[role="status"]')?.textContent).toContain('will appear once we have checked it');
    expect(el.querySelector('.write')?.textContent).toContain('Waiting for approval');
  });

  it('records a helpful vote once and hides the button on the shopper’s own review', async () => {
    const { fixture, el } = await render(customer, reviewsData({
      me: { signedIn: true, canReview: false, reason: 'Only customers who received this product can review it.', myReview: null },
      reviews: { items: [review(), review({ id: 'r-2', isMine: true })], page: 1, pageSize: 10, totalCount: 2 },
    }));
    expect(el.querySelectorAll('.helpful button')).toHaveLength(1);
    expect(el.querySelector('.write')?.textContent).toContain('Only customers who received this product');
    button(el, 'Helpful')!.click();
    http.expectOne(`${API}/reviews/r-1/helpful`).flush({ helpfulCount: 4 });
    await settle(fixture);
    expect(el.querySelector('.helpful')?.textContent).toContain('4 found this helpful');
    expect(el.querySelector('.helpful')?.textContent).toContain('You found this helpful');
  });

  it('reloads in the chosen order', async () => {
    const { fixture, el } = await render(null, reviewsData());
    setValue(el, '#review-sort', 'lowest');
    const request = reviewsRequest();
    expect(request.request.params.get('sort')).toBe('lowest');
    request.flush(reviewsData());
    await settle(fixture);
  });
});

function myReview(overrides: Partial<MyReview> = {}): MyReview {
  return {
    id: 'r-9', productId: 'p-1', productName: 'Oversized Tee', productSlug: 'oversized-tee', imageUrl: null, rating: 4, title: 'Lovely',
    body: 'Soft and true to size.', fit: null, status: 'Pending', moderationNote: '', staffReply: null, createdAt: '2026-12-02T02:00:00Z', ...overrides,
  };
}

describe('ProductCard rating', () => {
  it('shows stars and the review count only when the product has reviews', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    http = undefined as unknown as HttpTestingController;
    const fixture = TestBed.createComponent(ProductCard);
    fixture.componentRef.setInput('product', card({ rating: 4.5, reviewCount: 12 }));
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[role="img"]')?.getAttribute('aria-label')).toBe('4.5 out of 5 stars, 12 reviews');
    fixture.componentRef.setInput('product', card());
    fixture.detectChanges();
    expect(el.querySelector('app-star-rating')).toBeNull();
  });
});

describe('Home banners and collections', () => {
  const home = (overrides: Partial<StoreHome> = {}): StoreHome => ({
    categories: [], newArrivals: [card()], featured: [], bestSellers: [], banners: [], collections: [], ...overrides,
  });

  it('replaces the welcome with live hero banners, steps through them, and shows strips and collections', async () => {
    configure();
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    http.expectOne(`${API}/store/home`).flush(home({
      banners: [
        { id: 'b1', headline: 'Linen season', subheading: 'Light layers', linkUrl: '/collections/linen', buttonText: 'Shop linen', imageUrl: '/api/media/banners/a.png', imageAlt: 'Linen shirts', placement: 'HomeHero' },
        { id: 'b2', headline: 'Payday sale', subheading: '', linkUrl: 'https://example.com/sale', buttonText: 'See the sale', imageUrl: null, imageAlt: '', placement: 'HomeHero' },
        { id: 'b3', headline: 'Free delivery over ₱2,000', subheading: '', linkUrl: '', buttonText: '', imageUrl: null, imageAlt: '', placement: 'HomeStrip' },
      ],
      collections: [{ name: 'Summer linen', slug: 'summer-linen', description: 'Breathable picks', products: [card({ id: 'c1' })] }],
    }));
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.hero')).toBeNull();
    expect(el.querySelector('.banner-hero h2')?.textContent).toBe('Linen season');
    expect(el.querySelector('.banner-hero img')?.getAttribute('alt')).toBe('Linen shirts');
    expect(el.querySelector('.banner-hero a')?.getAttribute('href')).toBe('/collections/linen');
    el.querySelector<HTMLButtonElement>('[aria-label="Next banner"]')!.click();
    fixture.detectChanges();
    expect(el.querySelector('.banner-hero h2')?.textContent).toBe('Payday sale');
    expect(el.querySelector('.banner-hero a')?.getAttribute('href')).toBe('https://example.com/sale');
    expect(el.querySelector('.banner-strip .strip-title')?.textContent).toBe('Free delivery over ₱2,000');
    expect(el.querySelector('.banner-strip a')).toBeNull(); // no link, no button
    const section = el.querySelector('[aria-labelledby="collection-summer-linen"]')!;
    expect(section.querySelector('h2')?.textContent).toBe('Summer linen');
    expect(section.querySelector('.section-head a')?.getAttribute('href')).toBe('/collections/summer-linen');
  });
});

describe('Collection and information pages', () => {
  const route = (slug: string) => ({ paramMap: new BehaviorSubject(convertToParamMap({ slug })) });

  it('shows a collection and its products', async () => {
    configure(null, route('summer-linen'));
    const fixture = TestBed.createComponent(CollectionPage);
    fixture.detectChanges();
    http.expectOne(`${API}/store/collections/summer-linen`).flush({ name: 'Summer linen', slug: 'summer-linen', description: 'Breathable', products: [card()] });
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toBe('Summer linen');
    expect(el.querySelectorAll('app-product-card')).toHaveLength(1);
  });

  it('says when a collection or page does not exist', async () => {
    configure(null, route('gone'));
    const collection = TestBed.createComponent(CollectionPage);
    collection.detectChanges();
    http.expectOne(`${API}/store/collections/gone`).flush({ title: 'Collection not found.' }, { status: 404, statusText: 'Not Found' });
    await settle(collection);
    expect((collection.nativeElement as HTMLElement).querySelector('h1')?.textContent).toBe('Collection not found');

    const page = TestBed.createComponent(CmsPageView);
    page.detectChanges();
    http.expectOne(`${API}/store/pages/gone`).flush({ title: 'Page not found.' }, { status: 404, statusText: 'Not Found' });
    await settle(page);
    expect((page.nativeElement as HTMLElement).querySelector('h1')?.textContent).toBe('Page not found');
  });

  it('renders a published page from Markdown', async () => {
    configure(null, route('faq'));
    const fixture = TestBed.createComponent(CmsPageView);
    fixture.detectChanges();
    http.expectOne(`${API}/store/pages/faq`).flush({ slug: 'faq', title: 'FAQ', body: '## Delivery\n- **Metro Manila**: 1–2 days', updatedAt: '2026-12-02T01:00:00Z' });
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toBe('FAQ');
    expect(el.querySelector('app-markdown-view h3')?.textContent?.trim()).toBe('Delivery');
    expect(el.querySelector('app-markdown-view li strong')?.textContent).toBe('Metro Manila');
  });
});

describe('Newsletter', () => {
  it('needs a valid email and consent, then confirms without saying whether the address was new', async () => {
    configure();
    const fixture = TestBed.createComponent(NewsletterSignup);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const submit = () => el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    setValue(el, '#newsletter-email', 'not-an-email');
    submit();
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('valid email');
    setValue(el, '#newsletter-email', ' ana@example.test ');
    submit();
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Tick the box');

    const consent = el.querySelector<HTMLInputElement>('.consent input')!;
    consent.checked = true;
    consent.dispatchEvent(new Event('change'));
    submit();
    const request = http.expectOne(`${API}/newsletter/subscribe`);
    expect(request.request.body).toEqual({ email: 'ana@example.test', consent: true });
    request.flush(null, { status: 202, statusText: 'Accepted' });
    await settle(fixture);
    expect(el.querySelector('[role="status"]')?.textContent).toContain("You're on the list");
  });

  const unsubscribe = async (fragment: string | null) => {
    configure(null, { snapshot: { fragment } });
    const fixture = TestBed.createComponent(UnsubscribePage);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  };

  it('unsubscribes with the token from the link after the customer confirms', async () => {
    const { fixture, el } = await unsubscribe('token=abc123');
    button(el, 'Unsubscribe')!.click();
    const request = http.expectOne(`${API}/newsletter/unsubscribe`);
    expect(request.request.body).toEqual({ token: 'abc123' });
    request.flush(null, { status: 204, statusText: 'No Content' });
    await settle(fixture);
    expect(el.querySelector('[role="status"]')?.textContent).toContain('You are unsubscribed');
  });

  it('explains an invalid or incomplete link', async () => {
    const { fixture, el } = await unsubscribe('token=old');
    button(el, 'Unsubscribe')!.click();
    http.expectOne(`${API}/newsletter/unsubscribe`).flush({ title: 'Not valid' }, { status: 404, statusText: 'Not Found' });
    await settle(fixture);
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('not valid');
  });

  it('explains an incomplete link without calling the API', async () => {
    const { el } = await unsubscribe(null);
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('incomplete');
    expect(button(el, 'Unsubscribe')).toBeUndefined();
  });
});

describe('Account notifications and reviews', () => {
  const notification = (overrides: Partial<AppNotification> = {}): AppNotification => ({
    id: 'n-1', kind: 'Order', title: 'Order CH-261202-ABCDE has shipped', body: 'Your order is on its way.', link: '/orders/CH-261202-ABCDE',
    createdAt: '2026-12-02T03:00:00Z', isRead: false, ...overrides,
  });

  it('lists notifications, opens one (marking it read) and marks all read', async () => {
    configure(customer);
    const fixture = TestBed.createComponent(AccountNotifications);
    fixture.detectChanges();
    const list = (r: TestRequest) => r.flush({ items: [notification(), notification({ id: 'n-2', isRead: true, title: 'Older' })], page: 1, pageSize: 20, totalCount: 2, unreadCount: 1 });
    list(http.expectOne((r) => r.url === `${API}/account/notifications`));
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('.notification')).toHaveLength(2);
    expect(el.querySelector('.unread .badge')?.textContent).toBe('New');

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    el.querySelector<HTMLButtonElement>('.notification')!.click();
    http.expectOne(`${API}/account/notifications/n-1/read`).flush(null, { status: 204, statusText: 'No Content' });
    await settle(fixture);
    expect(navigate).toHaveBeenCalledWith('/orders/CH-261202-ABCDE');
  });

  it('marks every notification read', async () => {
    configure(customer);
    const fixture = TestBed.createComponent(AccountNotifications);
    fixture.detectChanges();
    http.expectOne((r) => r.url === `${API}/account/notifications`).flush({ items: [notification()], page: 1, pageSize: 20, totalCount: 1, unreadCount: 1 });
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    button(el, 'Mark all as read')!.click();
    http.expectOne(`${API}/account/notifications/read-all`).flush(null, { status: 204, statusText: 'No Content' });
    await settle(fixture);
    expect(el.querySelector('.unread')).toBeNull();
    expect(button(el, 'Mark all as read')).toBeUndefined();
  });

  it('lists the customer’s reviews with their status and deletes one', async () => {
    configure(customer);
    vi.stubGlobal('confirm', () => true);
    const fixture = TestBed.createComponent(AccountReviews);
    fixture.detectChanges();
    http.expectOne(`${API}/account/reviews`).flush([myReview({ status: 'Rejected', moderationNote: 'Please describe the product.' })]);
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.badge')?.textContent).toBe('Not published');
    expect(el.textContent).toContain('Note from us: Please describe the product.');
    button(el, 'Delete review')!.click();
    http.expectOne(`${API}/account/reviews/r-9`).flush(null, { status: 204, statusText: 'No Content' });
    await settle(fixture);
    expect(el.textContent).toContain('You have not reviewed anything yet.');
    vi.unstubAllGlobals();
  });
});
