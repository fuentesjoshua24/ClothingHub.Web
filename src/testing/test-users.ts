import { ApiUser } from '../app/core/auth/auth.models';

/** Shared fixtures for unit tests (not shown in the app). */
export const customer: ApiUser = {
  id: 'customer-1',
  email: 'customer@example.test',
  firstName: 'Maria',
  lastName: 'Santos',
  phoneNumber: '+639171234567',
  marketingOptIn: false,
  roles: ['Customer'],
  status: 'Active',
  suspendedUntil: null,
  emailVerified: false,
  createdAt: '2026-01-15T10:00:00Z',
};

export const administrator: ApiUser = {
  id: 'admin-1',
  email: 'admin@example.test',
  firstName: 'Ana',
  lastName: 'Reyes',
  phoneNumber: null,
  marketingOptIn: false,
  roles: ['Administrator', 'Customer'],
  status: 'Active',
  suspendedUntil: null,
  emailVerified: true,
  createdAt: '2026-01-01T10:00:00Z',
};

export const superAdministrator: ApiUser = {
  id: 'super-1',
  email: 'owner@example.test',
  firstName: 'Store',
  lastName: 'Owner',
  phoneNumber: null,
  marketingOptIn: false,
  roles: ['Customer', 'SuperAdministrator'],
  status: 'Active',
  suspendedUntil: null,
  emailVerified: true,
  createdAt: '2025-12-01T10:00:00Z',
};

export const API = 'http://localhost:5000/api';
