import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { ApiError } from '@/api/client/errors';
import { printingAPI } from '@/api/client/printing';
import type { PrintJob } from '@/types/printing';
import { PrintJobList } from './PrintJobList';

vi.mock('@/api/client/printing', () => ({
  printingAPI: { cancel: vi.fn(), printNow: vi.fn(), fileUrl: vi.fn() },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const cancel = printingAPI.cancel as Mock;
const printNow = printingAPI.printNow as Mock;
const fileUrl = printingAPI.fileUrl as Mock;

const job = (overrides: Partial<PrintJob> = {}): PrintJob => ({
  id: 'j1',
  originalFilename: 'essay.pdf',
  copies: 2,
  sides: 'TWO_SIDED',
  colour: 'BLACK_WHITE',
  paperType: 'PLAIN',
  paperSize: 'LETTER',
  tray: 'AUTO',
  orientation: 'AUTO',
  pagesPerSheet: 1,
  scaling: 'FIT',
  quality: 'NORMAL',
  pageRanges: null,
  pagesToPrint: 7,
  pages: 7,
  status: 'HELD',
  failureReason: null,
  createdAt: '2026-12-03T10:00:00Z',
  heldAt: '2026-12-03T10:01:00Z',
  finishedAt: null,
  releasedAt: null,
  printingStartedAt: null,
  ...overrides,
});

beforeEach(() => vi.clearAllMocks());

describe('PrintJobList', () => {
  it('summarises the print options of a job, including the pages that print', () => {
    render(
      <PrintJobList
        jobs={[
          job({
            sides: 'TWO_SIDED_SHORT_EDGE',
            colour: 'COLOUR',
            pages: 9,
            pageRanges: '1-3,5',
            pagesToPrint: 4,
            paperSize: 'LEGAL',
            tray: 'TRAY_1',
            pagesPerSheet: 2,
          }),
        ]}
        onChanged={vi.fn()}
      />,
    );

    expect(
      screen.getByText(
        '2 copies · 4 of 9 pages (1-3,5) · two-sided, flip on short edge · colour · plain paper · Legal · tray 1 · 2 per sheet',
      ),
    ).toBeInTheDocument();
  });

  it('says so when there are no jobs', () => {
    render(<PrintJobList jobs={[]} onChanged={vi.fn()} />);

    expect(screen.getByText(/no print jobs yet/i)).toBeInTheDocument();
  });

  it('shows each job with its status, and a Cancel button only for held jobs', () => {
    render(
      <PrintJobList
        jobs={[
          job(),
          job({ id: 'j2', originalFilename: 'old.pdf', status: 'DONE' }),
          job({
            id: 'j3',
            originalFilename: 'bad.pdf',
            status: 'FAILED',
            failureReason: 'Paper jam',
          }),
        ]}
        onChanged={vi.fn()}
      />,
    );

    expect(screen.getByText('Waiting for your card tap')).toBeInTheDocument();
    expect(screen.getByText('Printed')).toBeInTheDocument();
    expect(screen.getByText('Could not print: Paper jam')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /cancel/i })).toHaveLength(1);
    expect(screen.getByRole('button', { name: /cancel essay\.pdf/i })).toBeInTheDocument();
  });

  describe('View PDF', () => {
    it('is offered on a held job only', () => {
      render(
        <PrintJobList
          jobs={[
            job({ id: 'a' }),
            job({ id: 'b', status: 'DONE', originalFilename: 'done.pdf' }),
            job({ id: 'c', status: 'UPLOADING', originalFilename: 'new.pdf' }),
            job({ id: 'd', status: 'FAILED', originalFilename: 'bad.pdf' }),
          ]}
          onChanged={vi.fn()}
        />,
      );

      expect(screen.getAllByRole('button', { name: /view pdf/i })).toHaveLength(1);
      expect(screen.getByRole('button', { name: 'View PDF: essay.pdf' })).toBeInTheDocument();
    });

    it('opens the link from the server in a new tab', async () => {
      fileUrl.mockResolvedValue({ url: 'https://storage/signed.pdf', expiresIn: 300 });
      const tab = { opener: 'x', location: { href: '' }, close: vi.fn() };
      const open = vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window);
      render(<PrintJobList jobs={[job({ originalFilename: 'Essay.docx' })]} onChanged={vi.fn()} />);

      await userEvent.click(screen.getByRole('button', { name: 'View PDF: Essay.docx' }));

      await waitFor(() => expect(tab.location.href).toBe('https://storage/signed.pdf'));
      expect(fileUrl).toHaveBeenCalledWith('j1');
      expect(open).toHaveBeenCalledWith('', '_blank');
      expect(tab.opener).toBeNull();
      open.mockRestore();
    });

    it('opens it in this tab when the browser blocked the new one', async () => {
      fileUrl.mockResolvedValue({ url: 'https://storage/signed.pdf', expiresIn: 300 });
      vi.spyOn(window, 'open').mockReturnValue(null);
      const assign = vi.fn();
      const original = window.location;
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: { ...original, assign },
      });
      render(<PrintJobList jobs={[job()]} onChanged={vi.fn()} />);

      await userEvent.click(screen.getByRole('button', { name: /view pdf/i }));

      await waitFor(() => expect(assign).toHaveBeenCalledWith('https://storage/signed.pdf'));
      Object.defineProperty(window, 'location', { configurable: true, value: original });
      vi.restoreAllMocks();
    });

    it('closes the empty tab and shows the server message when there is no link', async () => {
      fileUrl.mockRejectedValue(new ApiError('PRINT_JOB_WRONG_STATE', 'The PDF is gone.'));
      const tab = { opener: 'x', location: { href: '' }, close: vi.fn() };
      const open = vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window);
      render(<PrintJobList jobs={[job()]} onChanged={vi.fn()} />);

      await userEvent.click(screen.getByRole('button', { name: /view pdf/i }));

      await waitFor(() => expect(toast.error).toHaveBeenCalledWith('The PDF is gone.'));
      expect(tab.close).toHaveBeenCalled();
      expect(tab.location.href).toBe('');
      open.mockRestore();
    });

    it('says so in plain words when the link could not be fetched at all', async () => {
      fileUrl.mockRejectedValue(new Error('offline'));
      const open = vi.spyOn(window, 'open').mockReturnValue(null);
      render(<PrintJobList jobs={[job()]} onChanged={vi.fn()} />);

      await userEvent.click(screen.getByRole('button', { name: /view pdf/i }));

      await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith(
          'We could not open the PDF. Try again in a moment.',
        ),
      );
      open.mockRestore();
    });
  });

  it('lets a job stuck in uploading be cancelled too', async () => {
    cancel.mockResolvedValue(job({ status: 'CANCELLED' }));
    render(<PrintJobList jobs={[job({ status: 'UPLOADING' })]} onChanged={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: /cancel essay\.pdf/i }));

    await waitFor(() => expect(cancel).toHaveBeenCalledWith('j1'));
  });

  it('cancels a held job and refreshes the list', async () => {
    cancel.mockResolvedValue(job({ status: 'CANCELLED' }));
    const onChanged = vi.fn();
    render(<PrintJobList jobs={[job()]} onChanged={onChanged} />);

    await userEvent.click(screen.getByRole('button', { name: /cancel essay\.pdf/i }));

    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(cancel).toHaveBeenCalledWith('j1');
    expect(toast.success).toHaveBeenCalled();
  });

  it('shows the server message when a cancel is refused', async () => {
    cancel.mockRejectedValue(
      new ApiError('PRINT_JOB_NOT_CANCELLABLE', 'It already started printing'),
    );
    const onChanged = vi.fn();
    render(<PrintJobList jobs={[job()]} onChanged={onChanged} />);

    await userEvent.click(screen.getByRole('button', { name: /cancel essay\.pdf/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('It already started printing'));
    expect(onChanged).toHaveBeenCalled();
  });

  it('shows no Print now button to someone without the admin permission', () => {
    render(<PrintJobList jobs={[job()]} onChanged={vi.fn()} />);

    expect(screen.queryByRole('button', { name: /^print now/i })).not.toBeInTheDocument();
  });

  it('shows Print now on held jobs only, for an admin', () => {
    render(
      <PrintJobList
        canPrintNow
        jobs={[
          job(),
          job({ id: 'j2', originalFilename: 'released.pdf', releasedAt: '2026-12-04T09:00:00Z' }),
          job({ id: 'j3', originalFilename: 'busy.pdf', status: 'PRINTING' }),
          job({ id: 'j4', originalFilename: 'old.pdf', status: 'DONE' }),
        ]}
        onChanged={vi.fn()}
      />,
    );

    // The accessible name starts with the visible text (WCAG 2.5.3 label in name)
    const button = screen.getByRole('button', { name: 'Print now: essay.pdf' });
    expect(button).toHaveTextContent('Print now');
    expect(button.getAttribute('aria-label')).toMatch(/^Print now/);
    expect(screen.getAllByRole('button', { name: /^print now/i })).toHaveLength(1);
  });

  it('sends a held job to the printer and refreshes the list', async () => {
    printNow.mockResolvedValue(job({ releasedAt: '2026-12-04T09:00:00Z' }));
    const onChanged = vi.fn();
    render(<PrintJobList canPrintNow jobs={[job()]} onChanged={onChanged} />);

    await userEvent.click(screen.getByRole('button', { name: 'Print now: essay.pdf' }));

    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(printNow).toHaveBeenCalledWith('j1');
    expect(toast.success).toHaveBeenCalledWith('Sent to the printer.');
  });

  it('shows the server message when print now is refused', async () => {
    printNow.mockRejectedValue(new ApiError('FORBIDDEN', 'Missing permission: printing:admin'));
    const onChanged = vi.fn();
    render(<PrintJobList canPrintNow jobs={[job()]} onChanged={onChanged} />);

    await userEvent.click(screen.getByRole('button', { name: 'Print now: essay.pdf' }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Missing permission: printing:admin'),
    );
    expect(onChanged).toHaveBeenCalled();
  });

  it('falls back to a plain message when print now fails without a server answer', async () => {
    printNow.mockRejectedValue(new Error('network'));
    render(<PrintJobList canPrintNow jobs={[job()]} onChanged={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Print now: essay.pdf' }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('We could not send that job to the printer.'),
    );
  });

  it('turns both buttons off while a job is being sent', async () => {
    let finish: (value: unknown) => void = () => undefined;
    printNow.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    render(<PrintJobList canPrintNow jobs={[job()]} onChanged={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Print now: essay.pdf' }));

    expect(screen.getByRole('button', { name: 'Print now: essay.pdf' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /cancel essay\.pdf/i })).toBeDisabled();
    finish(job());
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Print now: essay.pdf' })).toBeEnabled(),
    );
  });

  it('shows each status clearly: sending, printing, printed and failed with its reason', () => {
    render(
      <PrintJobList
        jobs={[
          job({ id: 'a', originalFilename: 'a.pdf', releasedAt: '2026-12-04T09:00:00Z' }),
          job({ id: 'b', originalFilename: 'b.pdf', status: 'PRINTING' }),
          job({ id: 'c', originalFilename: 'c.pdf', status: 'DONE' }),
          job({
            id: 'd',
            originalFilename: 'd.pdf',
            status: 'FAILED',
            failureReason: 'Out of paper',
          }),
          job({ id: 'e', originalFilename: 'e.pdf', status: 'FAILED' }),
        ]}
        onChanged={vi.fn()}
      />,
    );

    expect(screen.getByText('Sending to the printer')).toBeInTheDocument();
    expect(screen.getByText('Printing')).toBeInTheDocument();
    expect(screen.getByText(/the printer is working on it/i)).toBeInTheDocument();
    expect(screen.getByText('Printed')).toBeInTheDocument();
    expect(screen.getByText('Could not print: Out of paper')).toBeInTheDocument();
    expect(screen.getByText('Could not print.')).toBeInTheDocument();
    // A released job can still be cancelled until the printer takes it
    expect(screen.getByRole('button', { name: 'Cancel a.pdf' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel b.pdf' })).not.toBeInTheDocument();
  });

  it('shows a reason on a cancelled or expired job too', () => {
    render(
      <PrintJobList
        jobs={[job({ status: 'EXPIRED', failureReason: 'Not printed within 7 days' })]}
        onChanged={vi.fn()}
      />,
    );

    expect(screen.getByText('Not printed within 7 days')).toBeInTheDocument();
  });
});
