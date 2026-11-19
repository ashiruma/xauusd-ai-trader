import { notFound, redirect } from 'next/navigation';
import { verifyAdminSession } from '@/lib/admin';

export const dynamic = 'force-dynamic';

export default async function AdminAnalyticsRedirect() {
  if (!(await verifyAdminSession())) {
    notFound();
  }
  redirect('/admin-secure-x9f8k2/analytics');
}
