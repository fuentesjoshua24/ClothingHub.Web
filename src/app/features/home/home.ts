import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { mediaUrl } from '../../core/catalog/catalog.models';
import { isRouterPath } from '../../core/engagement/engagement.models';
import { StoreBanner, StoreHome } from '../../core/store/store.models';
import { StoreService } from '../../core/store/store.service';
import { ProductCard } from '../store/product-card';

/**
 * Storefront home (PRD §6.1). Sections come from live catalogue data and are hidden when empty; before anything
 * is published it says so instead of showing sample products. Live campaign banners (Batch 9) replace the default
 * welcome; several large banners are stepped through with buttons (never auto-rotating). Home collections follow.
 */
@Component({
  selector: 'app-home',
  imports: [NgTemplateOutlet, RouterLink, ProductCard],
  templateUrl: './home.html',
  styleUrl: './home.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Home implements OnInit {
  private readonly store = inject(StoreService);

  readonly user = inject(AuthService).currentUser;
  readonly mediaUrl = mediaUrl;
  readonly home = signal<StoreHome | null>(null);
  readonly loaded = signal(false);
  readonly error = signal(false);
  readonly hasProducts = computed(() => (this.home()?.newArrivals.length ?? 0) > 0);
  readonly isRouterPath = isRouterPath;
  readonly heroBanners = computed(() => (this.home()?.banners ?? []).filter((b) => b.placement === 'HomeHero'));
  readonly stripBanners = computed(() => (this.home()?.banners ?? []).filter((b) => b.placement === 'HomeStrip'));
  readonly heroIndex = signal(0);
  readonly hero = computed<StoreBanner | null>(() => {
    const banners = this.heroBanners();
    return banners.length ? banners[this.heroIndex() % banners.length] : null;
  });

  step(by: number): void {
    const count = this.heroBanners().length;
    this.heroIndex.update((i) => (i + by + count) % count);
  }

  async ngOnInit(): Promise<void> {
    try {
      this.home.set(await firstValueFrom(this.store.home()));
    } catch {
      this.error.set(true);
    } finally {
      this.loaded.set(true);
    }
  }
}
