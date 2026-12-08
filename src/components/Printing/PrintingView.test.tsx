import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { printingAPI } from '@/api/client/printing';
import { PrintingView, REFRESH_MS, SCAN_REFRESH_MS } from './PrintingView';

vi.mock('@/api/client/printing', () => ({
  printingAPI: {
    list: vi.fn(),
    create: vi.fn(),
    uploadFile: vi.fn(),
    completeUpload: vi.fn(),
    cancel: vi.fn(),
    printNow: vi.fn(),
    listScans: vi.fn(),
    session: vi.fn(),
    scanUrl: vi.fn(),
    deleteScan: vi.fn(),
    listOwnerlessScans: vi.fn(),
    ownerlessScanUrl: vi.fn(),
    deleteOwnerlessScan: vi.fn(),
  },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/api/client/training', () => ({
  trainingAPI: {
    getMyTrainings: vi.fn().mockResolvedValue({
      orientationComplete: true,
      orientationRequired: true,
      trainings: [],
    }),
  },
}));

const list = printingAPI.list as Mock;
const listScans = printingAPI.listScans as Mock;
const session = printingAPI.session as Mock;
const listOwnerless = printingAPI.listOwnerlessScans as Mock;

const scan = {
  id: 's1',
  originalFilename: 'scan_0001.pdf',
  contentType: 'application/pdf',
  sizeBytes: 1_258_291,
  pages: 3,
  scannedAt: '2026-12-04T15:00:00Z',
  createdAt: '2026-12-04T15:00:05Z',
  expiresAt: '2026-12-11T15:00:05Z',
};

const heldJob = {
  id: 'j1',
  originalFilename: 'essay.pdf',
  copies: 1,
  sides: 'ONE_SIDED',
  colour: 'BLACK_WHITE',
  paperType: 'PLAIN',
  paperSize: 'LETTER',
  tray: 'AUTO',
  orientation: 'AUTO',
  pagesPerSheet: 1,
  scaling: 'FIT',
  quality: 'NORMAL',
  pageRanges: null,
  pagesToPrint: 3,
  pages: 3,
  status: 'HELD',
  failureReason: null,
  createdAt: '2026-12-03T10:00:00Z',
  heldAt: '2026-12-03T10:01:00Z',
  finishedAt: null,
  releasedAt: null,
  printingStartedAt: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  listScans.mockResolvedValue([]);
  session.mockResolvedValue({ tappedIn: false, since: null, printerConfigured: true });
  listOwnerless.mockResolvedValue([]);
});

describe('PrintingView', () => {
  it('tells members that jobs print when they tap their card, and lists their jobs', async () => {
    list.mockResolvedValue({ data: [heldJob], pagination: { totalItems: 1 } });
    render(<PrintingView />);

    expect(screen.getByText(/tap your card at the\s+printer/i)).toBeInTheDocument();
    expect(await screen.findByText('essay.pdf')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /print a file/i })).toBeInTheDocument();
  });

  it('offers a retry when the jobs cannot be loaded', async () => {
    list.mockRejectedValueOnce(new Error('down'));
    list.mockResolvedValueOnce({ data: [], pagination: { totalItems: 0 } });
    render(<PrintingView />);

    await userEvent.click(await screen.findByRole('button', { name: /try again/i }));

    expect(await screen.findByText(/no print jobs yet/i)).toBeInTheDocument();
  });

  it('puts the Maker Orientation lock in place of the upload form up front, and keeps the job list', async () => {
    const { trainingAPI } = await import('@/api/client/training');
    (trainingAPI.getMyTrainings as Mock).mockResolvedValueOnce({
      orientationComplete: false,
      orientationRequired: true,
      trainings: [],
    });
    list.mockResolvedValue({ data: [heldJob], pagination: { totalItems: 1 } });
    render(<PrintingView />);

    expect(
      await screen.findByRole('heading', { name: /finish maker orientation/i }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText(/pdf file/i)).not.toBeInTheDocument();
    expect(await screen.findByText('essay.pdf')).toBeInTheDocument();
  });

  it('shows Print now on a held job only when the person is an admin', async () => {
    list.mockResolvedValue({ data: [heldJob], pagination: { totalItems: 1 } });
    const { unmount } = render(<PrintingView />);
    await screen.findByText('essay.pdf');
    expect(
      screen.queryByRole('button', { name: /print now: essay\.pdf/i }),
    ).not.toBeInTheDocument();
    unmount();

    render(<PrintingView canPrintNow />);
    expect(
      await screen.findByRole('button', { name: /print now: essay\.pdf/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/press print now on a held job/i)).toBeInTheDocument();
  });

  describe('while a job is released or printing', () => {
    beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
    afterEach(() => vi.useRealTimers());

    it('refreshes the list until the job is done, then stops', async () => {
      list
        .mockResolvedValueOnce({
          data: [{ ...heldJob, status: 'PRINTING', printingStartedAt: '2026-12-04T09:00:00Z' }],
          pagination: { totalItems: 1 },
        })
        .mockResolvedValue({
          data: [{ ...heldJob, status: 'DONE' }],
          pagination: { totalItems: 1 },
        });
      render(<PrintingView canPrintNow />);
      expect(await screen.findByText('Printing')).toBeInTheDocument();
      expect(list).toHaveBeenCalledTimes(1);

      await act(() => vi.advanceTimersByTimeAsync(REFRESH_MS + 100));

      expect(await screen.findByText('Printed')).toBeInTheDocument();
      expect(list).toHaveBeenCalledTimes(2);

      await act(() => vi.advanceTimersByTimeAsync(REFRESH_MS * 3));
      expect(list).toHaveBeenCalledTimes(2);
    });

    it('keeps the list on screen when a background refresh fails', async () => {
      list
        .mockResolvedValueOnce({
          data: [{ ...heldJob, status: 'PRINTING', printingStartedAt: '2026-12-04T09:00:00Z' }],
          pagination: { totalItems: 1 },
        })
        .mockRejectedValueOnce(new Error('offline'))
        .mockResolvedValue({
          data: [{ ...heldJob, status: 'DONE' }],
          pagination: { totalItems: 1 },
        });
      render(<PrintingView />);
      expect(await screen.findByText('Printing')).toBeInTheDocument();

      await act(() => vi.advanceTimersByTimeAsync(REFRESH_MS + 100));

      expect(list).toHaveBeenCalledTimes(2);
      expect(screen.getByText('essay.pdf')).toBeInTheDocument();
      expect(screen.queryByText(/couldn.t load your print jobs/i)).not.toBeInTheDocument();

      await act(() => vi.advanceTimersByTimeAsync(REFRESH_MS + 100));
      expect(await screen.findByText('Printed')).toBeInTheDocument();
    });

    it('also refreshes a held job that was released, and not a plain held job', async () => {
      list.mockResolvedValue({
        data: [{ ...heldJob, releasedAt: '2026-12-04T09:00:00Z' }],
        pagination: { totalItems: 1 },
      });
      const { unmount } = render(<PrintingView />);
      expect(await screen.findByText('Sending to the printer')).toBeInTheDocument();
      await act(() => vi.advanceTimersByTimeAsync(REFRESH_MS + 100));
      expect(list.mock.calls.length).toBeGreaterThanOrEqual(2);
      unmount();

      list.mockClear();
      list.mockResolvedValue({ data: [heldJob], pagination: { totalItems: 1 } });
      render(<PrintingView />);
      await screen.findByText('Waiting for your card tap');
      await act(() => vi.advanceTimersByTimeAsync(REFRESH_MS * 3));
      expect(list).toHaveBeenCalledTimes(1);
    });
  });
  describe('scans and the tapped-in banner', () => {
    it('explains how to scan when there are no scans, and says scans are deleted after 7 days', async () => {
      list.mockResolvedValue({ data: [], pagination: { totalItems: 0 } });
      render(<PrintingView />);

      expect(screen.getByRole('heading', { name: /your scans/i })).toBeInTheDocument();
      expect(
        await screen.findByText(/tap your card at the printer, scan at its screen/i),
      ).toBeInTheDocument();
      expect(screen.getByText('Scans are deleted after 7 days.')).toBeInTheDocument();
    });

    it('lists my scans', async () => {
      list.mockResolvedValue({ data: [], pagination: { totalItems: 0 } });
      listScans.mockResolvedValue([scan]);
      render(<PrintingView />);

      expect(await screen.findByText('scan_0001.pdf')).toBeInTheDocument();
      expect(screen.getByText(/PDF · 3 pages · 1.2 MB/)).toBeInTheDocument();
    });

    it('offers a retry when scans cannot be loaded', async () => {
      list.mockResolvedValue({ data: [], pagination: { totalItems: 0 } });
      listScans.mockRejectedValueOnce(new Error('down')).mockResolvedValue([scan]);
      render(<PrintingView />);

      await userEvent.click(await screen.findByRole('button', { name: /try again/i }));

      expect(await screen.findByText('scan_0001.pdf')).toBeInTheDocument();
    });

    it('shows the tapped-in banner only while the member is tapped in', async () => {
      list.mockResolvedValue({ data: [], pagination: { totalItems: 0 } });
      session.mockResolvedValue({
        tappedIn: true,
        since: '2026-12-04T15:00:00Z',
        printerConfigured: true,
      });
      const { unmount } = render(<PrintingView />);
      expect(
        await screen.findByText(/you.re tapped in at the printer\. new jobs print right away/i),
      ).toBeInTheDocument();
      unmount();

      session.mockResolvedValue({ tappedIn: false, since: null, printerConfigured: true });
      render(<PrintingView />);
      await screen.findByText(/no scans yet/i);
      expect(screen.queryByText(/tapped in at the printer/i)).not.toBeInTheDocument();
    });

    it('says a job prints as soon as it is uploaded while auto-release is on, and asks for no card tap', async () => {
      list.mockResolvedValue({ data: [], pagination: { totalItems: 0 } });
      session.mockResolvedValue({
        tappedIn: false,
        since: null,
        printerConfigured: false,
        autoRelease: true,
      });
      render(<PrintingView />);
      expect(await screen.findByText(/it prints as soon as it is uploaded/i)).toBeInTheDocument();
      expect(screen.queryByText(/then tap your card at the printer/i)).not.toBeInTheDocument();
    });

    it('shows no banner when the printer is not set up, or when the session cannot be read', async () => {
      list.mockResolvedValue({ data: [], pagination: { totalItems: 0 } });
      session.mockResolvedValue({ tappedIn: true, since: null, printerConfigured: false });
      const { unmount } = render(<PrintingView />);
      await screen.findByText(/no scans yet/i);
      expect(screen.queryByText(/tapped in at the printer/i)).not.toBeInTheDocument();
      unmount();

      session.mockRejectedValue(new Error('down'));
      render(<PrintingView />);
      await screen.findByText(/no scans yet/i);
      expect(screen.queryByText(/tapped in at the printer/i)).not.toBeInTheDocument();
    });

    it('takes the banner away when a later look at the session fails, instead of keeping the old one', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        list.mockResolvedValue({ data: [], pagination: { totalItems: 0 } });
        session.mockResolvedValue({
          tappedIn: true,
          since: '2026-12-04T15:00:00Z',
          printerConfigured: true,
        });
        render(<PrintingView />);
        await screen.findByText(/tapped in at the printer/i);

        session.mockRejectedValue(new Error('offline'));
        await act(() => vi.advanceTimersByTimeAsync(SCAN_REFRESH_MS + 100));

        expect(screen.queryByText(/tapped in at the printer/i)).not.toBeInTheDocument();
      } finally {
        vi.useRealTimers();
      }
    });

    it('loads the job list again when the member taps in', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        list.mockResolvedValue({ data: [heldJob], pagination: { totalItems: 1 } });
        render(<PrintingView />);
        await screen.findByText('essay.pdf');
        expect(list).toHaveBeenCalledTimes(1);

        session.mockResolvedValue({
          tappedIn: true,
          since: '2026-12-04T15:00:00Z',
          printerConfigured: true,
        });
        await act(() => vi.advanceTimersByTimeAsync(SCAN_REFRESH_MS + 100));

        await screen.findByText(/tapped in at the printer/i);
        expect(list).toHaveBeenCalledTimes(2);
        // Still tapped in on the next look: no further job reload
        await act(() => vi.advanceTimersByTimeAsync(SCAN_REFRESH_MS));
        expect(list).toHaveBeenCalledTimes(2);
      } finally {
        vi.useRealTimers();
      }
    });

    it('shows scans without an owner only to an admin', async () => {
      list.mockResolvedValue({ data: [], pagination: { totalItems: 0 } });
      listOwnerless.mockResolvedValue([{ ...scan, id: 's9', originalFilename: 'lost.pdf' }]);
      const { unmount } = render(<PrintingView />);
      await screen.findByText(/no scans yet/i);
      expect(screen.queryByText('lost.pdf')).not.toBeInTheDocument();
      expect(listOwnerless).not.toHaveBeenCalled();
      unmount();

      render(<PrintingView canPrintNow />);
      expect(await screen.findByText('lost.pdf')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /scans with no owner/i })).toBeInTheDocument();
    });

    it('says so when an admin has no scans without an owner', async () => {
      list.mockResolvedValue({ data: [], pagination: { totalItems: 0 } });
      render(<PrintingView canPrintNow />);
      expect(await screen.findByText(/no scans without an owner/i)).toBeInTheDocument();
    });

    it('shows an error with a retry, not a skeleton for ever, when an admin cannot load the scans with no owner', async () => {
      list.mockResolvedValue({ data: [], pagination: { totalItems: 0 } });
      listOwnerless
        .mockRejectedValueOnce(new Error('down'))
        .mockResolvedValue([{ ...scan, id: 's9', originalFilename: 'lost.pdf' }]);
      render(<PrintingView canPrintNow />);

      expect(await screen.findByText(/couldn.t load the scans with no owner/i)).toBeInTheDocument();
      expect(
        screen.queryByRole('status', { name: /loading scans with no owner/i }),
      ).not.toBeInTheDocument();

      await userEvent.click(screen.getAllByRole('button', { name: /try again/i }).at(-1)!);

      expect(await screen.findByText('lost.pdf')).toBeInTheDocument();
    });

    describe('refresh', () => {
      beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
      afterEach(() => vi.useRealTimers());

      it('looks again every 10 seconds while open, skips a hidden page, and stops on unmount', async () => {
        list.mockResolvedValue({ data: [], pagination: { totalItems: 0 } });
        const { unmount } = render(<PrintingView />);
        await screen.findByText(/no scans yet/i);
        expect(listScans).toHaveBeenCalledTimes(1);

        listScans.mockResolvedValue([scan]);
        await act(() => vi.advanceTimersByTimeAsync(SCAN_REFRESH_MS + 100));
        expect(await screen.findByText('scan_0001.pdf')).toBeInTheDocument();
        expect(listScans).toHaveBeenCalledTimes(2);

        const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
        await act(() => vi.advanceTimersByTimeAsync(SCAN_REFRESH_MS * 3));
        expect(listScans).toHaveBeenCalledTimes(2);
        hidden.mockRestore();

        unmount();
        await act(() => vi.advanceTimersByTimeAsync(SCAN_REFRESH_MS * 3));
        expect(listScans).toHaveBeenCalledTimes(2);
      });

      it('looks again at once when the person returns to the tab or window', async () => {
        list.mockResolvedValue({ data: [], pagination: { totalItems: 0 } });
        render(<PrintingView />);
        await screen.findByText(/no scans yet/i);
        expect(listScans).toHaveBeenCalledTimes(1);

        await act(async () => {
          document.dispatchEvent(new Event('visibilitychange'));
        });
        expect(listScans).toHaveBeenCalledTimes(2);

        await act(async () => {
          window.dispatchEvent(new Event('focus'));
        });
        expect(listScans).toHaveBeenCalledTimes(3);
      });

      it('keeps the scans on screen when a background refresh fails', async () => {
        list.mockResolvedValue({ data: [], pagination: { totalItems: 0 } });
        listScans.mockResolvedValueOnce([scan]).mockRejectedValue(new Error('offline'));
        render(<PrintingView />);
        await screen.findByText('scan_0001.pdf');

        await act(() => vi.advanceTimersByTimeAsync(SCAN_REFRESH_MS + 100));

        expect(listScans).toHaveBeenCalledTimes(2);
        expect(screen.getByText('scan_0001.pdf')).toBeInTheDocument();
        expect(screen.queryByText(/couldn.t load your scans/i)).not.toBeInTheDocument();
      });
    });
  });
});
