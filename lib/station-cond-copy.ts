/**
 * 駅×条件ページの題・h1・説明文・冒頭の文を、そのページに実際に出している事実だけから作る（2026-12-25）。
 *
 * 以前は全条件で題が「…｜離乳食持込・ベビーチェア」の固定で、本文にその項目が無いページが大半だった。
 * ここで数えるのは、ページの一覧（lib/station-cond-stores.ts・個人店はホットペッパーの掲載）と同じ店だけ。
 * 0 の項目は題に出さない。
 */
import { getConditionStores, getOtherVerifiedStores, type CondStore } from './station-cond-stores';
import { getVerifiedStores } from './station-verified-stores';
import { getIndieRestaurantsByStation, HOTPEPPER_GENERATED_AT } from './indie-restaurants';
import { filterIndiesByCondition, type StationConditionSlug } from './station-conditions';
import { CHAINS } from './station-restaurants';

export type StationCondCopy = { title: string; h1: string; description: string; lead: string };

const CHAIN_NAME = new Map<string, string>(CHAINS.map((c) => [c.slug, c.name]));

/** 条件ごとの「何の店か」（0店の文にも使う） */
const NOUN: Record<string, string> = {
  'kids-menu': 'キッズメニューのある店',
  'private-room': '個室・座敷のある店',
  baby: '赤ちゃん連れ向けの店',
  famiresu: 'ファミレス',
  kaitenzushi: '回転寿司・寿司店',
  yakiniku: '焼肉・しゃぶしゃぶの店',
  rainy: '直結の建物にある店',
  indie: 'お子様連れOK掲載の個人店',
};

/** 冒頭の文の「どんな店を何店」 */
const PHRASE: Record<string, string> = {
  'kids-menu': 'キッズメニューがあると公式の表示や店の掲載で確かめられた店',
  'private-room': '個室・座敷があると公式の表示や店の掲載で確かめられた店',
  baby: '赤ちゃん連れ向けの設備や記載を公式の表示や店の掲載で確かめられた店',
  famiresu: 'ファミレス',
  kaitenzushi: '回転寿司・寿司店',
  yakiniku: '焼肉・しゃぶしゃぶの店',
};

const BABY_ITEMS = [
  // [ページの根拠の表記, 題の短い表記]
  ['子ども用の椅子', '子ども用椅子'],
  ['離乳食の持ち込み', '離乳食持込'],
  ['おむつ替え台', 'おむつ替え台'],
  ['授乳スペース', '授乳スペース'],
] as const;

const jaDate = (d: string) => {
  const [y, m, day] = d.split('-').map(Number);
  return `${y}年${m}月${day}日`;
};

function brandNames(stores: CondStore[]): string {
  const names = [...new Set(stores.filter((s) => s.kind === 'chain').map((s) => CHAIN_NAME.get(s.chain ?? '')!).filter(Boolean))];
  if (names.length === 0) return '';
  return `（${names.slice(0, 2).join('・')}${names.length > 2 ? 'ほか' : ''}）`;
}

export function buildStationCondCopy(
  stationSlug: string,
  condition: StationConditionSlug,
  stationName: string,
): StationCondCopy | null {
  const noun = NOUN[condition];
  if (!noun) return null;
  const cs = getConditionStores(stationSlug, condition);
  const verified = getVerifiedStores(stationSlug);
  // 一覧の作り直しの対象外で、個人店だけの面（indie）はホットペッパーの掲載から数える
  const indieOnly = !cs && condition === 'indie'
    ? filterIndiesByCondition(getIndieRestaurantsByStation(stationSlug), condition).filter((r) => r.source === 'hotpepper')
    : null;
  if (!cs && !indieOnly) return null;

  const total = cs ? cs.within1000 : indieOnly!.length;
  const stores = cs?.stores ?? [];
  const indieCount = cs ? stores.filter((s) => s.kind === 'indie').length : total;
  const chainCount = total - indieCount;
  const names = (cs ? stores.map((s) => s.name) : indieOnly!.map((r) => r.name)).slice(0, 2);

  const station = `${stationName}駅`;
  const lunch = condition === 'baby' ? '赤ちゃん連れランチ' : '子連れランチ';
  const head = condition === 'rainy' ? `雨の日の${station} ${lunch}` : `${station}の${lunch}`;

  const isEquipment = condition === 'kids-menu' || condition === 'private-room' || condition === 'baby';
  const where =
    condition === 'indie'
      ? `${station}の近くで、ホットペッパーグルメに「お子様連れOK・歓迎」とランチ営業が掲載された個人店`
      : condition === 'rainy'
        ? `${station}に直結すると公式に書かれた建物の店`
        : isEquipment
          ? `${station}から直線1km以内で、${PHRASE[condition]}`
          : `${station}から直線1km以内の${PHRASE[condition]}`;

  if (total === 0) {
    const h1 = `${head}｜${condition === 'rainy' ? '直結の建物で確認できた店はありません' : `確認できた${noun}はありません`}`;
    const lead =
      condition === 'rainy'
        ? `${station}に直結すると公式に書かれた建物で、確かめられた飲食店はありません。`
        : isEquipment
          ? `${where}はありませんでした。`
          : `${where}は、確認できませんでした。`;
    const others = getOtherVerifiedStores(stationSlug, condition).total;
    const next = others > 0 ? `条件を外すと、駅から直線1km以内で実在を確認した店が${others}店あります。` : '';
    return { title: h1, h1, lead: `${lead}${next}`, description: `${lead}${next}` };
  }

  // 根拠の内訳（どこで確かめた何店か）
  const sources = [
    chainCount > 0 && verified ? `チェーン${chainCount}店（公式の店舗検索で実在を確認・${jaDate(verified.verifiedAt)}）` : '',
    indieCount > 0 ? `個人店${indieCount}店（ホットペッパーグルメの掲載・${jaDate(HOTPEPPER_GENERATED_AT)}取得）` : '',
  ].filter(Boolean).join('と');

  let fact = `${noun}${total}店`;
  let brands = '';
  let note = '';
  if (condition === 'baby') {
    // 設備の数は、一覧に店名が出ているチェーン店の公式の表示だけを数える
    const counts = BABY_ITEMS.map(([ev, short]) => ({
      ev,
      short,
      n: stores.filter((s) => s.kind === 'chain' && s.evidence?.split('・').includes(ev)).length,
    }));
    const shown = counts.filter((c) => c.n > 0);
    fact = shown.length > 0
      ? shown.slice(0, 2).map((c) => `${c.short}${c.n}店`).join('・')
      : `手がかりのある店${total}店`;
    note = shown.length > 0
      ? `一覧のチェーン店のうち、公式の表示を確かめられたのは${shown.map((c) => `${c.ev}${c.n}店`).join('、')}です。数に入らない店に設備が無いとは限りません。`
      : '子ども用の椅子やおむつ替え台を、公式の表示で確かめられた店はありません。店ごとの掲載内容を書いています。';
  } else if (condition === 'famiresu' || condition === 'kaitenzushi' || condition === 'yakiniku') {
    brands = brandNames(stores);
    if (condition === 'kaitenzushi' && chainCount === 0) fact = `お子様連れOK掲載の寿司店${total}店`;
    else if (condition === 'yakiniku') fact = `焼肉・しゃぶしゃぶ${total}店`;
    else fact = `${noun}${total}店`;
    note = '業態で集めた一覧で、キッズメニューや子ども用の椅子などの設備はこのページでは示していません。';
  } else if (condition === 'kids-menu') {
    note = 'メニューの内容や価格は、このページでは示していません。';
  } else if (condition === 'private-room') {
    note = '席の数や予約の可否は、このページでは確かめていません。';
  } else if (condition === 'rainy') {
    note = '雨に濡れずに行けるかは、改札や出口によって変わります。';
  } else if (condition === 'indie') {
    note = '設備は、店の掲載に書かれているものだけを示しています。';
  }

  const h1 = `${head}｜${fact}`;
  const within = cs && cs.within800 < total ? `（うち800m以内は${cs.within800}店）` : '';
  const breakdown = condition === 'indie'
    ? `情報は${jaDate(HOTPEPPER_GENERATED_AT)}に取得しました。`
    : `内訳は${sources}です。`;
  const lead = `${where}は${total}店です${within}。${breakdown}${note}`;
  const description = `${where}は${total}店です${within}。${names.join('、')}${total > names.length ? 'など' : ''}。${note}`;

  return { title: `${h1}${brands}`, h1, lead, description };
}
