'use client';

import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/AccessAdmin/StatusBadge';
import { formatAgo, formatWhen } from '@/lib/access-admin-format';
import { dropoffStatus, dropoffStatusNote, formatSize, isDropoffActive } from '@/lib/dropoff';
import type { Dropoff, DropoffId } from '@/types/dropoff';

/** The member's recent drop-offs, one card each: the same on a phone and on a desktop. */
export function DropoffList({
  items,
  now,
  sendingId,
  cancellingId,
  onCancel,
}: {
  items: Dropoff[];
  now: number;
  /** The drop-off whose file is going up right now; it is cancelled by the page, not here. */
  sendingId: DropoffId | null;
  cancellingId: DropoffId | null;
  onCancel: (dropoff: Dropoff) => void;
}) {
  if (items.length === 0) {
    return (
      <p className="rounded-lg border bg-card p-6 text-center text-sm text-muted-foreground">
        You have not sent anything yet. Files you send show up here.
      </p>
    );
  }
  return (
    <ul className="space-y-3">
      {items.map((item) => {
        const note = dropoffStatusNote(item);
        return (
          <li key={item.id} className="rounded-lg border bg-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
              <p className="min-w-0 font-medium break-all">{item.fileName}</p>
              <StatusBadge status={dropoffStatus(item.status)} />
            </div>
            <div className="mt-2 space-y-1 text-sm text-muted-foreground">
              <p>
                To {item.laptopName} · {formatSize(item.sizeBytes)}
              </p>
              <p>
                <time dateTime={item.createdAt} title={formatWhen(item.createdAt)}>
                  {formatAgo(item.createdAt, now)}
                </time>
              </p>
              {note && <p>{note}</p>}
            </div>
            {isDropoffActive(item.status) && item.id !== sendingId && (
              <Button
                type="button"
                variant="outline"
                className="mt-3 w-full sm:w-auto"
                disabled={cancellingId === item.id}
                aria-label={`Cancel ${item.fileName}`}
                onClick={() => onCancel(item)}
              >
                {cancellingId === item.id ? 'Cancelling...' : 'Cancel'}
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
