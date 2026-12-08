'use client';

import { useState } from 'react';
import { Download, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/api/client/errors';
import { printingAPI } from '@/api/client/printing';
import { useLocalTime } from '@/hooks/useLocalTime';
import { describeScan, scanTitle } from '@/lib/printing-format';
import type { PrintScan, PrintScanUrl } from '@/types/printing';

function When({ iso, format }: { iso: string; format: string }) {
  return <>{useLocalTime(iso, format)}</>;
}

/** How the list reaches the server: a member's own scans or, for an admin, the scans nobody owns. */
export interface ScanActions {
  url: (scanId: string) => Promise<PrintScanUrl>;
  remove: (scanId: string) => Promise<unknown>;
}

export const memberScanActions: ScanActions = {
  url: (id) => printingAPI.scanUrl(id),
  remove: (id) => printingAPI.deleteScan(id),
};

export const adminScanActions: ScanActions = {
  url: (id) => printingAPI.ownerlessScanUrl(id),
  remove: (id) => printingAPI.deleteOwnerlessScan(id),
};

interface PrintScanListProps {
  scans: PrintScan[];
  actions: ScanActions;
  /** Called after a scan was deleted, so the list can refresh. */
  onChanged: () => void;
  /** Words shown when there are no scans. */
  empty: string;
}

/** Scans with Download and Delete (asks first). Phone width first: the buttons sit under the details. */
export function PrintScanList({ scans, actions, onChanged, empty }: PrintScanListProps) {
  // The scan an action is running for, so its buttons are off until the server answers
  const [busy, setBusy] = useState<string | null>(null);
  // The scan the member is being asked to confirm deleting
  const [toDelete, setToDelete] = useState<PrintScan | null>(null);

  // The tab is opened right away, inside the tap, because phone browsers block one opened after waiting for the server.
  async function download(scan: PrintScan) {
    const tab = window.open('', '_blank');
    setBusy(scan.id);
    try {
      const { url } = await actions.url(scan.id);
      if (tab) {
        tab.opener = null;
        tab.location.href = url;
      } else {
        window.location.assign(url);
      }
    } catch (err) {
      tab?.close();
      toast.error(
        err instanceof ApiError
          ? err.message
          : 'We could not open the scan. Try again in a moment.',
      );
    } finally {
      setBusy(null);
    }
  }

  async function remove(scan: PrintScan) {
    setToDelete(null);
    setBusy(scan.id);
    try {
      await actions.remove(scan.id);
      toast.success('Scan deleted.');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'We could not delete that scan.');
    } finally {
      setBusy(null);
      onChanged();
    }
  }

  if (scans.length === 0) {
    return <p className="text-sm text-muted-foreground">{empty}</p>;
  }

  return (
    <>
      <ul className="divide-y rounded-lg border">
        {scans.map((scan) => {
          const name = scanTitle(scan);
          return (
            <li key={scan.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:justify-between">
              <div className="min-w-0 space-y-1">
                <p className="font-medium break-words">{name}</p>
                <p className="text-sm text-muted-foreground">{describeScan(scan)}</p>
                <p className="text-sm text-muted-foreground">
                  Scanned <When iso={scan.scannedAt} format="MMM d, h:mm a" />
                </p>
                <p className="text-sm text-muted-foreground">
                  Deleted on <When iso={scan.expiresAt} format="MMM d" />
                </p>
              </div>
              <div className="flex flex-wrap gap-2 sm:flex-col sm:items-end">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void download(scan)}
                  disabled={busy === scan.id}
                  aria-label={`Download ${name}`}
                >
                  <Download aria-hidden="true" />
                  Download
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setToDelete(scan)}
                  disabled={busy === scan.id}
                  aria-label={`Delete ${name}`}
                >
                  <Trash2 aria-hidden="true" />
                  Delete
                </Button>
              </div>
            </li>
          );
        })}
      </ul>

      <AlertDialog open={toDelete !== null} onOpenChange={(open) => !open && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this scan?</AlertDialogTitle>
            <AlertDialogDescription>
              <span className="font-semibold break-words text-foreground">
                {toDelete ? scanTitle(toDelete) : ''}
              </span>{' '}
              will be deleted now. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => toDelete && void remove(toDelete)}
              className="text-destructive-foreground bg-destructive hover:bg-destructive/90"
            >
              Delete scan
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
