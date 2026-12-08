import { Skeleton } from '@/components/ui/skeleton';

export default function PrintingLoading() {
  return (
    <div
      className="mx-auto w-full max-w-3xl space-y-4 p-4 sm:p-6"
      role="status"
      aria-label="Loading printing"
    >
      <Skeleton className="h-5 w-2/3" />
      <Skeleton className="h-64 w-full rounded-xl" />
    </div>
  );
}
