/**
 * System role names as the API returns them in UserDto.roles. Staff roles (Administrator, Product Manager, ...)
 * are data managed on the Roles page; back-office access is decided by permissions, not role names.
 */
export const Roles = {
  Customer: 'Customer',
  SuperAdministrator: 'SuperAdministrator',
} as const;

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
  /** Back-office permission codes from the user's roles (empty for customers). See permissions.ts. */
  permissions: string[];
  status: AccountStatus;
  suspendedUntil: string | null;
  emailVerified: boolean;
  invitationPending?: boolean;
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
  code: string;
}

export interface VerifyPasswordResetCodeRequest {
  email: string;
  code: string;
}

export interface AcceptInvitationRequest {
  email: string;
  code: string;
  newPassword: string;
  acceptTerms: boolean;
}

export interface InviteStaffRequest {
  email: string;
  firstName: string;
  lastName: string;
  roles: readonly string[];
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

export interface PasswordResetGrantResponse {
  token: string;
  expiresAt: string;
}

export interface MessageResponse {
  message: string;
  /** Set when the action tried to send an email; false = it could not be delivered. */
  emailSent?: boolean | null;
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

/** Display label for a role name. */
export function roleLabel(role: string): string {
  return role === Roles.SuperAdministrator ? 'Super administrator' : role;
}

/** Staff roles of an account (every role except Customer), sorted. */
export function staffRoles(roles: readonly string[]): string[] {
  return roles.filter((role) => role !== Roles.Customer).sort((a, b) => a.localeCompare(b));
}

/** Label for the account's roles (top bar, badges): super administrator first, then staff roles, else Customer. */
export function primaryRoleLabel(roles: readonly string[]): string {
  if (roles.includes(Roles.SuperAdministrator)) return roleLabel(Roles.SuperAdministrator);
  const staff = staffRoles(roles);
  return staff.length ? staff.join(', ') : 'Customer';
}

/** Staff = holds at least one back-office permission (the API's BackOffice policy). */
export function isStaff(user: Pick<ApiUser, 'permissions'> | null | undefined): boolean {
  return (user?.permissions.length ?? 0) > 0;
}
