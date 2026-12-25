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
  baby: '赤ちゃん向けの設備や記載がある店',
  famiresu: 'ファミレス',
  kaitenzushi: '回転寿司・寿司店',
  yakiniku: '焼肉・しゃぶしゃぶの店',
  rainy: '直結の建物にある店',
  indie: 'お子様連れOK掲載の個人店',
};

/** 本文の冒頭で言う「この一覧に何を載せているか」 */
const LIST_RULE: Record<string, string> = {
  'kids-menu': 'キッズメニューがあると、公式の表示か店の掲載で確かめられた店',
  'private-room': '個室・座敷があると、公式の表示か店の掲載で確かめられた店',
  baby: '赤ちゃん向けの設備や記載を、公式の表示か店の掲載で確かめられた店',
  famiresu: 'ファミレスの店',
  kaitenzushi: '回転寿司・寿司の店',
  yakiniku: '焼肉・しゃぶしゃぶの店',
  rainy: '駅に直結すると公式に書かれた建物の中の店',
  indie: 'ホットペッパーグルメに「お子様連れOK・歓迎」とランチ営業が掲載された個人店',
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
  // いちばん近い店（距離が分かる店の中で）
  const nearest = (cs ? stores.map((s) => ({ name: s.name, m: s.m })) : indieOnly!.map((r) => ({ name: r.name, m: r.distanceM })))
    .filter((s): s is { name: string; m: number } => s.m !== undefined)
    .sort((a, b) => a.m - b.m)[0];

  const station = `${stationName}駅`;
  const lunch = condition === 'baby' ? '赤ちゃん連れランチ' : '子連れランチ';
  const head = condition === 'rainy' ? `雨の日の${station} ${lunch}` : `${station}の${lunch}`;
  const range = condition === 'rainy' ? '' : `${station}から直線1km以内の`;

  if (total === 0) {
    const h1 = `${head}｜${condition === 'rainy' ? '直結の建物で確認できた店はありません' : `確認できた${noun}はありません`}`;
    const others = getOtherVerifiedStores(stationSlug, condition).total;
    const next = others > 0 ? `条件を外すと、駅から直線1km以内で実在を確認した店が${others}店あります。` : '';
    const lead = `この一覧は、${LIST_RULE[condition]}だけを載せます。${range || `${station}では`}該当する店は見つかっていません。お店に設備が無いと確かめたわけではありません。${next}`;
    const description = condition === 'rainy'
      ? `${station}に直結する建物では、確認できた店がありません。${next}`
      : `${station}の${noun}は、確認できた店がありません。${next}`;
    return { title: h1, h1, lead, description };
  }

  let fact = `${noun}${total}店`;
  let brands = '';
  /** 説明文の「確かめた項目」 */
  let checked = '';
  /** 本文の冒頭の「どこまで確かめたか」 */
  let note = '';
  const chainDate = verified ? jaDate(verified.verifiedAt) : '';
  const hpDate = jaDate(HOTPEPPER_GENERATED_AT);
  if (condition === 'baby') {
    // 設備の数は、一覧に店名が出ているチェーン店の公式の表示だけを数える
    const counts = BABY_ITEMS.map(([ev, short]) => ({
      ev,
      short,
      n: stores.filter((s) => s.kind === 'chain' && s.evidence?.split('・').includes(ev)).length,
    }));
    const shown = counts.filter((c) => c.n > 0);
    const list = shown.map((c) => `${c.ev}${c.n}店`).join('、');
    if (shown.length > 0) fact = shown.slice(0, 2).map((c) => `${c.short}${c.n}店`).join('・');
    checked = shown.length > 0 ? `公式の表示で確かめた設備は、${list}。` : '店の掲載にある椅子・ベビーカーなどの記載を確かめています。';
    note = shown.length > 0
      ? `設備の数はチェーン店の公式の表示で数えています（${list}）。数に入らない店に設備が無いとは限りません。`
      : '子ども用の椅子やおむつ替え台を公式の表示で確かめられた店はなく、店の掲載の記載を載せています。';
  } else if (condition === 'famiresu' || condition === 'kaitenzushi' || condition === 'yakiniku') {
    brands = brandNames(stores);
    if (condition === 'kaitenzushi' && chainCount === 0) fact = `お子様連れOK掲載の寿司店${total}店`;
    else if (condition === 'yakiniku') fact = `焼肉・しゃぶしゃぶ${total}店`;
    const how = [
      chainCount > 0 ? `チェーンは公式の店舗検索（${chainDate}）` : '',
      indieCount > 0 ? `個人店はホットペッパーグルメの掲載（${hpDate}取得）` : '',
    ].filter(Boolean).join('、');
    checked = `確かめたのは業態と店があることで、${how}です。`;
    note = `業態で集めた一覧で、${how}で店があることを確かめています。キッズメニューや子ども用の椅子などの設備は、このページでは示していません。`;
  } else if (condition === 'indie') {
    checked = `「お子様連れOK・歓迎」とランチ営業の掲載を確かめています（${hpDate}取得）。`;
    note = `情報は${hpDate}に取得しました。設備は、店の掲載に書かれているものだけを示しています。`;
  } else {
    const how = [
      chainCount > 0 ? `チェーン${chainCount}店は公式の表示（${chainDate}）` : '',
      indieCount > 0 ? `個人店${indieCount}店はホットペッパーグルメの掲載（${hpDate}取得）` : '',
    ].filter(Boolean).join('、');
    if (condition === 'kids-menu') {
      checked = `キッズメニューがあることを確かめています（内容と価格は未掲載）。`;
      note = `${how}で確かめています。メニューの内容や価格は、このページでは示していません。`;
    } else if (condition === 'private-room') {
      checked = `個室・座敷があることを確かめています（席の数と予約の可否は未確認）。`;
      note = `${how}で確かめています。席の数や予約の可否は、このページでは確かめていません。`;
    } else {
      checked = '建物の公式の「駅直結」の記載を確かめています。';
      note = '雨に濡れずに行けるかは、改札や出口によって変わります。';
    }
  }

  const h1 = `${head}｜${fact}`;
  const count = condition === 'indie' ? `${station}の近くの個人店は${total}店` : condition === 'rainy' ? `${station}に直結する建物の店は${total}店` : `${range}${noun}は${total}店`;
  const near = nearest ? `いちばん近いのは${nearest.name}（直線約${nearest.m}m）。` : '';
  const within = cs && condition !== 'rainy' && cs.within800 < total ? `800m以内は${cs.within800}店です。` : '';
  const description = `${count}。${near}${checked}`;
  const lead = `この一覧は、${LIST_RULE[condition]}を、駅に近い順に載せています。${note}${count}です。${within}`;

  return { title: `${h1}${brands}`, h1, lead, description };
}
