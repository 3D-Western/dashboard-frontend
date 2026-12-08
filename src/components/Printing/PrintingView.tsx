'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { printingAPI } from '@/api/client/printing';
import { isInProgress } from '@/lib/printing-format';
import { DashboardSection } from '@/app/(protected)/dashboard/components/DashboardSection';
import type { PrintJob, PrintScan, PrintSession } from '@/types/printing';
import { PrintJobList } from './PrintJobList';
import { adminScanActions, memberScanActions, PrintScanList } from './PrintScanList';
import { PrintSessionBanner } from './PrintSessionBanner';
import { PrintUploadGate } from './PrintUploadGate';

/** How often the list refreshes while a job is being sent to the printer or printing. */
export const REFRESH_MS = 4000;

/** How often scans and the "tapped in" banner refresh while the page is open and visible (they also refresh when you come back to the tab). */
export const SCAN_REFRESH_MS = 10000;

interface PrintingViewProps {
  /**
   * The person holds `printing:admin`: show "Print now" on held jobs (the temporary step-2 trigger) and the list of scans that
   * nobody was tapped in for. The server checks the permission again on every call.
   */
  canPrintNow?: boolean;
}

/** The Printing page: upload a file, see and cancel your jobs, and download the scans you made at the printer. */
export function PrintingView({ canPrintNow = false }: PrintingViewProps) {
  const [jobs, setJobs] = useState<PrintJob[] | null>(null);
  // The last load failed. Only shown while no list was ever loaded: a failed background refresh keeps the list on screen.
  const [failed, setFailed] = useState(false);

  // Bumped to load the list again (after an upload or a cancel, or "Try again")
  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((n) => n + 1);

  useEffect(() => {
    let cancelled = false;
    printingAPI
      .list({ pageSize: 50 })
      .then((page) => {
        if (cancelled) return;
        setJobs(page.data);
        setFailed(false);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  // Scans, the tapped-in banner and (for admins) scans without an owner. Loaded together, each on its own: one failing does not hide the others.
  const [scans, setScans] = useState<PrintScan[] | null>(null);
  const [scansFailed, setScansFailed] = useState(false);
  const [session, setSession] = useState<PrintSession | null>(null);
  const [ownerless, setOwnerless] = useState<PrintScan[] | null>(null);
  const [ownerlessFailed, setOwnerlessFailed] = useState(false);
  const [scanReloadKey, setScanReloadKey] = useState(0);
  const reloadScans = () => setScanReloadKey((n) => n + 1);

  useEffect(() => {
    let cancelled = false;
    printingAPI
      .listScans()
      .then((list) => {
        if (cancelled) return;
        setScans(list);
        setScansFailed(false);
      })
      .catch(() => {
        if (!cancelled) setScansFailed(true);
      });
    // No error shown when this fails (the banner only says "new jobs print right away"), but the banner must not stay: a session we can no
    // longer read is not one we know is open
    printingAPI
      .session()
      .then((next) => {
        if (!cancelled) setSession(next);
      })
      .catch(() => {
        if (!cancelled) setSession(null);
      });
    if (canPrintNow) {
      printingAPI
        .listOwnerlessScans()
        .then((list) => {
          if (cancelled) return;
          setOwnerless(list);
          setOwnerlessFailed(false);
        })
        .catch(() => {
          if (!cancelled) setOwnerlessFailed(true);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [scanReloadKey, canPrintNow]);

  // Refresh them every 10 s while the page is visible, and at once when the person comes back to the tab or window
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) setScanReloadKey((n) => n + 1);
    }, SCAN_REFRESH_MS);
    const onBack = () => {
      if (!document.hidden) setScanReloadKey((n) => n + 1);
    };
    document.addEventListener('visibilitychange', onBack);
    window.addEventListener('focus', onBack);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onBack);
      window.removeEventListener('focus', onBack);
    };
  }, []);

  // A tap releases the member's waiting jobs: look at the job list again as soon as the session opens, not only at the next refresh
  const tappedIn = session?.printerConfigured === true && session.tappedIn;
  // First release: no card reader at the printer yet, so the backend releases every job as soon as it is uploaded
  const autoRelease = session?.autoRelease === true;
  const wasTappedIn = useRef(false);
  useEffect(() => {
    if (tappedIn && !wasTappedIn.current) setReloadKey((n) => n + 1);
    wasTappedIn.current = tappedIn;
  }, [tappedIn]);

  // Keep the list fresh while a job moves by itself (released or printing), so DONE and FAILED show up without a reload
  const refreshing = jobs?.some(isInProgress) ?? false;
  useEffect(() => {
    if (!refreshing) return;
    const timer = setInterval(() => {
      if (!document.hidden) setReloadKey((n) => n + 1);
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [refreshing]);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 p-4 sm:p-6">
      <p className="max-w-[80ch] text-muted-foreground">
        {autoRelease
          ? 'Upload a PDF, photo, Word or PowerPoint file and choose how to print it. It prints as soon as it is uploaded, so pick it up at the printer.'
          : 'Upload a PDF, photo, Word or PowerPoint file and choose how to print it. Then tap your card at the printer: it turns on and every job of yours waiting here prints. If you are already tapped in, a new job prints by itself. Jobs that wait are deleted after 7 days.'}
      </p>
      {tappedIn && <PrintSessionBanner />}
      {canPrintNow && !autoRelease && (
        <p className="max-w-[80ch] text-sm text-muted-foreground">
          As an admin you can also press Print now on a held job to print it straight away.
        </p>
      )}

      <DashboardSection id="print-upload" title="Print a file">
        <PrintUploadGate onUploaded={reload} autoRelease={autoRelease} />
      </DashboardSection>

      <DashboardSection id="print-jobs" title="Your print jobs">
        {failed && jobs === null ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">We couldn&apos;t load your print jobs.</p>
            <Button variant="outline" size="sm" onClick={reload}>
              Try again
            </Button>
          </div>
        ) : jobs === null ? (
          <div className="space-y-3" role="status" aria-label="Loading print jobs">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : (
          <PrintJobList jobs={jobs} onChanged={reload} canPrintNow={canPrintNow} />
        )}
      </DashboardSection>

      <DashboardSection id="print-scans" title="Your scans">
        <p className="mb-3 text-sm text-muted-foreground">Scans are deleted after 7 days.</p>
        {scansFailed && scans === null ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">We couldn&apos;t load your scans.</p>
            <Button variant="outline" size="sm" onClick={reloadScans}>
              Try again
            </Button>
          </div>
        ) : scans === null ? (
          <div className="space-y-3" role="status" aria-label="Loading scans">
            <Skeleton className="h-16 w-full" />
          </div>
        ) : (
          <PrintScanList
            scans={scans}
            actions={memberScanActions}
            onChanged={reloadScans}
            empty="No scans yet. Tap your card at the printer, scan at its screen, your scan appears here."
          />
        )}
      </DashboardSection>

      {canPrintNow && (
        <DashboardSection id="print-scans-unclaimed" title="Scans with no owner">
          <p className="mb-3 text-sm text-muted-foreground">
            Scans made when nobody was tapped in at the printer. Only staff see these. They are
            deleted after 7 days.
          </p>
          {ownerlessFailed && ownerless === null ? (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                We couldn&apos;t load the scans with no owner.
              </p>
              <Button variant="outline" size="sm" onClick={reloadScans}>
                Try again
              </Button>
            </div>
          ) : ownerless === null ? (
            <Skeleton
              className="h-12 w-full"
              role="status"
              aria-label="Loading scans with no owner"
            />
          ) : (
            <PrintScanList
              scans={ownerless}
              actions={adminScanActions}
              onChanged={reloadScans}
              empty="No scans without an owner."
            />
          )}
        </DashboardSection>
      )}
    </div>
  );
}
