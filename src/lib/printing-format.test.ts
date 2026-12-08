import { describe, it, expect } from 'vitest';
import {
  checkPageRanges,
  describeJob,
  describeScan,
  formatScanSize,
  scanTitle,
  isInProgress,
  isPdfFile,
  PAPER_SIZE_LABELS,
  PAPER_SIZE_SHORT_LABELS,
  PAPER_SIZE_INCHES,
  PRINT_FILE_ACCEPT,
  PRINT_FILE_LABEL_TEXT,
  PRINT_FILE_TYPES_TEXT,
  printFileContentType,
  printFileKind,
  selectedPages,
  statusLabel,
  statusVariant,
} from './printing-format';
import type { PrintJob } from '@/types/printing';

const job = (overrides: Partial<PrintJob> = {}): PrintJob => ({
  id: 'j1',
  originalFilename: 'essay.pdf',
  copies: 2,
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
  pagesToPrint: 7,
  pages: 7,
  status: 'HELD',
  failureReason: null,
  createdAt: '2026-12-03T10:00:00Z',
  heldAt: '2026-12-03T10:01:00Z',
  finishedAt: null,
  releasedAt: null,
  printingStartedAt: null,
  ...overrides,
});

describe('describeJob', () => {
  it('lists copies, pages and the chosen options', () => {
    expect(describeJob(job())).toBe(
      '2 copies · 7 pages · two-sided · black and white · plain paper',
    );
  });

  it('says only what differs from the usual options', () => {
    expect(
      describeJob(
        job({
          sides: 'TWO_SIDED_SHORT_EDGE',
          paperSize: 'LEGAL',
          tray: 'TRAY_2',
          orientation: 'LANDSCAPE',
          pagesPerSheet: 4,
          scaling: 'ACTUAL',
          quality: 'DRAFT',
        }),
      ),
    ).toBe(
      '2 copies · 7 pages · two-sided, flip on short edge · black and white · plain paper · Legal · tray 2 · landscape · 4 per sheet · actual size · draft quality',
    );
    expect(describeJob(job({ quality: 'HIGH', tray: 'TRAY_1', orientation: 'PORTRAIT' }))).toBe(
      '2 copies · 7 pages · two-sided · black and white · plain paper · tray 1 · portrait · high quality',
    );
  });

  it('shows how many pages of the PDF print when a range is chosen', () => {
    expect(describeJob(job({ pages: 9, pageRanges: '1-3,5', pagesToPrint: 4 }))).toContain(
      '4 of 9 pages (1-3,5)',
    );
    expect(describeJob(job({ pages: 1, pageRanges: '1', pagesToPrint: 1 }))).toContain(
      '1 of 1 page (1)',
    );
    // Before the PDF is counted only the chosen range is known
    expect(describeJob(job({ pages: null, pageRanges: '2-4', pagesToPrint: null }))).toContain(
      'pages 2-4',
    );
    expect(describeJob(job({ pages: 9, pageRanges: '2', pagesToPrint: null }))).toContain(
      '9 of 9 pages (2)',
    );
  });

  it('uses the singular and leaves out an unknown page count', () => {
    expect(
      describeJob(job({ copies: 1, pages: null, colour: 'COLOUR', paperType: 'LABELS' })),
    ).toBe('1 copy · two-sided · colour · labels');
  });
});

describe('isPdfFile', () => {
  it('accepts a PDF by type or by name and refuses other files', () => {
    expect(isPdfFile({ name: 'a.PDF', type: '' })).toBe(true);
    expect(isPdfFile({ name: 'scan', type: 'application/pdf' })).toBe(true);
    expect(isPdfFile({ name: 'model.stl', type: 'model/stl' })).toBe(false);
  });
});

describe('statusVariant', () => {
  it('makes waiting jobs stand out and failures red', () => {
    expect(statusVariant('HELD')).toBe('default');
    expect(statusVariant('FAILED')).toBe('destructive');
    expect(statusVariant('CANCELLED')).toBe('secondary');
  });
});

describe('statusLabel', () => {
  it('says a held job waits for the card tap until it is released', () => {
    expect(statusLabel(job())).toBe('Waiting for your card tap');
    expect(statusLabel(job({ releasedAt: '2026-12-04T09:00:00Z' }))).toBe('Sending to the printer');
  });

  it('names the printing, done and failed states', () => {
    expect(statusLabel(job({ status: 'PRINTING' }))).toBe('Printing');
    expect(statusLabel(job({ status: 'DONE' }))).toBe('Printed');
    expect(statusLabel(job({ status: 'FAILED' }))).toBe('Failed');
  });
});

describe('isInProgress', () => {
  it('is true for a released held job and a printing job, false otherwise', () => {
    expect(isInProgress(job({ releasedAt: '2026-12-04T09:00:00Z' }))).toBe(true);
    expect(isInProgress(job({ status: 'PRINTING' }))).toBe(true);
    expect(isInProgress(job())).toBe(false);
    expect(isInProgress(job({ status: 'DONE', releasedAt: '2026-12-04T09:00:00Z' }))).toBe(false);
    expect(isInProgress(job({ status: 'FAILED' }))).toBe(false);
  });

  it('treats a missing releasedAt (undefined, not only null) as not released', () => {
    const noField = { status: 'HELD' as const } as unknown as Pick<
      PrintJob,
      'status' | 'releasedAt'
    >;
    expect(isInProgress(noField)).toBe(false);
    expect(statusLabel(noField)).toBe('Waiting for your card tap');
  });
});

describe('checkPageRanges', () => {
  it.each(['', '   '])('treats %j as every page', (text) => {
    expect(checkPageRanges(text)).toEqual({ valid: true, blank: true });
  });

  it.each(['5', '1-3', '1-3, 5', ' 2 - 4 ,  9 ', '5, 1-3, 2-4', '1\u20133', '3-3', '999999'])(
    'accepts %j',
    (text) => {
      expect(checkPageRanges(text)).toEqual({ valid: true, blank: false });
    },
  );

  it.each([
    '0',
    '0-3',
    '3-1',
    'a',
    '1-',
    '-3',
    '1,,2',
    ',1',
    '1,',
    '1-2-3',
    '1.5',
    '1 2',
    '1;3',
    '1234567',
    'all',
    '1,'.repeat(60) + '3',
    Array.from({ length: 31 }, (_, i) => String(i + 1)).join(','),
  ])('refuses %j', (text) => {
    expect(checkPageRanges(text).valid).toBe(false);
  });
});

describe('describeJob paper sizes', () => {
  it('names every size other than Letter', () => {
    expect(describeJob(job({ paperSize: 'A4' }))).toContain(' · A4');
    expect(describeJob(job({ paperSize: 'HALF_LETTER' }))).toContain(' · Half letter');
    expect(describeJob(job({ paperSize: 'PHOTO_4X6' }))).toContain(' · 4 × 6 in');
    expect(describeJob(job({ paperSize: 'ENVELOPE_10' }))).toContain(' · #10 envelope');
    expect(describeJob(job({ paperSize: 'LETTER' }))).not.toContain('Letter');
  });

  it('has a label, a short label and a shape for every size', () => {
    const sizes = ['LETTER', 'LEGAL', 'A4', 'HALF_LETTER', 'PHOTO_4X6', 'ENVELOPE_10'] as const;
    for (const size of sizes) {
      expect(PAPER_SIZE_LABELS[size]).toBeTruthy();
      expect(PAPER_SIZE_SHORT_LABELS[size]).toBeTruthy();
      expect(PAPER_SIZE_INCHES[size][0]).toBeLessThan(PAPER_SIZE_INCHES[size][1]);
    }
  });
});

describe('printFileKind', () => {
  it('knows PDFs and pictures by type or by name', () => {
    expect(printFileKind({ name: 'a.pdf', type: 'application/pdf' })).toBe('pdf');
    expect(printFileKind({ name: 'a.PDF', type: '' })).toBe('pdf');
    expect(printFileKind({ name: 'photo.JPG', type: '' })).toBe('image');
    expect(printFileKind({ name: 'photo.jpeg', type: 'image/jpeg' })).toBe('image');
    expect(printFileKind({ name: 'blob', type: 'image/png' })).toBe('image');
    expect(printFileKind({ name: 'shot.png', type: '' })).toBe('image');
  });

  it('knows Word, PowerPoint and the other office files by name or type', () => {
    for (const name of [
      'essay.docx',
      'old.DOC',
      'slides.pptx',
      'slides.ppt',
      'a.odt',
      'a.odp',
      'sheet.xlsx',
      'sheet.xls',
      'letter.rtf',
      'notes.txt',
    ]) {
      expect(printFileKind({ name, type: '' })).toBe('office');
    }
    expect(printFileKind({ name: 'blob', type: 'application/msword' })).toBe('office');
    expect(printFileKind({ name: 'blob', type: 'text/plain' })).toBe('office');
    expect(isPdfFile({ name: 'essay.docx', type: '' })).toBe(false);
  });

  it('does not know anything else', () => {
    expect(printFileKind({ name: 'model.stl', type: '' })).toBeNull();
    expect(printFileKind({ name: 'noextension', type: '' })).toBeNull();
    expect(printFileKind({ name: 'a.gif', type: 'image/gif' })).toBeNull();
    expect(isPdfFile({ name: 'a.png', type: 'image/png' })).toBe(false);
  });

  it('builds the accept list of the file input from the kinds', () => {
    expect(PRINT_FILE_ACCEPT.split(',')).toEqual(
      expect.arrayContaining([
        'application/pdf',
        '.pdf',
        'image/jpeg',
        'image/png',
        '.jpg',
        '.jpeg',
        '.png',
      ]),
    );
  });

  it('tells the server a content type even when the browser gave none', () => {
    expect(printFileContentType({ name: 'a.png', type: '' })).toBe('image/png');
    expect(printFileContentType({ name: 'a.JPG', type: '' })).toBe('image/jpeg');
    expect(printFileContentType({ name: 'a.jpeg', type: '' })).toBe('image/jpeg');
    expect(printFileContentType({ name: 'a.pdf', type: '' })).toBe('application/pdf');
    expect(printFileContentType({ name: 'a.png', type: 'image/png' })).toBe('image/png');
    expect(printFileContentType({ name: 'a.docx', type: '' })).toBe(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    );
    expect(printFileContentType({ name: 'a.PPT', type: '' })).toBe('application/vnd.ms-powerpoint');
    expect(printFileContentType({ name: 'a.txt', type: '' })).toBe('text/plain');
  });

  it('offers the office types in the picker and lists every type in words', () => {
    const accept = PRINT_FILE_ACCEPT.split(',');
    expect(accept).toEqual(
      expect.arrayContaining(['.docx', '.doc', '.pptx', '.ppt', '.xlsx', '.txt']),
    );
    expect(PRINT_FILE_LABEL_TEXT).toBe('PDF, photo, Word, PowerPoint and more');
    expect(PRINT_FILE_TYPES_TEXT).toContain('Word (.docx, .doc)');
    expect(PRINT_FILE_TYPES_TEXT).toContain('PowerPoint (.pptx, .ppt)');
  });
});

describe('selectedPages', () => {
  it('is everything when the text is blank or makes no sense', () => {
    expect(selectedPages('', 9)).toBeNull();
    expect(selectedPages('   ', 9)).toBeNull();
    expect(selectedPages('3-1', 9)).toBeNull();
    expect(selectedPages('abc', 9)).toBeNull();
  });

  it('lists the pages of the ranges, leaving out pages past the end', () => {
    expect([...selectedPages('1-3, 5', 9)!]).toEqual([1, 2, 3, 5]);
    expect([...selectedPages('2–4,8', 9)!].sort()).toEqual([2, 3, 4, 8]);
    expect([...selectedPages('7-20', 9)!]).toEqual([7, 8, 9]);
    expect(selectedPages('12', 9)!.size).toBe(0);
  });
});

describe('scan formatting', () => {
  it('writes sizes in B, KB and MB', () => {
    expect(formatScanSize(512)).toBe('512 B');
    expect(formatScanSize(340_000)).toBe('332 KB');
    expect(formatScanSize(1_258_291)).toBe('1.2 MB');
  });

  it('names a scan by its file name, or plainly when the printer sent none', () => {
    expect(scanTitle({ originalFilename: ' a.pdf ', contentType: 'application/pdf' })).toBe(
      'a.pdf',
    );
    expect(scanTitle({ originalFilename: null, contentType: 'application/pdf' })).toBe('Scan');
    expect(scanTitle({ originalFilename: '  ', contentType: 'image/jpeg' })).toBe('Scan (photo)');
  });

  it('describes kind, pages and size', () => {
    expect(describeScan({ contentType: 'application/pdf', pages: 1, sizeBytes: 2048 })).toBe(
      'PDF · 1 page · 2 KB',
    );
    expect(describeScan({ contentType: 'application/pdf', pages: 12, sizeBytes: 2048 })).toBe(
      'PDF · 12 pages · 2 KB',
    );
    expect(describeScan({ contentType: 'image/jpeg', pages: null, sizeBytes: 100 })).toBe(
      'Photo · 100 B',
    );
  });
});
