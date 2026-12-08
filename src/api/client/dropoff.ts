import { apiRequest } from './base';
import { endpoints } from './endpoints';
import { getBaseUrl } from './utils';
import { putToStorage } from '@/lib/video-upload';
import type { BasePaginationParams, PaginatedResponse } from '@/types/common';
import type {
  AdminDropoff,
  CreateDropoffBody,
  CreateDropoffResult,
  Dropoff,
  DropoffId,
  DropoffLaptop,
  DropoffLaptopChoice,
  DropoffLaptopSecret,
  UpdateLaptopBody,
} from '@/types/dropoff';

const request = <T>(method: string, path: string, body?: unknown) =>
  apiRequest<T>(`${getBaseUrl()}${path}`, {
    method,
    credentials: 'include',
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

function withPaging(path: string, params?: BasePaginationParams): string {
  const search = new URLSearchParams();
  if (params?.page !== undefined) search.append('page', params.page.toString());
  if (params?.pageSize !== undefined) search.append('pageSize', params.pageSize.toString());
  if (params?.snapshotCreatedBefore !== undefined) {
    search.append('snapshotCreatedBefore', params.snapshotCreatedBefore);
  }
  const query = search.toString();
  return query ? `${path}?${query}` : path;
}

/** What a member does: pick a laptop, send a file, watch it arrive. Needs `dropoff:use`. */
export const dropoffApi = {
  /** The active laptops a file can go to. */
  listLaptops: () => request<DropoffLaptopChoice[]>('GET', endpoints.dropoffs.laptops),

  /** My drop-offs, newest first. */
  listMine: (params?: BasePaginationParams) =>
    request<PaginatedResponse<Dropoff>>('GET', withPaging(endpoints.dropoffs.list, params)),

  /** Step 1: registers the drop-off and returns the URL to PUT the file to. */
  create: (body: CreateDropoffBody) =>
    request<CreateDropoffResult>('POST', endpoints.dropoffs.create, body),

  /** Step 2: sends the bytes straight to storage, reporting progress from 0 to 1. */
  uploadFile: (
    uploadUrl: string,
    file: File,
    onProgress: (fraction: number) => void,
    signal?: AbortSignal,
  ) => putToStorage(uploadUrl, {}, file, onProgress, signal),

  /** Step 3: tells the server the file is in storage; it then waits for the laptop. */
  completeUpload: (id: DropoffId) =>
    request<Dropoff>('POST', endpoints.dropoffs.completeUpload(id)),

  cancel: (id: DropoffId) => request<Dropoff>('POST', endpoints.dropoffs.cancel(id)),
};

/** The laptops page and the all-members list. Needs `dropoff:admin`. */
export const dropoffAdminApi = {
  listLaptops: () => request<DropoffLaptop[]>('GET', endpoints.adminDropoff.laptops),

  /** The token is in the answer and nowhere else. */
  /** Without `allowedExtensions` the laptop takes the default types. */
  addLaptop: (name: string, allowedExtensions?: string[]) =>
    request<DropoffLaptopSecret>('POST', endpoints.adminDropoff.laptops, {
      name,
      ...(allowedExtensions === undefined ? {} : { allowedExtensions }),
    }),

  updateLaptop: (id: DropoffId, body: UpdateLaptopBody) =>
    request<DropoffLaptop>('PATCH', endpoints.adminDropoff.laptop(id), body),

  rotateToken: (id: DropoffId) =>
    request<DropoffLaptopSecret>('POST', endpoints.adminDropoff.rotateToken(id)),

  removeLaptop: (id: DropoffId) => request<void>('DELETE', endpoints.adminDropoff.laptop(id)),

  listDropoffs: (params?: BasePaginationParams) =>
    request<PaginatedResponse<AdminDropoff>>(
      'GET',
      withPaging(endpoints.adminDropoff.dropoffs, params),
    ),
};
