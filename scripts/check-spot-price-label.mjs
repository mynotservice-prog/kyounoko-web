/**
 * lib/spot-price-label.ts の単体の検査（施設の「料金の目安」の表示）。
 *
 * 使い方（Node 24）:
 *   node --import ./scripts/_ts-resolve.mjs scripts/check-spot-price-label.mjs
 * 失敗が1件でもあれば終了コード1。
 */
import { adultFeeLabel, spotPriceLabel } from '../lib/spot-price-label.ts';

/** [pricing.adult, 期待する adultFeeLabel] */
const ADULT_CASES = [
  ['2,700円', '大人 2,700円'],
  ['1200', '大人 1,200円'],
  ['３，６００〜４，９００円', '大人 3,600〜4,900円'],
  ['3,600〜1,800円（変動制）', '大人 1,800〜3,600円'],
  ['2,600〜3,200円（変動料金）', '大人 2,600〜3,200円'],
  ['4,900円〜（来場日で変動）', '大人 4,900円〜'],
  ['8,900〜円', '大人 8,900円〜'],
  ['1,200円（入園）', '大人 1,200円'],
  ['900円（高校生以上）', '大人 900円'],
  ['800（市民400）', '大人 800円など'],
  ['1,600円（前売り1,500円）', '大人 1,600円など'],
  ['3,200円（ロープウェイ込）', '大人 3,200円'],
  ['800円（常設展・一般）。中学生以下は無料', '大人 800円'],
  ['無料', '無料'],
  ['保護者は無料（3人目から1人500円）', null],
  ['入園無料・アトラクション別2,800〜4,500円', null],
  ['もぎ取り1kg950円（入園無料）', null],
  ['大人1名＋お子様1名 1,600円（大人1名のみは1,100円）', null],
  ['日帰りの貸切 16,500円〜', null],
  ['1グループ 2,000円（人数制限なし）', null],
  ['1株300円', null],
  ['2027年シーズンは未発表（2026年は2,000〜1,400円）', null],
  ['ランチ1,200円〜', null],
  // 数と単位の間に空白があっても「年」「g」の数を金額として拾わない（拾うのは後ろの金額）
  ['2026 年は1,000円', '大人 1,000円'],
  ['100 g 300円', '大人 300円'],
  ['要問い合わせ', null],
  ['', null],
];

/** [spot, 期待する spotPriceLabel] */
const SPOT_CASES = [
  [{ category: 'aquarium', budget: 'mid', pricing: { adult: '2,700円' } }, '大人 2,700円'],
  [{ category: 'park', budget: 'free', pricing: { adult: '150円' } }, '大人 150円'],
  [{ category: 'park', budget: 'free', pricing: { adult: '980円（ケーブルカー往復）' } }, '無料'],
  [{ category: 'park', budget: 'free', pricing: { adult: '無料' } }, '無料'],
  [{ category: 'park', budget: 'free' }, '無料'],
  [{ category: 'indoor', budget: 'low', pricing: { adult: '保護者は無料（3人目から1人500円）' } }, '〜1,000円'],
  [{ category: 'restaurant', budget: 'low', pricing: { adult: 'ランチ1,200円〜' } }, '〜1,000円'],
  [{ category: 'restaurant', pricing: { adult: '440円' } }, null],
  [{ category: 'indoor', budget: 'high', budgetLabel: '3時間5,500円〜', pricing: { adult: '13,642円' } }, '3時間5,500円〜'],
  [{ category: 'zoo', budget: 'low' }, '〜1,000円'],
  [{ category: 'zoo', budget: 'mid', pricing: { adult: '要問い合わせ' } }, '1,000〜3,000円'],
  [{ category: 'zoo' }, null],
];

let fail = 0;
for (const [input, want] of ADULT_CASES) {
  const got = adultFeeLabel(input);
  if (got !== want) {
    fail++;
    console.log(`✗ adultFeeLabel(${JSON.stringify(input)}) = ${JSON.stringify(got)}（期待 ${JSON.stringify(want)}）`);
  }
}
for (const [spot, want] of SPOT_CASES) {
  const got = spotPriceLabel(spot);
  if (got !== want) {
    fail++;
    console.log(`✗ spotPriceLabel(${JSON.stringify(spot)}) = ${JSON.stringify(got)}（期待 ${JSON.stringify(want)}）`);
  }
}
const total = ADULT_CASES.length + SPOT_CASES.length;
if (fail) {
  console.log(`料金の目安の検査: ${fail}/${total} 件が失敗`);
  process.exit(1);
}
console.log(`✓ 料金の目安の検査: ${total} 件すべて通過`);
