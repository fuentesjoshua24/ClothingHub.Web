/** Role names exactly as the API writes them to the JWT "role" claim and to UserDto.roles. */
export const Roles = {
  Customer: 'Customer',
  Administrator: 'Administrator',
  SuperAdministrator: 'SuperAdministrator',
} as const;
export type RoleName = (typeof Roles)[keyof typeof Roles];

/** Roles that open the back office (the API's "Administrator" policy accepts both). */
export const STAFF_ROLES: readonly RoleName[] = [Roles.Administrator, Roles.SuperAdministrator];

/** Roles a super administrator can grant or revoke. Customer is implicit for every account. */
export const ASSIGNABLE_ROLES: readonly RoleName[] = [Roles.Administrator, Roles.SuperAdministrator];

export const AccountStatuses = ['Active', 'Suspended', 'Banned', 'Deactivated'] as const;
export type AccountStatus = (typeof AccountStatuses)[number];

/** Mirrors the API's UserRules. */
export const EMAIL_MAX_LENGTH = 254;
export const NAME_MAX_LENGTH = 50;

/**
 * Philippine mobile number: 09XXXXXXXXX, 639XXXXXXXXX or +639XXXXXXXXX, spaces/dashes/parentheses allowed.
 * Same steps as the API's UserRules.NormalizePhone (strip separators, then match); the API stores +639XXXXXXXXX.
 */
export function isPhilippineMobile(value: string): boolean {
  return /^(?:\+63|63|0)9\d{9}$/.test(value.trim().replace(/[\s\-()]/g, ''));
}

export interface ApiUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  /** E.164 (+639XXXXXXXXX) or null. */
  phoneNumber: string | null;
  marketingOptIn: boolean;
  roles: string[];
  status: AccountStatus;
  suspendedUntil: string | null;
  emailVerified: boolean;
  createdAt: string;
}

export interface AuthResponse {
  expiresAt: string;
  user: ApiUser;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  firstName: string;
  lastName: string;
  phoneNumber?: string;
  password: string;
  marketingOptIn: boolean;
  acceptTerms: boolean;
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface ResetPasswordRequest {
  email: string;
  token: string;
  newPassword: string;
}

export interface VerifyEmailRequest {
  email: string;
  token: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export interface UpdateProfileRequest {
  firstName: string;
  lastName: string;
  phoneNumber: string | null;
  marketingOptIn: boolean;
}

export interface AuthSettings {
  requireEmailVerification: boolean;
  emailDeliveryEnabled: boolean;
}

export interface ResetLinkResponse {
  link: string;
  expiresAt: string;
}

export interface MessageResponse {
  message: string;
}

export interface PagedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
}

export function fullName(user: Pick<ApiUser, 'firstName' | 'lastName'>): string {
  return `${user.firstName} ${user.lastName}`.trim();
}

/** +639171234567 → 0917 123 4567 (local format for display). */
export function formatPhone(phone: string | null): string {
  if (!phone) return '';
  const match = /^\+63(9\d{2})(\d{3})(\d{4})$/.exec(phone);
  return match ? `0${match[1]} ${match[2]} ${match[3]}` : phone;
}

/** Human label for the highest role an account holds (top bar, badges). */
export function primaryRoleLabel(roles: readonly string[]): string {
  if (roles.includes(Roles.SuperAdministrator)) return 'Super administrator';
  if (roles.includes(Roles.Administrator)) return 'Administrator';
  return 'Customer';
}

export function isStaff(roles: readonly string[]): boolean {
  return roles.some((role) => (STAFF_ROLES as readonly string[]).includes(role));
}
