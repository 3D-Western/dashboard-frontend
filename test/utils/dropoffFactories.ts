import type { AdminDropoff, Dropoff, DropoffLaptop, DropoffLaptopChoice } from '@/types/dropoff';

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

export const createDropoff = (overrides: Partial<Dropoff> = {}): Dropoff => ({
  id: 1,
  fileName: 'logo.svg',
  sizeBytes: 20_480,
  status: 'WAITING',
  failureReason: null,
  laptopId: 1,
  laptopName: 'Laser laptop',
  createdAt: minutesAgo(2),
  deliveredAt: null,
  ...overrides,
});

export const createAdminDropoff = (overrides: Partial<AdminDropoff> = {}): AdminDropoff => ({
  ...createDropoff(),
  ownerName: 'Ada Lovelace',
  ownerStudentNumber: 251000123,
  ...overrides,
});

export const createLaptopChoice = (
  overrides: Partial<DropoffLaptopChoice> = {},
): DropoffLaptopChoice => ({
  id: 1,
  name: 'Laser laptop',
  online: true,
  allowedExtensions: ['svg', 'dxf', 'pdf', 'lbrn2'],
  ...overrides,
});

export const createDropoffLaptop = (overrides: Partial<DropoffLaptop> = {}): DropoffLaptop => ({
  id: 1,
  name: 'Laser laptop',
  active: true,
  online: true,
  allowedExtensions: ['svg', 'dxf', 'pdf', 'lbrn2'],
  lastSeenAt: minutesAgo(1),
  createdAt: minutesAgo(60 * 24),
  ...overrides,
});

export const pageOf = <T>(
  data: T[],
  overrides: Partial<{
    hasNext: boolean;
    hasPrevious: boolean;
    page: number;
    totalPages: number;
  }> = {},
) => ({
  data,
  pagination: {
    page: 1,
    pageSize: 10,
    totalItems: data.length,
    totalPages: 1,
    hasNext: false,
    hasPrevious: false,
    snapshotCreatedBefore: '2026-12-08T12:00:00Z',
    ...overrides,
  },
});
