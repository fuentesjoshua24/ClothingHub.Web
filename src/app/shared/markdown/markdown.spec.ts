import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { isRouterPath, isSafeLink, ratingLabel, starSlots } from '../../core/engagement/engagement.models';
import { MarkdownView } from './markdown-view';
import { parseInline, parseMarkdown, safeHref } from './markdown';

describe('parseMarkdown (safe subset)', () => {
  it('turns headings, paragraphs, lists and rules into blocks', () => {
    const blocks = parseMarkdown('# Delivery\nWe deliver\nnationwide.\n\n- Metro Manila: 1–2 days\n- Provinces: 3–7 days\n\n1. Order\n2. Pay\n---\n### Small');
    expect(blocks.map((b) => b.kind)).toEqual(['h2', 'p', 'ul', 'ol', 'hr', 'h4']);
    expect(blocks[1]).toEqual({ kind: 'p', inlines: [{ text: 'We deliver nationwide.' }] });
    expect(blocks[2]).toEqual({ kind: 'ul', items: [[{ text: 'Metro Manila: 1–2 days' }], [{ text: 'Provinces: 3–7 days' }]] });
  });

  it('parses bold, italic and safe links; unsafe links keep only their label', () => {
    expect(parseInline('**Free** returns, *always*')).toEqual([
      { text: 'Free', strong: true }, { text: ' returns, ' }, { text: 'always', em: true },
    ]);
    expect(parseInline('See [our FAQ](/pages/faq) or [email](mailto:help@example.com)')).toEqual([
      { text: 'See ' }, { text: 'our FAQ', href: '/pages/faq', internal: true }, { text: ' or ' },
      { text: 'email', href: 'mailto:help@example.com', internal: false },
    ]);
    expect(parseInline('[click](javascript:alert(1))')[0]).toEqual({ text: 'click' });
    expect(safeHref('//evil.example')).toBeNull();
    expect(safeHref('http://example.com')).toBeNull();
    expect(safeHref('https://example.com/a')).toEqual({ href: 'https://example.com/a', internal: false });
    expect(safeHref('/c/women?sort=newest')).toEqual({ href: '/c/women?sort=newest', internal: false });
  });

  it('renders HTML in the source as text, never as elements', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(MarkdownView);
    fixture.componentRef.setInput('source', '## Hello <b>there</b>\n\n<script>alert(1)</script> and <img src=x onerror=alert(1)>\n\n[bad](javascript:alert(1)) [good](/pages/faq)');
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('script, img, b')).toBeNull();
    expect(el.querySelector('h3')?.textContent).toContain('Hello <b>there</b>');
    expect(el.textContent).toContain('<script>alert(1)</script>');
    const links = [...el.querySelectorAll('a')].map((a) => [a.textContent?.trim(), a.getAttribute('href')]);
    expect(links).toEqual([['good', '/pages/faq']]);
  });

  it('adds no spaces around bold text and links', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(MarkdownView);
    fixture.componentRef.setInput('source', '- **Metro Manila**: 1–3 days. See [all products](/shop).');
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('li')?.textContent).toBe('Metro Manila: 1–3 days. See all products.');
  });
});

describe('engagement helpers', () => {
  it('rounds stars to the nearest half and labels them for screen readers', () => {
    expect(starSlots(4.3)).toEqual(['full', 'full', 'full', 'full', 'half']);
    expect(starSlots(4.2)).toEqual(['full', 'full', 'full', 'full', 'empty']);
    expect(starSlots(1)).toEqual(['full', 'empty', 'empty', 'empty', 'empty']);
    expect(ratingLabel(4.333, 3)).toBe('4.3 out of 5 stars, 3 reviews');
    expect(ratingLabel(5, 1)).toBe('5.0 out of 5 stars, 1 review');
    expect(ratingLabel(null)).toBe('No reviews yet');
  });

  it('accepts store paths and https links only, like the API', () => {
    expect(isSafeLink('')).toBe(true);
    expect(isSafeLink('/collections/summer')).toBe(true);
    expect(isSafeLink('https://example.com')).toBe(true);
    expect(isSafeLink('//evil.example')).toBe(false);
    expect(isSafeLink('javascript:alert(1)')).toBe(false);
    expect(isSafeLink('http://example.com')).toBe(false);
    expect(isSafeLink('/a b')).toBe(false);
    expect(isRouterPath('/c/women')).toBe(true);
    expect(isRouterPath('/c/women?sort=rating')).toBe(false);
    expect(isRouterPath('https://example.com')).toBe(false);
  });
});
