import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { openPdfPreview, type PdfPreview } from '@/lib/pdf-preview';
import { PrintPreview } from './PrintPreview';

vi.mock('@/lib/pdf-preview', () => ({ openPdfPreview: vi.fn() }));

const open = vi.mocked(openPdfPreview);

const pdf = () => new File(['%PDF-1.4'], 'essay.pdf', { type: 'application/pdf' });
const photo = () => new File(['x'], 'photo.jpg', { type: 'image/jpeg' });

/** A fake document of [numPages] pages, each 600 x 800 (portrait) unless [size] says otherwise. */
function fakeDocument(numPages: number, size = { width: 600, height: 800 }) {
  const doc: PdfPreview & { drawn: number[] } = {
    numPages,
    drawn: [],
    destroy: vi.fn<() => void>(),
    renderPage: vi.fn((pageNumber: number) => {
      doc.drawn.push(pageNumber);
      return { promise: Promise.resolve(size), cancel: vi.fn() };
    }),
  };
  return doc;
}

const props = {
  colour: 'COLOUR' as const,
  orientation: 'AUTO' as const,
  paperSize: 'LETTER' as const,
  pageText: '',
};

beforeEach(() => {
  vi.clearAllMocks();
  URL.createObjectURL = vi.fn(() => 'blob:photo');
  URL.revokeObjectURL = vi.fn();
});

describe('PrintPreview of a PDF', () => {
  it('shows the first page and the page count', async () => {
    const doc = fakeDocument(9);
    open.mockResolvedValue(doc);
    render(<PrintPreview file={pdf()} {...props} />);

    expect(await screen.findByText('Page 1 of 9')).toBeInTheDocument();
    expect(screen.getByText('9 pages')).toBeInTheDocument();
    await waitFor(() => expect(doc.drawn).toEqual([1]));
    expect(screen.getByRole('img', { name: 'Page 1 of 9' })).toBeInTheDocument();
  });

  it('flips through the pages with Next and Previous and stops at the ends', async () => {
    const doc = fakeDocument(3);
    open.mockResolvedValue(doc);
    const user = userEvent.setup();
    render(<PrintPreview file={pdf()} {...props} />);
    await screen.findByText('Page 1 of 3');

    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(await screen.findByText('Page 2 of 3')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(await screen.findByText('Page 3 of 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Previous page' }));
    expect(await screen.findByText('Page 2 of 3')).toBeInTheDocument();
    await waitFor(() => expect(doc.drawn).toEqual([1, 2, 3, 2]));
  });

  it('has no page buttons for a one-page file', async () => {
    open.mockResolvedValue(fakeDocument(1));
    render(<PrintPreview file={pdf()} {...props} />);

    expect(await screen.findByText('Page 1 of 1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Next page' })).not.toBeInTheDocument();
  });

  it('shows black and white as grey and colour as it is', async () => {
    open.mockResolvedValue(fakeDocument(2));
    const { rerender } = render(<PrintPreview file={pdf()} {...props} colour="BLACK_WHITE" />);
    await screen.findByText('Page 1 of 2');

    const sheet = () => screen.getByRole('img', { name: /^Page 1/ }).parentElement!;
    expect(sheet()).toHaveStyle({ filter: 'grayscale(1)' });
    expect(screen.getByText(/shown in grey/i)).toBeInTheDocument();

    rerender(<PrintPreview file={pdf()} {...props} colour="COLOUR" />);
    expect(sheet().style.filter).toBe('');
    expect(screen.queryByText(/shown in grey/i)).not.toBeInTheDocument();
  });

  it('dims pages outside the page range and says how many will print', async () => {
    open.mockResolvedValue(fakeDocument(5));
    const user = userEvent.setup();
    render(<PrintPreview file={pdf()} {...props} pageText="2-3" />);
    await screen.findByText('Page 1 of 5');

    const sheet = () => screen.getByRole('img', { name: /^Page \d/ }).parentElement!;
    expect(screen.getByText('2 pages of 5 will print')).toBeInTheDocument();
    expect(sheet()).toHaveClass('opacity-30');
    expect(screen.getByText(/not printed/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Next page' }));
    await screen.findByText('Page 2 of 5');
    expect(sheet()).not.toHaveClass('opacity-30');
    expect(screen.queryByText(/not printed/i)).not.toBeInTheDocument();
  });

  it('prints every page when the range text is blank or makes no sense', async () => {
    open.mockResolvedValue(fakeDocument(4));
    const { rerender } = render(<PrintPreview file={pdf()} {...props} pageText="" />);
    await screen.findByText('Page 1 of 4');
    expect(screen.queryByText(/not printed/i)).not.toBeInTheDocument();

    rerender(<PrintPreview file={pdf()} {...props} pageText="3-1" />);
    expect(screen.queryByText(/not printed/i)).not.toBeInTheDocument();
    expect(screen.getByText('4 pages')).toBeInTheDocument();
  });

  it('shapes the sheet like the paper, turned by the orientation', async () => {
    open.mockResolvedValue(fakeDocument(2));
    const { rerender } = render(<PrintPreview file={pdf()} {...props} paperSize="A4" />);
    await screen.findByText('Page 1 of 2');
    const sheet = () => screen.getByTestId('print-preview').firstElementChild as HTMLElement;

    // Automatic follows the page: a portrait page gives a portrait sheet
    expect(Number(sheet().dataset.ratio)).toBeCloseTo(8.27 / 11.69, 3);

    rerender(<PrintPreview file={pdf()} {...props} paperSize="A4" orientation="LANDSCAPE" />);
    expect(Number(sheet().dataset.ratio)).toBeCloseTo(11.69 / 8.27, 3);

    rerender(<PrintPreview file={pdf()} {...props} paperSize="LEGAL" orientation="PORTRAIT" />);
    expect(Number(sheet().dataset.ratio)).toBeCloseTo(8.5 / 14, 3);
  });

  it('turns the sheet by itself for a wide page when the orientation is Automatic', async () => {
    open.mockResolvedValue(fakeDocument(1, { width: 800, height: 450 }));
    render(<PrintPreview file={pdf()} {...props} />);
    await screen.findByText('Page 1 of 1');
    const sheet = screen.getByTestId('print-preview').firstElementChild as HTMLElement;

    await waitFor(() => expect(Number(sheet.dataset.ratio)).toBeCloseTo(11 / 8.5, 3));
  });

  it('says there is no preview when the PDF cannot be drawn', async () => {
    open.mockRejectedValue(new Error('Invalid PDF'));
    render(<PrintPreview file={pdf()} {...props} />);

    expect(await screen.findByText(/no preview available/i)).toBeInTheDocument();
    expect(screen.getByText(/can still upload/i)).toBeInTheDocument();
  });

  it('says there is no preview when a page cannot be drawn', async () => {
    const doc = fakeDocument(2);
    vi.mocked(doc.renderPage).mockImplementation(() => ({
      promise: Promise.reject(new Error('bad')),
      cancel: vi.fn(),
    }));
    open.mockResolvedValue(doc);
    render(<PrintPreview file={pdf()} {...props} />);

    expect(await screen.findByText(/no preview available/i)).toBeInTheDocument();
  });

  it('does not read a PDF over 25 MB, says so, and the file can still be uploaded', () => {
    const big = pdf();
    Object.defineProperty(big, 'size', { value: 26 * 1024 * 1024 });
    render(<PrintPreview file={big} {...props} />);

    expect(screen.getByText(/too large to preview/i)).toBeInTheDocument();
    expect(screen.getByText(/can still upload/i)).toBeInTheDocument();
    expect(open).not.toHaveBeenCalled();
  });

  it('says a Word file can be previewed after upload and does not try to draw it', () => {
    render(<PrintPreview file={new File(['x'], 'essay.docx')} {...props} />);

    expect(screen.getByText('Preview is available after upload.')).toBeInTheDocument();
    expect(open).not.toHaveBeenCalled();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it('says there is no preview for a file it does not know', () => {
    render(<PrintPreview file={new File(['x'], 'model.stl')} {...props} />);

    expect(screen.getByText(/no preview available/i)).toBeInTheDocument();
    expect(open).not.toHaveBeenCalled();
  });

  it('frees the document when the file goes away, and when it opens too late', async () => {
    const doc = fakeDocument(2);
    open.mockResolvedValue(doc);
    const { unmount } = render(<PrintPreview file={pdf()} {...props} />);
    await screen.findByText('Page 1 of 2');
    unmount();
    expect(doc.destroy).toHaveBeenCalledTimes(1);

    let finish: (d: PdfPreview) => void = () => {};
    const late = fakeDocument(2);
    open.mockReturnValue(new Promise<PdfPreview>((resolve) => (finish = resolve)));
    const second = render(<PrintPreview file={pdf()} {...props} />);
    second.unmount();
    await act(async () => finish(late));
    expect(late.destroy).toHaveBeenCalled();
  });
});

describe('PrintPreview of a photo', () => {
  it('shows the picture straight from the chosen file, in one piece', async () => {
    const { unmount } = render(<PrintPreview file={photo()} {...props} />);

    const img = screen.getByAltText('Your picture');
    expect(img).toHaveAttribute('src', 'blob:photo');
    expect(screen.getByText('Picture')).toBeInTheDocument();
    expect(screen.getByText('1 page')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Next page' })).not.toBeInTheDocument();
    expect(open).not.toHaveBeenCalled();

    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:photo');
  });

  it('turns the sheet to the picture, and greys it for black and white', () => {
    render(<PrintPreview file={photo()} {...props} colour="BLACK_WHITE" />);
    const img = screen.getByAltText('Your picture');
    Object.defineProperty(img, 'naturalWidth', { value: 4000 });
    Object.defineProperty(img, 'naturalHeight', { value: 3000 });
    act(() => {
      img.dispatchEvent(new Event('load'));
    });

    const sheet = screen.getByTestId('print-preview').firstElementChild as HTMLElement;
    expect(Number(sheet.dataset.ratio)).toBeCloseTo(11 / 8.5, 3);
    expect(img.parentElement).toHaveStyle({ filter: 'grayscale(1)' });
  });

  it('ignores the page range for a picture', () => {
    render(<PrintPreview file={photo()} {...props} pageText="2-3" />);

    expect(screen.queryByText(/not printed/i)).not.toBeInTheDocument();
  });

  it('says there is no preview when the browser cannot show the picture', () => {
    render(<PrintPreview file={photo()} {...props} />);

    act(() => {
      screen.getByAltText('Your picture').dispatchEvent(new Event('error'));
    });

    expect(screen.getByText(/no preview available/i)).toBeInTheDocument();
  });
});
