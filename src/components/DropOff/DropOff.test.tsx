import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { render } from '@test/utils/render';
import { createMockUser, perm } from '@test/utils/mockFactories';
import { createDropoff, createLaptopChoice, pageOf } from '@test/utils/dropoffFactories';
import { dropoffApi } from '@/api/client/dropoff';
import { ApiError } from '@/api/client/errors';
import { PERMISSIONS } from '@/constants/permissions';
import { DropOff } from './DropOff';

vi.mock('@/api/client/dropoff', () => ({
  dropoffApi: {
    listLaptops: vi.fn(),
    listMine: vi.fn(),
    create: vi.fn(),
    uploadFile: vi.fn(),
    completeUpload: vi.fn(),
    cancel: vi.fn(),
  },
}));

const api = dropoffApi as unknown as Record<string, Mock>;
const member = createMockUser({ permissions: [perm(PERMISSIONS.DROPOFF_USE)] });

beforeEach(() => {
  api.listLaptops.mockResolvedValue([createLaptopChoice()]);
  api.listMine.mockResolvedValue(pageOf([]));
  api.create.mockResolvedValue({
    dropoff: createDropoff({ id: 7, status: 'UPLOADING' }),
    uploadUrl: 'https://storage.test/put',
  });
  api.uploadFile.mockResolvedValue(undefined);
  api.completeUpload.mockResolvedValue(createDropoff({ id: 7 }));
  api.cancel.mockResolvedValue(createDropoff({ status: 'CANCELLED' }));
});

afterEach(() => vi.useRealTimers());

async function open() {
  const result = render(<DropOff />, { user: member });
  await screen.findByRole('heading', { name: /send a file/i });
  await screen.findByText(/you have not sent anything yet/i);
  return result;
}

async function pick(container: HTMLElement, file: File) {
  const input = container.querySelector('input[type="file"]') as HTMLInputElement;
  await userEvent.upload(input, file);
}

const svg = () => new File(['<svg/>'], 'logo.svg', { type: 'image/svg+xml' });

describe('DropOff page states', () => {
  it('says it is not available yet when no laptop exists', async () => {
    api.listLaptops.mockResolvedValue([]);
    render(<DropOff />, { user: member });

    expect(await screen.findByText(/drop-off is not available yet/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^send$/i })).not.toBeInTheDocument();
  });

  it('hides the laptop choice when there is exactly one laptop', async () => {
    await open();

    expect(screen.queryByLabelText(/laptop/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^send$/i })).toBeInTheDocument();
    expect(screen.getByText(/removed when you sign out of the laptop/i)).toBeInTheDocument();
  });

  it('lets the member choose when there are several laptops, and marks the ones nobody is signed in on', async () => {
    api.listLaptops.mockResolvedValue([
      createLaptopChoice({ id: 1, name: 'Laser laptop' }),
      createLaptopChoice({ id: 2, name: 'CNC laptop', online: false }),
    ]);
    await open();

    const select = screen.getByLabelText('Laptop');
    expect(within(select).getByRole('option', { name: 'Laser laptop' })).toBeInTheDocument();
    expect(
      within(select).getByRole('option', { name: 'CNC laptop (nobody signed in)' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('note')).not.toBeInTheDocument();

    await userEvent.selectOptions(select, 'CNC laptop (nobody signed in)');
    expect(screen.getByRole('note')).toHaveTextContent(
      'Nobody is signed in on CNC laptop. Your file will appear when you sign in there (kept for 24 hours).',
    );
  });

  it('says a laptop is in use when a student is signed in on it', async () => {
    await open();

    expect(screen.getByRole('note')).toHaveTextContent(
      'Laser laptop is in use. Your file will appear on its desktop in a few seconds.',
    );
  });

  it('says nobody is signed in on a single laptop that has no student on it', async () => {
    api.listLaptops.mockResolvedValue([createLaptopChoice({ online: false })]);
    await open();

    expect(screen.getByRole('note')).toHaveTextContent(
      'Nobody is signed in on Laser laptop. Your file will appear when you sign in there (kept for 24 hours).',
    );
  });

  it('shows the permission message to someone without dropoff:use', () => {
    render(<DropOff />, { user: createMockUser() });

    expect(screen.getByText(/do not have permission/i)).toBeInTheDocument();
    expect(api.listLaptops).not.toHaveBeenCalled();
  });

  it('offers a retry when the laptops cannot load', async () => {
    api.listLaptops.mockRejectedValueOnce(new ApiError('REQUEST_FAILED', 'offline'));
    render(<DropOff />, { user: member });

    expect(await screen.findByText(/reach the server/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));

    expect(await screen.findByRole('button', { name: /^send$/i })).toBeInTheDocument();
  });
});

describe('DropOff validation', () => {
  it('refuses a file type that cannot be sent and keeps Send off', async () => {
    const { container } = await open();

    await pick(container, new File(['x'], 'setup.exe'));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Laser laptop can't open .exe files. It takes: svg, dxf, pdf, lbrn2.",
    );
    expect(screen.getByRole('button', { name: /^send$/i })).toBeDisabled();
  });

  it('shows the types the chosen laptop takes under the file picker', async () => {
    api.listLaptops.mockResolvedValue([
      createLaptopChoice({ id: 1, name: 'Laser laptop' }),
      createLaptopChoice({ id: 2, name: 'CNC laptop', allowedExtensions: ['stl', 'gcode'] }),
    ]);
    await open();
    expect(screen.queryByText(/takes:/i)).not.toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText('Laptop'), 'CNC laptop');
    expect(screen.getByText('CNC laptop takes: stl, gcode.')).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText('Laptop'), 'Laser laptop');
    expect(screen.getByText('Laser laptop takes: svg, dxf, pdf, lbrn2.')).toBeInTheDocument();
  });

  it('checks the file against the laptop chosen, and again when the choice changes', async () => {
    api.listLaptops.mockResolvedValue([
      createLaptopChoice({ id: 1, name: 'Laser laptop' }),
      createLaptopChoice({ id: 2, name: 'CNC laptop', allowedExtensions: ['stl', 'gcode'] }),
    ]);
    const { container } = await open();
    await pick(container, new File(['x'], 'part.stl'));

    await userEvent.selectOptions(screen.getByLabelText('Laptop'), 'Laser laptop');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Laser laptop can't open .stl files. It takes: svg, dxf, pdf, lbrn2.",
    );
    expect(screen.getByRole('button', { name: /^send$/i })).toBeDisabled();

    await userEvent.selectOptions(screen.getByLabelText('Laptop'), 'CNC laptop');
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: /^send$/i })).toBeEnabled();
  });

  it('shows the same message when the server refuses the type', async () => {
    api.create.mockRejectedValue(
      new ApiError('DROPOFF_FILE_TYPE_NOT_ALLOWED_ON_LAPTOP', 'Not allowed on this laptop'),
    );
    const { container } = await open();
    // the browser check lets this through (the list it has is out of date), so only the server stops it
    await pick(container, new File(['x'], 'logo.svg'));
    api.listLaptops.mockResolvedValue([]);

    await userEvent.click(await screen.findByRole('button', { name: /^send$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Laser laptop can't open .svg files. It takes: svg, dxf, pdf, lbrn2.",
    );
    expect(api.uploadFile).not.toHaveBeenCalled();
  });

  it('asks for a file when Send is pressed with none chosen', async () => {
    await open();

    await userEvent.click(screen.getByRole('button', { name: /^send$/i }));

    expect(await screen.findByText(/choose a file to send/i)).toBeInTheDocument();
    expect(api.create).not.toHaveBeenCalled();
  });

  it('asks for a laptop when there are several and none is chosen', async () => {
    api.listLaptops.mockResolvedValue([
      createLaptopChoice({ id: 1 }),
      createLaptopChoice({ id: 2, name: 'CNC laptop' }),
    ]);
    const { container } = await open();
    await pick(container, svg());

    await userEvent.click(await screen.findByRole('button', { name: /^send$/i }));

    expect(await screen.findByText('Choose a laptop.')).toBeInTheDocument();
    expect(api.create).not.toHaveBeenCalled();
  });
});

describe('DropOff sending', () => {
  it('creates, uploads, then completes, in that order, and reloads the list', async () => {
    const order: string[] = [];
    api.create.mockImplementation(async () => {
      order.push('create');
      return { dropoff: createDropoff({ id: 7, status: 'UPLOADING' }), uploadUrl: 'https://s/put' };
    });
    api.uploadFile.mockImplementation(
      async (_url: string, _file: File, onProgress: (f: number) => void) => {
        order.push('upload');
        onProgress(1);
      },
    );
    api.completeUpload.mockImplementation(async () => {
      order.push('complete');
      return createDropoff({ id: 7 });
    });
    const { container } = await open();
    const file = svg();
    await pick(container, file);

    await userEvent.click(await screen.findByRole('button', { name: /^send$/i }));

    await waitFor(() => expect(order).toEqual(['create', 'upload', 'complete']));
    expect(api.create).toHaveBeenCalledWith({
      fileName: 'logo.svg',
      sizeBytes: file.size,
      laptopId: 1,
    });
    expect(api.uploadFile).toHaveBeenCalledWith(
      'https://s/put',
      expect.any(File),
      expect.any(Function),
      expect.any(AbortSignal),
    );
    expect(api.completeUpload).toHaveBeenCalledWith(7);
    // once on load, once after the send
    await waitFor(() => expect(api.listMine).toHaveBeenCalledTimes(2));
  });

  it('shows the upload progress while the file goes up', async () => {
    let finish: () => void = () => undefined;
    api.uploadFile.mockImplementation(
      (_url: string, _file: File, onProgress: (f: number) => void) =>
        new Promise<void>((resolve) => {
          onProgress(0.4);
          finish = resolve;
        }),
    );
    const { container } = await open();
    await pick(container, svg());

    await userEvent.click(await screen.findByRole('button', { name: /^send$/i }));

    const bar = await screen.findByRole('progressbar', { name: /upload progress/i });
    expect(bar).toHaveAttribute('aria-valuenow', '40');
    expect(screen.getByText(/sending\.\.\. 40%/i)).toBeInTheDocument();

    await act(async () => finish());
    await waitFor(() => expect(screen.queryByRole('progressbar')).not.toBeInTheDocument());
  });

  it('shows why a send failed and cancels the half-sent drop-off', async () => {
    api.uploadFile.mockRejectedValue(new Error('boom'));
    const { container } = await open();
    await pick(container, svg());

    await userEvent.click(await screen.findByRole('button', { name: /^send$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn't send that file/i);
    expect(api.completeUpload).not.toHaveBeenCalled();
    expect(api.cancel).toHaveBeenCalledWith(7);
  });

  it('uses the server’s own words when it refuses the file', async () => {
    api.create.mockRejectedValue(
      new ApiError(
        'VALIDATION_FAILED',
        'You already have 20 files waiting. Wait for some to arrive.',
      ),
    );
    const { container } = await open();
    await pick(container, svg());

    await userEvent.click(await screen.findByRole('button', { name: /^send$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/already have 20 files waiting/i);
    expect(api.uploadFile).not.toHaveBeenCalled();
  });
});

describe('DropOff recent list', () => {
  it('shows each drop-off with its status in plain words', async () => {
    api.listMine.mockResolvedValue(
      pageOf([
        createDropoff({ id: 1, fileName: 'a.svg', status: 'WAITING' }),
        createDropoff({ id: 2, fileName: 'b.stl', status: 'DELIVERED', laptopName: 'CNC laptop' }),
        createDropoff({
          id: 3,
          fileName: 'c.dxf',
          status: 'FAILED',
          failureReason: 'The laptop was signed out before the file arrived. Send it again.',
        }),
        createDropoff({ id: 4, fileName: 'd.pdf', status: 'EXPIRED' }),
        createDropoff({ id: 5, fileName: 'e.png', status: 'CANCELLED' }),
      ]),
    );
    render(<DropOff />, { user: member });

    expect(await screen.findByText('Waiting for the laptop')).toBeInTheDocument();
    expect(screen.getByText('On the desktop')).toBeInTheDocument();
    expect(screen.getByText('Did not arrive')).toBeInTheDocument();
    expect(
      screen.getByText('The laptop was signed out before the file arrived. Send it again.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Expired')).toBeInTheDocument();
    expect(screen.getByText('Cancelled')).toBeInTheDocument();
    expect(screen.getByText(/To CNC laptop/)).toBeInTheDocument();
    expect(screen.getByText('b.stl')).toBeInTheDocument();
  });

  it('offers Cancel only for uploading and waiting drop-offs, and cancels one', async () => {
    api.listMine.mockResolvedValueOnce(
      pageOf([
        createDropoff({ id: 1, fileName: 'a.svg', status: 'WAITING' }),
        createDropoff({ id: 2, fileName: 'b.stl', status: 'DELIVERED' }),
        createDropoff({ id: 3, fileName: 'c.dxf', status: 'UPLOADING' }),
      ]),
    );
    api.listMine.mockResolvedValue(
      pageOf([createDropoff({ id: 1, fileName: 'a.svg', status: 'CANCELLED' })]),
    );
    render(<DropOff />, { user: member });
    await screen.findByText('a.svg');

    expect(screen.getAllByRole('button', { name: /^cancel /i })).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /cancel b\.stl/i })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /cancel a\.svg/i }));

    expect(api.cancel).toHaveBeenCalledWith(1);
    expect(await screen.findByText('Cancelled')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /cancel a\.svg/i })).not.toBeInTheDocument();
  });

  it('keeps checking every 2 seconds while something is waiting', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    api.listMine.mockResolvedValue(pageOf([createDropoff({ status: 'WAITING' })]));
    render(<DropOff />, { user: member });
    await screen.findByText('Waiting for the laptop');
    expect(api.listMine).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(api.listMine).toHaveBeenCalledTimes(2);

    api.listMine.mockResolvedValue(pageOf([createDropoff({ status: 'DELIVERED' })]));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(await screen.findByText('On the desktop')).toBeInTheDocument();

    // everything has arrived: no more checking
    await act(async () => {
      await vi.advanceTimersByTimeAsync(12_000);
    });
    expect(api.listMine).toHaveBeenCalledTimes(3);
  });
});
