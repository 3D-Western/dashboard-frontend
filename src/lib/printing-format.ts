import type {
  PagesPerSheet,
  PaperSize,
  PaperTray,
  PaperType,
  PrintColour,
  PrintJob,
  PrintJobStatus,
  PrintOrientation,
  PrintQuality,
  PrintScan,
  PrintScaling,
  PrintSides,
} from '@/types/printing';

export const MAX_COPIES = 99;

export const SIDES_LABELS: Record<PrintSides, string> = {
  ONE_SIDED: 'One-sided',
  TWO_SIDED: 'Two-sided',
  TWO_SIDED_SHORT_EDGE: 'Two-sided, flip on short edge',
};

export const COLOUR_LABELS: Record<PrintColour, string> = {
  BLACK_WHITE: 'Black and white',
  COLOUR: 'Colour',
};

/** In the order the form lists them: everyday paper first, then thicker stock, then the special ones. */
export const PAPER_LABELS: Record<PaperType, string> = {
  PLAIN: 'Plain paper',
  LIGHT: 'Light paper',
  HEAVY: 'Heavy paper',
  CARDSTOCK: 'Cardstock',
  THICK_CARDSTOCK: 'Thick cardstock (about 200 g/m²)',
  GLOSSY: 'Glossy paper',
  GLOSSY_CARDSTOCK: 'Glossy cardstock',
  LABELS: 'Labels',
  ENVELOPE: 'Envelope',
  TRANSPARENCY: 'Transparency',
  COLOURED: 'Coloured paper',
  RECYCLED: 'Recycled paper',
  PREPRINTED: 'Pre-printed or letterhead',
  PREPUNCHED: 'Hole-punched paper',
};

/** Stock that cannot go through the printer's two-sided unit. The server stores these jobs one-sided too. */
export const ONE_SIDED_ONLY_PAPER: ReadonlySet<PaperType> = new Set<PaperType>([
  'LABELS',
  'CARDSTOCK',
  'THICK_CARDSTOCK',
  'GLOSSY_CARDSTOCK',
  'ENVELOPE',
  'TRANSPARENCY',
]);

/** Shown for every paper type except plain. */
export const LOAD_STOCK_NOTE =
  'Only plain paper is kept in the printer. Load this paper yourself before you print, and use paper made for laser printers.';

export const ONE_SIDED_ONLY_NOTE = 'This paper prints on one side only.';

export const PAPER_SIZE_LABELS: Record<PaperSize, string> = {
  LETTER: 'Letter (8.5 × 11 in)',
  LEGAL: 'Legal (8.5 × 14 in)',
  A4: 'A4 (210 × 297 mm)',
  HALF_LETTER: 'Half letter (5.5 × 8.5 in)',
  PHOTO_4X6: '4 × 6 in',
  A5: 'A5 (148 × 210 mm)',
  A6: 'A6 (105 × 148 mm)',
  B5: 'B5 (182 × 257 mm)',
  EXECUTIVE: 'Executive (7.25 × 10.5 in)',
  INDEX_5X8: '5 × 8 in',
  ENVELOPE_10: '#10 envelope (4.125 × 9.5 in)',
  ENVELOPE_MONARCH: 'Monarch envelope (3.875 × 7.5 in)',
  ENVELOPE_DL: 'DL envelope (110 × 220 mm)',
  ENVELOPE_C5: 'C5 envelope (162 × 229 mm)',
};

/** Short names for the job list and the "More options" summary. */
export const PAPER_SIZE_SHORT_LABELS: Record<PaperSize, string> = {
  LETTER: 'Letter',
  LEGAL: 'Legal',
  A4: 'A4',
  HALF_LETTER: 'Half letter',
  PHOTO_4X6: '4 × 6 in',
  ENVELOPE_10: '#10 envelope',
  A5: 'A5',
  A6: 'A6',
  B5: 'B5',
  EXECUTIVE: 'Executive',
  INDEX_5X8: '5 × 8 in',
  ENVELOPE_MONARCH: 'Monarch envelope',
  ENVELOPE_DL: 'DL envelope',
  ENVELOPE_C5: 'C5 envelope',
};

/** Width and height of each paper size in inches, portrait (the shape of the preview sheet). */
export const PAPER_SIZE_INCHES: Record<PaperSize, readonly [number, number]> = {
  LETTER: [8.5, 11],
  LEGAL: [8.5, 14],
  A4: [8.27, 11.69],
  HALF_LETTER: [5.5, 8.5],
  PHOTO_4X6: [4, 6],
  ENVELOPE_10: [4.125, 9.5],
  A5: [5.83, 8.27],
  A6: [4.13, 5.83],
  B5: [7.17, 10.12],
  EXECUTIVE: [7.25, 10.5],
  INDEX_5X8: [5, 8],
  ENVELOPE_MONARCH: [3.875, 7.5],
  ENVELOPE_DL: [4.33, 8.66],
  ENVELOPE_C5: [6.38, 9.02],
};

/** The printer is kept stocked with Letter paper only; any other size is loaded by the member. */
export const LOAD_PAPER_NOTE =
  'Only Letter paper is kept in the printer. Load this size yourself before you print.';

export const TRAY_LABELS: Record<PaperTray, string> = {
  AUTO: 'Automatic',
  TRAY_1: 'Tray 1',
  TRAY_2: 'Tray 2',
};

export const ORIENTATION_LABELS: Record<PrintOrientation, string> = {
  AUTO: 'Automatic',
  PORTRAIT: 'Portrait (tall)',
  LANDSCAPE: 'Landscape (wide)',
};

export const PAGES_PER_SHEET_LABELS: Record<`${PagesPerSheet}`, string> = {
  '1': '1 (normal)',
  '2': '2 pages on one sheet',
  '4': '4 pages on one sheet',
};

export const SCALING_LABELS: Record<PrintScaling, string> = {
  FIT: 'Fit to page',
  ACTUAL: 'Actual size',
};

export const QUALITY_LABELS: Record<PrintQuality, string> = {
  NORMAL: 'Normal',
  DRAFT: 'Draft (saves toner)',
  HIGH: 'High',
};

export const STATUS_LABELS: Record<PrintJobStatus, string> = {
  UPLOADING: 'Uploading',
  HELD: 'Waiting for your card tap',
  PRINTING: 'Printing',
  DONE: 'Printed',
  FAILED: 'Failed',
  CANCELLED: 'Cancelled',
  EXPIRED: 'Expired',
};

/** The longest page range text the server accepts, and the most ranges in it. */
export const MAX_PAGE_RANGES_LENGTH = 100;
const MAX_PAGE_RANGES = 30;
const PAGE_RANGE = /^(\d{1,6})(?:\s*-\s*(\d{1,6}))?$/;

/**
 * Checks the "Pages" text the way the server does (it checks again): page numbers from 1, single pages or `a-b` ranges (a not above
 * b) separated by commas. An en or em dash counts as a hyphen. Blank means every page. The server also checks the numbers against the
 * PDF's page count once the file is uploaded.
 */
export function checkPageRanges(text: string): { valid: boolean; blank: boolean } {
  const cleaned = text.replace(/[–—]/g, '-').trim();
  if (cleaned === '') return { valid: true, blank: true };
  if (cleaned.length > MAX_PAGE_RANGES_LENGTH) return { valid: false, blank: false };
  const tokens = cleaned.split(',').map((t) => t.trim());
  if (tokens.length > MAX_PAGE_RANGES) return { valid: false, blank: false };
  const valid = tokens.every((token) => {
    const match = PAGE_RANGE.exec(token);
    if (!match) return false;
    const first = Number(match[1]);
    const last = Number(match[2] ?? match[1]);
    return first >= 1 && last >= first;
  });
  return { valid, blank: false };
}

/**
 * The words for a job's status. A held job that was released ("Print now") is no longer waiting for a card tap, it waits
 * for the printer.
 */
export function statusLabel(job: Pick<PrintJob, 'status' | 'releasedAt'>): string {
  if (job.status === 'HELD' && job.releasedAt) return 'Sending to the printer';
  return STATUS_LABELS[job.status];
}

/** True while the job is moving by itself (released or printing), so the page should keep refreshing. */
export function isInProgress(job: Pick<PrintJob, 'status' | 'releasedAt'>): boolean {
  return job.status === 'PRINTING' || (job.status === 'HELD' && job.releasedAt != null);
}

/** Badge style per status: waiting is the one that needs the member, so it stands out. */
export function statusVariant(status: PrintJobStatus): 'default' | 'secondary' | 'destructive' {
  if (status === 'HELD' || status === 'PRINTING') return 'default';
  if (status === 'FAILED') return 'destructive';
  return 'secondary';
}

/**
 * What can be uploaded to print. Keep this list and the server's `PrintFileType` (backend `printing/`) in step: a new type is
 * one more entry here (its extensions and MIME types) and one in the backend. An "office" file (Word, PowerPoint, Excel,
 * OpenDocument, RTF, text) is turned into a PDF by the server when the upload is confirmed (D-23), so the browser cannot draw it.
 */
export const PRINT_FILE_KINDS = [
  { kind: 'pdf', extensions: ['pdf'], mimeTypes: ['application/pdf'] },
  { kind: 'image', extensions: ['jpg', 'jpeg', 'png'], mimeTypes: ['image/jpeg', 'image/png'] },
  {
    kind: 'office',
    extensions: ['docx', 'doc', 'pptx', 'ppt', 'odt', 'odp', 'xlsx', 'xls', 'rtf', 'txt'],
    mimeTypes: [
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.ms-powerpoint',
      'application/vnd.oasis.opendocument.text',
      'application/vnd.oasis.opendocument.presentation',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
      'application/rtf',
      'text/rtf',
      'text/plain',
    ],
  },
] as const;

export type PrintFileKind = (typeof PRINT_FILE_KINDS)[number]['kind'];

/** The short name in the file field's label. */
export const PRINT_FILE_LABEL_TEXT = 'PDF, photo, Word, PowerPoint and more';

/** Every accepted type, in words, for the helper text under the file field and for messages. */
export const PRINT_FILE_TYPES_TEXT =
  'PDF, JPG, PNG, Word (.docx, .doc), PowerPoint (.pptx, .ppt), Excel (.xlsx, .xls), OpenDocument (.odt, .odp), RTF and text (.txt)';

/** Shown once a Word, PowerPoint or similar file is chosen: conversion can move things, a PDF is exact. */
export const OFFICE_CONVERSION_NOTE =
  'Word, PowerPoint and similar files are converted to PDF when you upload, so the layout can shift a little. A PDF is the safest way to print exactly what you see.';

/** A PDF bigger than this is not drawn in the browser (it would be read whole into the phone's memory); it can still be uploaded. */
export const PDF_PREVIEW_MAX_BYTES = 25 * 1024 * 1024;

/** Shown in place of the preview of a PDF over [PDF_PREVIEW_MAX_BYTES]. */
export const PDF_TOO_LARGE_NOTE = 'File is too large to preview. You can still upload it.';

/** Shown in place of the preview for a file the browser cannot draw. */
export const OFFICE_PREVIEW_NOTE = 'Preview is available after upload.';

/** The value of the file input's `accept`, from the list above. */
export const PRINT_FILE_ACCEPT = PRINT_FILE_KINDS.flatMap((k) => [
  ...k.mimeTypes,
  ...k.extensions.map((e) => `.${e}`),
]).join(',');

/** What kind of printable file this looks like by name or type (the server checks the contents), or null if none. */
export function printFileKind(file: Pick<File, 'name' | 'type'>): PrintFileKind | null {
  const extension = file.name.toLowerCase().split('.').pop() ?? '';
  const type = file.type.toLowerCase();
  const found = PRINT_FILE_KINDS.find(
    (k) =>
      (k.mimeTypes as readonly string[]).includes(type) ||
      (k.extensions as readonly string[]).includes(extension),
  );
  return found?.kind ?? null;
}

/** True if the file looks like a PDF by name or type (the server checks the contents). */
export function isPdfFile(file: Pick<File, 'name' | 'type'>): boolean {
  return printFileKind(file) === 'pdf';
}

const OFFICE_CONTENT_TYPES: Record<string, string> = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc: 'application/msword',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  ppt: 'application/vnd.ms-powerpoint',
  odt: 'application/vnd.oasis.opendocument.text',
  odp: 'application/vnd.oasis.opendocument.presentation',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  rtf: 'application/rtf',
  txt: 'text/plain',
};

/** The MIME type to tell the server when the browser gave none. */
export function printFileContentType(file: Pick<File, 'name' | 'type'>): string {
  if (file.type) return file.type;
  const extension = file.name.toLowerCase().split('.').pop() ?? '';
  if (extension === 'png') return 'image/png';
  if (extension === 'jpg' || extension === 'jpeg') return 'image/jpeg';
  return OFFICE_CONTENT_TYPES[extension] ?? 'application/pdf';
}

/**
 * The pages a "Pages" text selects out of [total], or null when it selects everything (blank, or text the server would
 * refuse). Pages past [total] are left out. Used by the preview to dim pages that will not print.
 */
export function selectedPages(text: string, total: number): Set<number> | null {
  const check = checkPageRanges(text);
  if (check.blank || !check.valid) return null;
  const pages = new Set<number>();
  for (const token of text.replace(/[–—]/g, '-').split(',')) {
    const [first, last = first] = token.split('-').map((n) => Number(n.trim()));
    for (let page = first; page <= Math.min(last, total); page++) pages.add(page);
  }
  return pages;
}

/** "4 of 9 pages (1-3,5)" for a chosen range, "9 pages" otherwise, nothing before the PDF was counted. */
function describePages(job: PrintJob): string | null {
  if (job.pages === null) return job.pageRanges ? `pages ${job.pageRanges}` : null;
  const word = (n: number) => `${n} ${n === 1 ? 'page' : 'pages'}`;
  if (!job.pageRanges) return word(job.pages);
  const printed = job.pagesToPrint ?? job.pages;
  return `${printed} of ${word(job.pages)} (${job.pageRanges})`;
}

/**
 * "2 copies · 7 pages · two-sided · black and white · plain paper", then only what differs from the usual: "Legal · tray 2 ·
 * landscape · 4 per sheet · actual size · draft quality".
 */
export function describeJob(job: PrintJob): string {
  const pages = describePages(job);
  const parts = [
    `${job.copies} ${job.copies === 1 ? 'copy' : 'copies'}`,
    ...(pages ? [pages] : []),
    SIDES_LABELS[job.sides].toLowerCase(),
    COLOUR_LABELS[job.colour].toLowerCase(),
    PAPER_LABELS[job.paperType].toLowerCase(),
  ];
  if (job.paperSize !== 'LETTER') parts.push(PAPER_SIZE_SHORT_LABELS[job.paperSize]);
  if (job.tray !== 'AUTO') parts.push(TRAY_LABELS[job.tray].toLowerCase());
  if (job.orientation !== 'AUTO') parts.push(job.orientation.toLowerCase());
  if (job.pagesPerSheet !== 1) parts.push(`${job.pagesPerSheet} per sheet`);
  if (job.scaling !== 'FIT') parts.push(SCALING_LABELS[job.scaling].toLowerCase());
  if (job.quality !== 'NORMAL') parts.push(`${job.quality.toLowerCase()} quality`);
  return parts.join(' · ');
}

/** Bytes as "340 KB" or "1.2 MB" (scans are a few hundred KB to a few MB). */
export function formatScanSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** The scan's name for lists and buttons: the printer's file name, or "Scan" when it sent none. */
export function scanTitle(scan: Pick<PrintScan, 'originalFilename' | 'contentType'>): string {
  const name = scan.originalFilename?.trim();
  if (name) return name;
  return scan.contentType === 'image/jpeg' ? 'Scan (photo)' : 'Scan';
}

/** "PDF · 3 pages · 1.2 MB", "Photo · 340 KB" (the date is shown on its own line). */
export function describeScan(scan: Pick<PrintScan, 'contentType' | 'pages' | 'sizeBytes'>): string {
  const parts = [scan.contentType === 'image/jpeg' ? 'Photo' : 'PDF'];
  if (scan.pages) parts.push(`${scan.pages} ${scan.pages === 1 ? 'page' : 'pages'}`);
  parts.push(formatScanSize(scan.sizeBytes));
  return parts.join(' · ');
}
