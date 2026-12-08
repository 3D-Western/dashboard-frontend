'use client';

import { Skeleton } from '@/components/ui/skeleton';
import { OrientationLockNotice } from '@/components/Training/OrientationLockNotice';
import { useOrientationLock } from '@/hooks/useOrientationLock';
import { TrainingsProvider } from '@/providers/trainings-provider';
import { PrintUploadForm } from './PrintUploadForm';

interface PrintUploadGateProps {
  /** Called after a job is held, so the list can refresh. */
  onUploaded: () => void;
  /** Passed on to the form: jobs print as soon as they are uploaded (no card tap, the first release). */
  autoRelease?: boolean;
}

/**
 * The upload form, or the Maker Orientation lock in its place, shown up front the way the 3D print form does.
 * Printing a PDF is locked behind orientation the same way (the server refuses with ORIENTATION_REQUIRED too).
 */
export function PrintUploadGate({ onUploaded, autoRelease }: PrintUploadGateProps) {
  return (
    <TrainingsProvider>
      <GateContent onUploaded={onUploaded} autoRelease={autoRelease} />
    </TrainingsProvider>
  );
}

function GateContent({ onUploaded, autoRelease }: PrintUploadGateProps) {
  const { locked, isLoading } = useOrientationLock();
  if (isLoading) {
    return <Skeleton className="h-40 w-full rounded-xl" aria-label="Checking orientation" />;
  }
  if (locked) return <OrientationLockNotice />;
  return <PrintUploadForm onUploaded={onUploaded} autoRelease={autoRelease} />;
}
