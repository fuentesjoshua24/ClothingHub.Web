import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AccountStatus, AccountStatuses, formatPhone, NAME_MAX_LENGTH } from '../../../core/auth/auth.models';
import { AuthService } from '../../../core/auth/auth.service';
import { Permissions } from '../../../core/auth/permissions';
import { formatPeso } from '../../../core/catalog/catalog.models';
import { ORDER_STATUS_LABELS, orderStatusClass } from '../../../core/checkout/checkout.models';
import { apiErrorMessage } from '../../../core/http/api-error';
import { CustomerDetail } from '../../../core/orders/orders.models';
import { CustomersService } from '../../../core/orders/orders.service';
import { formatAddress } from '../../../core/shopping/shopping.models';
import { philippineMobile } from '../../../shared/validators/phone.validators';

const nameValidators = [Validators.required, Validators.pattern(/\S/), Validators.maxLength(NAME_MAX_LENGTH)];

/**
 * One customer (CUSTOMER_VIEW): profile, addresses, recent orders, lifetime spend and internal notes. Editing and notes
 * need CUSTOMER_UPDATE; suspending or banning needs CUSTOMER_SUSPEND. The API refuses changes to staff accounts unless
 * the user is a super administrator, and to one's own account.
 */
@Component({
  selector: 'app-admin-customer-detail',
  imports: [DatePipe, ReactiveFormsModule, RouterLink],
  templateUrl: './admin-customer-detail.html',
  styleUrl: './admin-customer-detail.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminCustomerDetail implements OnInit {
  private readonly customers = inject(CustomersService);
  private readonly route = inject(ActivatedRoute);
  private readonly auth = inject(AuthService);

  readonly formatPeso = formatPeso;
  readonly formatPhone = formatPhone;
  readonly formatAddress = formatAddress;
  readonly statusLabels = ORDER_STATUS_LABELS;
  readonly orderStatusClass = orderStatusClass;
  readonly statuses = AccountStatuses;

  readonly data = signal<CustomerDetail | null>(null);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly actionError = signal('');
  readonly message = signal('');
  readonly editing = signal(false);

  private readonly can = computed(() => {
    this.auth.currentUser();
    return {
      update: this.auth.hasPermission(Permissions.CustomerUpdate),
      suspend: this.auth.hasPermission(Permissions.CustomerSuspend),
      orders: this.auth.hasPermission(Permissions.OrderView),
    };
  });
  readonly canUpdate = computed(() => this.can().update);
  readonly canSuspend = computed(() => this.can().suspend);
  readonly canViewOrders = computed(() => this.can().orders);

  readonly profile = new FormGroup({
    firstName: new FormControl('', { nonNullable: true, validators: nameValidators }),
    lastName: new FormControl('', { nonNullable: true, validators: nameValidators }),
    phoneNumber: new FormControl('', { nonNullable: true, validators: [philippineMobile] }),
    marketingOptIn: new FormControl(false, { nonNullable: true }),
  });
  readonly note = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/\S/), Validators.maxLength(1000)] });
  readonly status = new FormControl<AccountStatus>('Active', { nonNullable: true });
  /** yyyy-MM-dd: suspended until the end of this day (Philippine time). */
  readonly suspendUntil = new FormControl('', { nonNullable: true });

  private get id(): string {
    return this.route.snapshot.paramMap.get('id') ?? '';
  }

  async ngOnInit(): Promise<void> {
    try {
      this.apply(await firstValueFrom(this.customers.get(this.id)));
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load the customer.', { 404: 'This customer does not exist.' }));
    } finally {
      this.loading.set(false);
    }
  }

  edit(): void {
    const c = this.data()!;
    this.profile.reset({
      firstName: c.customer.firstName, lastName: c.customer.lastName, phoneNumber: c.customer.phoneNumber ?? '', marketingOptIn: c.marketingOptIn,
    });
    this.actionError.set('');
    this.editing.set(true);
  }

  async saveProfile(): Promise<void> {
    if (this.profile.invalid) {
      this.actionError.set(this.profile.controls.phoneNumber.invalid ? 'Enter a Philippine mobile number, e.g. 0917 123 4567.' : 'Enter the first and last name.');
      return;
    }
    const v = this.profile.getRawValue();
    await this.run(() => this.customers.update(this.id, {
      firstName: v.firstName.trim(), lastName: v.lastName.trim(), phoneNumber: v.phoneNumber.trim() || null, marketingOptIn: v.marketingOptIn,
    }), 'Profile saved.', () => this.editing.set(false));
  }

  async addNote(): Promise<void> {
    if (this.note.invalid) {
      this.actionError.set('Write a note (at most 1,000 characters).');
      return;
    }
    await this.run(() => this.customers.addNote(this.id, this.note.value.trim()), 'Note added.', () => this.note.reset());
  }

  async saveStatus(): Promise<void> {
    const status = this.status.value;
    let until: string | null = null;
    if (status === 'Suspended') {
      if (!this.suspendUntil.value) {
        this.actionError.set('Choose the last day of the suspension.');
        return;
      }
      until = new Date(`${this.suspendUntil.value}T23:59:59+08:00`).toISOString();
    }
    await this.run(() => this.customers.setStatus(this.id, status, until), `Status set to ${status}.`, () => undefined);
  }

  private async run(call: () => ReturnType<CustomersService['get']>, message: string, after: () => void): Promise<void> {
    this.busy.set(true);
    this.actionError.set('');
    this.message.set('');
    try {
      this.apply(await firstValueFrom(call()));
      after();
      this.message.set(message);
    } catch (error: unknown) {
      // The API says why (own account, staff account, missing permission).
      this.actionError.set(apiErrorMessage(error, 'Unable to save.'));
    } finally {
      this.busy.set(false);
    }
  }

  private apply(detail: CustomerDetail): void {
    this.data.set(detail);
    this.status.setValue(detail.customer.status);
    this.suspendUntil.setValue(detail.customer.suspendedUntil ? new Date(new Date(detail.customer.suspendedUntil).getTime() + 8 * 3600_000).toISOString().slice(0, 10) : '');
  }
}
