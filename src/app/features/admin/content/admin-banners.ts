import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { mediaUrl } from '../../../core/catalog/catalog.models';
import { Banner, isSafeLink, PLACEMENT_LABELS, SaveBanner } from '../../../core/engagement/engagement.models';
import { ContentAdminService } from '../../../core/engagement/engagement.service';
import { apiErrorMessage } from '../../../core/http/api-error';
import { BannerPlacement } from '../../../core/store/store.models';
import { phDate, phDayAfter, phDayStart } from '../promotions/admin-promotions';
import { ContentTabs } from './content-tabs';

/**
 * Campaign banners (PRD §10, CONTENT_MANAGE): headline, optional text, link and image, placement on the home page and
 * an optional schedule in Philippine days. The store shows a banner only while it is active and inside its schedule.
 */
@Component({
  selector: 'app-admin-banners',
  imports: [ReactiveFormsModule, ContentTabs],
  template: `
    <header class="page-header heading-row">
      <div>
        <p class="eyebrow">Marketing</p>
        <h1>Content</h1>
        <p>Banners on the home page. Text sits on a white panel, so any photo works; add an image after saving.</p>
      </div>
      @if (editing() === null) { <button class="btn btn-primary" type="button" (click)="open()">New banner</button> }
    </header>
    <app-content-tabs />

    @if (message()) { <p class="alert alert-success" role="status">{{ message() }}</p> }
    @if (error()) { <p class="alert" role="alert">{{ error() }}</p> }

    @if (editing() !== null) {
      <article class="panel">
        <div class="panel-header"><div><h2>{{ editing() ? 'Edit banner' : 'New banner' }}</h2></div></div>
        <form class="panel-body content-form" [formGroup]="form" (ngSubmit)="save()" aria-label="Banner" novalidate>
          @if (formError()) { <p class="alert wide" role="alert">{{ formError() }}</p> }
          <div class="form-field wide"><label for="bn-headline">Headline</label><input id="bn-headline" type="text" formControlName="headline" maxlength="80" /></div>
          <div class="form-field wide"><label for="bn-sub">Text <span class="optional">(optional)</span></label><input id="bn-sub" type="text" formControlName="subheading" maxlength="200" /></div>
          <div class="form-field"><label for="bn-link">Link <span class="optional">(store path like /c/women, or https://…)</span></label>
            <input id="bn-link" type="text" formControlName="linkUrl" maxlength="300" placeholder="/collections/summer" /></div>
          <div class="form-field"><label for="bn-button">Button text</label><input id="bn-button" type="text" formControlName="buttonText" maxlength="30" placeholder="Shop now" /></div>
          <div class="form-field"><label for="bn-place">Placement</label>
            <select id="bn-place" formControlName="placement">@for (p of placements; track p) { <option [value]="p">{{ placementLabels[p] }}</option> }</select></div>
          <div class="form-field"><label for="bn-alt">Image description <span class="optional">(for screen readers)</span></label>
            <input id="bn-alt" type="text" formControlName="imageAlt" maxlength="200" /></div>
          <div class="form-field"><label for="bn-start">First day <span class="optional">(optional)</span></label><input id="bn-start" type="date" formControlName="starts" /></div>
          <div class="form-field"><label for="bn-end">Last day <span class="optional">(optional)</span></label><input id="bn-end" type="date" formControlName="ends" /></div>
          <div class="form-field"><label for="bn-order">Order</label><input id="bn-order" type="number" formControlName="sortOrder" min="0" max="1000" step="1" inputmode="numeric" /></div>
          <label class="checkbox-field"><input type="checkbox" formControlName="isActive" /> Active</label>
          @if (current(); as b) {
            <div class="form-field wide">
              <label for="bn-image">Image <span class="optional">(JPEG, PNG or WebP, up to 5 MB; wide images work best)</span></label>
              @if (b.imageUrl; as url) { <img class="thumb" [src]="mediaUrl(url)" [alt]="b.imageAlt" /> }
              <input id="bn-image" type="file" accept="image/jpeg,image/png,image/webp" (change)="upload($event)" [disabled]="busy()" />
            </div>
          }
          <div class="wide actions">
            <button class="btn btn-primary" type="submit" [disabled]="busy()">Save banner</button>
            <button class="btn btn-secondary" type="button" (click)="editing.set(null)">Close</button>
          </div>
        </form>
      </article>
    }

    <article class="panel">
      <div class="table-wrap">
        <table>
          <thead><tr><th scope="col">Banner</th><th scope="col">Placement</th><th scope="col">Shown</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead>
          <tbody>
            @for (b of list(); track b.id) {
              <tr>
                <td data-label="Banner"><strong>{{ b.headline }}</strong>@if (b.linkUrl) { <small>{{ b.buttonText }} → {{ b.linkUrl }}</small> }
                  @if (!b.imageUrl) { <small>No image</small> }</td>
                <td data-label="Placement">{{ placementLabels[b.placement] }}<small>Order {{ b.sortOrder }}</small></td>
                <td data-label="Shown">
                  <span class="badge" [class.badge-success]="b.isLive">{{ b.isLive ? 'Live now' : b.isActive ? 'Scheduled / ended' : 'Inactive' }}</span>
                  @if (b.startsAt || b.endsAt) { <small>{{ b.startsAt ? phDate(b.startsAt) : '…' }} to {{ b.endsAt ? phDate(b.endsAt, true) : '…' }}</small> }
                </td>
                <td class="actions-cell">
                  <button class="btn btn-secondary btn-sm" type="button" (click)="open(b)">Edit</button>
                  <button class="btn btn-secondary btn-sm" type="button" [disabled]="busy()" (click)="remove(b)">Delete</button>
                </td>
              </tr>
            } @empty {
              <tr><td colspan="4" class="empty">{{ loading() ? 'Loading…' : 'No banners yet. The home page shows its standard welcome.' }}</td></tr>
            }
          </tbody>
        </table>
      </div>
    </article>
  `,
  styleUrl: './content.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminBanners implements OnInit {
  private readonly content = inject(ContentAdminService);

  readonly mediaUrl = mediaUrl;
  readonly phDate = phDate;
  readonly placementLabels = PLACEMENT_LABELS;
  readonly placements = Object.keys(PLACEMENT_LABELS) as BannerPlacement[];
  readonly list = signal<Banner[]>([]);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly formError = signal('');
  readonly message = signal('');
  /** null: closed; '': new; otherwise the banner id. */
  readonly editing = signal<string | null>(null);
  readonly current = signal<Banner | null>(null);

  readonly form = new FormGroup({
    headline: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(80)] }),
    subheading: new FormControl('', { nonNullable: true }),
    linkUrl: new FormControl('', { nonNullable: true }),
    buttonText: new FormControl('', { nonNullable: true }),
    imageAlt: new FormControl('', { nonNullable: true }),
    placement: new FormControl<BannerPlacement>('HomeHero', { nonNullable: true }),
    starts: new FormControl('', { nonNullable: true }),
    ends: new FormControl('', { nonNullable: true }),
    sortOrder: new FormControl(0, { nonNullable: true }),
    isActive: new FormControl(true, { nonNullable: true }),
  });

  async ngOnInit(): Promise<void> {
    await this.refresh();
    this.loading.set(false);
  }

  open(banner?: Banner): void {
    this.formError.set('');
    this.message.set('');
    this.editing.set(banner?.id ?? '');
    this.current.set(banner ?? null);
    this.form.reset(banner ? {
      headline: banner.headline, subheading: banner.subheading, linkUrl: banner.linkUrl, buttonText: banner.buttonText,
      imageAlt: banner.imageAlt, placement: banner.placement, starts: phDate(banner.startsAt), ends: phDate(banner.endsAt, true),
      sortOrder: banner.sortOrder, isActive: banner.isActive,
    } : { placement: 'HomeHero', sortOrder: 0, isActive: true });
  }

  async save(): Promise<void> {
    const v = this.form.getRawValue();
    const problem = !v.headline.trim() ? 'Enter a headline.'
      : !isSafeLink(v.linkUrl.trim()) ? 'The link must be a store path starting with / or an https:// address.'
      : v.linkUrl.trim() && !v.buttonText.trim() ? 'Enter the button text for the link.'
      : v.starts && v.ends && v.ends < v.starts ? 'The last day must be on or after the first day.' : '';
    if (problem) {
      this.formError.set(problem);
      return;
    }
    const request: SaveBanner = {
      headline: v.headline.trim(), subheading: v.subheading.trim(), linkUrl: v.linkUrl.trim(), buttonText: v.buttonText.trim(),
      imageAlt: v.imageAlt.trim(), placement: v.placement, startsAt: v.starts ? phDayStart(v.starts) : null,
      endsAt: v.ends ? phDayAfter(v.ends) : null, sortOrder: v.sortOrder ?? 0, isActive: v.isActive,
    };
    await this.run(async () => {
      const saved = await firstValueFrom(this.content.saveBanner(request, this.editing() || undefined));
      // Stay open on a new banner so its image can be added straight away.
      this.editing.set(saved.id);
      this.current.set(saved);
      return saved.imageUrl ? `Banner “${saved.headline}” saved.` : `Banner “${saved.headline}” saved. Add an image below.`;
    });
  }

  async upload(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    const banner = this.current();
    if (!file || !banner) return;
    await this.run(async () => {
      const saved = await firstValueFrom(this.content.uploadBannerImage(banner.id, file));
      this.current.set(saved);
      input.value = '';
      return 'Image uploaded.';
    });
  }

  async remove(banner: Banner): Promise<void> {
    if (!globalThis.confirm?.(`Delete the banner “${banner.headline}”?`)) return;
    await this.run(async () => {
      await firstValueFrom(this.content.deleteBanner(banner.id));
      if (this.editing() === banner.id) this.editing.set(null);
      return `Banner “${banner.headline}” deleted.`;
    });
  }

  private async refresh(): Promise<void> {
    try {
      this.list.set(await firstValueFrom(this.content.banners()));
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to load banners.', { 403: 'You do not have access to content.' }));
    }
  }

  private async run(call: () => Promise<string>): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    this.formError.set('');
    this.message.set('');
    try {
      const message = await call();
      await this.refresh();
      this.message.set(message);
    } catch (error: unknown) {
      const text = apiErrorMessage(error, 'Unable to save the banner.');
      if (this.editing() !== null) this.formError.set(text);
      else this.error.set(text);
    } finally {
      this.busy.set(false);
    }
  }
}
