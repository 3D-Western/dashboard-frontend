import type { Metadata } from 'next';
import { DropOff } from '@/components/DropOff/DropOff';
import { PageContainer } from '@/components/PageContainer';

export const metadata: Metadata = {
  title: 'File drop-off',
  description: 'Send a file from your phone to a makerspace laptop',
};

export default function DropOffPage() {
  return (
    <PageContainer narrow className="space-y-6 p-4 sm:p-6">
      <p className="text-muted-foreground">
        Send a design from your phone or computer to a makerspace laptop. No USB stick needed.
      </p>
      <DropOff />
    </PageContainer>
  );
}
