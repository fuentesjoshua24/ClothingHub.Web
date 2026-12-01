import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';

/**
 * Storefront home. Batch 0 has no catalogue, so this page shows the brand and account entry points only.
 * Hero banners, categories, new arrivals and best sellers are data-driven sections added in Batch 3 (PRD §6.1);
 * never fill them with sample products here.
 */
@Component({
  selector: 'app-home',
  imports: [RouterLink],
  templateUrl: './home.html',
  styleUrl: './home.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Home {
  readonly user = inject(AuthService).currentUser;
}
