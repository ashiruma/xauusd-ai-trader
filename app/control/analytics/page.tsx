import { notFound, redirect } from 'next/navigation';
import { verifyAdminSession } from '@/lib/admin';

export const dynamic = 'force-dynamic';

export default async function ControlAnalyticsRedirect() {
  if (!(await verifyAdminSession())) {
    notFound();
  }
  redirect('/control?tab=analytics');
}
