import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { cart, cartLine } from '../../../testing/shopping-fixtures';
import { API } from '../../../testing/test-users';
import { CartService } from './cart.service';

describe('CartService', () => {
  let http: HttpTestingController;
  let service: CartService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(CartService);
  });
  afterEach(() => http.verify());

  it('shares one request between parallel loads', async () => {
    const a = service.load();
    const b = service.load();
    http.expectOne(`${API}/cart`).flush(cart());
    expect(await a).toEqual(await b);
    expect(service.count()).toBe(2);
  });

  it('remembers a one-time notice until the customer changes that line', async () => {
    const reduced = cartLine({ quantity: 2, issue: 'QuantityReduced', message: 'Only 2 left, so we lowered the quantity.' });
    const first = service.load();
    http.expectOne(`${API}/cart`).flush(cart({ lines: [reduced] }));
    await first;
    const second = service.load(); // e.g. the bag page loading right after the header
    http.expectOne(`${API}/cart`).flush(cart({ lines: [cartLine({ quantity: 2 })] }));
    await second;
    expect(service.notice('line-1')?.message).toBe('Only 2 left, so we lowered the quantity.');

    const update = service.update('line-1', 1);
    expect(service.notice('line-1')).toBeNull();
    http.expectOne(`${API}/cart/items/line-1`).flush(cart({ lines: [cartLine({ quantity: 1 })] }));
    await update;
    expect(service.notice('line-1')).toBeNull();
  });

  it('does not remember sold-out notices after a restock', async () => {
    const soldOut = service.load();
    http.expectOne(`${API}/cart`).flush(cart({ lines: [cartLine({ issue: 'SoldOut', message: 'Sold out. Remove it to continue.' })] }));
    await soldOut;
    expect(service.notice('line-1')?.issue).toBe('SoldOut');
    const restocked = service.load();
    http.expectOne(`${API}/cart`).flush(cart());
    await restocked;
    expect(service.notice('line-1')).toBeNull();
  });
});
