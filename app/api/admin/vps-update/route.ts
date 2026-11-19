import { NextRequest, NextResponse } from 'next/server';
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import { verifyAdminOrInternalAuth } from '@/lib/admin';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const authorized = await verifyAdminOrInternalAuth(req);
  if (!authorized) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const zipPath = path.join(process.cwd(), 'deploy', 'vps_update.zip');
  if (!fs.existsSync(zipPath)) {
    return NextResponse.json({ error: 'Update archive unavailable' }, { status: 404 });
  }

  const buffer = fs.readFileSync(zipPath);
  const sha256 = createHash('sha256').update(buffer).digest('hex');

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': 'attachment; filename="vps_update.zip"',
      'Cache-Control': 'no-store, private',
      'X-Velarion-Archive-Sha256': sha256,
    },
  });
}
