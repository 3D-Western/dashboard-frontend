import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { ApiError } from '@/api/client/errors';
import { printingAPI } from '@/api/client/printing';
import {
  adminScanActions,
  memberScanActions,
  PrintScanList,
  type ScanActions,
} from './PrintScanList';

vi.mock('@/api/client/printing', () => ({
  printingAPI: {
    scanUrl: vi.fn(),
    deleteScan: vi.fn(),
    ownerlessScanUrl: vi.fn(),
    deleteOwnerlessScan: vi.fn(),
  },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const scan = {
  id: 's1',
  originalFilename: 'scan_0001.pdf',
  contentType: 'application/pdf' as const,
  sizeBytes: 1_258_291,
  pages: 3,
  scannedAt: '2026-12-04T15:00:00Z',
  createdAt: '2026-12-04T15:00:05Z',
  expiresAt: '2026-12-11T15:00:05Z',
};
const photo = {
  ...scan,
  id: 's2',
  originalFilename: null,
  contentType: 'image/jpeg' as const,
  pages: null,
  sizeBytes: 340_000,
};

const actions: ScanActions = { url: vi.fn(), remove: vi.fn() };
const url = actions.url as ReturnType<typeof vi.fn>;
const remove = actions.remove as ReturnType<typeof vi.fn>;

let tab: { opener: unknown; location: { href: string }; close: ReturnType<typeof vi.fn> };

beforeEach(() => {
  vi.clearAllMocks();
  tab = { opener: 'x', location: { href: '' }, close: vi.fn() };
  vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window);
});
afterEach(() => vi.restoreAllMocks());

function renderList(scans = [scan, photo], onChanged = vi.fn()) {
  render(
    <PrintScanList scans={scans} actions={actions} onChanged={onChanged} empty="Nothing here." />,
  );
  return onChanged;
}

describe('PrintScanList', () => {
  it('shows the empty words when there are no scans', () => {
    renderList([]);
    expect(screen.getByText('Nothing here.')).toBeInTheDocument();
  });

  it('shows name, kind, pages, size, date and the day it is deleted', () => {
    renderList();

    expect(screen.getByText('scan_0001.pdf')).toBeInTheDocument();
    expect(screen.getByText('PDF · 3 pages · 1.2 MB')).toBeInTheDocument();
    expect(screen.getAllByText(/^Scanned Dec 4, \d+:00 [AP]M$/)).toHaveLength(2);
    expect(screen.getAllByText(/^Deleted on Dec 1[12]$/)).toHaveLength(2);
    // A photo with no name from the printer
    expect(screen.getByText('Scan (photo)')).toBeInTheDocument();
    expect(screen.getByText('Photo · 332 KB')).toBeInTheDocument();
  });

  it('opens the download link in the tab it opened inside the tap', async () => {
    url.mockResolvedValue({ url: 'https://storage/scan.pdf', expiresIn: 300 });
    renderList();

    await userEvent.click(screen.getByRole('button', { name: 'Download scan_0001.pdf' }));

    await waitFor(() => expect(tab.location.href).toBe('https://storage/scan.pdf'));
    expect(url).toHaveBeenCalledWith('s1');
    expect(tab.opener).toBeNull();
  });

  it('goes to the link in this tab when the browser blocks the new one', async () => {
    (window.open as ReturnType<typeof vi.fn>).mockReturnValue(null);
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign });
    url.mockResolvedValue({ url: 'https://storage/scan.pdf', expiresIn: 300 });
    renderList();

    await userEvent.click(screen.getByRole('button', { name: 'Download scan_0001.pdf' }));

    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://storage/scan.pdf'));
    vi.unstubAllGlobals();
  });

  it('closes the tab and says why when the link cannot be made', async () => {
    url.mockRejectedValue(new ApiError('SCAN_WRONG_STATE', 'This scan is gone.'));
    renderList();

    await userEvent.click(screen.getByRole('button', { name: 'Download scan_0001.pdf' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('This scan is gone.'));
    expect(tab.close).toHaveBeenCalled();
  });

  it('uses a plain message for an unexpected download error', async () => {
    url.mockRejectedValue(new Error('boom'));
    renderList();

    await userEvent.click(screen.getByRole('button', { name: 'Download scan_0001.pdf' }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'We could not open the scan. Try again in a moment.',
      ),
    );
  });

  it('asks before deleting and does nothing when the member keeps the scan', async () => {
    renderList();

    await userEvent.click(screen.getByRole('button', { name: 'Delete scan_0001.pdf' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Delete this scan?');
    expect(dialog).toHaveTextContent('scan_0001.pdf');

    await userEvent.click(screen.getByRole('button', { name: 'Keep it' }));

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(remove).not.toHaveBeenCalled();
  });

  it('deletes after the confirm, tells the member and asks the page to refresh', async () => {
    remove.mockResolvedValue(null);
    const onChanged = renderList();

    await userEvent.click(screen.getByRole('button', { name: 'Delete scan_0001.pdf' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Delete scan' }));

    await waitFor(() => expect(remove).toHaveBeenCalledWith('s1'));
    expect(toast.success).toHaveBeenCalledWith('Scan deleted.');
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
  });

  it('shows the server message when a delete fails, and still refreshes', async () => {
    remove.mockRejectedValue(new ApiError('SCAN_NOT_FOUND', 'Scan not found'));
    const onChanged = renderList();

    await userEvent.click(screen.getByRole('button', { name: 'Delete scan_0001.pdf' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Delete scan' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Scan not found'));
    expect(onChanged).toHaveBeenCalled();
  });

  it('uses a plain message for an unexpected delete error', async () => {
    remove.mockRejectedValue(new Error('boom'));
    renderList();

    await userEvent.click(screen.getByRole('button', { name: 'Delete scan_0001.pdf' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Delete scan' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('We could not delete that scan.'));
  });

  it('keeps the buttons of a scan off while its download is running', async () => {
    let finish: (v: { url: string; expiresIn: number }) => void = () => {};
    url.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    renderList();

    await userEvent.click(screen.getByRole('button', { name: 'Download scan_0001.pdf' }));
    expect(screen.getByRole('button', { name: 'Download scan_0001.pdf' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Delete scan_0001.pdf' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Download Scan (photo)' })).toBeEnabled();

    finish({ url: 'https://storage/x', expiresIn: 300 });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Download scan_0001.pdf' })).toBeEnabled(),
    );
  });
});

describe('scan actions', () => {
  it('member actions call the member endpoints, admin actions the ones for scans with no owner', async () => {
    await memberScanActions.url('a');
    await memberScanActions.remove('a');
    await adminScanActions.url('b');
    await adminScanActions.remove('b');

    expect(printingAPI.scanUrl).toHaveBeenCalledWith('a');
    expect(printingAPI.deleteScan).toHaveBeenCalledWith('a');
    expect(printingAPI.ownerlessScanUrl).toHaveBeenCalledWith('b');
    expect(printingAPI.deleteOwnerlessScan).toHaveBeenCalledWith('b');
  });
});
