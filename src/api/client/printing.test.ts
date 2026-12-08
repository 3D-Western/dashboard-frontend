import { describe, it, expect, beforeEach } from 'vitest';
import { http, HttpResponse } from 'msw';
import { mockServer } from '@/api/mocks';
import { ApiError } from './errors';
import { printingAPI, printingPaths } from './printing';

interface Seen {
  method: string;
  url: URL;
}

let seen: Seen[] = [];

function answer(data: unknown = null, init: { status?: number; error?: object } = {}) {
  mockServer.use(
    http.all('*/api/v1/*', ({ request }) => {
      seen.push({ method: request.method, url: new URL(request.url) });
      return HttpResponse.json(
        init.error ? { success: false, data: null, error: init.error } : { success: true, data },
        { status: init.status ?? 200 },
      );
    }),
  );
}

beforeEach(() => {
  seen = [];
});

describe('printingAPI', () => {
  it('has the paths of the member print API, including print-now', () => {
    expect(printingPaths.printNow('abc')).toBe('/api/v1/print-jobs/abc/print-now');
    expect(printingPaths.cancel('abc')).toBe('/api/v1/print-jobs/abc/cancel');
  });

  it('gets the link to the held PDF of one job', async () => {
    answer({ url: 'https://storage/signed.pdf', expiresIn: 300 });

    const link = await printingAPI.fileUrl('j1');

    expect(link).toEqual({ url: 'https://storage/signed.pdf', expiresIn: 300 });
    expect(seen[0].method).toBe('GET');
    expect(seen[0].url.pathname).toBe('/api/v1/print-jobs/j1/file-url');
    expect(printingPaths.fileUrl('j1')).toBe('/api/v1/print-jobs/j1/file-url');
  });

  it('posts print-now for one job and returns the released job', async () => {
    answer({ id: 'j1', status: 'HELD', releasedAt: '2026-12-04T09:00:00Z' });

    const job = await printingAPI.printNow('j1');

    expect(job.releasedAt).toBe('2026-12-04T09:00:00Z');
    expect(seen).toHaveLength(1);
    expect(seen[0].method).toBe('POST');
    expect(seen[0].url.pathname).toBe('/api/v1/print-jobs/j1/print-now');
  });

  it('throws the server error when print-now is forbidden', async () => {
    answer(null, { status: 403, error: { code: 'FORBIDDEN', message: 'Missing permission' } });

    await expect(printingAPI.printNow('j1')).rejects.toBeInstanceOf(ApiError);
  });

  it('lists with the status and paging as query parameters', async () => {
    answer({ data: [], pagination: {} });

    await printingAPI.list({ status: 'PRINTING', page: 2, pageSize: 5 });

    expect(seen[0].url.searchParams.get('status')).toBe('PRINTING');
    expect(seen[0].url.searchParams.get('page')).toBe('2');
    expect(seen[0].url.searchParams.get('pageSize')).toBe('5');
  });
});

describe('printingAPI scans and session', () => {
  it('has the paths of the scan and session endpoints', () => {
    expect(printingPaths.session).toBe('/api/v1/print-session');
    expect(printingPaths.scans).toBe('/api/v1/scans');
    expect(printingPaths.scan('s1')).toBe('/api/v1/scans/s1');
    expect(printingPaths.scanUrl('s1')).toBe('/api/v1/scans/s1/download-url');
    expect(printingPaths.adminScans).toBe('/api/v1/admin/scans');
    expect(printingPaths.adminScan('s1')).toBe('/api/v1/admin/scans/s1');
    expect(printingPaths.adminScanUrl('s1')).toBe('/api/v1/admin/scans/s1/download-url');
  });

  it('reads whether I am tapped in', async () => {
    answer({ tappedIn: true, since: '2026-12-04T15:00:00Z', printerConfigured: true });

    const session = await printingAPI.session();

    expect(session.tappedIn).toBe(true);
    expect(seen[0].method).toBe('GET');
    expect(seen[0].url.pathname).toBe('/api/v1/print-session');
  });

  it('lists my scans, gets a download link and deletes one', async () => {
    answer([{ id: 's1' }]);
    expect(await printingAPI.listScans()).toEqual([{ id: 's1' }]);
    expect([seen[0].method, seen[0].url.pathname]).toEqual(['GET', '/api/v1/scans']);

    answer({ url: 'https://storage/s.pdf', expiresIn: 300 });
    expect((await printingAPI.scanUrl('s1')).url).toBe('https://storage/s.pdf');
    expect(seen[1].url.pathname).toBe('/api/v1/scans/s1/download-url');

    answer(null);
    expect(await printingAPI.deleteScan('s1')).toBeNull();
    expect([seen[2].method, seen[2].url.pathname]).toEqual(['DELETE', '/api/v1/scans/s1']);
  });

  it('lists, downloads and deletes scans with no owner (admin)', async () => {
    answer([{ id: 's9' }]);
    await printingAPI.listOwnerlessScans();
    expect(seen[0].url.pathname).toBe('/api/v1/admin/scans');

    answer({ url: 'https://storage/s.pdf', expiresIn: 300 });
    await printingAPI.ownerlessScanUrl('s9');
    expect(seen[1].url.pathname).toBe('/api/v1/admin/scans/s9/download-url');

    answer(null);
    await printingAPI.deleteOwnerlessScan('s9');
    expect([seen[2].method, seen[2].url.pathname]).toEqual(['DELETE', '/api/v1/admin/scans/s9']);
  });

  it("throws the server error when a scan is not the caller's", async () => {
    answer(null, { status: 404, error: { code: 'SCAN_NOT_FOUND', message: 'Scan not found' } });
    await expect(printingAPI.deleteScan('x')).rejects.toBeInstanceOf(ApiError);
  });
});
