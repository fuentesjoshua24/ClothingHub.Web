import { ProductStatus } from '../catalog/catalog.models';
import { BannerPlacement } from '../store/store.models';

/** Reviews, content, newsletter and notifications (PRD §9, §10, §13), mirroring the API's EngagementDtos. */

export type ReviewStatus = 'Pending' | 'Approved' | 'Rejected' | 'Hidden';
export type FitFeedback = 'RunsSmall' | 'TrueToSize' | 'RunsLarge';

export const FIT_LABELS: Record<FitFeedback, string> = {
  RunsSmall: 'Runs small',
  TrueToSize: 'True to size',
  RunsLarge: 'Runs large',
};

export const REVIEW_STATUS_LABELS: Record<ReviewStatus, string> = {
  Pending: 'Waiting for approval',
  Approved: 'Published',
  Rejected: 'Not published',
  Hidden: 'Taken down',
};

export const REVIEW_SORTS = [
  { id: 'newest', label: 'Newest' },
  { id: 'helpful', label: 'Most helpful' },
  { id: 'highest', label: 'Highest rating' },
  { id: 'lowest', label: 'Lowest rating' },
] as const;
export type ReviewSort = (typeof REVIEW_SORTS)[number]['id'];

/** Mirrors ReviewRules on the API (which stays authoritative). */
export const REVIEW_TITLE_MAX = 100;
export const REVIEW_BODY_MIN = 10;
export const REVIEW_BODY_MAX = 2000;

export function reviewStatusClass(status: ReviewStatus): string {
  return status === 'Approved' ? 'badge-success' : status === 'Pending' ? 'badge-warning' : 'badge-danger';
}

/** "4.5 out of 5 stars" for screen readers; the stars themselves are decorative. */
export function ratingLabel(rating: number | null, count?: number): string {
  if (rating === null) return 'No reviews yet';
  const stars = `${rating.toFixed(1)} out of 5 stars`;
  return count === undefined ? stars : `${stars}, ${count} review${count === 1 ? '' : 's'}`;
}

/** Five star slots, each 'full', 'half' or 'empty' (rounded to the nearest half). */
export function starSlots(rating: number): ('full' | 'half' | 'empty')[] {
  const halves = Math.round(rating * 2);
  return [1, 2, 3, 4, 5].map((i) => (halves >= i * 2 ? 'full' : halves === i * 2 - 1 ? 'half' : 'empty'));
}

export interface Review {
  id: string;
  rating: number;
  title: string;
  body: string;
  fit: FitFeedback | null;
  authorName: string;
  createdAt: string;
  helpfulCount: number;
  votedByMe: boolean;
  isMine: boolean;
  staffReply: string | null;
  repliedAt: string | null;
}

export interface ReviewSummary {
  average: number | null;
  count: number;
  /** Counts of 5, 4, 3, 2 and 1-star reviews. */
  distribution: number[];
  runsSmall: number;
  trueToSize: number;
  runsLarge: number;
}

export interface MyReview {
  id: string;
  productId: string;
  productName: string;
  productSlug: string;
  imageUrl: string | null;
  rating: number;
  title: string;
  body: string;
  fit: FitFeedback | null;
  status: ReviewStatus;
  moderationNote: string;
  staffReply: string | null;
  createdAt: string;
}

export interface ReviewEligibility {
  signedIn: boolean;
  canReview: boolean;
  reason: string | null;
  myReview: MyReview | null;
}

export interface ProductReviews {
  summary: ReviewSummary;
  reviews: { items: Review[]; page: number; pageSize: number; totalCount: number };
  me: ReviewEligibility;
}

export interface WriteReview {
  productId: string;
  rating: number;
  title: string;
  body: string;
  fit: FitFeedback | null;
}

export interface AdminReview {
  id: string;
  productId: string;
  productName: string;
  productSlug: string;
  rating: number;
  title: string;
  body: string;
  fit: FitFeedback | null;
  status: ReviewStatus;
  customerId: string;
  authorName: string;
  orderNumber: string;
  createdAt: string;
  moderationNote: string;
  moderatedAt: string | null;
  staffReply: string | null;
  repliedAt: string | null;
  helpfulCount: number;
  /** What the API allows next; the page shows only these actions. */
  nextStatuses: ReviewStatus[];
}

// ---- Content ---------------------------------------------------------------------------------------------------

export const PLACEMENT_LABELS: Record<BannerPlacement, string> = {
  HomeHero: 'Home page – large banner at the top',
  HomeStrip: 'Home page – strip between sections',
};

export interface Banner {
  id: string;
  headline: string;
  subheading: string;
  linkUrl: string;
  buttonText: string;
  imageUrl: string | null;
  imageAlt: string;
  placement: BannerPlacement;
  startsAt: string | null;
  endsAt: string | null;
  sortOrder: number;
  isActive: boolean;
  /** Active and inside its schedule right now. */
  isLive: boolean;
}

export type SaveBanner = Omit<Banner, 'id' | 'imageUrl' | 'isLive'>;

export interface Collection {
  id: string;
  name: string;
  slug: string;
  description: string;
  isActive: boolean;
  showOnHome: boolean;
  sortOrder: number;
  products: { id: string; name: string; slug: string; status: ProductStatus }[];
}

export interface SaveCollection {
  name: string;
  slug: string | null;
  description: string;
  isActive: boolean;
  showOnHome: boolean;
  sortOrder: number;
  productIds: string[];
}

export interface CmsPage {
  id: string;
  slug: string;
  title: string;
  /** Markdown. */
  body: string;
  isPublished: boolean;
  showInFooter: boolean;
  sortOrder: number;
  updatedAt: string;
}

export type SaveCmsPage = Omit<CmsPage, 'id' | 'updatedAt'>;

/** Mirrors ContentRules on the API: lower-case words joined by single hyphens. */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Mirrors ContentRules.IsSafeLink: a store path ("/sale", not "//host") or an https:// address. */
export function isSafeLink(link: string): boolean {
  if (!link) return true;
  if (/[\s\\]/.test(link)) return false;
  if (link.startsWith('/')) return !link.startsWith('//');
  try {
    const url = new URL(link);
    return url.protocol === 'https:' && url.host !== '';
  } catch {
    return false;
  }
}

/** A store path without query or fragment can use the router; anything else is a normal link. */
export function isRouterPath(link: string): boolean {
  return link.startsWith('/') && !link.startsWith('//') && !/[?#]/.test(link);
}

// ---- Newsletter and notifications ------------------------------------------------------------------------------

export type SubscriberStatus = 'Subscribed' | 'Unsubscribed';

export interface Subscriber {
  id: string;
  email: string;
  status: SubscriberStatus;
  subscribedAt: string;
  unsubscribedAt: string | null;
  hasAccount: boolean;
}

export type NotificationKind = 'Order' | 'Return' | 'Review';

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  /** Store path to open. */
  link: string;
  createdAt: string;
  isRead: boolean;
}

export interface NotificationPage {
  items: AppNotification[];
  page: number;
  pageSize: number;
  totalCount: number;
  unreadCount: number;
}
