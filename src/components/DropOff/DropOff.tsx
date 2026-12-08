'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { dropoffApi } from '@/api/client/dropoff';
import { LoadState } from '@/components/TrainingAdmin/feedback';
import UnauthorizedPage from '@/components/UnauthorizedPage';
import { PERMISSIONS } from '@/constants/permissions';
import { useAdminResource } from '@/hooks/useAdminResource';
import { useNow } from '@/hooks/useNow';
import { DROPOFF_REFRESH_MS, isDropoffActive } from '@/lib/dropoff';
import { dropoffErrorMessage } from '@/lib/dropoff-errors';
import { useUser } from '@/providers/user-provider';
import type { Dropoff, DropoffId } from '@/types/dropoff';
import { hasPermission } from '@/types/user';
import { DropoffList } from './DropoffList';
import { SendForm } from './SendForm';

const PAGE_SIZE = 10;

/** /dashboard/drop-off: send a file to a makerspace laptop and watch it arrive. */
export function DropOff() {
  const user = useUser();
  if (!hasPermission(user, PERMISSIONS.DROPOFF_USE)) {
    return <UnauthorizedPage title="file drop-off" />;
  }
  return <DropOffContent />;
}

function DropOffContent() {
  const loadLaptops = useCallback(() => dropoffApi.listLaptops(), []);
  const laptops = useAdminResource(loadLaptops);
  const loadMine = useCallback(() => dropoffApi.listMine({ page: 1, pageSize: PAGE_SIZE }), []);
  const mine = useAdminResource(loadMine);
  const now = useNow();
  const [sendingId, setSendingId] = useState<DropoffId | null>(null);
  const [cancellingId, setCancellingId] = useState<DropoffId | null>(null);

  // Keep checking while something is on its way.
  const items = mine.data?.data;
  const reloadMine = mine.reload;
  const somethingPending = items?.some((item) => isDropoffActive(item.status)) ?? false;
  useEffect(() => {
    if (!somethingPending) return;
    const timer = setInterval(() => void reloadMine(), DROPOFF_REFRESH_MS);
    return () => clearInterval(timer);
  }, [somethingPending, reloadMine]);

  const cancel = async (dropoff: Dropoff) => {
    setCancellingId(dropoff.id);
    try {
      await dropoffApi.cancel(dropoff.id);
      await reloadMine();
    } catch (error) {
      toast.error(dropoffErrorMessage(error, "We couldn't cancel that. Please try again."));
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="space-y-8">
      <section aria-labelledby="send-heading" className="space-y-4">
        <h2 id="send-heading" className="text-xl font-semibold">
          Send a file
        </h2>
        <LoadState
          isLoading={laptops.isLoading}
          error={laptops.error}
          hasData={!!laptops.data}
          onRetry={() => void laptops.reload()}
          what="the laptops"
        >
          {laptops.data?.length === 0 ? (
            <p className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">
              File drop-off is not available yet. No laptop has been set up to receive files.
            </p>
          ) : (
            <div className="space-y-4 rounded-xl border bg-card p-4">
              <p className="text-sm text-muted-foreground">
                The file appears on the laptop&apos;s desktop and is removed when you sign out of
                the laptop.
              </p>
              <SendForm
                laptops={laptops.data ?? []}
                onSendingChange={setSendingId}
                onSent={() => void reloadMine()}
              />
            </div>
          )}
        </LoadState>
      </section>

      <section aria-labelledby="recent-heading" className="space-y-4">
        <h2 id="recent-heading" className="text-xl font-semibold">
          Your recent drop-offs
        </h2>
        <LoadState
          isLoading={mine.isLoading}
          error={mine.error}
          hasData={!!mine.data}
          onRetry={() => void reloadMine()}
          what="your drop-offs"
        >
          <DropoffList
            items={items ?? []}
            now={now}
            sendingId={sendingId}
            cancellingId={cancellingId}
            onCancel={(dropoff) => void cancel(dropoff)}
          />
          {mine.data?.pagination.hasNext && (
            <p className="mt-3 text-sm text-muted-foreground">
              Showing your latest {PAGE_SIZE} drop-offs.
            </p>
          )}
        </LoadState>
      </section>
    </div>
  );
}
