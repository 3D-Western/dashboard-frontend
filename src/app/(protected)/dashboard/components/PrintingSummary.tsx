'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { printingAPI } from '@/api/client/printing';
import { PERMISSIONS } from '@/constants/permissions';
import { Routes } from '@/lib/routes';
import { useUser } from '@/providers/user-provider';
import { hasPermission } from '@/types/user';
import { DashboardSection } from './DashboardSection';

/** Dashboard card: how many print jobs wait for the member's card tap, and a way to the Printing page. */
export function PrintingSummary({ className }: { className?: string }) {
  const user = useUser();
  const allowed = hasPermission(user, PERMISSIONS.PRINTING_USE);
  // null = still loading, undefined = could not load
  const [waiting, setWaiting] = useState<number | null | undefined>(null);

  useEffect(() => {
    if (!allowed) return;
    let cancelled = false;
    printingAPI
      .list({ status: 'HELD', pageSize: 1 })
      .then((page) => {
        if (!cancelled) setWaiting(page.pagination.totalItems);
      })
      .catch(() => {
        if (!cancelled) setWaiting(undefined);
      });
    return () => {
      cancelled = true;
    };
  }, [allowed]);

  if (!allowed) return null;

  return (
    <DashboardSection id="printing" title="Paper printing" className={className}>
      <p className="text-sm text-muted-foreground">
        {waiting === null
          ? 'Checking your print jobs…'
          : waiting === undefined
            ? "We couldn't check your print jobs."
            : waiting === 0
              ? 'Nothing is waiting to print.'
              : `${waiting} ${waiting === 1 ? 'job is' : 'jobs are'} waiting. ${
                  waiting === 1 ? 'It prints' : 'They print'
                } when you tap your card at the printer.`}
      </p>
      <Button asChild variant="outline" className="h-auto w-full justify-start px-4 py-3 text-sm">
        <Link href={Routes.printing}>
          <FileText aria-hidden="true" />
          Print a file
        </Link>
      </Button>
    </DashboardSection>
  );
}
