import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { resolveCanonicalOrigin, sanitizeInternalRedirectPath } from '@/lib/admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const canonicalOrigin = resolveCanonicalOrigin(requestUrl);
  const code = requestUrl.searchParams.get('code');
  const safeNext = sanitizeInternalRedirectPath(requestUrl.searchParams.get('next'), canonicalOrigin);

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${canonicalOrigin}${safeNext}`);
    }
  }
  return NextResponse.redirect(`${canonicalOrigin}/login`);
}
