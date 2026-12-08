import { Printer } from 'lucide-react';

/** Shown while the member has an open session at the printer: what they send now prints right away. */
export function PrintSessionBanner() {
  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-lg border border-primary/30 bg-primary/10 p-4 text-sm"
    >
      <Printer className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <p>You&apos;re tapped in at the printer. New jobs print right away.</p>
    </div>
  );
}
