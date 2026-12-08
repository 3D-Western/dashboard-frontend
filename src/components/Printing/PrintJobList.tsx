'use client';

import { useState } from 'react';
import { FileText, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/api/client/errors';
import { printingAPI } from '@/api/client/printing';
import { useLocalTime } from '@/hooks/useLocalTime';
import { describeJob, statusLabel, statusVariant } from '@/lib/printing-format';
import type { PrintJob } from '@/types/printing';

function Created({ iso }: { iso: string }) {
  return <>{useLocalTime(iso, 'MMM d, h:mm a')}</>;
}

interface PrintJobListProps {
  jobs: PrintJob[];
  /** Called after a job was cancelled or sent to print, so the list can refresh. */
  onChanged: () => void;
  /** Show "Print now" on held jobs. Only true for people with `printing:admin` (the server checks it again). */
  canPrintNow?: boolean;
}

/** My print jobs, newest first. A held job can be cancelled (and, for admins, printed now). */
export function PrintJobList({ jobs, onChanged, canPrintNow = false }: PrintJobListProps) {
  // The job an action is running for, so its buttons are off until the server answers
  const [busy, setBusy] = useState<string | null>(null);

  async function run(job: PrintJob, action: () => Promise<unknown>, done: string, failed: string) {
    setBusy(job.id);
    try {
      await action();
      toast.success(done);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : failed);
    } finally {
      setBusy(null);
      onChanged();
    }
  }

  const cancel = (job: PrintJob) =>
    run(
      job,
      () => printingAPI.cancel(job.id),
      'Print job cancelled.',
      'We could not cancel that job.',
    );

  // Open the PDF stored for a held job (for a Word or PowerPoint file, the converted one) in a new tab. The tab is opened right
  // away, inside the tap, because phone browsers block one opened after waiting for the server.
  async function viewPdf(job: PrintJob) {
    const tab = window.open('', '_blank');
    setBusy(job.id);
    try {
      const { url } = await printingAPI.fileUrl(job.id);
      if (tab) {
        tab.opener = null;
        tab.location.href = url;
      } else {
        window.location.assign(url);
      }
    } catch (err) {
      tab?.close();
      toast.error(
        err instanceof ApiError ? err.message : 'We could not open the PDF. Try again in a moment.',
      );
    } finally {
      setBusy(null);
    }
  }

  const printNow = (job: PrintJob) =>
    run(
      job,
      () => printingAPI.printNow(job.id),
      'Sent to the printer.',
      'We could not send that job to the printer.',
    );

  if (jobs.length === 0) {
    return <p className="text-sm text-muted-foreground">You have no print jobs yet.</p>;
  }

  return (
    <ul className="divide-y rounded-lg border">
      {jobs.map((job) => {
        const name = job.originalFilename ?? 'print job';
        const held = job.status === 'HELD' && !job.releasedAt;
        return (
          <li key={job.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:justify-between">
            <div className="min-w-0 space-y-1">
              <p className="font-medium break-words">
                {job.originalFilename ?? 'File not uploaded'}
              </p>
              <p className="text-sm text-muted-foreground">{describeJob(job)}</p>
              <p className="text-sm text-muted-foreground">
                <Created iso={job.createdAt} />
              </p>
              {job.status === 'PRINTING' && (
                <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  The printer is working on it.
                </p>
              )}
              {job.status === 'FAILED' && (
                <p className="text-sm text-destructive">
                  Could not print{job.failureReason ? `: ${job.failureReason}` : '.'}
                </p>
              )}
              {job.status !== 'FAILED' && job.failureReason && (
                <p className="text-sm text-destructive">{job.failureReason}</p>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 sm:flex-col sm:items-end">
              <Badge variant={statusVariant(job.status)}>{statusLabel(job)}</Badge>
              <div className="flex flex-wrap gap-2">
                {job.status === 'HELD' && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void viewPdf(job)}
                    disabled={busy === job.id}
                    aria-label={`View PDF: ${name}`}
                  >
                    <FileText aria-hidden="true" />
                    View PDF
                  </Button>
                )}
                {canPrintNow && held && (
                  <Button
                    size="sm"
                    onClick={() => void printNow(job)}
                    disabled={busy === job.id}
                    aria-label={`Print now: ${name}`}
                  >
                    Print now
                  </Button>
                )}
                {(job.status === 'HELD' || job.status === 'UPLOADING') && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void cancel(job)}
                    disabled={busy === job.id}
                    aria-label={`Cancel ${name}`}
                  >
                    Cancel
                  </Button>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
