/**
 * おでかけ施設（Spot）の「料金の目安」の表示を1か所で決める。
 *
 * 2026-12-08 まで、budget（free/low/mid/high）から表示を決める規則が面ごとに違っていた
 * （駅ページ low＝〜500円・mid＝〜2,000円、施設ページ low＝〜1,000円・mid＝1,000〜3,000円 など）。
 * 駅ページでは大人の料金が 2,700円の水族館が「〜2,000円」と出るなど、実際の料金より安く見えていた。
 *
 * 決め方（上から順に使う）:
 *   1. budgetLabel … 運営者がスポット単位で書いた表示（そのまま出す）
 *   2. 飲食店（category = restaurant）… 入場料ではないので実額は出さず、budget の帯
 *   3. budget が free … 「無料」。ただし大人の料金が金額だけで書かれていれば実額（データの食い違いを無料と出さない）
 *   4. pricing.adult … 大人1人の入場料として読める値なら実額（adultFeeLabel）
 *   5. budget の帯 … SPOT_BUDGET_BAND（管理画面の選択肢と同じ定義）
 *
 * 呼ぶ側は、管理画面（KV）の上書きを mergeSpot で反映した Spot を渡すこと。
 * 記事とプランの予算（quickInfo.budget・plan.budget）と /today の外食の予算は別の物差しなので、ここでは扱わない。
 * 検査: node --import ./scripts/_ts-resolve.mjs scripts/check-spot-price-label.mjs（Node 24）
 */
import type { Spot } from './spots';

type SpotBudget = NonNullable<Spot['budget']>;

/** budget の帯。管理画面（/admin/spots の「料金目安」）の選択肢と同じ定義。 */
export const SPOT_BUDGET_BAND: Record<SpotBudget, string> = {
  free: '無料',
  low: '〜1,000円',
  mid: '1,000〜3,000円',
  high: '3,000円〜',
};

const AMT = String.raw`(\d{1,3}(?:,\d{3})+|\d+)`;
/** 金額か範囲だけの値（「2,700」「3,600〜4,900円」）。 */
const SIMPLE_AMOUNT = new RegExp(String.raw`^${AMT}円?(?:\s*[〜~-]\s*${AMT}円?)?$`);
/** 先頭が範囲の値（「2,600〜3,200円（変動料金）」「3,600〜1,800円（変動制）」）。 */
const LEADING_RANGE = new RegExp(String.raw`^${AMT}円?\s*[〜~-]\s*${AMT}円`);
/** 先頭が「X円〜」の値（「8,900〜円」「4,900円〜（来場日で変動）」）。 */
const LEADING_FROM = new RegExp(String.raw`^${AMT}円?\s*[〜~]`);
/** 文中の金額（100以上か桁区切りあり）。「3歳」「100g」「2026年」などの数は拾わない。 */
const AMOUNT_SRC = String.raw`(\d{1,3}(?:,\d{3})+|\d{3,})(?![\d,])(?!\s*[歳年月日gｇ分人回時%％])`;
const AMOUNT_IN_TEXT = new RegExp(AMOUNT_SRC);
const AMOUNT_ALL = new RegExp(AMOUNT_SRC, 'g');
/**
 * 最初の金額より前にこれがあれば、大人1人の入場料として読まない（帯に戻す）。
 * 例「保護者は無料（3人目から1人500円）」「1株300円」「1グループ 2,000円」「貸切（1時間）2,200円〜」
 * 「大人1名＋お子様1名 1,600円」（NFKC で＋は + になる）「2027年は未発表（2026年は…円）」「ランチ1,200円〜」。
 */
const NOT_ADULT_FEE_PREFIX = /無料|株|kg|グループ|組|貸切|\+|未発表|ランチ/i;

const toNum = (s: string): number => Number(s.replace(/,/g, ''));
const yen = (v: number): string => v.toLocaleString('ja-JP');

function rangeLabel(a: string, b: string): string {
  const [lo, hi] = [toNum(a), toNum(b)].sort((x, y) => x - y);
  return `大人 ${yen(lo)}〜${yen(hi)}円`;
}

/** NFKC で全角の数字・記号をそろえる（〜 WAVE DASH はそのまま・全角チルダは ~ になる）。 */
function normalizeFee(adult: string | undefined): string {
  return (adult ?? '').trim().normalize('NFKC');
}

/**
 * pricing.adult から「大人 …」の表示を作る。大人1人の入場料として読めなければ null（呼ぶ側で帯に戻す）。
 * - 金額が1つ: 「大人 1,200円」（「（入園）」などの補足は落とす）
 * - 金額が複数: 「大人 800円など」（前売り・市民料金などで下がる値を下限と言い切らない）
 * - 先頭が範囲: 小さい方を先に「大人 1,800〜3,600円」
 * - 先頭が「X円〜」: 「大人 4,900円〜」
 */
export function adultFeeLabel(adult: string | undefined): string | null {
  const t = normalizeFee(adult);
  if (!t) return null;
  if (/^無料/.test(t)) return '無料';
  const simple = t.match(SIMPLE_AMOUNT);
  if (simple) return simple[2] ? rangeLabel(simple[1], simple[2]) : `大人 ${yen(toNum(simple[1]))}円`;
  const first = t.match(AMOUNT_IN_TEXT);
  if (!first || first.index === undefined) return null;
  if (NOT_ADULT_FEE_PREFIX.test(t.slice(0, first.index))) return null;
  const range = t.match(LEADING_RANGE);
  if (range) return rangeLabel(range[1], range[2]);
  if (LEADING_FROM.test(t)) return `大人 ${yen(toNum(first[1]))}円〜`;
  const count = t.match(AMOUNT_ALL)?.length ?? 0;
  return count > 1 ? `大人 ${yen(toNum(first[1]))}円など` : `大人 ${yen(toNum(first[1]))}円`;
}

/** 施設の「料金の目安」の表示。出すものが無ければ null。 */
export function spotPriceLabel(
  spot: Pick<Spot, 'budget' | 'budgetLabel' | 'pricing' | 'category'>,
): string | null {
  if (spot.budgetLabel) return spot.budgetLabel;
  const band = spot.budget ? SPOT_BUDGET_BAND[spot.budget] : null;
  // 飲食店は入場料ではないので実額を出さない（従来どおりの帯）
  if (spot.category === 'restaurant') return band;
  // free でも、大人の料金が金額だけで書かれていれば実額を出す（例: 清澄庭園 150円）。
  // 「980円（ケーブルカー往復）」のような補足つきは、運営者の free（入場は無料）を優先する。
  if (spot.budget === 'free' && !SIMPLE_AMOUNT.test(normalizeFee(spot.pricing?.adult))) {
    return SPOT_BUDGET_BAND.free;
  }
  return adultFeeLabel(spot.pricing?.adult) ?? band;
}
