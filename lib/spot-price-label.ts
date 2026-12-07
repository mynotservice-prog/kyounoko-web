/**
 * おでかけ施設（Spot）の「料金の目安」の表示を1か所で決める。
 *
 * 2026-12-08 まで、budget（free/low/mid/high）から表示を決める規則が面ごとに違っていた
 * （駅ページ low＝〜500円・mid＝〜2,000円、施設ページ low＝〜1,000円・mid＝1,000〜3,000円、
 * 一覧のカード low＝〜1,500円目安 など）。駅ページでは大人の料金が 2,700円の水族館が
 * 「〜2,000円」と出るなど、実際の料金より安く見えていた。
 *
 * 決め方（上から順に使う）:
 *   1. budgetLabel … 運営者がスポット単位で書いた表示（そのまま出す）
 *   2. budget が free … 「無料」（有料の体験・乗り物があっても入場は無料、という運営者の判断を優先）
 *   3. pricing.adult … 大人の料金の実額（例「大人 2,700円」「大人 3,600〜4,900円」「大人 900円〜」）
 *   4. budget の帯 … SPOT_BUDGET_BAND（管理画面の選択肢と同じ定義）
 *
 * 呼ぶ側は、管理画面（KV）の上書きを mergeSpot で反映した Spot を渡すこと。
 * 飲食店の予算（/today の外食）・記事とプランの予算（quickInfo.budget・plan.budget）は
 * 別の物差しなので、ここでは扱わない。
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

/** 「2,700」「3,600〜4,900円」のように、金額（と範囲）だけで書かれた値。 */
const SIMPLE_AMOUNT = /^(\d{1,3}(?:,\d{3})+|\d+)円?(?:\s*[〜~～-]\s*(\d{1,3}(?:,\d{3})+|\d+)円?)?$/;
/** 文中の金額（100円以上・桁区切りあり/なし）。「3歳」「100g」「2026年」などの数は拾わない。 */
const AMOUNT_IN_TEXT = /(\d{1,3}(?:,\d{3})+|\d{3,})(?![\d,])\s*(?![歳年月日gｇ分人回時%％])/;

function withComma(n: string): string {
  return Number(n.replace(/,/g, '')).toLocaleString('ja-JP');
}

/**
 * pricing.adult から「大人 …」の表示を作る。金額が読めなければ null。
 * 補足つきの値（「3,200円（ロープウェイ込）」「800（市民400）」）は、最初の金額を下限として「大人 3,200円〜」にする。
 */
export function adultFeeLabel(adult: string | undefined): string | null {
  const t = (adult ?? '').trim().normalize('NFKC');
  if (!t) return null;
  const simple = t.match(SIMPLE_AMOUNT);
  if (simple) {
    return simple[2]
      ? `大人 ${withComma(simple[1])}〜${withComma(simple[2])}円`
      : `大人 ${withComma(simple[1])}円`;
  }
  const first = t.match(AMOUNT_IN_TEXT);
  if (first) return `大人 ${withComma(first[1])}円〜`;
  if (/^無料/.test(t)) return '無料';
  return null;
}

/** 施設の「料金の目安」の表示。出すものが無ければ null。 */
export function spotPriceLabel(
  spot: Pick<Spot, 'budget' | 'budgetLabel' | 'pricing'>,
): string | null {
  if (spot.budgetLabel) return spot.budgetLabel;
  if (spot.budget === 'free') return SPOT_BUDGET_BAND.free;
  const adult = adultFeeLabel(spot.pricing?.adult);
  if (adult) return adult;
  return spot.budget ? SPOT_BUDGET_BAND[spot.budget] : null;
}
