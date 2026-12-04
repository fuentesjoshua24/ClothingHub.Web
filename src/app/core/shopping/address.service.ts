import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { Address, Region, SaveAddress } from './shopping.models';

/** The signed-in customer's address book, and the public list of Philippine regions. */
@Injectable({ providedIn: 'root' })
export class AddressService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl.replace(/\/$/, '');

  regions() {
    return this.http.get<Region[]>(`${this.api}/api/store/regions`);
  }

  list() {
    return this.http.get<Address[]>(`${this.api}/api/account/addresses`);
  }

  save(request: SaveAddress, id?: string) {
    return id
      ? this.http.put<Address>(`${this.api}/api/account/addresses/${id}`, request)
      : this.http.post<Address>(`${this.api}/api/account/addresses`, request);
  }

  makeDefault(id: string) {
    return this.http.post<Address>(`${this.api}/api/account/addresses/${id}/default`, {});
  }

  delete(id: string) {
    return this.http.delete<void>(`${this.api}/api/account/addresses/${id}`);
  }
}
