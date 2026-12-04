import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MdInline, parseMarkdown } from './markdown';

/** Renders the safe Markdown subset from {@link parseMarkdown} with bindings only (never innerHTML). */
@Component({
  selector: 'app-markdown-view',
  imports: [NgTemplateOutlet, RouterLink],
  template: `
    <ng-template #inline let-parts>
      @for (part of parts; track $index) {
        @if (part.href) {
          @if (part.internal) {
            <a [routerLink]="part.href"><ng-container *ngTemplateOutlet="text; context: { $implicit: part }" /></a>
          } @else {
            <a [href]="part.href" rel="noopener noreferrer" target="_blank"><ng-container *ngTemplateOutlet="text; context: { $implicit: part }" /></a>
          }
        } @else {
          <ng-container *ngTemplateOutlet="text; context: { $implicit: part }" />
        }
      }
    </ng-template>
    <ng-template #text let-part>
      <!-- No spaces inside these blocks: they would show up around bold text and links. -->
      @if (part.strong) {<strong>{{ part.text }}</strong>} @else if (part.em) {<em>{{ part.text }}</em>} @else {<ng-container>{{ part.text }}</ng-container>}
    </ng-template>

    @for (block of blocks(); track $index) {
      @switch (block.kind) {
        @case ('h2') { <h2><ng-container *ngTemplateOutlet="inline; context: { $implicit: inlines(block) }" /></h2> }
        @case ('h3') { <h3><ng-container *ngTemplateOutlet="inline; context: { $implicit: inlines(block) }" /></h3> }
        @case ('h4') { <h4><ng-container *ngTemplateOutlet="inline; context: { $implicit: inlines(block) }" /></h4> }
        @case ('p') { <p><ng-container *ngTemplateOutlet="inline; context: { $implicit: inlines(block) }" /></p> }
        @case ('hr') { <hr /> }
        @case ('ul') {
          <ul>@for (item of items(block); track $index) { <li><ng-container *ngTemplateOutlet="inline; context: { $implicit: item }" /></li> }</ul>
        }
        @case ('ol') {
          <ol>@for (item of items(block); track $index) { <li><ng-container *ngTemplateOutlet="inline; context: { $implicit: item }" /></li> }</ol>
        }
      }
    }
  `,
  styles: `
    :host { display: block; color: var(--color-text); font-size: 15px; line-height: 1.7; }
    h2, h3, h4 { margin: 28px 0 8px; color: var(--color-heading); line-height: 1.3; }
    h2 { font-size: 20px; }
    h3 { font-size: 17px; }
    h4 { font-size: 15px; }
    p, ul, ol { margin: 0 0 14px; }
    ul, ol { padding-left: 22px; }
    li + li { margin-top: 4px; }
    hr { margin: 24px 0; border: 0; border-top: 1px solid var(--color-border); }
    a { color: var(--color-ink); text-underline-offset: 3px; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarkdownView {
  readonly source = input.required<string>();
  readonly blocks = computed(() => parseMarkdown(this.source()));

  inlines(block: { inlines?: MdInline[] }): MdInline[] {
    return block.inlines ?? [];
  }

  items(block: { items?: MdInline[][] }): MdInline[][] {
    return block.items ?? [];
  }
}
