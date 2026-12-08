import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { render, screen } from '@test/utils/render';
import { createMockUser, perm } from '@test/utils/mockFactories';
import { printingAPI } from '@/api/client/printing';
import { PERMISSIONS } from '@/constants/permissions';
import { PrintingSummary } from './PrintingSummary';

vi.mock('@/api/client/printing', () => ({ printingAPI: { list: vi.fn() } }));

const list = printingAPI.list as Mock;
const member = () => createMockUser({ permissions: [perm(PERMISSIONS.PRINTING_USE)] });

beforeEach(() => vi.clearAllMocks());

describe('PrintingSummary (dashboard home)', () => {
  it('shows the number of waiting jobs and links to the Printing page', async () => {
    list.mockResolvedValue({ data: [], pagination: { totalItems: 2 } });
    render(<PrintingSummary />, { user: member() });

    expect(await screen.findByText(/2 jobs are waiting/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /print a file/i })).toHaveAttribute(
      'href',
      '/dashboard/printing',
    );
    expect(list).toHaveBeenCalledWith({ status: 'HELD', pageSize: 1 });
  });

  it('says nothing is waiting when there are no held jobs', async () => {
    list.mockResolvedValue({ data: [], pagination: { totalItems: 0 } });
    render(<PrintingSummary />, { user: member() });

    expect(await screen.findByText(/nothing is waiting/i)).toBeInTheDocument();
  });

  it('says so when the count cannot be loaded', async () => {
    list.mockRejectedValue(new Error('down'));
    render(<PrintingSummary />, { user: member() });

    expect(await screen.findByText(/couldn't check your print jobs/i)).toBeInTheDocument();
  });

  it('is not shown to someone without printing access', () => {
    render(<PrintingSummary />, { user: createMockUser() });

    expect(screen.queryByRole('heading', { name: 'Paper printing' })).not.toBeInTheDocument();
    expect(list).not.toHaveBeenCalled();
  });
});
