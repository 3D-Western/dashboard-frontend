/**
 * Renders the pages of a PDF in the browser, for the preview on the print form. Everything happens on the member's phone from
 * the file they chose: nothing is uploaded. PDF.js (the renderer) is loaded on first use, so no other page downloads it.
 *
 * The "legacy" build is used because it also runs on phones a few years old; the worker is one shared module worker.
 */

import { PDF_PREVIEW_MAX_BYTES } from '@/lib/printing-format';

export interface PdfPreviewRender {
  /** Resolves with the size of the page in PDF points once drawn; rejects if the drawing failed (not if it was cancelled). */
  promise: Promise<{ width: number; height: number } | null>;
  /** Stops drawing (the member flipped to another page). */
  cancel: () => void;
}

export interface PdfPreview {
  numPages: number;
  /** Draws page [pageNumber] (from 1) on [canvas], at most [longSide] pixels on its longer side. */
  renderPage: (pageNumber: number, canvas: HTMLCanvasElement, longSide: number) => PdfPreviewRender;
  /** Frees the document. */
  destroy: () => void;
}

type PdfJs = typeof import('pdfjs-dist/legacy/build/pdf.mjs');

let library: Promise<PdfJs> | null = null;

function loadLibrary(): Promise<PdfJs> {
  library ??= import('pdfjs-dist/legacy/build/pdf.mjs').then((pdfjs) => {
    if (!pdfjs.GlobalWorkerOptions.workerPort) {
      pdfjs.GlobalWorkerOptions.workerPort = new Worker(
        new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url),
        { type: 'module' },
      );
    }
    return pdfjs;
  });
  // A failed load (offline) can be tried again next time
  library.catch(() => {
    library = null;
  });
  return library;
}

/** Opens [file] for previewing. Rejects if it is too large to preview or cannot be read as a PDF (damaged, password protected, no pages). */
export async function openPdfPreview(file: File): Promise<PdfPreview> {
  if (file.size > PDF_PREVIEW_MAX_BYTES) throw new Error('The PDF is too large to preview');
  const pdfjs = await loadLibrary();
  const data = new Uint8Array(await file.arrayBuffer());
  // No `isEvalSupported: false` here: pdfjs-dist 6 removed that option because it never builds code with eval or `new Function`
  // any more (checked in pdf-preview.test.ts, so an upgrade that brings eval back is noticed and the option is needed again)
  const task = pdfjs.getDocument({ data });
  let doc;
  try {
    doc = await task.promise;
  } catch (error) {
    void task.destroy();
    throw error;
  }
  if (doc.numPages < 1) {
    void task.destroy();
    throw new Error('The PDF has no pages');
  }

  // pdf.js refuses a second render() on a canvas that is still being drawn on, so the draws of one preview run one after the other:
  // a new draw waits for the previous one to settle (a cancelled draw settles quickly)
  let previous: Promise<unknown> = Promise.resolve();

  return {
    numPages: doc.numPages,
    renderPage(pageNumber, canvas, longSide) {
      let cancelled = false;
      let cancelRender = () => {};
      const before = previous;
      const promise = (async () => {
        await before;
        if (cancelled) return null;
        const page = await doc.getPage(pageNumber);
        // Cancelled while the page was loading: there is no render to stop yet, so the flag is what stops this one
        if (cancelled) return null;
        const natural = page.getViewport({ scale: 1 });
        const scale = Math.min(4, longSide / Math.max(natural.width, natural.height));
        const viewport = page.getViewport({ scale });
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        const render = page.render({ canvas, viewport });
        cancelRender = () => render.cancel();
        try {
          await render.promise;
        } catch (error) {
          if (error instanceof pdfjs.RenderingCancelledException) return null;
          throw error;
        }
        return { width: natural.width, height: natural.height };
      })();
      previous = promise.catch(() => null);
      return {
        promise,
        cancel: () => {
          cancelled = true;
          cancelRender();
        },
      };
    },
    destroy() {
      void task.destroy();
    },
  };
}
