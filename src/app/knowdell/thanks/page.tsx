import { Suspense } from 'react';
import { requirePaid } from '@/lib/auth/guards';
import ThankScreen from './ThankScreen';

export const dynamic = 'force-dynamic';

export default async function KnowdellThanksPage() {
  await requirePaid(['knowdell'], '/knowdell/thanks');
  return (
    <Suspense fallback={<div className="h-screen flex items-center justify-center">Đang tải…</div>}>
      <ThankScreen />
    </Suspense>
  );
}
