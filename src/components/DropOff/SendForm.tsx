'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { dropoffApi } from '@/api/client/dropoff';
import { FileUploadDropzone } from '@/components/FileUploadDropzone';
import { SelectField } from '@/components/TrainingAdmin/fields';
import { ErrorNote } from '@/components/TrainingAdmin/feedback';
import { Button } from '@/components/ui/button';
import { dropoffFileProblem, laptopExtensions } from '@/lib/dropoff';
import { dropoffErrorMessage } from '@/lib/dropoff-errors';
import type { DropoffId, DropoffLaptopChoice } from '@/types/dropoff';

type Phase = 'idle' | 'sending' | 'finishing';

/** Choose a file and a laptop, then send. The server checks everything again; this only saves a wasted upload. */
export function SendForm({
  laptops,
  onSendingChange,
  onSent,
}: {
  /** Never empty: the page says "not available yet" instead. */
  laptops: DropoffLaptopChoice[];
  /** The id of the drop-off whose file is going up, or null. */
  onSendingChange: (id: DropoffId | null) => void;
  /** Called after every attempt, so the list can show the new row. */
  onSent: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  // A new key empties the file picker after a send.
  const [pickerKey, setPickerKey] = useState(0);
  const [laptopChoice, setLaptopChoice] = useState('');
  const [laptopError, setLaptopError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState(0);
  const [failure, setFailure] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  const laptop =
    laptops.length === 1
      ? laptops[0]
      : (laptops.find((candidate) => String(candidate.id) === laptopChoice) ?? null);
  const fileProblem = useMemo(
    () => (file ? dropoffFileProblem(file, laptop) : null),
    [file, laptop],
  );
  const busy = phase !== 'idle';

  // Leaving the page cancels a file that is still going up.
  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    if (!busy) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [busy]);

  const send = async () => {
    setFailure(null);
    if (!file) {
      setFileError('Choose a file to send.');
      return;
    }
    if (fileProblem) return;
    if (!laptop) {
      setLaptopError('Choose a laptop.');
      return;
    }
    const controller = new AbortController();
    abort.current = controller;
    let createdId: DropoffId | null = null;
    setProgress(0);
    setPhase('sending');
    try {
      const { dropoff, uploadUrl } = await dropoffApi.create({
        fileName: file.name,
        sizeBytes: file.size,
        laptopId: laptop.id,
      });
      createdId = dropoff.id;
      onSendingChange(dropoff.id);
      await dropoffApi.uploadFile(uploadUrl, file, setProgress, controller.signal);
      setPhase('finishing');
      await dropoffApi.completeUpload(dropoff.id);
      toast.success(
        laptop.online
          ? `Sent. ${file.name} will be on the desktop in a few seconds.`
          : `Sent. ${file.name} will appear when you sign in on ${laptop.name}.`,
      );
      setFile(null);
      setPickerKey((key) => key + 1);
    } catch (error) {
      // Do not leave a half-sent file in the list as "uploading".
      if (createdId !== null) void dropoffApi.cancel(createdId).catch(() => undefined);
      setFailure(
        dropoffErrorMessage(error, "We couldn't send that file. Please try again.", {
          fileName: file.name,
          laptop,
        }),
      );
    } finally {
      abort.current = null;
      setPhase('idle');
      onSendingChange(null);
      onSent();
    }
  };

  const percent = Math.round(progress * 100);
  const shownFileError = fileProblem ?? fileError;

  return (
    <form
      className="space-y-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <div className="space-y-1.5">
        <p className="text-sm font-medium">File</p>
        <FileUploadDropzone
          key={pickerKey}
          onFileAccepted={(picked) => {
            setFile(picked);
            setFileError(null);
            setFailure(null);
          }}
        />
        {shownFileError && (
          <p role="alert" className="text-sm text-destructive fine:text-xs">
            {shownFileError}
          </p>
        )}
        {laptop && (
          <p className="text-sm text-muted-foreground fine:text-xs">
            {laptop.name} takes: {laptopExtensions(laptop).join(', ')}.
          </p>
        )}
      </div>

      {laptops.length > 1 && (
        <SelectField
          label="Laptop"
          value={laptopChoice}
          onValueChange={(value) => {
            setLaptopChoice(value);
            setLaptopError(null);
          }}
          placeholder="Choose a laptop"
          options={laptops.map((candidate) => ({
            value: String(candidate.id),
            label: candidate.online ? candidate.name : `${candidate.name} (nobody signed in)`,
          }))}
          error={laptopError}
        />
      )}

      {laptop && (
        <p role="note" className="rounded-lg border bg-muted/50 p-3 text-sm">
          {laptop.online
            ? `${laptop.name} is in use. Your file will appear on its desktop in a few seconds.`
            : `Nobody is signed in on ${laptop.name}. Your file will appear when you sign in there (kept for 24 hours).`}
        </p>
      )}

      {busy && (
        <div className="space-y-1.5" aria-live="polite">
          <div
            role="progressbar"
            aria-label="Upload progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="h-2 w-full overflow-hidden rounded-full bg-muted"
          >
            <div
              className="h-full bg-primary transition-[width]"
              style={{ width: `${percent}%` }}
            />
          </div>
          <p className="text-sm text-muted-foreground">
            {phase === 'sending' ? `Sending... ${percent}%` : 'Finishing up...'}
          </p>
        </div>
      )}

      <ErrorNote message={failure} />

      <Button type="submit" className="w-full sm:w-auto" disabled={busy || fileProblem !== null}>
        {busy ? 'Sending...' : 'Send'}
      </Button>
    </form>
  );
}
