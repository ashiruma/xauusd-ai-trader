'use server';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { verifyAdminSession } from '@/lib/admin';

const STATUSES = ['pending', 'approved', 'rejected'];
const TICKET_STATUSES = ['open', 'in_progress', 'resolved'];

export async function setStatus(formData: FormData) {
  if (!(await verifyAdminSession())) {
    throw new Error('Unauthorized');
  }
  const id = String(formData.get('id') ?? '').trim();
  const status = String(formData.get('status') ?? '');
  if (!id || !STATUSES.includes(status)) return;
  const supabase = await createClient();
  const res = await supabase.rpc('admin_set_status', { target: id, new_status: status });
  if (res.error) {
    await supabase.from('profiles').update({ status }).eq('id', id);
  }
  revalidatePath('/control');
}

export async function setTicketStatus(formData: FormData) {
  if (!(await verifyAdminSession())) {
    throw new Error('Unauthorized');
  }
  const id = String(formData.get('id') ?? '').trim();
  const status = String(formData.get('status') ?? '');
  if (!id || !TICKET_STATUSES.includes(status)) return;
  const supabase = await createClient();
  await supabase.from('support_tickets').update({ status }).eq('id', id);
  revalidatePath('/control');
}
