import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '@/api/client/errors';
import { printingAPI } from '@/api/client/printing';
import { openPdfPreview } from '@/lib/pdf-preview';
import { PrintUploadForm } from './PrintUploadForm';

vi.mock('@/api/client/printing', () => ({
  printingAPI: { create: vi.fn(), uploadFile: vi.fn(), completeUpload: vi.fn(), cancel: vi.fn() },
}));
vi.mock('@/lib/pdf-preview', () => ({ openPdfPreview: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const api = printingAPI as unknown as Record<
  'create' | 'uploadFile' | 'completeUpload' | 'cancel',
  Mock
>;

const pdf = () => new File(['%PDF-1.4 test'], 'essay.pdf', { type: 'application/pdf' });

beforeEach(() => {
  vi.clearAllMocks();
  URL.createObjectURL = vi.fn(() => 'blob:photo');
  URL.revokeObjectURL = vi.fn();
  // No PDF renderer in the test browser: the preview says so and the form still works
  vi.mocked(openPdfPreview).mockRejectedValue(new Error('no renderer'));
  api.create.mockResolvedValue({
    jobId: 'j1',
    fileId: 'f1',
    uploadUrl: 'https://storage/put',
    uploadExpiresIn: 900,
  });
  api.uploadFile.mockResolvedValue(undefined);
  api.completeUpload.mockResolvedValue({});
  api.cancel.mockResolvedValue({});
});

describe('PrintUploadForm', () => {
  it('offers Upload and print instead of Upload and hold while auto-release is on', () => {
    render(<PrintUploadForm onUploaded={vi.fn()} autoRelease />);
    expect(screen.getByRole('button', { name: /upload and print/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /upload and hold/i })).not.toBeInTheDocument();
  });

  it('cannot be submitted until a file is chosen', () => {
    render(<PrintUploadForm onUploaded={vi.fn()} />);

    expect(screen.getByRole('button', { name: /upload and hold/i })).toBeDisabled();
  });

  it('uploads the PDF with the chosen options and then holds it', async () => {
    const onUploaded = vi.fn();
    const user = userEvent.setup();
    render(<PrintUploadForm onUploaded={onUploaded} />);

    await user.upload(screen.getByLabelText(/file to print/i), pdf());
    await user.clear(screen.getByLabelText(/copies/i));
    await user.type(screen.getByLabelText(/copies/i), '3');
    await user.click(screen.getByRole('button', { name: /more options/i }));
    await user.click(screen.getByRole('radio', { name: 'Colour' }));
    await user.click(screen.getByRole('radio', { name: 'Heavy paper' }));
    await user.click(screen.getByRole('button', { name: /upload and hold/i }));

    await waitFor(() => expect(onUploaded).toHaveBeenCalled());
    expect(api.create).toHaveBeenCalledWith({
      copies: 3,
      sides: 'TWO_SIDED',
      colour: 'COLOUR',
      paperType: 'HEAVY',
      paperSize: 'LETTER',
      tray: 'AUTO',
      orientation: 'AUTO',
      pagesPerSheet: 1,
      scaling: 'FIT',
      quality: 'NORMAL',
      pageRanges: null,
    });
    expect(api.uploadFile).toHaveBeenCalledWith('https://storage/put', expect.any(File));
    expect(api.completeUpload).toHaveBeenCalledWith(
      'j1',
      expect.objectContaining({
        fileName: 'essay.pdf',
        contentType: 'application/pdf',
        checksum: expect.stringMatching(/^sha256:[0-9a-f]{64}$/),
      }),
    );
  });

  it('refuses a file that is not a PDF before sending anything', async () => {
    const user = userEvent.setup({ applyAccept: false });
    render(<PrintUploadForm onUploaded={vi.fn()} />);

    await user.upload(screen.getByLabelText(/file to print/i), new File(['x'], 'model.stl'));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /this kind of file can't be printed.*word \(\.docx, \.doc\)/i,
    );
    expect(screen.getByRole('button', { name: /upload and hold/i })).toBeDisabled();
    expect(api.create).not.toHaveBeenCalled();
  });

  it('still shows the error when taking the half-made job back fails too', async () => {
    api.uploadFile.mockRejectedValue(new Error('File upload failed with status 500'));
    api.cancel.mockRejectedValue(new ApiError('PRINT_JOB_NOT_CANCELLABLE', 'No'));
    const user = userEvent.setup();
    render(<PrintUploadForm onUploaded={vi.fn()} />);

    await user.upload(screen.getByLabelText(/file to print/i), pdf());
    await user.click(screen.getByRole('button', { name: /upload and hold/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/could not upload/i);
  });

  it('refuses copies outside 1 to 99', async () => {
    const user = userEvent.setup();
    render(<PrintUploadForm onUploaded={vi.fn()} />);

    await user.upload(screen.getByLabelText(/file to print/i), pdf());
    await user.clear(screen.getByLabelText(/copies/i));
    await user.type(screen.getByLabelText(/copies/i), '100');

    const message = screen.getByText(/from 1 to 99 copies/i);
    expect(screen.getByLabelText(/copies/i)).toHaveAccessibleDescription(message.textContent!);
    expect(screen.getByRole('button', { name: /upload and hold/i })).toBeDisabled();
  });

  it('announces the copies error and gives each choice group one name, not two', async () => {
    const user = userEvent.setup();
    render(<PrintUploadForm onUploaded={vi.fn()} />);

    await user.upload(screen.getByLabelText(/file to print/i), pdf());
    await user.clear(screen.getByLabelText(/copies/i));
    await user.type(screen.getByLabelText(/copies/i), '100');

    expect(screen.getByRole('alert')).toHaveTextContent(/from 1 to 99 copies/i);
    // The name comes from one place (the visible label), not a fieldset legend plus an aria-label of the same words
    const sides = screen.getByRole('radiogroup', { name: 'Sides' });
    expect(sides).not.toHaveAttribute('aria-label');
    expect(sides.closest('fieldset')).toBeNull();
    expect(screen.queryByRole('group', { name: 'Sides' })).not.toBeInTheDocument();
  });

  it('says plainly when the server is busy converting, and takes the job back', async () => {
    api.completeUpload.mockRejectedValue(
      new ApiError(
        'PRINT_CONVERSION_BUSY',
        'The printing service is busy converting other files. Please try again in a moment.',
      ),
    );
    const user = userEvent.setup();
    render(<PrintUploadForm onUploaded={vi.fn()} />);

    await user.upload(
      screen.getByLabelText(/file to print/i),
      new File(['x'], 'photo.jpg', { type: 'image/jpeg' }),
    );
    await user.click(screen.getByRole('button', { name: /upload and hold/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/busy.*try again in a moment/i);
    expect(api.cancel).toHaveBeenCalledWith('j1');
  });

  it('shows the server message when the PDF is refused', async () => {
    api.completeUpload.mockRejectedValue(
      new ApiError('UNSUPPORTED_FILE_TYPE', 'The file is not a valid PDF that can be printed'),
    );
    const onUploaded = vi.fn();
    const user = userEvent.setup();
    render(<PrintUploadForm onUploaded={onUploaded} />);

    await user.upload(screen.getByLabelText(/file to print/i), pdf());
    await user.click(screen.getByRole('button', { name: /upload and hold/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/not a valid pdf/i);
    expect(onUploaded).toHaveBeenCalled();
    // The server already failed the job, so the cancel it gets back is turned down and ignored
    expect(api.cancel).toHaveBeenCalledWith('j1');
  });

  it('tells a member who has not finished Maker Orientation, as for 3D prints', async () => {
    api.create.mockRejectedValue(
      new ApiError('ORIENTATION_REQUIRED', 'Finish Maker Orientation to submit prints.'),
    );
    const user = userEvent.setup();
    render(<PrintUploadForm onUploaded={vi.fn()} />);

    await user.upload(screen.getByLabelText(/file to print/i), pdf());
    await user.click(screen.getByRole('button', { name: /upload and hold/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/finish maker orientation/i);
    expect(api.uploadFile).not.toHaveBeenCalled();
  });

  it('shows a plain message when the upload itself fails', async () => {
    api.uploadFile.mockRejectedValue(new Error('File upload failed with status 500'));
    const user = userEvent.setup();
    render(<PrintUploadForm onUploaded={vi.fn()} />);

    await user.upload(screen.getByLabelText(/file to print/i), pdf());
    await user.click(screen.getByRole('button', { name: /upload and hold/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /could not upload.*nothing was kept/i,
    );
    expect(api.completeUpload).not.toHaveBeenCalled();
    // The job made before the failed PUT is taken back, not left stuck in the list
    expect(api.cancel).toHaveBeenCalledWith('j1');
  });

  describe('print options', () => {
    it('starts with black and white, two-sided, one copy and the printer defaults', async () => {
      const user = userEvent.setup();
      render(<PrintUploadForm onUploaded={vi.fn()} />);

      expect(screen.getByRole('radio', { name: 'Two-sided' })).toBeChecked();
      expect(screen.getByRole('radio', { name: /^Two-sided Black and white/ })).toBeChecked();
      expect(screen.getByLabelText(/copies/i)).toHaveValue(1);

      await user.upload(screen.getByLabelText(/file to print/i), pdf());
      await user.click(screen.getByRole('button', { name: /upload and hold/i }));
      await waitFor(() => expect(api.create).toHaveBeenCalled());
      expect(api.create).toHaveBeenCalledWith({
        copies: 1,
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
      });
    });

    it('shows sides and copies at once and keeps colour and everything else under More options', async () => {
      const user = userEvent.setup();
      render(<PrintUploadForm onUploaded={vi.fn()} />);

      expect(screen.getByRole('radiogroup', { name: 'Sides' })).toBeVisible();
      expect(screen.queryByRole('radiogroup', { name: 'Colour' })).not.toBeInTheDocument();
      expect(screen.getByRole('radio', { name: 'Two-sided, flip on short edge' })).toBeVisible();
      expect(screen.getByLabelText(/copies/i)).toBeVisible();
      const more = screen.getByRole('button', { name: /more options/i });
      expect(more).toHaveAttribute('aria-expanded', 'false');
      for (const name of [
        'Colour',
        'Pages',
        'Paper size',
        'Paper tray',
        'Paper type',
        'Orientation',
        'Pages per sheet',
        'Scaling',
        'Quality',
      ]) {
        expect(screen.queryByRole('radiogroup', { name })).not.toBeInTheDocument();
      }

      await user.click(more);

      expect(more).toHaveAttribute('aria-expanded', 'true');
      for (const name of [
        'Colour',
        'Pages',
        'Paper size',
        'Paper tray',
        'Paper type',
        'Orientation',
        'Pages per sheet',
        'Scaling',
        'Quality',
      ]) {
        expect(screen.getByRole('radiogroup', { name })).toBeVisible();
      }
      // Colour is the first thing inside, and black and white is chosen
      const groups = screen
        .getAllByRole('radiogroup')
        .map(
          (g) =>
            g.getAttribute('aria-label') ??
            document.getElementById(g.getAttribute('aria-labelledby') ?? '')?.textContent,
        );
      expect(groups.indexOf('Colour')).toBe(groups.indexOf('Sides') + 1);
      expect(groups[groups.indexOf('Colour') + 1]).toBe('Pages');
      expect(screen.getByRole('radio', { name: 'Black and white' })).toBeChecked();
      // Tray and orientation both start on Automatic
      expect(screen.getAllByRole('radio', { name: 'Automatic', checked: true })).toHaveLength(2);
    });

    it('sends every option that was changed', async () => {
      const user = userEvent.setup();
      render(<PrintUploadForm onUploaded={vi.fn()} />);
      await user.upload(screen.getByLabelText(/file to print/i), pdf());
      await user.click(screen.getByRole('radio', { name: 'Two-sided, flip on short edge' }));
      await user.click(screen.getByRole('button', { name: /more options/i }));
      await user.click(screen.getByRole('radio', { name: 'Choose pages' }));
      await user.type(screen.getByLabelText(/pages to print/i), ' 1-3, 5 ');
      await user.click(screen.getByRole('radio', { name: /^Legal/ }));
      await user.click(screen.getByRole('radio', { name: 'Tray 2' }));
      await user.click(screen.getByRole('radio', { name: /^Landscape/ }));
      await user.click(screen.getByRole('radio', { name: '4 pages on one sheet' }));
      await user.click(screen.getByRole('radio', { name: 'Actual size' }));
      await user.click(screen.getByRole('radio', { name: /^Draft/ }));
      await user.click(screen.getByRole('radio', { name: 'Heavy paper' }));
      await user.click(screen.getByRole('button', { name: /upload and hold/i }));

      await waitFor(() => expect(api.create).toHaveBeenCalled());
      expect(api.create).toHaveBeenCalledWith({
        copies: 1,
        sides: 'TWO_SIDED_SHORT_EDGE',
        colour: 'BLACK_WHITE',
        paperType: 'HEAVY',
        paperSize: 'LEGAL',
        tray: 'TRAY_2',
        orientation: 'LANDSCAPE',
        pagesPerSheet: 4,
        scaling: 'ACTUAL',
        quality: 'DRAFT',
        pageRanges: '1-3, 5',
      });
    });

    it('tells what is set under a closed More options', async () => {
      const user = userEvent.setup();
      render(<PrintUploadForm onUploaded={vi.fn()} />);
      const more = screen.getByRole('button', { name: /more options/i });
      expect(more).toHaveAccessibleName('More options');

      await user.click(more);
      await user.click(screen.getByRole('radio', { name: /^Legal/ }));
      await user.click(screen.getByRole('radio', { name: 'Tray 1' }));
      await user.click(screen.getByRole('button', { name: /more options/i }));

      expect(screen.queryByRole('radiogroup', { name: 'Paper size' })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /more options/i })).toHaveTextContent(
        'Legal · tray 1',
      );
    });

    it('shows Colour in the closed More options line when colour is chosen, and nothing for black and white', async () => {
      const user = userEvent.setup();
      render(<PrintUploadForm onUploaded={vi.fn()} />);
      const more = () => screen.getByRole('button', { name: /more options/i });

      await user.click(more());
      await user.click(screen.getByRole('radio', { name: 'Colour' }));
      await user.click(more());

      expect(screen.queryByRole('radiogroup', { name: 'Colour' })).not.toBeInTheDocument();
      expect(more()).toHaveTextContent('Colour');
      expect(more()).toHaveTextContent(/^More optionsColour$/);

      await user.click(more());
      await user.click(screen.getByRole('radio', { name: /^Legal/ }));
      await user.click(more());
      expect(more()).toHaveTextContent('Colour · Legal');

      await user.click(more());
      await user.click(screen.getByRole('radio', { name: 'Black and white' }));
      await user.click(more());
      expect(more()).toHaveTextContent(/^More optionsLegal$/);
    });

    it('keeps the button off and explains a page range that makes no sense', async () => {
      const user = userEvent.setup();
      render(<PrintUploadForm onUploaded={vi.fn()} />);
      await user.upload(screen.getByLabelText(/file to print/i), pdf());
      await user.click(screen.getByRole('button', { name: /more options/i }));
      await user.click(screen.getByRole('radio', { name: 'Choose pages' }));

      // Nothing typed yet: waiting, not an error
      expect(screen.getByRole('button', { name: /upload and hold/i })).toBeDisabled();
      expect(screen.queryByText(/type page numbers/i)).not.toBeInTheDocument();

      await user.type(screen.getByLabelText(/pages to print/i), '3-1');
      const message = screen.getByText(/type page numbers or ranges/i);
      expect(screen.getByLabelText(/pages to print/i)).toHaveAccessibleDescription(
        message.textContent!,
      );
      expect(screen.getByRole('button', { name: /upload and hold/i })).toBeDisabled();

      await user.clear(screen.getByLabelText(/pages to print/i));
      await user.type(screen.getByLabelText(/pages to print/i), '2-3');
      expect(screen.getByRole('button', { name: /upload and hold/i })).toBeEnabled();

      // Going back to all pages leaves nothing to check
      await user.clear(screen.getByLabelText(/pages to print/i));
      await user.click(screen.getByRole('radio', { name: 'All pages' }));
      expect(screen.getByRole('button', { name: /upload and hold/i })).toBeEnabled();
    });

    it('points at More options when a bad page range is hidden there', async () => {
      const user = userEvent.setup();
      render(<PrintUploadForm onUploaded={vi.fn()} />);
      await user.upload(screen.getByLabelText(/file to print/i), pdf());
      await user.click(screen.getByRole('button', { name: /more options/i }));
      await user.click(screen.getByRole('radio', { name: 'Choose pages' }));
      await user.type(screen.getByLabelText(/pages to print/i), 'abc');
      await user.click(screen.getByRole('button', { name: /more options/i }));

      expect(screen.getByRole('alert')).toHaveTextContent(
        /check the page numbers under more options/i,
      );
    });

    it('shows the server message when the pages are past the end of the PDF', async () => {
      api.completeUpload.mockRejectedValue(
        new ApiError(
          'PRINT_PAGE_RANGE_INVALID',
          'You asked for pages up to 12, but the PDF has 7 pages. Choose pages from 1 to 7.',
        ),
      );
      const user = userEvent.setup();
      render(<PrintUploadForm onUploaded={vi.fn()} />);
      await user.upload(screen.getByLabelText(/file to print/i), pdf());
      await user.click(screen.getByRole('button', { name: /more options/i }));
      await user.click(screen.getByRole('radio', { name: 'Choose pages' }));
      await user.type(screen.getByLabelText(/pages to print/i), '2-12');
      await user.click(screen.getByRole('button', { name: /upload and hold/i }));

      expect(await screen.findByRole('alert')).toHaveTextContent(/pages up to 12.*7 pages/i);
      expect(api.cancel).toHaveBeenCalledWith('j1');
    });
  });

  describe('paper types', () => {
    it('sends cardstock one-sided, locks the sides and says to load the paper', async () => {
      const user = userEvent.setup();
      render(<PrintUploadForm onUploaded={vi.fn()} />);

      await user.upload(screen.getByLabelText(/file to print/i), pdf());
      await user.click(screen.getByRole('button', { name: /more options/i }));
      await user.click(screen.getByRole('radio', { name: 'Cardstock' }));

      expect(screen.getByRole('radio', { name: 'One-sided' })).toBeChecked();
      expect(screen.getByRole('radio', { name: 'Two-sided' })).toBeDisabled();
      expect(screen.getByText(/Load this paper yourself before you print/)).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /upload and hold/i }));
      await waitFor(() =>
        expect(api.create).toHaveBeenCalledWith(
          expect.objectContaining({ paperType: 'CARDSTOCK', sides: 'ONE_SIDED' }),
        ),
      );
    });

    it('leaves the sides free for paper that can print two-sided', async () => {
      const user = userEvent.setup();
      render(<PrintUploadForm onUploaded={vi.fn()} />);

      await user.click(screen.getByRole('button', { name: /more options/i }));
      await user.click(screen.getByRole('radio', { name: 'Glossy paper' }));

      expect(screen.getByRole('radio', { name: 'Two-sided' })).toBeChecked();
      expect(screen.getByRole('radio', { name: 'One-sided' })).toBeEnabled();
    });
  });

  describe('presets', () => {
    const preset = (name: string) =>
      within(screen.getByRole('radiogroup', { name: 'What are you printing?' })).getByRole(
        'radio',
        {
          name: new RegExp(`^${name}`),
        },
      );

    it('offers four presets at the top, with Two-sided picked', () => {
      render(<PrintUploadForm onUploaded={vi.fn()} />);

      const group = screen.getByRole('radiogroup', { name: 'What are you printing?' });
      const names = within(group)
        .getAllByRole('radio')
        .map((r) => r.getAttribute('id'));
      expect(names).toEqual([
        'print-preset-two-sided',
        'print-preset-one-sided',
        'print-preset-stickers',
        'print-preset-cardstock',
      ]);
      expect(preset('Two-sided')).toBeChecked();
      expect(screen.queryByRole('radio', { name: /^Custom/ })).not.toBeInTheDocument();
      for (const gone of ['Photo', 'Slides handout', 'Paper saver']) {
        expect(
          screen.queryByRole('radio', { name: new RegExp(`^${gone}`) }),
        ).not.toBeInTheDocument();
      }
      // The presets come before sides and copies
      expect(
        group.compareDocumentPosition(screen.getByRole('radiogroup', { name: 'Sides' })) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it('fills the options in one tap, including the ones under More options', async () => {
      const user = userEvent.setup();
      render(<PrintUploadForm onUploaded={vi.fn()} />);

      await user.click(preset('Sticker sheet'));

      expect(preset('Sticker sheet')).toBeChecked();
      expect(screen.getByRole('radio', { name: 'One-sided' })).toBeChecked();
      expect(screen.getByRole('button', { name: /more options/i })).toHaveTextContent(
        'Colour · labels · actual size',
      );
      await user.click(screen.getByRole('button', { name: /more options/i }));
      expect(screen.getByRole('radio', { name: 'Colour' })).toBeChecked();
      expect(screen.getByRole('radio', { name: 'Labels' })).toBeChecked();
      expect(screen.getByRole('radio', { name: 'Actual size' })).toBeChecked();
    });

    it('sends what a preset set, and keeps copies', async () => {
      const user = userEvent.setup();
      render(<PrintUploadForm onUploaded={vi.fn()} />);
      await user.upload(screen.getByLabelText(/file to print/i), pdf());
      await user.clear(screen.getByLabelText(/copies/i));
      await user.type(screen.getByLabelText(/copies/i), '5');

      await user.click(preset('One-sided'));
      await user.click(screen.getByRole('button', { name: /upload and hold/i }));

      await waitFor(() => expect(api.create).toHaveBeenCalled());
      expect(api.create).toHaveBeenCalledWith({
        copies: 5,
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
      });
    });

    it('shows Custom as soon as an option is changed by hand, and a preset takes it back', async () => {
      const user = userEvent.setup();
      render(<PrintUploadForm onUploaded={vi.fn()} />);
      expect(screen.queryByRole('radio', { name: /^Custom/ })).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /more options/i }));
      await user.click(screen.getByRole('radio', { name: 'Colour' }));

      expect(screen.getByRole('radio', { name: /^Custom/ })).toBeChecked();
      expect(preset('Two-sided')).not.toBeChecked();

      // Picking the same preset again starts over from it
      await user.click(preset('Two-sided'));
      expect(preset('Two-sided')).toBeChecked();
      expect(screen.getByRole('radio', { name: 'Black and white' })).toBeChecked();
      expect(screen.queryByRole('radio', { name: /^Custom/ })).not.toBeInTheDocument();
    });

    it('is Custom when the sides are changed by hand to something no preset has', async () => {
      const user = userEvent.setup();
      render(<PrintUploadForm onUploaded={vi.fn()} />);

      await user.click(screen.getByRole('radio', { name: 'Two-sided, flip on short edge' }));

      expect(screen.getByRole('radio', { name: /^Custom/ })).toBeChecked();
    });

    it('highlights whichever preset matches all the options, not only the one that was picked', async () => {
      const user = userEvent.setup();
      render(<PrintUploadForm onUploaded={vi.fn()} />);

      // One-sided picked, then sides changed by hand to two-sided: that is the Two-sided preset again
      await user.click(preset('One-sided'));
      expect(preset('One-sided')).toBeChecked();
      await user.click(screen.getByRole('radio', { name: 'Two-sided' }));
      expect(preset('Two-sided')).toBeChecked();
      expect(screen.queryByRole('radio', { name: /^Custom/ })).not.toBeInTheDocument();

      // And back: from Two-sided, one-sided by hand equals the One-sided preset, which must not show as Custom
      await user.click(screen.getByRole('radio', { name: 'One-sided' }));
      expect(preset('One-sided')).toBeChecked();
      expect(screen.queryByRole('radio', { name: /^Custom/ })).not.toBeInTheDocument();
    });

    it('gives the preset group a name the way the other option groups have one, read once', () => {
      render(<PrintUploadForm onUploaded={vi.fn()} />);

      const group = screen.getByRole('radiogroup', { name: 'What are you printing?' });
      expect(group).toHaveAttribute('aria-labelledby');
      expect(group).not.toHaveAttribute('aria-label');
      expect(
        screen.queryByRole('group', { name: 'What are you printing?' }),
      ).not.toBeInTheDocument();
    });

    it('is Custom again if an option under More options is changed', async () => {
      const user = userEvent.setup();
      render(<PrintUploadForm onUploaded={vi.fn()} />);
      await user.click(screen.getByRole('button', { name: /more options/i }));

      await user.click(screen.getByRole('radio', { name: 'Tray 1' }));

      expect(screen.getByRole('radio', { name: /^Custom/ })).toBeChecked();
      // Changing it back is the preset again
      await user.click(screen.getByRole('radio', { name: 'Automatic', checked: false }));
      expect(screen.queryByRole('radio', { name: /^Custom/ })).not.toBeInTheDocument();
    });

    it('does nothing when Custom itself is tapped', async () => {
      const user = userEvent.setup();
      render(<PrintUploadForm onUploaded={vi.fn()} />);
      await user.click(screen.getByRole('button', { name: /more options/i }));
      await user.click(screen.getByRole('radio', { name: 'Colour' }));

      await user.click(screen.getByRole('radio', { name: /^Custom/ }));

      expect(screen.getByRole('radio', { name: 'Colour' })).toBeChecked();
      expect(screen.getByRole('radio', { name: /^Custom/ })).toBeChecked();
    });

    it('warns about sticker paper under the Sticker sheet preset, and only there', async () => {
      const user = userEvent.setup();
      render(<PrintUploadForm onUploaded={vi.fn()} />);
      const warning =
        'Load laser-safe sticker paper only. Inkjet sticker paper can melt in this printer.';
      expect(screen.queryByText(warning)).not.toBeInTheDocument();

      await user.click(preset('Sticker sheet'));
      expect(screen.getByRole('note')).toHaveTextContent(warning);
      await user.click(screen.getByRole('button', { name: /more options/i }));
      expect(screen.getByRole('radio', { name: 'Labels' })).toBeChecked();
      expect(screen.getByRole('radio', { name: 'Actual size' })).toBeChecked();

      await user.click(preset('One-sided'));
      expect(screen.queryByText(warning)).not.toBeInTheDocument();
    });

    it('also warns when Labels is chosen by hand', async () => {
      const user = userEvent.setup();
      render(<PrintUploadForm onUploaded={vi.fn()} />);
      await user.click(screen.getByRole('button', { name: /more options/i }));

      await user.click(screen.getByRole('radio', { name: 'Labels' }));

      expect(screen.getByRole('note')).toHaveTextContent(/laser-safe sticker paper only/i);
    });
  });

  describe('paper sizes', () => {
    it('offers every size and says to load the paper for any size but Letter', async () => {
      const user = userEvent.setup();
      render(<PrintUploadForm onUploaded={vi.fn()} />);
      await user.click(screen.getByRole('button', { name: /more options/i }));

      const group = screen.getByRole('radiogroup', { name: 'Paper size' });
      expect(
        within(group)
          .getAllByRole('radio')
          .map((r) => r.parentElement?.textContent),
      ).toEqual([
        'Letter (8.5 × 11 in)',
        'Legal (8.5 × 14 in)',
        'A4 (210 × 297 mm)',
        'Half letter (5.5 × 8.5 in)',
        '4 × 6 in',
        'A5 (148 × 210 mm)',
        'A6 (105 × 148 mm)',
        'B5 (182 × 257 mm)',
        'Executive (7.25 × 10.5 in)',
        '5 × 8 in',
        '#10 envelope (4.125 × 9.5 in)',
        'Monarch envelope (3.875 × 7.5 in)',
        'DL envelope (110 × 220 mm)',
        'C5 envelope (162 × 229 mm)',
      ]);
      expect(screen.queryByText(/load this size yourself/i)).not.toBeInTheDocument();

      for (const name of [/^A4/, /^Half letter/, /^4 × 6/, /^#10 envelope/, /^Legal/]) {
        await user.click(screen.getByRole('radio', { name }));
        expect(
          screen.getByText(/only letter paper is kept.*load this size yourself/i),
        ).toBeVisible();
      }
      await user.click(screen.getByRole('radio', { name: /^Letter/ }));
      expect(screen.queryByText(/load this size yourself/i)).not.toBeInTheDocument();
    });

    it('sends the chosen size', async () => {
      const user = userEvent.setup();
      render(<PrintUploadForm onUploaded={vi.fn()} />);
      await user.upload(screen.getByLabelText(/file to print/i), pdf());
      await user.click(screen.getByRole('button', { name: /more options/i }));
      await user.click(screen.getByRole('radio', { name: /^#10 envelope/ }));
      await user.click(screen.getByRole('button', { name: /upload and hold/i }));

      await waitFor(() => expect(api.create).toHaveBeenCalled());
      expect(api.create).toHaveBeenCalledWith(
        expect.objectContaining({ paperSize: 'ENVELOPE_10' }),
      );
    });
  });

  describe('Word and PowerPoint files', () => {
    const word = () =>
      new File(['PK'], 'Essay (final).docx', {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      });

    it('lists every accepted type in the helper text and offers them in the picker', () => {
      render(<PrintUploadForm onUploaded={vi.fn()} />);

      expect(
        screen.getByText(/accepted: pdf, jpg, png, word \(\.docx, \.doc\)/i),
      ).toBeInTheDocument();
      expect(screen.getByText(/powerpoint \(\.pptx, \.ppt\)/i)).toBeInTheDocument();
      const accept = screen.getByLabelText(/file to print/i).getAttribute('accept');
      expect(accept).toContain('.docx');
      expect(accept).toContain('.pptx');
    });

    it('says the preview comes after upload and warns that the layout can shift', async () => {
      const user = userEvent.setup();
      render(<PrintUploadForm onUploaded={vi.fn()} />);

      await user.upload(screen.getByLabelText(/file to print/i), word());

      expect(await screen.findByText('Preview is available after upload.')).toBeInTheDocument();
      expect(screen.getByText(/layout can shift.*pdf is the safest/i)).toBeInTheDocument();
      expect(openPdfPreview).not.toHaveBeenCalled();
    });

    it('shows no conversion warning for a PDF', async () => {
      const user = userEvent.setup();
      render(<PrintUploadForm onUploaded={vi.fn()} />);

      await user.upload(screen.getByLabelText(/file to print/i), pdf());

      expect(screen.queryByText(/layout can shift/i)).not.toBeInTheDocument();
    });

    it('uploads it like any file, with its own content type, and still lets pages be chosen', async () => {
      const onUploaded = vi.fn();
      const user = userEvent.setup();
      render(<PrintUploadForm onUploaded={onUploaded} />);

      await user.upload(screen.getByLabelText(/file to print/i), word());
      await user.click(screen.getByRole('button', { name: /more options/i }));
      await user.click(screen.getByRole('radio', { name: 'Choose pages' }));
      await user.type(screen.getByLabelText('Pages to print'), '1-2');
      await user.click(screen.getByRole('button', { name: /upload and hold/i }));

      await waitFor(() => expect(onUploaded).toHaveBeenCalled());
      expect(api.create).toHaveBeenCalledWith(expect.objectContaining({ pageRanges: '1-2' }));
      expect(api.uploadFile).toHaveBeenCalledWith('https://storage/put', expect.any(File));
      expect(api.completeUpload).toHaveBeenCalledWith(
        'j1',
        expect.objectContaining({
          fileName: 'Essay (final).docx',
          contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        }),
      );
    });

    it('shows the server message when the file could not be converted, and takes the job back', async () => {
      api.completeUpload.mockRejectedValue(
        new ApiError(
          'PRINT_CONVERSION_FAILED',
          "We couldn't convert this file. Save it as a PDF and upload that.",
        ),
      );
      const user = userEvent.setup();
      render(<PrintUploadForm onUploaded={vi.fn()} />);

      await user.upload(screen.getByLabelText(/file to print/i), word());
      await user.click(screen.getByRole('button', { name: /upload and hold/i }));

      expect(await screen.findByRole('alert')).toHaveTextContent(
        "We couldn't convert this file. Save it as a PDF and upload that.",
      );
      expect(api.cancel).toHaveBeenCalledWith('j1');
    });
  });

  describe('photos and the preview', () => {
    const photo = () => new File(['x'], 'IMG_1234.JPG', { type: 'image/jpeg' });

    it('says which files it takes and lets the picker offer pictures', () => {
      render(<PrintUploadForm onUploaded={vi.fn()} />);

      const input = screen.getByLabelText('File to print (PDF, photo, Word, PowerPoint and more)');
      expect(input.getAttribute('accept')).toContain('image/jpeg');
      expect(input.getAttribute('accept')).toContain('.png');
      expect(input.getAttribute('accept')).toContain('application/pdf');
    });

    it('uploads a photo like a PDF and tells the server what it is', async () => {
      const onUploaded = vi.fn();
      const user = userEvent.setup();
      render(<PrintUploadForm onUploaded={onUploaded} />);

      await user.upload(screen.getByLabelText(/file to print/i), photo());
      await user.click(screen.getByRole('button', { name: /upload and hold/i }));

      await waitFor(() => expect(onUploaded).toHaveBeenCalled());
      expect(api.completeUpload).toHaveBeenCalledWith(
        'j1',
        expect.objectContaining({ fileName: 'IMG_1234.JPG', contentType: 'image/jpeg' }),
      );
      expect(api.create).toHaveBeenCalledWith(expect.objectContaining({ pageRanges: null }));
    });

    it('has no pages to choose for a photo, even after choosing them for a PDF', async () => {
      const user = userEvent.setup();
      render(<PrintUploadForm onUploaded={vi.fn()} />);
      await user.upload(screen.getByLabelText(/file to print/i), pdf());
      await user.click(screen.getByRole('button', { name: /more options/i }));
      await user.click(screen.getByRole('radio', { name: 'Choose pages' }));
      await user.type(screen.getByLabelText(/pages to print/i), '2-3');
      expect(screen.getByRole('button', { name: /more options/i })).toHaveTextContent('pages 2-3');

      await user.upload(screen.getByLabelText(/file to print/i), photo());

      expect(screen.queryByRole('radiogroup', { name: 'Pages' })).not.toBeInTheDocument();
      expect(screen.getByText(/prints as one page/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /more options/i })).not.toHaveTextContent('pages');
      await user.click(screen.getByRole('button', { name: /upload and hold/i }));
      await waitFor(() => expect(api.create).toHaveBeenCalled());
      expect(api.create).toHaveBeenCalledWith(expect.objectContaining({ pageRanges: null }));
    });

    it('shows no preview until a file is chosen, then one that follows the options', async () => {
      const user = userEvent.setup();
      render(<PrintUploadForm onUploaded={vi.fn()} />);
      expect(screen.queryByTestId('print-preview')).not.toBeInTheDocument();

      await user.upload(screen.getByLabelText(/file to print/i), photo());

      expect(screen.getByAltText('Your picture')).toBeInTheDocument();
      expect(screen.getByText(/shown in grey/i)).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /more options/i }));
      await user.click(screen.getByRole('radio', { name: 'Colour' }));
      expect(screen.queryByText(/shown in grey/i)).not.toBeInTheDocument();
    });

    it('still uploads a PDF that cannot be previewed', async () => {
      const user = userEvent.setup();
      render(<PrintUploadForm onUploaded={vi.fn()} />);

      await user.upload(screen.getByLabelText(/file to print/i), pdf());

      expect(await screen.findByText(/no preview available/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /upload and hold/i })).toBeEnabled();
    });

    it('takes the preview away with the file once it is uploaded', async () => {
      const user = userEvent.setup();
      render(<PrintUploadForm onUploaded={vi.fn()} />);
      await user.upload(screen.getByLabelText(/file to print/i), pdf());
      await screen.findByText(/no preview available/i);

      await user.click(screen.getByRole('button', { name: /upload and hold/i }));

      await waitFor(() => expect(screen.queryByTestId('print-preview')).not.toBeInTheDocument());
    });
  });
});
