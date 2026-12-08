import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, vi, beforeEach } from 'vitest';

class RenderingCancelledException extends Error {}

const destroyTask = vi.fn();
const render = vi.fn();
const getPage = vi.fn();
const getDocument = vi.fn();
const workerOptions: { workerPort: unknown } = { workerPort: null };

vi.mock('pdfjs-dist/legacy/build/pdf.mjs', () => ({
  GlobalWorkerOptions: workerOptions,
  getDocument: (...args: unknown[]) => getDocument(...args),
  RenderingCancelledException,
}));

class FakeWorker {}

function openedDocument(numPages = 3) {
  getPage.mockResolvedValue({
    getViewport: ({ scale }: { scale: number }) => ({ width: 600 * scale, height: 800 * scale }),
    render,
  });
  getDocument.mockReturnValue({
    promise: Promise.resolve({ numPages, getPage }),
    destroy: destroyTask,
  });
}

const file = () => new File(['%PDF-1.4'], 'a.pdf', { type: 'application/pdf' });

beforeEach(() => {
  vi.clearAllMocks();
  render.mockReset();
  vi.stubGlobal('Worker', FakeWorker);
  workerOptions.workerPort = null;
  vi.resetModules();
});

describe('openPdfPreview', () => {
  it('loads the renderer on first use and starts one shared worker', async () => {
    openedDocument();
    const { openPdfPreview } = await import('./pdf-preview');

    const first = await openPdfPreview(file());
    await openPdfPreview(file());

    expect(first.numPages).toBe(3);
    expect(workerOptions.workerPort).toBeInstanceOf(FakeWorker);
    const sharedWorker = workerOptions.workerPort;
    await openPdfPreview(file());
    expect(workerOptions.workerPort).toBe(sharedWorker);
  });

  it('draws a page to fit the long side and reports the size of the page', async () => {
    openedDocument();
    render.mockReturnValue({ promise: Promise.resolve(), cancel: vi.fn() });
    const { openPdfPreview } = await import('./pdf-preview');
    const preview = await openPdfPreview(file());
    const canvas = document.createElement('canvas');

    const result = await preview.renderPage(2, canvas, 400).promise;

    expect(getPage).toHaveBeenCalledWith(2);
    expect(result).toEqual({ width: 600, height: 800 });
    // 800 pt tall at scale 0.5
    expect(canvas.height).toBe(400);
    expect(canvas.width).toBe(300);
    expect(render).toHaveBeenCalledWith(expect.objectContaining({ canvas }));
  });

  it('gives back null when drawing was cancelled, and an error when it failed', async () => {
    openedDocument();
    const { openPdfPreview } = await import('./pdf-preview');
    const preview = await openPdfPreview(file());
    const canvas = document.createElement('canvas');

    const cancel = vi.fn();
    render.mockImplementation(() => ({
      promise: Promise.reject(new RenderingCancelledException()),
      cancel,
    }));
    const cancelled = preview.renderPage(1, canvas, 400);
    await expect(cancelled.promise).resolves.toBeNull();
    cancelled.cancel();
    expect(cancel).toHaveBeenCalled();

    render.mockImplementation(() => ({
      promise: Promise.reject(new Error('bad stream')),
      cancel: vi.fn(),
    }));
    await expect(preview.renderPage(1, canvas, 400).promise).rejects.toThrow('bad stream');
  });

  it('cancelling before the page is ready does nothing', async () => {
    openedDocument();
    render.mockReturnValue({ promise: Promise.resolve(), cancel: vi.fn() });
    const { openPdfPreview } = await import('./pdf-preview');
    const preview = await openPdfPreview(file());

    expect(() =>
      preview.renderPage(1, document.createElement('canvas'), 400).cancel(),
    ).not.toThrow();
  });

  it('does not read a PDF over 25 MB', async () => {
    openedDocument();
    const { openPdfPreview } = await import('./pdf-preview');
    const big = file();
    Object.defineProperty(big, 'size', { value: 25 * 1024 * 1024 + 1 });

    await expect(openPdfPreview(big)).rejects.toThrow('too large');
    expect(getDocument).not.toHaveBeenCalled();

    await openPdfPreview(file());
    expect(getDocument).toHaveBeenCalledTimes(1);
  });

  it('uses a pdf.js that never builds code with eval (pdfjs-dist 6 dropped the isEvalSupported option for that reason)', () => {
    // If an upgrade brings eval back, getDocument needs `isEvalSupported: false` again and this test says so
    const dir = path.resolve(process.cwd(), 'node_modules/pdfjs-dist/legacy/build');
    for (const name of ['pdf.mjs', 'pdf.worker.mjs', 'pdf.worker.min.mjs']) {
      const source = fs.readFileSync(path.join(dir, name), 'utf8');
      expect(source, name).not.toMatch(/new Function\(|[^.\w]eval\(/);
      expect(source, name).not.toContain('isEvalSupported');
    }
  });

  it('a draw cancelled while its page is loading never touches the canvas or starts a render', async () => {
    let pageLoaded: (page: unknown) => void = () => {};
    getPage.mockImplementation(() => new Promise((resolve) => (pageLoaded = resolve)));
    getDocument.mockReturnValue({
      promise: Promise.resolve({ numPages: 3, getPage }),
      destroy: destroyTask,
    });
    const { openPdfPreview } = await import('./pdf-preview');
    const preview = await openPdfPreview(file());
    const canvas = document.createElement('canvas');

    const draw = preview.renderPage(2, canvas, 400);
    await vi.waitFor(() => expect(getPage).toHaveBeenCalled());
    draw.cancel();
    pageLoaded({
      getViewport: ({ scale }: { scale: number }) => ({ width: 600 * scale, height: 800 * scale }),
      render,
    });

    await expect(draw.promise).resolves.toBeNull();
    expect(render).not.toHaveBeenCalled();
    expect(canvas.width).toBe(300); // the default size of a new canvas: untouched
  });

  it('fast flipping never draws twice on one canvas: each draw waits for the one before it to settle', async () => {
    // Like pdf.js: a second render() on a canvas that is still drawn on fails
    let active = 0;
    let mostAtOnce = 0;
    const finishers: Array<() => void> = [];
    render.mockImplementation(() => {
      active++;
      mostAtOnce = Math.max(mostAtOnce, active);
      if (active > 1)
        throw new Error('Cannot use the same canvas during multiple render() operations.');
      let finish: () => void = () => {};
      const promise = new Promise<void>((resolve) => (finish = resolve)).finally(() => active--);
      finishers.push(finish);
      return { promise, cancel: () => finish() };
    });
    openedDocument(5);
    const { openPdfPreview } = await import('./pdf-preview');
    const preview = await openPdfPreview(file());
    const canvas = document.createElement('canvas');

    const first = preview.renderPage(1, canvas, 400);
    await vi.waitFor(() => expect(render).toHaveBeenCalledTimes(1));
    // A double tap on Next: page 2 is asked for and given up at once, then page 3 is asked for
    first.cancel();
    const second = preview.renderPage(2, canvas, 400);
    second.cancel();
    const third = preview.renderPage(3, canvas, 400);

    await expect(first.promise).resolves.toEqual({ width: 600, height: 800 });
    await expect(second.promise).resolves.toBeNull();
    await vi.waitFor(() => expect(render).toHaveBeenCalledTimes(2));
    finishers[1]!();
    await expect(third.promise).resolves.toEqual({ width: 600, height: 800 });

    expect(mostAtOnce).toBe(1);
    expect(getPage).not.toHaveBeenCalledWith(2); // the one given up on was never even loaded
  });

  it('frees the document when it is destroyed', async () => {
    openedDocument();
    const { openPdfPreview } = await import('./pdf-preview');
    const preview = await openPdfPreview(file());

    preview.destroy();

    expect(destroyTask).toHaveBeenCalled();
  });

  it('rejects a PDF that cannot be opened and frees what was started', async () => {
    getDocument.mockImplementation(() => ({
      promise: Promise.reject(new Error('Invalid PDF')),
      destroy: destroyTask,
    }));
    const { openPdfPreview } = await import('./pdf-preview');

    await expect(openPdfPreview(file())).rejects.toThrow('Invalid PDF');
    expect(destroyTask).toHaveBeenCalled();
  });

  it('rejects a PDF without pages', async () => {
    openedDocument(0);
    const { openPdfPreview } = await import('./pdf-preview');

    await expect(openPdfPreview(file())).rejects.toThrow('no pages');
    expect(destroyTask).toHaveBeenCalled();
  });
});
