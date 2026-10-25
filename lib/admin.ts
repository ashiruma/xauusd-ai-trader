export const ADMIN_EMAILS: readonly string[] = [
  'ashirumaabala@gmail.com',
  'rafnesttonny@gmail.com',
];

export function isStaffAdmin(email?: string | null): boolean {
  if (!email) return false;
  const clean = email.trim().toLowerCase();
  const envAdmins = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  return ADMIN_EMAILS.includes(clean) || envAdmins.includes(clean);
}
