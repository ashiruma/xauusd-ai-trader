import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default function ControlAnalyticsRedirect() {
  redirect('/control?tab=analytics');
}
