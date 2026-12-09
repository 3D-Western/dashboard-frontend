/**
 * Paper printing (docs/specs/paper-printing.md). Mirrors the backend `printing/` module.
 */

/** TWO_SIDED turns the page on its long edge (like a book), TWO_SIDED_SHORT_EDGE on its short edge (like a notepad). */
export type PrintSides = 'ONE_SIDED' | 'TWO_SIDED' | 'TWO_SIDED_SHORT_EDGE';
export type PrintColour = 'COLOUR' | 'BLACK_WHITE';
/** Only plain paper is kept in the printer; the member loads any other stock (it must be made for laser printers). */
export type PaperType =
  | 'PLAIN'
  | 'LABELS'
  | 'HEAVY'
  | 'LIGHT'
  | 'CARDSTOCK'
  | 'THICK_CARDSTOCK'
  | 'GLOSSY'
  | 'GLOSSY_CARDSTOCK'
  | 'ENVELOPE'
  | 'TRANSPARENCY'
  | 'COLOURED'
  | 'RECYCLED'
  | 'PREPRINTED'
  | 'PREPUNCHED';
export type PaperSize =
  | 'LETTER'
  | 'LEGAL'
  | 'A4'
  | 'HALF_LETTER'
  | 'PHOTO_4X6'
  | 'ENVELOPE_10'
  | 'A5'
  | 'A6'
  | 'B5'
  | 'EXECUTIVE'
  | 'INDEX_5X8'
  | 'ENVELOPE_MONARCH'
  | 'ENVELOPE_DL'
  | 'ENVELOPE_C5';
export type PaperTray = 'AUTO' | 'TRAY_1' | 'TRAY_2';
export type PrintOrientation = 'AUTO' | 'PORTRAIT' | 'LANDSCAPE';
export type PagesPerSheet = 1 | 2 | 4;
/** FIT shrinks or grows the page to the paper; ACTUAL prints at 100 percent. */
export type PrintScaling = 'FIT' | 'ACTUAL';
export type PrintQuality = 'DRAFT' | 'NORMAL' | 'HIGH';

/**
 * HELD = waiting for the member to tap their card at the printer. A held job with `releasedAt` set was released for
 * printing (the admin "Print now" button) and waits for the print agent; PRINTING = sent to the printer queue.
 */
export type PrintJobStatus =
  | 'UPLOADING'
  | 'HELD'
  | 'PRINTING'
  | 'DONE'
  | 'FAILED'
  | 'CANCELLED'
  | 'EXPIRED';

/** A short-lived link to open the PDF stored for a held job (valid for `expiresIn` seconds). */
export interface PrintJobFileUrl {
  url: string;
  expiresIn: number;
}

export interface PrintJob {
  id: string;
  originalFilename: string | null;
  copies: number;
  sides: PrintSides;
  colour: PrintColour;
  paperType: PaperType;
  paperSize: PaperSize;
  tray: PaperTray;
  orientation: PrintOrientation;
  pagesPerSheet: PagesPerSheet;
  scaling: PrintScaling;
  quality: PrintQuality;
  /** The chosen pages, like "1-3,5"; null = all pages */
  pageRanges: string | null;
  /** Pages of the PDF (a photo becomes a one-page PDF) */
  pages: number | null;
  /** Pages that print per copy (the range applied); set once the job is held */
  pagesToPrint: number | null;
  status: PrintJobStatus;
  failureReason: string | null;
  createdAt: string;
  heldAt: string | null;
  finishedAt: string | null;
  releasedAt: string | null;
  printingStartedAt: string | null;
}

export interface CreatePrintJobBody {
  copies: number;
  sides: PrintSides;
  colour: PrintColour;
  paperType: PaperType;
  paperSize: PaperSize;
  tray: PaperTray;
  orientation: PrintOrientation;
  pagesPerSheet: PagesPerSheet;
  scaling: PrintScaling;
  quality: PrintQuality;
  /** Text like "1-3, 5"; null = all pages. The server checks it against the PDF's page count. */
  pageRanges: string | null;
}

export interface CreatePrintJobResponse {
  jobId: string;
  fileId: string;
  uploadUrl: string;
  uploadExpiresIn: number;
}

export interface CompletePrintUploadBody {
  fileName: string;
  fileSize: number;
  contentType: string;
  /** "sha256:" + 64 hex characters */
  checksum: string;
}

export interface PrintJobListParams {
  status?: PrintJobStatus;
  page?: number;
  pageSize?: number;
}

// ---------------------------------------------------------------- scans and the card tap (docs/specs/paper-printing.md)

export type ScanContentType = 'application/pdf' | 'image/jpeg';

/** A finished scan, as the member (or an admin, for a scan with no owner) sees it. Deleted 7 days after it was made. */
export interface PrintScan {
  id: string;
  /** The name the printer gave the file; null when it did not send one */
  originalFilename: string | null;
  contentType: ScanContentType;
  sizeBytes: number;
  /** Pages of a PDF scan; null for a photo or when unknown */
  pages: number | null;
  scannedAt: string;
  createdAt: string;
  expiresAt: string;
}

/** A short-lived link to download a scan (valid for `expiresIn` seconds). */
export interface PrintScanUrl {
  url: string;
  expiresIn: number;
}

/** Whether the member is tapped in at the printer right now (an open session on the printer machine). */
export interface PrintSession {
  tappedIn: boolean;
  since: string | null;
  printerConfigured: boolean;
  /** True while jobs print as soon as they are uploaded, with no card tap (the first release; absent on an older backend). */
  autoRelease?: boolean;
}
