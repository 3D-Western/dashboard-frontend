import type { Metadata } from 'next';
import { PrintingView } from '@/components/Printing/PrintingView';
import UnauthorizedPage from '@/components/UnauthorizedPage';
import { PERMISSIONS } from '@/constants/permissions';
import { validateSession } from '@/lib/auth';
import { hasPermission } from '@/types/user';

export const metadata: Metadata = {
  title: 'Paper printing',
  description: 'Print PDFs and photos on the 3D Western paper printer',
};

export default async function PrintingPage() {
  const user = await validateSession();
  // Without printing:use every call would be refused, so show no form at all
  if (!user || !hasPermission(user, PERMISSIONS.PRINTING_USE)) {
    return <UnauthorizedPage title="Paper printing" />;
  }

  // Print now is the temporary step-2 trigger for admins; the server checks printing:admin again on every call
  return <PrintingView canPrintNow={hasPermission(user, PERMISSIONS.PRINTING_ADMIN)} />;
}
