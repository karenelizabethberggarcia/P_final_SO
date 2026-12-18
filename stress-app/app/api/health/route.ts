import { NextResponse } from 'next/server';
import { pool } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const r = await pool.query('SELECT NOW() AS hora');
    return NextResponse.json({ status: 'ok', db: 'conectada', hora: r.rows[0].hora });
  } catch (e) {
    return NextResponse.json({ status: 'error', db: (e as Error).message }, { status: 500 });
  }
}
