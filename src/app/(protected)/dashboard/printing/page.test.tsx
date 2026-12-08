import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { render, screen } from '@testing-library/react';
import { createMockUser, perm } from '@test/utils/mockFactories';
import { PERMISSIONS } from '@/constants/permissions';
import { validateSession } from '@/lib/auth';
import PrintingPage from './page';

vi.mock('@/lib/auth', () => ({ validateSession: vi.fn() }));
vi.mock('@/components/Printing/PrintingView', () => ({
  PrintingView: ({ canPrintNow }: { canPrintNow?: boolean }) => (
    <div>printing view {canPrintNow ? 'with print now' : 'without print now'}</div>
  ),
}));

const session = validateSession as Mock;

beforeEach(() => vi.clearAllMocks());

describe('Printing page', () => {
  it('shows the printing view to someone with printing:use', async () => {
    session.mockResolvedValue(createMockUser({ permissions: [perm(PERMISSIONS.PRINTING_USE)] }));

    render(await PrintingPage());

    expect(screen.getByText('printing view without print now')).toBeInTheDocument();
  });

  it('turns on Print now only for someone with printing:admin', async () => {
    session.mockResolvedValue(
      createMockUser({
        permissions: [perm(PERMISSIONS.PRINTING_USE), perm(PERMISSIONS.PRINTING_ADMIN)],
      }),
    );

    render(await PrintingPage());

    expect(screen.getByText('printing view with print now')).toBeInTheDocument();
  });

  it('shows Access Denied, and no form, without printing:use', async () => {
    session.mockResolvedValue(createMockUser());

    render(await PrintingPage());

    expect(screen.getByText('Access Denied')).toBeInTheDocument();
    expect(screen.queryByText(/printing view/)).not.toBeInTheDocument();
  });

  it('shows Access Denied when there is no session', async () => {
    session.mockResolvedValue(null);

    render(await PrintingPage());

    expect(screen.getByText('Access Denied')).toBeInTheDocument();
  });
});
