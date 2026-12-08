import { apiRequest } from './base';
import { getBaseUrl } from './utils';
import { printFileContentType } from '@/lib/printing-format';
import type { PaginatedResponse } from '@/types/common';
import type {
  CompletePrintUploadBody,
  CreatePrintJobBody,
  CreatePrintJobResponse,
  PrintJob,
  PrintJobFileUrl,
  PrintJobListParams,
  PrintScan,
  PrintScanUrl,
  PrintSession,
} from '@/types/printing';

/** Paths of the member print API (docs/specs/paper-printing.md, section 4). All need `printing:use`; print-now also needs `printing:admin`. */
const BASE = '/api/v1/print-jobs';
export const printingPaths = {
  jobs: BASE,
  job: (id: string) => `${BASE}/${id}`,
  completeUpload: (id: string) => `${BASE}/${id}/complete-upload`,
  fileUrl: (id: string) => `${BASE}/${id}/file-url`,
  cancel: (id: string) => `${BASE}/${id}/cancel`,
  printNow: (id: string) => `${BASE}/${id}/print-now`,
  session: '/api/v1/print-session',
  scans: '/api/v1/scans',
  scan: (id: string) => `/api/v1/scans/${id}`,
  scanUrl: (id: string) => `/api/v1/scans/${id}/download-url`,
  adminScans: '/api/v1/admin/scans',
  adminScan: (id: string) => `/api/v1/admin/scans/${id}`,
  adminScanUrl: (id: string) => `/api/v1/admin/scans/${id}/download-url`,
};

const request = <T>(method: string, path: string, body?: unknown) =>
  apiRequest<T>(`${getBaseUrl()}${path}`, {
    method,
    credentials: 'include',
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

export const printingAPI = {
  /** Records the options and returns a URL to PUT the PDF to. */
  create: (body: CreatePrintJobBody) =>
    request<CreatePrintJobResponse>('POST', printingPaths.jobs, body),

  /** Sends the file to the presigned URL from `create` (straight to storage, not through the API). */
  uploadFile: async (uploadUrl: string, file: File) => {
    const response = await fetch(uploadUrl, {
      method: 'PUT',
      body: file,
      headers: { 'Content-Type': printFileContentType(file) },
    });
    if (!response.ok) {
      throw new Error(`File upload failed with status ${response.status}`);
    }
  },

  /** Checks the upload, converts a photo or an office file to a PDF, counts its pages and holds the job. */
  completeUpload: (jobId: string, body: CompletePrintUploadBody) =>
    request<PrintJob>('POST', printingPaths.completeUpload(jobId), body),

  /** My jobs, newest first. */
  list: (params: PrintJobListParams = {}) => {
    const search = new URLSearchParams();
    if (params.status) search.set('status', params.status);
    if (params.page !== undefined) search.set('page', String(params.page));
    if (params.pageSize !== undefined) search.set('pageSize', String(params.pageSize));
    const query = search.toString();
    return request<PaginatedResponse<PrintJob>>(
      'GET',
      query ? `${printingPaths.jobs}?${query}` : printingPaths.jobs,
    );
  },

  get: (jobId: string) => request<PrintJob>('GET', printingPaths.job(jobId)),

  /** A short-lived link to the PDF stored for my held job (the converted PDF for a Word or PowerPoint file). */
  fileUrl: (jobId: string) => request<PrintJobFileUrl>('GET', printingPaths.fileUrl(jobId)),

  /** Only a held job can be cancelled. */
  cancel: (jobId: string) => request<PrintJob>('POST', printingPaths.cancel(jobId)),

  /** Releases my held job so the print agent prints it. Needs `printing:admin` (the temporary step-2 trigger). */
  printNow: (jobId: string) => request<PrintJob>('POST', printingPaths.printNow(jobId)),

  /** Whether I am tapped in at the printer (so new jobs print right away). */
  session: () => request<PrintSession>('GET', printingPaths.session),

  /** My finished scans, newest first (they are deleted after 7 days). */
  listScans: () => request<PrintScan[]>('GET', printingPaths.scans),

  /** A short-lived download link for one of my scans. */
  scanUrl: (scanId: string) => request<PrintScanUrl>('GET', printingPaths.scanUrl(scanId)),

  deleteScan: (scanId: string) => request<null>('DELETE', printingPaths.scan(scanId)),

  /** Admin (`printing:admin`): scans nobody was tapped in for. */
  listOwnerlessScans: () => request<PrintScan[]>('GET', printingPaths.adminScans),

  ownerlessScanUrl: (scanId: string) =>
    request<PrintScanUrl>('GET', printingPaths.adminScanUrl(scanId)),

  deleteOwnerlessScan: (scanId: string) => request<null>('DELETE', printingPaths.adminScan(scanId)),
};
