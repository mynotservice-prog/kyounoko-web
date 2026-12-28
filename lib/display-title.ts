/**
 * 題の「【2026年版】」「【2026】」のような、版の印だけの年号を、画面と検索結果に出すときに整える。
 *
 * - EDITION_2027 の記事（値段・時間・中身を公式で確かめ直したもの）は「【2027年版】」にする。
 * - それ以外は印を外す。年が替わると、中身を確かめ直した記事まで古く見えるため。
 *   いつの情報かは記事の更新日と、本文の「◯年◯月◯日確認」で示す。
 * - 確認した月（【2026年9月確認】）、催し・季節・開業・期限の年号は意味があるので残す。
 *
 * frontmatter の title は関連記事や商品枠の判定に使うので書き換えず、出すときだけ整える。
 */

/** 2027年版と出してよい記事。値は公式で確かめ直した日。確かめずに足さない。 */
export const EDITION_2027: Readonly<Record<string, string>> = {
  'hoshino-morning-kosodate': '2026-12-28',
  'misdo-kodzure-koryaku': '2026-12-28',
  'nakau-kids-menu': '2026-12-28',
  'yoshinoya-kids-menu': '2026-12-28',
};

const EDITION_MARK = /【(?:最新)?2026(?:年版?|年最新版?)?】/g;

/** 年そのものが情報になる題（その年の催し・季節もの・開業・制度・期限）。印を残す。 */
const YEAR_MATTERS =
  /日程|開催|会期|期間限定|予約開始|クリスマス|年末|年始|正月|福袋|初詣|節分|恵方巻|ひな祭り|桜|花見|梅(?!の花|雨)|紅葉|イルミ|花火|祭(?!壇)|GW|ゴールデンウィーク|春休み|夏休み|冬休み|夏|冬|プール|水遊び|じゃぶじゃぶ|ハロウィン|狩り|もぎ取り|芋掘り|いも掘り|ふれあい農園|収穫|開業|オープン|改定|給付|制度|手当|休止|終了|\d+月(?:\d+日|[上中下]旬)|20\d\d年(?!版|最新|】)/;

export function displayTitle(title: string, slug?: string): string {
  if (!title.includes('2026')) return title;
  if (slug && EDITION_2027[slug]) {
    const swapped = title.replace(/【2026[^】]*】/, '【2027年版】');
    if (swapped !== title) return swapped;
  }
  const rest = title
    .replace(EDITION_MARK, '')
    // 【誤嚥対策・2026】【2026・0-6歳】｜2026年版・簡単手作り のような、ほかの語に付いた印
    .replace(/【2026(?:年版?)?・/g, '【')
    .replace(/(?:・|\/)2026(?:年版)?】/g, '】')
    .replace(/｜2026年版・/g, '｜');
  if (rest === title || YEAR_MATTERS.test(rest)) return title;
  const out = rest.replace(/\s{2,}/g, ' ').replace(/[｜|\s]+$/, '').trim();
  return out || title;
}

/** 検索向けの説明文にある「2026年版で完全解説します」の年だけを外す。 */
export function displayDescription(text: string): string {
  return text.replace(/2026年(?:最新)?版で(?=完全|詳しく|網羅|解説|まとめ)/g, '');
}
