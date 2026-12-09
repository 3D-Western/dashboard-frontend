'use client';

import { useId, useRef, useState } from 'react';
import { ChevronDown, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { ApiError } from '@/api/client/errors';
import { printingAPI } from '@/api/client/printing';
import { calculateFileChecksum } from '@/lib/file-utils';
import {
  COLOUR_LABELS,
  LOAD_PAPER_NOTE,
  MAX_COPIES,
  MAX_PAGE_RANGES_LENGTH,
  OFFICE_CONVERSION_NOTE,
  ORIENTATION_LABELS,
  LOAD_STOCK_NOTE,
  ONE_SIDED_ONLY_NOTE,
  ONE_SIDED_ONLY_PAPER,
  PAGES_PER_SHEET_LABELS,
  PAPER_LABELS,
  PAPER_SIZE_LABELS,
  PAPER_SIZE_SHORT_LABELS,
  PRINT_FILE_ACCEPT,
  PRINT_FILE_LABEL_TEXT,
  PRINT_FILE_TYPES_TEXT,
  QUALITY_LABELS,
  SCALING_LABELS,
  SIDES_LABELS,
  TRAY_LABELS,
  checkPageRanges,
  printFileContentType,
  printFileKind,
} from '@/lib/printing-format';
import {
  DEFAULT_PRESET_ID,
  LABELS_NOTE,
  PRINT_PRESETS,
  matchesPreset,
  presetById,
  type PrintOptionValues,
} from '@/lib/printing-presets';
import type { PagesPerSheet, PaperType } from '@/types/printing';
import { PrintPreview } from './PrintPreview';

interface PrintUploadFormProps {
  /** Called after the job is held, so the list can refresh. */
  onUploaded: () => void;
  /** Jobs print as soon as they are uploaded (no card tap, the first release): changes the button and the confirmation. */
  autoRelease?: boolean;
}

function Choice<T extends string>({
  legend,
  value,
  onChange,
  options,
  columns = 'grid-cols-1 sm:grid-cols-3',
  disabled = false,
}: {
  legend: string;
  value: T;
  onChange: (value: T) => void;
  options: Record<T, string>;
  /** Tailwind grid columns; one column on a phone unless the choices are short enough for two */
  columns?: string;
  disabled?: boolean;
}) {
  const id = useId();
  // One name for the group: a fieldset with a legend plus a radiogroup with the same aria-label is read out twice
  return (
    <div className="space-y-2">
      <p id={`${id}-legend`} className="text-sm font-medium">
        {legend}
      </p>
      <RadioGroup
        value={value}
        onValueChange={(v) => onChange(v as T)}
        aria-labelledby={`${id}-legend`}
        className={columns}
        disabled={disabled}
      >
        {(Object.keys(options) as T[]).map((key) => (
          <Label
            key={key}
            htmlFor={`${id}-${key}`}
            className="min-h-11 cursor-pointer gap-3 rounded-lg border px-3 py-2 has-data-checked:border-primary has-data-checked:bg-primary/5"
          >
            <RadioGroupItem id={`${id}-${key}`} value={key} />
            {options[key]}
          </Label>
        ))}
      </RadioGroup>
    </div>
  );
}

/** The options of the first preset (black and white, two-sided): what "More options" is compared with for its summary line. */
const DEFAULTS = presetById(DEFAULT_PRESET_ID).options;

/** Shown in the preset list in place of a preset once an option was changed by hand. */
const CUSTOM_ID = 'custom';

/** Choose a PDF, photo, Word or PowerPoint file (and more) and how to print it: the job is held until the member taps their card at the printer. */
export function PrintUploadForm({ onUploaded, autoRelease = false }: PrintUploadFormProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [copies, setCopies] = useState('1');
  // The options now set: a preset fills them all, and the form highlights whichever preset they match (else "Custom")
  const presetLegendId = useId();
  const [options, setOptions] = useState<PrintOptionValues>({ ...DEFAULTS });
  const {
    colour,
    sides,
    paperType,
    paperSize,
    tray,
    orientation,
    pagesPerSheet,
    scaling,
    quality,
  } = options;
  const setOption = <K extends keyof PrintOptionValues>(key: K, value: PrintOptionValues[K]) =>
    setOptions((current) => ({ ...current, [key]: value }));
  // Cardstock, labels, envelopes and the like cannot be turned over inside the printer: choosing one also sets one-sided
  const oneSidedOnly = ONE_SIDED_ONLY_PAPER.has(paperType);
  const setPaperType = (value: PaperType) =>
    setOptions((current) => ({
      ...current,
      paperType: value,
      sides: ONE_SIDED_ONLY_PAPER.has(value) ? 'ONE_SIDED' : current.sides,
    }));
  // Every preset is compared with every option, so a form that was changed by hand and now equals another preset shows that preset
  const matching = PRINT_PRESETS.find((preset) => matchesPreset(options, preset));
  const custom = matching === undefined;
  // Everything below is under "More options"
  const [moreOpen, setMoreOpen] = useState(false);
  const [allPages, setAllPages] = useState(true);
  const [pageText, setPageText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // A photo is one page: there is nothing to choose pages from
  const isImage = file !== null && printFileKind(file) === 'image';
  // Word, PowerPoint and the like are converted to PDF by the server, which can shift the layout
  const isOffice = file !== null && printFileKind(file) === 'office';

  const copiesNumber = Number(copies);
  const copiesValid =
    Number.isInteger(copiesNumber) && copiesNumber >= 1 && copiesNumber <= MAX_COPIES;

  // Choosing "Choose pages" without typing anything yet is not an error, but it is not "all pages" either: the button waits
  const pageCheck = checkPageRanges(pageText);
  const pagesValid = isImage || allPages || (pageCheck.valid && !pageCheck.blank);
  const pagesShowError = !allPages && pageText.trim() !== '' && !pageCheck.valid;

  // What is set under "More options", so a closed section still tells the member what it holds
  const changes = [
    ...(colour !== DEFAULTS.colour ? ['Colour'] : []),
    ...(!allPages && !isImage ? [`pages ${pageText.trim() || '…'}`] : []),
    ...(paperType !== DEFAULTS.paperType ? [PAPER_LABELS[paperType].toLowerCase()] : []),
    ...(paperSize !== DEFAULTS.paperSize ? [PAPER_SIZE_SHORT_LABELS[paperSize]] : []),
    ...(tray !== DEFAULTS.tray ? [TRAY_LABELS[tray].toLowerCase()] : []),
    ...(orientation !== DEFAULTS.orientation ? [orientation.toLowerCase()] : []),
    ...(pagesPerSheet !== DEFAULTS.pagesPerSheet ? [`${pagesPerSheet} per sheet`] : []),
    ...(scaling !== DEFAULTS.scaling ? [SCALING_LABELS[scaling].toLowerCase()] : []),
    ...(quality !== DEFAULTS.quality ? [`${quality.toLowerCase()} quality`] : []),
  ];

  function onFileChange(chosen: File | null) {
    setError(null);
    if (chosen && !printFileKind(chosen)) {
      setFile(null);
      if (fileInput.current) fileInput.current.value = '';
      setError(
        `This kind of file can't be printed. Accepted: ${PRINT_FILE_TYPES_TEXT}. Save or export your document as a PDF first.`,
      );
      return;
    }
    setFile(chosen);
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!file || !copiesValid || !pagesValid) return;
    setSubmitting(true);
    setError(null);
    // Set once the job exists, so a failed upload can take it back
    let createdJobId: string | null = null;
    try {
      const created = await printingAPI.create({
        copies: copiesNumber,
        sides,
        colour,
        paperType,
        paperSize,
        tray,
        orientation,
        pagesPerSheet: Number(pagesPerSheet) as PagesPerSheet,
        scaling,
        quality,
        pageRanges: allPages || isImage ? null : pageText.trim(),
      });
      createdJobId = created.jobId;
      await printingAPI.uploadFile(created.uploadUrl, file);
      await printingAPI.completeUpload(created.jobId, {
        fileName: file.name,
        fileSize: file.size,
        contentType: printFileContentType(file),
        checksum: await calculateFileChecksum(file),
      });
      toast.success(
        autoRelease
          ? 'Your file is printing. Pick it up at the printer.'
          : 'Your file is ready. Tap your card at the printer to print it, or it prints by itself if you are already tapped in.',
      );
      setFile(null);
      setCopies('1');
      setAllPages(true);
      setPageText('');
      if (fileInput.current) fileInput.current.value = '';
      onUploaded();
    } catch (err) {
      // Cancel the half-made job so no stuck row is left behind. If the server already refused it (and marked it
      // failed) this is turned down, which is fine.
      if (createdJobId) {
        await printingAPI.cancel(createdJobId).catch(() => undefined);
      }
      setError(
        err instanceof ApiError
          ? err.message
          : 'We could not upload your file, so nothing was kept. Check your connection and try again.',
      );
      onUploaded();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <div className="space-y-2">
        <Label htmlFor="print-file">File to print ({PRINT_FILE_LABEL_TEXT})</Label>
        <Input
          id="print-file"
          ref={fileInput}
          type="file"
          accept={PRINT_FILE_ACCEPT}
          onChange={(e) => onFileChange(e.target.files?.[0] ?? null)}
          aria-describedby="print-file-types"
          disabled={submitting}
        />
        <p id="print-file-types" className="text-sm text-muted-foreground">
          Accepted: {PRINT_FILE_TYPES_TEXT}.
        </p>
        {isOffice && (
          <p
            role="note"
            className="rounded-lg border border-amber-500/50 bg-amber-500/10 p-3 text-sm"
          >
            {OFFICE_CONVERSION_NOTE}
          </p>
        )}
      </div>

      {file && (
        <PrintPreview
          key={`${file.name}-${file.size}-${file.lastModified}`}
          file={file}
          colour={colour}
          orientation={orientation}
          paperSize={paperSize}
          pageText={allPages ? '' : pageText}
        />
      )}

      <div className="space-y-2">
        <p id={presetLegendId} className="text-sm font-medium">
          What are you printing?
        </p>
        <RadioGroup
          value={matching?.id ?? CUSTOM_ID}
          onValueChange={(v) => {
            if (v === CUSTOM_ID) return;
            setOptions({ ...presetById(v).options });
          }}
          aria-labelledby={presetLegendId}
          className="grid-cols-1 sm:grid-cols-3"
          disabled={submitting}
        >
          {[
            ...PRINT_PRESETS,
            ...(custom ? [{ id: CUSTOM_ID, label: 'Custom', summary: 'Your own choices' }] : []),
          ].map((preset) => (
            <Label
              key={preset.id}
              htmlFor={`print-preset-${preset.id}`}
              className="min-h-11 cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 has-data-checked:border-primary has-data-checked:bg-primary/5"
            >
              <RadioGroupItem
                id={`print-preset-${preset.id}`}
                value={preset.id}
                className="mt-0.5"
              />
              <span className="min-w-0">
                <span className="block">{preset.label}</span>
                <span className="block text-xs font-normal text-muted-foreground">
                  {preset.summary}
                </span>
              </span>
            </Label>
          ))}
        </RadioGroup>
        {(matching?.note || paperType === 'LABELS') && (
          <p
            role="note"
            className="rounded-lg border border-amber-500/50 bg-amber-500/10 p-3 text-sm"
          >
            {matching?.note ?? LABELS_NOTE}
          </p>
        )}
      </div>

      <Choice
        legend="Sides"
        value={sides}
        onChange={(v) => setOption('sides', v)}
        options={SIDES_LABELS}
        disabled={submitting || oneSidedOnly}
      />
      {oneSidedOnly && (
        <p className="-mt-3 text-sm text-muted-foreground">
          {PAPER_LABELS[paperType]}: {ONE_SIDED_ONLY_NOTE.toLowerCase()}
        </p>
      )}

      <div className="space-y-2">
        <Label htmlFor="print-copies">Copies</Label>
        <Input
          id="print-copies"
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX_COPIES}
          value={copies}
          onChange={(e) => setCopies(e.target.value)}
          aria-invalid={!copiesValid}
          aria-describedby={copiesValid ? undefined : 'print-copies-error'}
          className="max-w-32"
          disabled={submitting}
        />
        {!copiesValid && (
          <p id="print-copies-error" role="alert" className="text-sm text-destructive">
            Choose from 1 to {MAX_COPIES} copies.
          </p>
        )}
      </div>

      <Collapsible open={moreOpen} onOpenChange={setMoreOpen} className="rounded-lg border">
        <CollapsibleTrigger asChild>
          <button
            type="button"
            className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <span className="min-w-0">
              More options
              {changes.length > 0 && (
                <span className="block truncate text-xs font-normal text-muted-foreground">
                  {changes.join(' · ')}
                </span>
              )}
            </span>
            <ChevronDown
              className={`size-4 shrink-0 transition-transform ${moreOpen ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent className="space-y-5 border-t p-3">
          <Choice
            legend="Colour"
            value={colour}
            onChange={(v) => setOption('colour', v)}
            options={COLOUR_LABELS}
            columns="grid-cols-2"
            disabled={submitting}
          />
          {isImage ? (
            <p className="text-sm text-muted-foreground">
              A picture prints as one page, so there are no pages to choose from.
            </p>
          ) : (
            <div className="space-y-2">
              <Choice
                legend="Pages"
                value={allPages ? 'ALL' : 'RANGE'}
                onChange={(v) => setAllPages(v === 'ALL')}
                options={{ ALL: 'All pages', RANGE: 'Choose pages' }}
                columns="grid-cols-1 sm:grid-cols-2"
                disabled={submitting}
              />
              {!allPages && (
                <div className="space-y-2">
                  <Label htmlFor="print-pages">Pages to print</Label>
                  <Input
                    id="print-pages"
                    value={pageText}
                    onChange={(e) => setPageText(e.target.value)}
                    placeholder="1-3, 5"
                    maxLength={MAX_PAGE_RANGES_LENGTH}
                    autoComplete="off"
                    aria-invalid={pagesShowError}
                    aria-describedby={pagesShowError ? 'print-pages-error' : 'print-pages-hint'}
                    disabled={submitting}
                  />
                  {pagesShowError ? (
                    <p id="print-pages-error" className="text-sm text-destructive">
                      Type page numbers or ranges separated by commas, like 1-3, 5.
                    </p>
                  ) : (
                    <p id="print-pages-hint" className="text-sm text-muted-foreground">
                      For example 1-3, 5. The first page is 1.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
          <div className="space-y-2">
            <Choice
              legend="Paper size"
              value={paperSize}
              onChange={(v) => setOption('paperSize', v)}
              options={PAPER_SIZE_LABELS}
              columns="grid-cols-1 sm:grid-cols-2"
              disabled={submitting}
            />
            {paperSize !== 'LETTER' && (
              <p className="text-sm text-muted-foreground">{LOAD_PAPER_NOTE}</p>
            )}
          </div>
          <Choice
            legend="Paper tray"
            value={tray}
            onChange={(v) => setOption('tray', v)}
            options={TRAY_LABELS}
            disabled={submitting}
          />
          <div className="space-y-2">
            <Choice
              legend="Paper type"
              value={paperType}
              onChange={setPaperType}
              options={PAPER_LABELS}
              columns="grid-cols-1 sm:grid-cols-2"
              disabled={submitting}
            />
            {paperType !== 'PLAIN' && (
              <p className="text-sm text-muted-foreground">
                {LOAD_STOCK_NOTE}
                {oneSidedOnly ? ` ${ONE_SIDED_ONLY_NOTE}` : ''}
              </p>
            )}
          </div>
          <Choice
            legend="Orientation"
            value={orientation}
            onChange={(v) => setOption('orientation', v)}
            options={ORIENTATION_LABELS}
            disabled={submitting}
          />
          <Choice
            legend="Pages per sheet"
            value={`${pagesPerSheet}` as `${PagesPerSheet}`}
            onChange={(v) => setOption('pagesPerSheet', Number(v) as PagesPerSheet)}
            options={PAGES_PER_SHEET_LABELS}
            disabled={submitting}
          />
          <Choice
            legend="Scaling"
            value={scaling}
            onChange={(v) => setOption('scaling', v)}
            options={SCALING_LABELS}
            columns="grid-cols-1 sm:grid-cols-2"
            disabled={submitting}
          />
          <Choice
            legend="Quality"
            value={quality}
            onChange={(v) => setOption('quality', v)}
            options={QUALITY_LABELS}
            disabled={submitting}
          />
        </CollapsibleContent>
      </Collapsible>
      {!moreOpen && !pagesValid && (
        <p role="alert" className="text-sm text-destructive">
          Check the page numbers under More options.
        </p>
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <Button
        type="submit"
        className="w-full sm:w-auto"
        disabled={!file || !copiesValid || !pagesValid || submitting}
      >
        {submitting && <Loader2 className="animate-spin" aria-hidden="true" />}
        {submitting ? 'Uploading…' : autoRelease ? 'Upload and print' : 'Upload and hold'}
      </Button>
    </form>
  );
}
