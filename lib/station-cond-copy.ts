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
import HOTPEPPER_COND from './indie-restaurants/hotpepper-cond.json';
import { isRainyStationSurveyed, RAINY_NOT_SURVEYED_TEXT } from './station-rainy-surveyed';

export type StationCondCopy = { title: string; h1: string; description: string; lead: string };

const CHAIN_NAME = new Map<string, string>(CHAINS.map((c) => [c.slug, c.name]));

const YAKINIKU_CHAINS = new Set(['gyukaku', 'yakiniku-king']);
const SHABU_CHAINS = new Set(['onyasai', 'shabu-yo']);

/** 個人店は取り込みの上限がある（scripts/hotpepper-indie-import.mjs の 8・hotpepper-cond-import.mjs の 12） */
const INDIE_CAP = 8;
const COND_CAP = 12;
const HP_COND = (HOTPEPPER_COND as { stations: Record<string, Record<string, unknown[]>> }).stations;

/** 条件ごとの「何の店か」（0店の文にも使う） */
const NOUN: Record<string, string> = {
  'kids-menu': 'キッズメニューのある店',
  'private-room': '個室・座敷のある店',
  baby: '赤ちゃん向けの設備や記載がある店',
  famiresu: 'ファミレス',
  kaitenzushi: '回転寿司チェーン',
  yakiniku: '焼肉・しゃぶしゃぶの店',
  rainy: '直結の建物にある店',
  indie: 'お子様連れOKの個人店',
};

/** 本文の冒頭で言う「この一覧に何を載せているか」 */
const LIST_RULE: Record<string, string> = {
  'kids-menu': 'キッズメニューがあると、公式の表示か店の掲載で確かめられた店',
  'private-room': '個室・座敷があると、公式の表示か店の掲載で確かめられた店',
  baby: '赤ちゃん向けの設備や記載を、公式の表示か店の掲載で確かめられた店',
  famiresu: 'ファミレスの店',
  kaitenzushi: '回転寿司チェーンの店',
  yakiniku: '焼肉・しゃぶしゃぶの店と、焼肉・韓国料理などの個人店',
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
    const unsurveyed = condition === 'rainy' && !isRainyStationSurveyed(stationSlug);
    const h1 = `${head}｜${
      unsurveyed
        ? '直結の建物の店はまだ調べられていません'
        : condition === 'rainy'
          ? '直結の建物で確認できた店はありません'
          : `確認できた${noun}はありません`
    }`;
    const others = getOtherVerifiedStores(stationSlug, condition).total;
    const next = others > 0 ? `条件を外すと、駅から直線1km以内で実在を確認した店が${others}店あります。` : '';
    const none = unsurveyed
      ? `${station}の${RAINY_NOT_SURVEYED_TEXT}。`
      : `${range || `${station}では`}該当する店は見つかっていません。`;
    // 「設備が無いと確かめたわけではない」は、設備で絞るページだけに出す
    const caveat = ['kids-menu', 'private-room', 'baby'].includes(condition) ? 'お店に設備が無いと確かめたわけではありません。' : '';
    const lead = `この一覧は、${LIST_RULE[condition]}だけを載せます。${none}${caveat}${next}`;
    const description = condition === 'rainy'
      ? `${unsurveyed ? none : `${station}に直結する建物では、確認できた店がありません。`}${next}`
      : `${station}の${noun}は、確認できた店がありません。${next}`;
    return { title: h1, h1, lead, description };
  }

  // 一覧に無い業態を名乗らない（焼肉・しゃぶしゃぶ・韓国料理は、あるものだけを言う）
  let shownNoun = noun;
  if (condition === 'yakiniku') {
    const indies = stores.filter((s) => s.kind === 'indie');
    const yaki = indies.some((s) => s.genre?.includes('焼肉')) || stores.some((s) => YAKINIKU_CHAINS.has(s.chain ?? ''));
    const shabu = stores.some((s) => SHABU_CHAINS.has(s.chain ?? ''));
    const others = indies.filter((s) => !s.genre?.includes('焼肉'));
    const main = [yaki ? '焼肉' : '', shabu ? 'しゃぶしゃぶ' : ''].filter(Boolean).join('・');
    if (others.length === 0) shownNoun = `${main}の店`;
    else if (!others.some((s) => s.genre?.includes('韓国'))) shownNoun = `${main}などの店`;
    else if (others.length === total && others.every((s) => s.genre?.includes('韓国'))) shownNoun = '韓国料理の店';
    else shownNoun = `${[yaki ? '焼肉' : shabu ? 'しゃぶしゃぶ' : '', '韓国料理'].filter(Boolean).join('・')}などの店`;
  }

  let fact = `${shownNoun}${total}店`;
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
    // 「などの店」でないときは「焼肉13店」の形にする
    if (condition === 'yakiniku' && !shownNoun.includes('などの店') && shownNoun !== '韓国料理の店') fact = `${shownNoun.replace(/の店$/, '')}${total}店`;
    const how = [
      chainCount > 0 ? `チェーンは公式の店舗検索（${chainDate}）` : '',
      indieCount > 0 ? `個人店はホットペッパーグルメの掲載（${hpDate}取得）` : '',
    ].filter(Boolean).join('、');
    checked = `確かめたのは業態と店があることで、${how}です。`;
    note = `業態で集めた一覧で、${how}で店があることを確かめています。条件に合う店の一覧では、キッズメニューや子ども用の椅子などの設備を示していません。`;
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
      // 「改札や出口によって変わる」は直後の段落（station-conditions.ts）で言うので、ここでは繰り返さない
    }
  }

  // 取り込みの上限に当たった駅は、総数として読める書き方をしない
  const listed = cs ? stores.length : total;
  const indieCapped =
    condition === 'indie' &&
    getIndieRestaurantsByStation(stationSlug).filter((r) => r.source === 'hotpepper').length >= INDIE_CAP;
  const condCapped = (HP_COND[stationSlug]?.[condition]?.length ?? 0) >= COND_CAP;
  const cap = indieCapped ? `（駅に近い順に最大${INDIE_CAP}店）` : condCapped ? `（個人店は駅に近い順に最大${COND_CAP}店）` : '';
  if (cap && condition !== 'baby') fact += listed < total ? '以上' : '掲載';
  // 雨の日は建物の中で確かめられた店だけなので、総数に読める書き方をしない
  else if (condition === 'rainy') fact += '掲載';

  const h1 = `${head}｜${fact}`;
  const subject =
    condition === 'indie' ? `${station}の近くの個人店` : condition === 'rainy' ? `${station}に直結する建物の店` : `${range}${shownNoun}`;
  const count =
    listed < total
      ? `${subject}で、確かめた店は${total}店（条件に合う店の一覧には${listed}店）${cap}`
      : `${subject}で、確かめて載せているのは${total}店${cap}`;
  const near = nearest ? `いちばん近いのは${nearest.name}（直線約${nearest.m}m）。` : '';
  const within = cs && condition !== 'rainy' && cs.within800 < total ? `このうち800m以内は${cs.within800}店です。` : '';
  const description = `${count}。${near}${checked}`;
  const lead = `この一覧は、${LIST_RULE[condition]}を、駅に近い順に載せています。${note}${count}です。${within}`;

  return { title: `${h1}${brands}`, h1, lead, description };
}
