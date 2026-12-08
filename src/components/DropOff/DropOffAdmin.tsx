'use client';

import UnauthorizedPage from '@/components/UnauthorizedPage';
import { PERMISSIONS } from '@/constants/permissions';
import { useUser } from '@/providers/user-provider';
import { hasPermission } from '@/types/user';
import { AdminDropoffs } from './AdminDropoffs';
import { DropoffLaptops } from './DropoffLaptops';

/** /admin/drop-off: the laptops that receive files, and what members sent. Needs `dropoff:admin`. */
export function DropOffAdmin() {
  const user = useUser();
  if (!hasPermission(user, PERMISSIONS.DROPOFF_ADMIN)) {
    return <UnauthorizedPage title="the drop-off laptops" />;
  }
  return (
    <div className="space-y-10">
      <DropoffLaptops />
      <AdminDropoffs />
    </div>
  );
}
