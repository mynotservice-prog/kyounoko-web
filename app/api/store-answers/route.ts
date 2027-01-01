import { NextRequest, NextResponse } from 'next/server';
import { hashIp } from '@/lib/reviews';
import { checkStoreAnswerRate, saveStoreAnswer, validateStoreAnswer } from '@/lib/store-answers';
import { isKvConfigured } from '@/lib/kv-store';

/**
 * 実験59「読者の1タップ回答」の受け口。
 * 検証（入口の記事か・問いと答えが決まった値か）→ IP ごとの回数制限 → KV に保存。
 * 文章を受け取らないので承認の手順は無い。店舗名は保存するだけで画面に出さない。
 * KV が未設定の環境では 202 を返して受け取るだけ（タップは GA4 のイベントで数える）。
 */
export const runtime = 'nodejs';

function clientIp(req: NextRequest): string {
  const xff = req.headers.get('x-forwarded-for');
  if (xff) return xff.split(',')[0].trim();
  return req.headers.get('x-real-ip') || '0.0.0.0';
}

export async function POST(req: NextRequest) {
  let payload: Record<string, unknown>;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'invalid json' }, { status: 400 });
  }

  const v = validateStoreAnswer(payload);
  if (!v.ok) return NextResponse.json({ ok: false, error: v.error }, { status: 400 });

  if (!isKvConfigured()) return NextResponse.json({ ok: true, saved: false, count: null }, { status: 202 });

  const ipHash = hashIp(clientIp(req));
  if (!(await checkStoreAnswerRate(ipHash))) {
    return NextResponse.json({ ok: false, error: 'rate limited' }, { status: 429 });
  }

  const r = await saveStoreAnswer(v.value, v.chainKey, ipHash);
  return NextResponse.json({ ok: true, saved: r.saved, count: r.count });
}
