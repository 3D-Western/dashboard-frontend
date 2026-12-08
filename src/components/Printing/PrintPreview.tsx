'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { openPdfPreview, type PdfPreview } from '@/lib/pdf-preview';
import {
  OFFICE_PREVIEW_NOTE,
  PAPER_SIZE_INCHES,
  PDF_PREVIEW_MAX_BYTES,
  PDF_TOO_LARGE_NOTE,
  printFileKind,
  selectedPages,
} from '@/lib/printing-format';
import type { PaperSize, PrintColour, PrintOrientation } from '@/types/printing';

interface PrintPreviewProps {
  file: File;
  colour: PrintColour;
  orientation: PrintOrientation;
  paperSize: PaperSize;
  /** The "Pages" text from the form; blank = every page. Pages outside it are dimmed. */
  pageText: string;
}

/** Pixels on the long side of the drawn page: sharp on a phone at full width, light enough to draw quickly. */
const RENDER_LONG_SIDE = 1200;

/**
 * Shows the file the member chose before it is uploaded: the page large, a page count and Previous and Next, all drawn in the
 * browser. It follows the options: grey for black and white, a portrait or landscape sheet, and pages outside the page range
 * dimmed. A file that cannot be drawn says so and can still be uploaded. Give it a new `key` for every file.
 */
export function PrintPreview({
  file,
  colour,
  orientation,
  paperSize,
  pageText,
}: PrintPreviewProps) {
  const kind = printFileKind(file);
  // A big PDF is not read into the phone's memory just to be drawn; it can still be uploaded
  const tooLarge = kind === 'pdf' && file.size > PDF_PREVIEW_MAX_BYTES;
  const [state, setState] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const [numPages, setNumPages] = useState(1);
  const [page, setPage] = useState(1);
  // Shape of the file's own page (width / height), known once drawn; decides the sheet when the orientation is Automatic
  const [contentRatio, setContentRatio] = useState<number | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const pdf = useRef<PdfPreview | null>(null);

  // Open the file. The form gives this component a new `key` for every file, so each file starts from a clean state.
  useEffect(() => {
    let stale = false;
    if (kind === 'image') {
      const url = URL.createObjectURL(file);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the object URL is an external resource made and freed here
      setImageUrl(url);
      return () => {
        stale = true;
        URL.revokeObjectURL(url);
      };
    }
    if (kind !== 'pdf' || tooLarge) return;
    openPdfPreview(file).then(
      (opened) => {
        if (stale) {
          opened.destroy();
          return;
        }
        pdf.current = opened;
        setNumPages(opened.numPages);
        setState('ready');
      },
      () => {
        if (!stale) setState('unavailable');
      },
    );
    return () => {
      stale = true;
      pdf.current?.destroy();
      pdf.current = null;
    };
  }, [file, kind, tooLarge]);

  // Draw the page being shown
  useEffect(() => {
    const opened = pdf.current;
    if (kind !== 'pdf' || state !== 'ready' || !opened || !canvas.current) return;
    let stale = false;
    const render = opened.renderPage(page, canvas.current, RENDER_LONG_SIDE);
    render.promise.then(
      (size) => {
        if (!stale && size) setContentRatio(size.width / size.height);
      },
      () => {
        if (!stale) setState('unavailable');
      },
    );
    return () => {
      stale = true;
      render.cancel();
    };
  }, [kind, state, page]);

  // Word, PowerPoint and the like are turned into a PDF by the server, so the browser has nothing to draw until then
  if (kind === 'office') {
    return (
      <p
        className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground"
        data-testid="print-preview"
      >
        {OFFICE_PREVIEW_NOTE}
      </p>
    );
  }

  if (tooLarge) {
    return (
      <p
        className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground"
        data-testid="print-preview"
      >
        {PDF_TOO_LARGE_NOTE}
      </p>
    );
  }

  if (state === 'unavailable' || kind === null) {
    return (
      <p
        className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground"
        data-testid="print-preview"
      >
        No preview available. You can still upload the file.
      </p>
    );
  }

  const total = kind === 'image' ? 1 : numPages;
  const selection = kind === 'image' ? null : selectedPages(pageText, total);
  const printed = selection ? selection.size : total;
  const dimmed = selection !== null && !selection.has(page);

  // The sheet: the paper's shape, turned to the member's choice (Automatic follows the file's own shape)
  const [paperWidth, paperHeight] = PAPER_SIZE_INCHES[paperSize];
  const landscape =
    orientation === 'LANDSCAPE' ||
    (orientation === 'AUTO' && contentRatio !== null && contentRatio > 1);
  const sheetRatio = landscape ? paperHeight / paperWidth : paperWidth / paperHeight;

  const pageWord = (n: number) => `${n} ${n === 1 ? 'page' : 'pages'}`;

  return (
    <section aria-label="Preview" className="space-y-3" data-testid="print-preview">
      <div
        className="relative mx-auto w-full overflow-hidden rounded-sm border bg-white shadow-md"
        data-sheet={landscape ? 'landscape' : 'portrait'}
        data-ratio={sheetRatio.toFixed(3)}
        style={{ aspectRatio: String(sheetRatio), maxWidth: landscape ? '28rem' : '20rem' }}
      >
        {state === 'loading' && (
          <div className="absolute inset-0 flex items-center justify-center text-muted-foreground">
            <Loader2 className="size-6 animate-spin" aria-label="Loading the preview" />
          </div>
        )}
        <div
          className={`absolute inset-0 transition-opacity ${dimmed ? 'opacity-30' : ''} ${
            kind === 'image' ? 'p-[4%]' : ''
          }`}
          style={colour === 'BLACK_WHITE' ? { filter: 'grayscale(1)' } : undefined}
        >
          {kind === 'image' ? (
            imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- a blob of the member's own file, shown before upload
              <img
                src={imageUrl}
                alt="Your picture"
                className="size-full object-contain"
                onLoad={(e) => {
                  const img = e.currentTarget;
                  setContentRatio(img.naturalWidth / img.naturalHeight);
                  setState('ready');
                }}
                onError={() => setState('unavailable')}
              />
            )
          ) : (
            <canvas
              ref={canvas}
              className="size-full object-contain"
              role="img"
              aria-label={`Page ${page} of ${total}`}
            />
          )}
        </div>
        {dimmed && (
          <p className="absolute inset-x-0 bottom-2 mx-auto w-fit rounded bg-background/90 px-2 py-1 text-xs font-medium shadow">
            Not printed (outside your pages)
          </p>
        )}
      </div>

      <div className="flex items-center justify-between gap-2">
        {total > 1 ? (
          <Button
            type="button"
            variant="outline"
            className="min-h-11 min-w-11"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            aria-label="Previous page"
          >
            <ChevronLeft aria-hidden="true" />
          </Button>
        ) : (
          <span className="min-w-11" />
        )}
        <p className="text-center text-sm" aria-live="polite">
          <span className="font-medium">
            {kind === 'image' ? 'Picture' : `Page ${page} of ${total}`}
          </span>
          <span className="block text-xs text-muted-foreground">
            {selection ? `${pageWord(printed)} of ${total} will print` : pageWord(total)}
            {colour === 'BLACK_WHITE' ? ' · shown in grey' : ''}
          </span>
        </p>
        {total > 1 ? (
          <Button
            type="button"
            variant="outline"
            className="min-h-11 min-w-11"
            onClick={() => setPage((p) => Math.min(total, p + 1))}
            disabled={page >= total}
            aria-label="Next page"
          >
            <ChevronRight aria-hidden="true" />
          </Button>
        ) : (
          <span className="min-w-11" />
        )}
      </div>
    </section>
  );
}
