import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { render } from '@test/utils/render';
import { createMockUser, perm } from '@test/utils/mockFactories';
import { createAdminDropoff, createDropoffLaptop, pageOf } from '@test/utils/dropoffFactories';
import { dropoffAdminApi } from '@/api/client/dropoff';
import { ApiError } from '@/api/client/errors';
import { copyToClipboard } from '@/lib/clipboard';
import { PERMISSIONS } from '@/constants/permissions';
import { DropOffAdmin } from './DropOffAdmin';

vi.mock('@/api/client/dropoff', () => ({
  dropoffAdminApi: {
    listLaptops: vi.fn(),
    addLaptop: vi.fn(),
    updateLaptop: vi.fn(),
    rotateToken: vi.fn(),
    removeLaptop: vi.fn(),
    listDropoffs: vi.fn(),
  },
}));
vi.mock('@/lib/clipboard', () => ({ copyToClipboard: vi.fn() }));

const api = dropoffAdminApi as unknown as Record<string, Mock>;
const admin = createMockUser({ permissions: [perm(PERMISSIONS.DROPOFF_ADMIN)] });
const TOKEN = 'do_abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG';

beforeEach(() => {
  api.listLaptops.mockResolvedValue([createDropoffLaptop()]);
  api.listDropoffs.mockResolvedValue(pageOf([createAdminDropoff()]));
  (copyToClipboard as Mock).mockResolvedValue(undefined);
});

async function open() {
  render(<DropOffAdmin />, { user: admin });
  // The cards and the table are both in the page, so each name shows twice.
  await screen.findAllByText('Laser laptop');
}

describe('DropOffAdmin laptops', () => {
  it('lists the laptops with their status and last seen', async () => {
    api.listLaptops.mockResolvedValue([
      createDropoffLaptop({ id: 1, name: 'Laser laptop', online: true }),
      createDropoffLaptop({ id: 2, name: 'CNC laptop', online: false, lastSeenAt: null }),
      createDropoffLaptop({ id: 3, name: 'Old laptop', active: false }),
    ]);
    await open();

    const table = screen.getAllByRole('table')[0];
    expect(within(table).getByText('Laser laptop')).toBeInTheDocument();
    expect(within(table).getByText('In use')).toBeInTheDocument();
    expect(within(table).getByText('Not in use')).toBeInTheDocument();
    expect(within(table).getByText('1 min ago')).toBeInTheDocument();
    expect(within(table).getByText('never')).toBeInTheDocument();
    // a removed laptop is not listed
    expect(screen.queryByText('Old laptop')).not.toBeInTheDocument();
  });

  it('explains that a laptop is in use while a student is signed in', async () => {
    await open();

    expect(
      screen.getByText(/shows as in use while a student is signed in on it/i),
    ).toBeInTheDocument();
  });

  it('shows each laptop’s file types in short, with the whole list on hover', async () => {
    api.listLaptops.mockResolvedValue([
      createDropoffLaptop({
        id: 1,
        name: 'Laser laptop',
        allowedExtensions: ['svg', 'dxf'],
      }),
      createDropoffLaptop({
        id: 2,
        name: 'CNC laptop',
        allowedExtensions: ['stl', 'gcode', 'nc', 'obj', '3mf', 'step', 'stp', 'txt'],
      }),
    ]);
    await open();

    const table = screen.getAllByRole('table')[0];
    expect(within(table).getByText('svg, dxf')).toBeInTheDocument();
    const long = within(table).getByText('stl, gcode, nc, obj, 3mf, step +2 more');
    expect(long).toHaveAttribute('title', 'stl, gcode, nc, obj, 3mf, step, stp, txt');
  });

  it('says when there is no laptop yet', async () => {
    api.listLaptops.mockResolvedValue([]);
    render(<DropOffAdmin />, { user: admin });

    expect((await screen.findAllByText(/no laptop yet/i)).length).toBeGreaterThan(0);
  });

  it('shows the permission message to someone without dropoff:admin', () => {
    render(<DropOffAdmin />, {
      user: createMockUser({ permissions: [perm(PERMISSIONS.DROPOFF_USE)] }),
    });

    expect(screen.getByText(/do not have permission/i)).toBeInTheDocument();
    expect(api.listLaptops).not.toHaveBeenCalled();
  });

  it('adds a laptop and shows its token once; only "I have saved it" closes it', async () => {
    api.addLaptop.mockResolvedValue({
      laptop: createDropoffLaptop({ id: 2, name: 'Spare laptop' }),
      token: TOKEN,
    });
    await open();

    await userEvent.click(screen.getByRole('button', { name: /add laptop/i }));
    await userEvent.type(screen.getByLabelText('Name'), '  Spare laptop ');
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: /^add laptop$/i }),
    );

    expect(api.addLaptop).toHaveBeenCalledWith('Spare laptop', undefined);
    const dialog = await screen.findByRole('dialog', { name: /token for spare laptop/i });
    expect(within(dialog).getByDisplayValue(TOKEN)).toBeInTheDocument();
    await waitFor(() => expect(api.listLaptops).toHaveBeenCalledTimes(2));

    await userEvent.keyboard('{Escape}');
    expect(screen.getByRole('dialog', { name: /token for spare laptop/i })).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole('button', { name: /copy/i }));
    expect(copyToClipboard).toHaveBeenCalledWith(TOKEN);

    await userEvent.click(within(dialog).getByRole('button', { name: /i have saved it/i }));
    await waitFor(() => expect(screen.queryByDisplayValue(TOKEN)).not.toBeInTheDocument());
  });

  it('adds a laptop with its own file types, cleaned up', async () => {
    api.addLaptop.mockResolvedValue({
      laptop: createDropoffLaptop({ id: 2, name: 'CNC laptop' }),
      token: TOKEN,
    });
    await open();

    await userEvent.click(screen.getByRole('button', { name: /add laptop/i }));
    await userEvent.type(screen.getByLabelText('Name'), 'CNC laptop');
    await userEvent.type(
      screen.getByLabelText(/file types this laptop can open/i),
      ' STL, .gcode;  NC stl',
    );
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: /^add laptop$/i }),
    );

    expect(api.addLaptop).toHaveBeenCalledWith('CNC laptop', ['stl', 'gcode', 'nc']);
    expect(
      await screen.findByRole('dialog', { name: /token for cnc laptop/i }),
    ).toBeInTheDocument();
  });

  it('refuses a file type with odd characters before adding', async () => {
    await open();

    await userEvent.click(screen.getByRole('button', { name: /add laptop/i }));
    await userEvent.type(screen.getByLabelText('Name'), 'CNC laptop');
    await userEvent.type(screen.getByLabelText(/file types this laptop can open/i), 'stl, a/b');
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: /^add laptop$/i }),
    );

    expect(await screen.findByText(/"a\/b" is not a file type/i)).toBeInTheDocument();
    expect(api.addLaptop).not.toHaveBeenCalled();
  });

  it('edits a laptop’s name and file types with a PATCH, sending only what changed', async () => {
    api.updateLaptop.mockResolvedValue(createDropoffLaptop({ name: 'Laser 1' }));
    await open();

    await userEvent.click(screen.getAllByRole('button', { name: /edit laser laptop/i })[0]);
    const dialog = await screen.findByRole('dialog', { name: /edit laser laptop/i });
    expect(within(dialog).getByLabelText(/file types/i)).toHaveValue('svg, dxf, pdf, lbrn2');
    const name = within(dialog).getByLabelText('Name');
    await userEvent.clear(name);
    await userEvent.type(name, 'Laser 1');
    await userEvent.click(within(dialog).getByRole('button', { name: /save laptop/i }));

    expect(api.updateLaptop).toHaveBeenCalledWith(1, { name: 'Laser 1' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(api.listLaptops).toHaveBeenCalledTimes(2));
  });

  it('sends an empty list when the file types are cleared, to go back to the default', async () => {
    api.updateLaptop.mockResolvedValue(createDropoffLaptop());
    await open();

    await userEvent.click(screen.getAllByRole('button', { name: /edit laser laptop/i })[0]);
    const dialog = await screen.findByRole('dialog', { name: /edit laser laptop/i });
    await userEvent.clear(within(dialog).getByLabelText(/file types/i));
    await userEvent.click(within(dialog).getByRole('button', { name: /save laptop/i }));

    expect(api.updateLaptop).toHaveBeenCalledWith(1, { allowedExtensions: [] });
  });

  it('keeps the edit dialog open with the server’s reason when saving fails', async () => {
    api.updateLaptop.mockRejectedValue(new ApiError('CONFLICT', 'That name is taken.'));
    await open();

    await userEvent.click(screen.getAllByRole('button', { name: /edit laser laptop/i })[0]);
    const dialog = await screen.findByRole('dialog', { name: /edit laser laptop/i });
    await userEvent.type(within(dialog).getByLabelText('Name'), ' 2');
    await userEvent.click(within(dialog).getByRole('button', { name: /save laptop/i }));

    expect(await screen.findByText('That name is taken.')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: /edit laser laptop/i })).toBeInTheDocument();
  });

  it('asks for a name before adding', async () => {
    await open();

    await userEvent.click(screen.getByRole('button', { name: /add laptop/i }));
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: /^add laptop$/i }),
    );

    expect(await screen.findByText(/give the laptop a name/i)).toBeInTheDocument();
    expect(api.addLaptop).not.toHaveBeenCalled();
  });

  it('keeps the add dialog open with the server’s reason when it fails', async () => {
    api.addLaptop.mockRejectedValue(
      new ApiError('CONFLICT', 'A laptop with that name already exists.'),
    );
    await open();

    await userEvent.click(screen.getByRole('button', { name: /add laptop/i }));
    await userEvent.type(screen.getByLabelText('Name'), 'Laser laptop');
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: /^add laptop$/i }),
    );

    expect(await screen.findByText(/already exists/i)).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('rotates a token after confirming, and shows the new token once', async () => {
    api.rotateToken.mockResolvedValue({ laptop: createDropoffLaptop(), token: TOKEN });
    await open();

    await userEvent.click(
      screen.getAllByRole('button', { name: /rotate token for laser laptop/i })[0],
    );
    const confirm = await screen.findByRole('alertdialog');
    expect(confirm).toHaveTextContent(/current token stops working/i);
    expect(api.rotateToken).not.toHaveBeenCalled();
    await userEvent.click(within(confirm).getByRole('button', { name: /^rotate token$/i }));

    expect(api.rotateToken).toHaveBeenCalledWith(1);
    const dialog = await screen.findByRole('dialog', { name: /new token for laser laptop/i });
    expect(within(dialog).getByDisplayValue(TOKEN)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: /i have saved it/i }));
    await waitFor(() => expect(screen.queryByDisplayValue(TOKEN)).not.toBeInTheDocument());
  });

  it('removes a laptop only after confirming', async () => {
    api.removeLaptop.mockResolvedValue(undefined);
    await open();

    await userEvent.click(screen.getAllByRole('button', { name: /remove laser laptop/i })[0]);
    const confirm = await screen.findByRole('alertdialog');
    expect(api.removeLaptop).not.toHaveBeenCalled();
    await userEvent.click(within(confirm).getByRole('button', { name: /^remove laptop$/i }));

    expect(api.removeLaptop).toHaveBeenCalledWith(1);
    await waitFor(() => expect(api.listLaptops).toHaveBeenCalledTimes(2));
  });

  it('does not remove when the admin keeps it', async () => {
    await open();

    await userEvent.click(screen.getAllByRole('button', { name: /remove laser laptop/i })[0]);
    await userEvent.click(await screen.findByRole('button', { name: /keep it/i }));

    expect(api.removeLaptop).not.toHaveBeenCalled();
  });
});

describe('DropOffAdmin recent drop-offs', () => {
  it('lists file, member, laptop, status and time', async () => {
    api.listDropoffs.mockResolvedValue(
      pageOf([
        createAdminDropoff({ id: 1, fileName: 'logo.svg', status: 'DELIVERED' }),
        createAdminDropoff({
          id: 2,
          fileName: 'gear.stl',
          status: 'FAILED',
          failureReason: 'Disk full',
        }),
      ]),
    );
    await open();

    const table = screen.getAllByRole('table')[1];
    expect(within(table).getByText('logo.svg')).toBeInTheDocument();
    expect(within(table).getAllByText('Ada Lovelace')).toHaveLength(2);
    expect(within(table).getAllByText('251000123')).toHaveLength(2);
    expect(within(table).getByText('On the desktop')).toBeInTheDocument();
    expect(within(table).getByText('Did not arrive')).toBeInTheDocument();
    expect(within(table).getByText('Disk full')).toBeInTheDocument();
  });

  it('pages through the list and keeps the first page’s snapshot', async () => {
    api.listDropoffs.mockResolvedValueOnce(
      pageOf([createAdminDropoff()], { hasNext: true, totalPages: 2 }),
    );
    api.listDropoffs.mockResolvedValueOnce(
      pageOf([createAdminDropoff({ id: 9, fileName: 'older.pdf' })], {
        hasPrevious: true,
        page: 2,
        totalPages: 2,
      }),
    );
    await open();

    await userEvent.click(screen.getByRole('button', { name: /older/i }));

    expect((await screen.findAllByText('older.pdf')).length).toBeGreaterThan(0);
    expect(api.listDropoffs).toHaveBeenLastCalledWith({
      page: 2,
      pageSize: 20,
      snapshotCreatedBefore: '2026-12-08T12:00:00Z',
    });
  });

  it('says when nobody has sent a file', async () => {
    api.listDropoffs.mockResolvedValue(pageOf([]));
    render(<DropOffAdmin />, { user: admin });

    expect((await screen.findAllByText(/nobody has sent a file yet/i)).length).toBeGreaterThan(0);
  });
});
