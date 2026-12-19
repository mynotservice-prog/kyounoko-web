/**
 * 実験59「読者の1タップ回答」の保存と検証（サーバ側）。
 *
 * 読者がチェーン別記事の上で「最近行った店舗」の設備を はい／いいえ／分からない で答える。
 * 会員登録・文章・写真は無い。保存するのは、選んだ答え・任意の都道府県と店舗名・時刻・IP のハッシュだけ。
 * 店舗名は集計の材料として保存するだけで、画面には出さない（公開の前に人が読む）。
 *
 * KV: Hash `sa:v1:<chainKey>` に field `<sid>:<問い>`（答え）と `<sid>:store`（店舗）を書く。
 * 同じ sid・同じ問いは上書きなので、押し直しや再送で件数は増えない。
 */
import { isKvConfigured, kvGet, kvSet, kvHGetAllStrict, kvHSet } from '@/lib/kv-store';
import {
  getStoreAnswerEntry,
  PREFECTURES,
  STORE_ANSWER_CHOICES,
  STORE_ANSWER_QUESTIONS,
  STORE_NAME_MAX,
  type StoreAnswerChoice,
  type StoreAnswerQuestion,
} from '@/lib/store-answer-pilot';

export type StoreAnswerInput =
  | { kind: 'answer'; slug: string; sid: string; q: StoreAnswerQuestion; a: StoreAnswerChoice }
  | { kind: 'store'; slug: string; sid: string; pref: string; store: string };

type StoredAnswer = { a: StoreAnswerChoice; t: number; ip: string };
type StoredStore = { pref: string; store: string; t: number; ip: string };

const SID_RE = /^[a-z0-9]{12,32}$/;

export function validateStoreAnswer(
  raw: Record<string, unknown>,
): { ok: true; value: StoreAnswerInput; chainKey: string } | { ok: false; error: string } {
  const slug = typeof raw.slug === 'string' ? raw.slug : '';
  const entry = getStoreAnswerEntry(slug);
  if (!entry) return { ok: false, error: 'invalid slug' };

  const sid = typeof raw.sid === 'string' ? raw.sid : '';
  if (!SID_RE.test(sid)) return { ok: false, error: 'invalid sid' };

  if (raw.kind === 'answer') {
    const q = raw.q as StoreAnswerQuestion;
    const a = raw.a as StoreAnswerChoice;
    if (!STORE_ANSWER_QUESTIONS.includes(q)) return { ok: false, error: 'invalid question' };
    if (!STORE_ANSWER_CHOICES.includes(a)) return { ok: false, error: 'invalid answer' };
    return { ok: true, value: { kind: 'answer', slug, sid, q, a }, chainKey: entry.chainKey };
  }

  if (raw.kind === 'store') {
    const pref = typeof raw.pref === 'string' ? raw.pref : '';
    if (pref && !(PREFECTURES as readonly string[]).includes(pref)) return { ok: false, error: 'invalid pref' };
    // 改行・制御文字を落として1行にする。URL は受け付けない（宣伝の書き込みを避ける）。
    const store = (typeof raw.store === 'string' ? raw.store : '')
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .trim()
      .slice(0, STORE_NAME_MAX);
    if (/https?:|www\./i.test(store)) return { ok: false, error: 'invalid store' };
    if (!pref && !store) return { ok: false, error: 'empty store' };
    return { ok: true, value: { kind: 'store', slug, sid, pref, store }, chainKey: entry.chainKey };
  }

  return { ok: false, error: 'invalid kind' };
}

/** 同じ IP からの書き込みは1日40回まで（1人が最後まで答えて5回）。 */
const RATE_PER_DAY = 40;

export async function checkStoreAnswerRate(ipHash: string): Promise<boolean> {
  const key = `sa:rate:${ipHash}`;
  const now = Date.now();
  const stamps = (await kvGet<number[]>(key)) ?? [];
  const recent = stamps.filter((t) => t > now - 24 * 60 * 60 * 1000);
  if (recent.length >= RATE_PER_DAY) return false;
  recent.push(now);
  await kvSet(key, recent);
  return true;
}

/**
 * 回答を保存し、その問いに答えた人数（自分を含む）を返す。
 * KV が未設定の環境（手元・試験環境）では保存せず saved:false を返す。
 */
export async function saveStoreAnswer(
  input: StoreAnswerInput,
  chainKey: string,
  ipHash: string,
): Promise<{ saved: boolean; count: number | null }> {
  if (!isKvConfigured()) return { saved: false, count: null };
  const key = `sa:v1:${chainKey}`;
  const t = Date.now();

  if (input.kind === 'store') {
    const value: StoredStore = { pref: input.pref, store: input.store, t, ip: ipHash };
    const saved = await kvHSet(key, { [`${input.sid}:store`]: value });
    return { saved, count: null };
  }

  const value: StoredAnswer = { a: input.a, t, ip: ipHash };
  const saved = await kvHSet(key, { [`${input.sid}:${input.q}`]: value });
  if (!saved) return { saved: false, count: null };

  const all = await kvHGetAllStrict<unknown>(key);
  if (!all.ok || !all.value) return { saved: true, count: null };
  const suffix = `:${input.q}`;
  const count = Object.keys(all.value).filter((f) => f.endsWith(suffix)).length;
  return { saved: true, count };
}
