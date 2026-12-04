import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  Color,
  IMAGE_TYPES,
  ImageKind,
  ImageKinds,
  MAX_IMAGE_BYTES,
  mediaUrl,
  ProductDetail,
  ProductImage,
} from '../../../core/catalog/catalog.models';
import { CatalogService } from '../../../core/catalog/catalog.service';
import { apiErrorMessage } from '../../../core/http/api-error';

/** Product images: upload (JPEG/PNG/WebP ≤ 5 MB), tag with a colour and view kind, reorder, delete. */
@Component({
  selector: 'app-product-images',
  templateUrl: './product-images.html',
  styleUrl: './product-images.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductImages {
  private readonly catalog = inject(CatalogService);

  readonly product = input.required<ProductDetail>();
  readonly colors = input.required<Color[]>();
  readonly canEdit = input(false);
  readonly changed = output<ProductDetail>();

  readonly kinds = ImageKinds;
  readonly mediaUrl = mediaUrl;
  readonly file = signal<File | null>(null);
  readonly uploadKind = signal<ImageKind>('Front');
  readonly uploadColor = signal('');
  readonly uploadAlt = signal('');
  readonly busy = signal(false);
  readonly error = signal('');
  readonly message = signal('');

  colorName(colorId: string | null): string {
    return this.colors().find((c) => c.id === colorId)?.name ?? '';
  }

  pick(event: Event): void {
    this.error.set('');
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    if (file && !IMAGE_TYPES.includes(file.type)) {
      this.error.set('Choose a JPEG, PNG or WebP image.');
      input.value = '';
      this.file.set(null);
      return;
    }
    if (file && file.size > MAX_IMAGE_BYTES) {
      this.error.set('Images can be at most 5 MB.');
      input.value = '';
      this.file.set(null);
      return;
    }
    this.file.set(file);
  }

  value(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  setKind(event: Event): void {
    const kind = ImageKinds.find((k) => k === this.value(event));
    if (kind) this.uploadKind.set(kind);
  }

  async upload(form: HTMLFormElement): Promise<void> {
    const file = this.file();
    if (!file) {
      this.error.set('Choose an image to upload.');
      return;
    }
    const ok = await this.run(
      () => this.catalog.uploadImage(this.product().id, file, this.uploadKind(), this.uploadColor() || null, this.uploadAlt()),
      'Image uploaded.',
    );
    if (ok) {
      form.reset();
      this.file.set(null);
      this.uploadAlt.set('');
      this.uploadKind.set('Front');
      this.uploadColor.set('');
    }
  }

  async saveImage(image: ProductImage, altText: string, kind: string, colorId: string): Promise<void> {
    await this.run(
      () => this.catalog.updateImage(this.product().id, image.id, { altText, kind: kind as ImageKind, colorId: colorId || null }),
      'Image details saved.',
    );
  }

  async move(index: number, direction: -1 | 1): Promise<void> {
    const ids = this.product().images.map((i) => i.id);
    [ids[index], ids[index + direction]] = [ids[index + direction], ids[index]];
    await this.run(() => this.catalog.reorderImages(this.product().id, ids), 'Image order saved.');
  }

  async remove(image: ProductImage): Promise<void> {
    if (!globalThis.confirm?.('Delete this image?')) return;
    await this.run(() => this.catalog.deleteImage(this.product().id, image.id), 'Image deleted.');
  }

  private async run(call: () => ReturnType<CatalogService['product']>, message: string): Promise<boolean> {
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      this.changed.emit(await firstValueFrom(call()));
      this.message.set(message);
      return true;
    } catch (error: unknown) {
      this.error.set(apiErrorMessage(error, 'Unable to update images.'));
      return false;
    } finally {
      this.busy.set(false);
    }
  }
}
