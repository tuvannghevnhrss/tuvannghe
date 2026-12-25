import { Suspense } from 'react';
import { requirePaid } from '@/lib/auth/guards';
import { CAREER_BUNDLE_PRODUCTS } from "@/lib/entitlements";
import ThankScreen from './ThankScreen';

export const dynamic = 'force-dynamic';

export default async function KnowdellThanksPage() {
  await requirePaid([...CAREER_BUNDLE_PRODUCTS], '/knowdell/thanks');
  return (
    <Suspense fallback={<div className="h-screen flex items-center justify-center">Đang tải…</div>}>
      <ThankScreen />
    </Suspense>
  );
}
