'use client';

import { useCallback, useRef, useState } from 'react';
import { dropoffAdminApi } from '@/api/client/dropoff';
import { StatusBadge } from '@/components/AccessAdmin/StatusBadge';
import { ResponsiveTable, RowCard } from '@/components/ResponsiveTable';
import { LoadState } from '@/components/TrainingAdmin/feedback';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAdminResource } from '@/hooks/useAdminResource';
import { formatWhen } from '@/lib/access-admin-format';
import { dropoffStatus, dropoffStatusNote, formatSize } from '@/lib/dropoff';

const PAGE_SIZE = 20;

/** The recent drop-offs of every member, newest first. */
export function AdminDropoffs() {
  const [page, setPage] = useState(1);
  // Later pages keep the first page's snapshot, so new drop-offs do not shift the rows.
  const snapshot = useRef<string | undefined>(undefined);
  const load = useCallback(async () => {
    const result = await dropoffAdminApi.listDropoffs({
      page,
      pageSize: PAGE_SIZE,
      snapshotCreatedBefore: page > 1 ? snapshot.current : undefined,
    });
    if (page === 1) snapshot.current = result.pagination.snapshotCreatedBefore;
    return result;
  }, [page]);
  const dropoffs = useAdminResource(load);
  const items = dropoffs.data?.data ?? [];
  const pagination = dropoffs.data?.pagination;

  return (
    <section aria-labelledby="recent-dropoffs-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="recent-dropoffs-heading" className="text-xl font-semibold">
          Recent drop-offs
        </h2>
        <Button type="button" variant="outline" onClick={() => void dropoffs.reload()}>
          Refresh
        </Button>
      </div>

      <LoadState
        isLoading={dropoffs.isLoading}
        error={dropoffs.error}
        hasData={!!dropoffs.data}
        onRetry={() => void dropoffs.reload()}
        what="the drop-offs"
      >
        <ResponsiveTable
          items={items}
          getKey={(item) => item.id}
          emptyMessage="Nobody has sent a file yet."
          renderCard={(item) => (
            <RowCard
              title={
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  <span className="min-w-0 break-all">{item.fileName}</span>
                  <StatusBadge status={dropoffStatus(item.status)} />
                </p>
              }
            >
              <p>
                {item.ownerName} ({item.ownerStudentNumber})
              </p>
              <p>
                To {item.laptopName} · {formatSize(item.sizeBytes)}
              </p>
              <p>{formatWhen(item.createdAt)}</p>
              {dropoffStatusNote(item) && <p>{dropoffStatusNote(item)}</p>}
            </RowCard>
          )}
        >
          {items.length === 0 ? (
            <p className="rounded-lg border bg-card p-6 text-center text-sm text-muted-foreground">
              Nobody has sent a file yet.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>File</TableHead>
                  <TableHead>Member</TableHead>
                  <TableHead>Laptop</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Sent</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="max-w-64 font-medium break-all whitespace-normal">
                      {item.fileName}
                      <span className="block text-xs font-normal text-muted-foreground">
                        {formatSize(item.sizeBytes)}
                      </span>
                    </TableCell>
                    <TableCell>
                      {item.ownerName}
                      <span className="block text-xs text-muted-foreground">
                        {item.ownerStudentNumber}
                      </span>
                    </TableCell>
                    <TableCell>{item.laptopName}</TableCell>
                    <TableCell>
                      <StatusBadge status={dropoffStatus(item.status)} />
                      {dropoffStatusNote(item) && (
                        <span className="mt-1 block max-w-56 text-xs whitespace-normal text-muted-foreground">
                          {dropoffStatusNote(item)}
                        </span>
                      )}
                    </TableCell>
                    <TableCell>{formatWhen(item.createdAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </ResponsiveTable>

        {pagination && (pagination.hasPrevious || pagination.hasNext) && (
          <div className="mt-4 flex items-center justify-between gap-3">
            <Button
              type="button"
              variant="outline"
              disabled={!pagination.hasPrevious}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              Newer
            </Button>
            <span className="text-sm text-muted-foreground">
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              disabled={!pagination.hasNext}
              onClick={() => setPage((current) => current + 1)}
            >
              Older
            </Button>
          </div>
        )}
      </LoadState>
    </section>
  );
}
