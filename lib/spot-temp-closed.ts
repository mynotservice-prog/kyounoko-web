/**
 * 改修・工事などで「一定期間だけ」休館するスポット。
 *
 * SPOT_CLOSED（lib/spot-closed.ts）が「恒久的に無くなった施設」なのに対し、
 * こちらは期間が明けたら自動的に元へ戻る一時休館を扱う。
 *
 * なぜ要るか:
 *   おすすめ枠（1日モデルコース・周辺スポット）は人気順で機械的に選ぶため、
 *   休館中の施設を「午後はここへ」と案内してしまう。過去に閉店店舗を勝ちページで
 *   「有料部門No.1」として掲載した事故があり、同じ構造の再発を防ぐ。
 *
 * ルール:
 *   - 公式サイトで休館期間が確認できたものだけを入れる（推測で書かない）
 *   - キーは lib/spots.ts の name と完全一致
 *   - 期間中はおすすめ枠から除外し、スポットページに休館バナーを出す
 *   - 期間が明けたらデータを触らなくても自動で通常表示に戻る
 */

export type TempClosure = {
  /** 休館開始日（YYYY-MM-DD、この日を含む） */
  from: string;
  /** 休館終了日（YYYY-MM-DD、この日を含む） */
  to: string;
  /** 見出し（省略時は「現在このスポットは休館中です。」）。開業前の施設などで使う */
  title?: string;
  /** 表示する説明文 */
  note: string;
  /** 出典（公式サイト） */
  source: string;
};

export const SPOT_TEMP_CLOSED: Record<string, TempClosure> = {
  群馬県立自然史博物館: {
    from: '2026-12-14',
    to: '2027-01-08',
    note: '2026年12月14日〜2027年1月1日と、1月4日〜1月8日は休館します（1月2日・3日は開館）。ご来館前に公式の開館カレンダーでご確認ください。',
    source: 'https://www.gmnh.pref.gunma.jp/calendar/',
  },
  ヤンマーミュージアム: {
    from: '2026-12-07',
    to: '2027-01-02',
    note: 'リニューアル改装のため休館します（2026年12月7日〜2027年1月2日）。再開日は公式サイトの開館カレンダーでご確認ください。',
    source: 'https://www.yanmar.com/jp/museum/',
  },
  所沢航空発祥記念館: {
    from: '2025-09-01',
    to: '2027-04-30',
    note: '大規模改修工事のため休館中です（2025年9月1日から。2027年5月1日にリニューアルオープン予定と公式発表）。最新の情報は公式サイトでご確認ください。',
    source: 'https://tam-web.jsf.or.jp/',
  },
  '堀田湯 上目黒': {
    from: '2026-12-15',
    to: '2027-02-13',
    title: '開業前です。',
    note: '2027年2月14日（日）に開業する予定です。',
    source: 'https://hottayu.com/kamimeguro/',
  },
  'みやじマリン 宮島水族館': {
    from: '2026-12-01',
    to: '2027-03-31',
    note: '施設修繕のため休館中です（2026年12月1日〜2027年3月31日）。4月1日の再開時は入館料が変わる可能性が高く、新しい料金はまだ決まっていません。掲載している料金は休館前のものです。',
    source: 'https://www.miyajima-aqua.jp/',
  },
  丸亀市猪熊弦一郎現代美術館: {
    from: '2026-06-29',
    to: '2027-03-31',
    note: '施設改修のため休館しています（2026年6月29日〜2027年3月31日の予定）。カフェMIMOCAも同じ期間お休みです。期間は変わることがあります。このページは、開館しているときの案内です。',
    source: 'https://www.mimoca.jp/news/20214/',
  },
  日本科学未来館: {
    from: '2026-10-01',
    to: '2027-04-22',
    note: '施設整備のため全館休館します（2026年10月1日〜2027年4月22日）。再開日は公式サイトでご確認ください。',
    source: 'https://www.miraikan.jst.go.jp/',
  },
  直方谷尾美術館: {
    from: '2026-12-07',
    to: '2027-01-23',
    note: '展示入替と年末年始のため休館しています（2026年12月7日〜2027年1月23日。公式のカレンダーの表示）。再開後も、耐震上の問題で本館は休館中で、開いているのは新館だけです。',
    source: 'https://yumenity.com/nogata-tanio-art-museum/',
  },
};

function todayString(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** 指定日（既定=今日）に休館中なら、その休館情報を返す。 */
export function getTempClosure(spotName: string, on?: string): TempClosure | null {
  const c = SPOT_TEMP_CLOSED[spotName];
  if (!c) return null;
  const d = on ?? todayString();
  return c.from <= d && d <= c.to ? c : null;
}

/** おすすめ枠に出してよいか（休館中なら false）。 */
export function isSpotAvailableNow(spotName: string, on?: string): boolean {
  return getTempClosure(spotName, on) === null;
}
