import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { render, screen } from '@testing-library/react';
import { trainingAPI } from '@/api/client/training';
import { PrintUploadGate } from './PrintUploadGate';

vi.mock('@/api/client/training', () => ({ trainingAPI: { getMyTrainings: vi.fn() } }));
// The form itself is covered by PrintUploadForm.test.tsx
vi.mock('./PrintUploadForm', () => ({
  PrintUploadForm: () => <form aria-label="Print upload form" />,
}));

const getMyTrainings = trainingAPI.getMyTrainings as Mock;

beforeEach(() => vi.clearAllMocks());

describe('PrintUploadGate', () => {
  it('shows the Maker Orientation lock instead of the form up front, before anything is submitted', async () => {
    getMyTrainings.mockResolvedValue({
      orientationComplete: false,
      orientationRequired: true,
      trainings: [],
    });
    render(<PrintUploadGate onUploaded={vi.fn()} />);

    expect(
      await screen.findByRole('heading', { name: 'Finish Maker Orientation to submit prints' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /go to maker orientation/i })).toBeInTheDocument();
    expect(screen.queryByRole('form', { name: 'Print upload form' })).not.toBeInTheDocument();
  });

  it('checks first, then shows the form once orientation is done', async () => {
    getMyTrainings.mockResolvedValue({
      orientationComplete: true,
      orientationRequired: true,
      trainings: [],
    });
    render(<PrintUploadGate onUploaded={vi.fn()} />);

    expect(screen.getByLabelText('Checking orientation')).toBeInTheDocument();
    expect(await screen.findByRole('form', { name: 'Print upload form' })).toBeInTheDocument();
  });

  it('shows the form when orientation is not required or the list cannot be loaded (the server still decides)', async () => {
    getMyTrainings.mockResolvedValueOnce({
      orientationComplete: false,
      orientationRequired: false,
      trainings: [],
    });
    const { unmount } = render(<PrintUploadGate onUploaded={vi.fn()} />);
    expect(await screen.findByRole('form', { name: 'Print upload form' })).toBeInTheDocument();
    unmount();

    getMyTrainings.mockRejectedValueOnce(new Error('offline'));
    render(<PrintUploadGate onUploaded={vi.fn()} />);
    expect(await screen.findByRole('form', { name: 'Print upload form' })).toBeInTheDocument();
  });
});
