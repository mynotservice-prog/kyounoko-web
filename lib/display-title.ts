/**
 * 題の「【2026年版】」「【2026】」のような、版の印だけの年号を、画面と検索結果に出すときに外す。
 *
 * 年が替わると、中身を確かめ直した記事まで古く見えるため。いつの情報かは記事の更新日と、
 * 本文の「◯年◯月◯日確認」で示す。
 * 次の年号は意味があるので残す: 確認した月（【2026年9月確認】）、催し・季節・開業の年。
 * frontmatter の title は関連記事や商品枠の判定に使うので書き換えず、出すときだけ外す。
 */
const EDITION_MARK = /【2026(?:年版?|年最新版?)?】/g;

/** 年そのものが情報になる題（その年の催し・季節もの・開業・制度）。印を残す。 */
const YEAR_MATTERS =
  /日程|開催|会期|期間限定|予約開始|クリスマス|年末|年始|正月|福袋|初詣|節分|恵方巻|ひな祭り|桜|花見|梅|紅葉|イルミ|花火|祭|GW|ゴールデンウィーク|春休み|夏休み|冬休み|夏|冬|プール|水遊び|ハロウィン|いちご狩り|狩り|開業|オープン|改定|給付|制度|手当|20\d\d年(?!版|最新|】)/;

export function displayTitle(title: string): string {
  if (!title.includes('【2026')) return title;
  const rest = title.replace(EDITION_MARK, '');
  if (rest === title || YEAR_MATTERS.test(rest)) return title;
  const out = rest.replace(/\s{2,}/g, ' ').replace(/[｜|\s]+$/, '').trim();
  return out || title;
}
