import type { Metadata } from 'next';
import { DropOffAdmin } from '@/components/DropOff/DropOffAdmin';
import { PageContainer } from '@/components/PageContainer';

export const metadata: Metadata = {
  title: 'Drop-off Laptops',
  description: 'Add laptops that receive dropped-off files and see what members sent',
};

// Force dynamic rendering: the page reads the signed-in user's permissions.
export const dynamic = 'force-dynamic';

export default function AdminDropOffPage() {
  return (
    <PageContainer className="space-y-6 p-4 sm:p-6">
      <DropOffAdmin />
    </PageContainer>
  );
}
