import type { AffiliateLinkProps } from '@/components/affiliate/AffiliateLink';
import { ARTICLE_REDIRECTS } from './article-redirects';
import {
  AFFILIATE_TARGET_SLUGS,
  getAffiliateProducts,
} from '@/lib/affiliate-products';
import {
  CATALOG_ITEMS,
  getPopularItemsForArticleCategory,
  type CatalogCategory,
  type CatalogItem,
} from '@/lib/items-catalog';
import { getSurfaceOffers } from '@/lib/surface-offers';

/**
 * 記事 -> 関連商品 自動マッピング
 *
 * - AFFILIATE_TARGET_SLUGS の記事は affiliate-products.ts の手作りデータ（画像付き）を返す。
 * - それ以外の記事は slug / category / title のキーワードから
 *   items-catalog.ts のカテゴリを推定し、そのカテゴリの商品を返す。
 * - キーワードにマッチしなければ、記事カテゴリ単位のフォールバックで関連商品を返す。
 *
 * 旧実装は affiliate-products.ts の5 slug だけをソースにしていたため、
 * 時短家電→ベビーチェア / 絵本→知育サブスク のような的外れな代替が発生していた。
 * items-catalog.ts に12カテゴリ85商品が揃ったので、こちらを正規ソースにする。
 */

/** CatalogItem を AffiliateLinkProps に変換。 */
function catalogToProps(item: CatalogItem): AffiliateLinkProps {
  return {
    href: item.href,
    title: item.name,
    subtitle: item.subtitle,
    price: item.price,
    provider: item.provider,
    // レバー1 移植物4（2026-08-04）: PR表記をカード単位に統一。
    // 従来 hint 経路は pr: false でグループ見出しのPR注記だけだったが、
    // surface 経路（pr: true）と表記が割れており、本文中への配置（移植物3）は
    // カード単位のPR表記が必須（景表法ステマ規制）。false に戻さないこと。
    pr: true,
  };
}

/** 指定カテゴリ群から順に最大 limit 件ピック（重複 id 除去）。 */
function pickFromCategories(
  cats: CatalogCategory[],
  limit: number,
): AffiliateLinkProps[] {
  const picked: CatalogItem[] = [];
  const seen = new Set<string>();
  for (const cat of cats) {
    for (const it of CATALOG_ITEMS) {
      if (it.category !== cat || seen.has(it.id)) continue;
      picked.push(it);
      seen.add(it.id);
      if (picked.length >= limit) break;
    }
    if (picked.length >= limit) break;
  }
  return picked.map(catalogToProps);
}

/**
 * 与えられた文字列配列のいずれかにキーワードが含まれるか。
 * 全角・半角・大文字小文字の違いを吸収するため簡易正規化。
 */
function containsAny(haystacks: string[], needles: string[]): boolean {
  const normalized = haystacks
    .map((s) => (s ?? '').toString().toLowerCase())
    .join(' ');
  return needles.some((n) => normalized.includes(n.toLowerCase()));
}

/**
 * キーワード -> カタログカテゴリ の推定ルール。
 * 上から順に評価し、最初にマッチしたルールのカテゴリ群を使う。
 * 具体的・限定的なルールを上に、汎用的なものを下に置く。
 */
/**
 * 外食・子連れ攻略・キッズメニュー文脈を判定するキーワード群。
 * 店名・「子連れ攻略」「キッズメニュー」等の restaurant 固有トークンに限定し、
 * 純粋なベビーチェア記事（home用ハイチェア）は誤検出しない。
 * gaishoku 商品ルートと高単価ブリッジ（幼児食宅配）の両方で共有する。
 *
 * `{chain}-morning-kosodate`（チェーンのモーニング記事）も店名トークンで拾う。
 * 新しいチェーンのモーニング/カフェ記事を追加したら、ここに店名を1語足すこと
 * （例: hoshino=星乃珈琲店 / komeda=コメダ珈琲店）。抜けると外食判定されず、
 * 予約・生協CTAが一切出ず素通りになる（GSC実測で hoshino-morning は最大imp面）。
 */
const RESTAURANT_NEEDLES = [
  'kodzure', 'koryaku', 'kids-menu', 'kidsmenu', 'famires',
  'family-restaurant', 'gaishoku', 'gaisyoku', 'shokudo',
  'rinyushoku-mochikomi', 'tabekoboshi', 'bebycar-ok-cafe',
  'morning-cafe', 'kids-cafe', 'kodzure-cafe',
  'ohsho', 'saize', 'bamiyan', 'gusto', 'yayoiken', 'cocos',
  'tenya', 'sushiro', 'hamasushi', 'hama-sushi', 'kappazushi',
  'kurazushi', 'jonathan', 'shabuyou', 'yakiniku', 'gyukaku',
  'gyu-kaku', 'sukiya', 'matsuya', 'yoshinoya', 'maido',
  'royalhost', 'joyfull', 'dennys', 'hoshino', 'komeda',
  '外食', 'ファミレス', 'キッズメニュー', '回転寿司', '食べこぼし',
];

const HINT_RULES: { cats: CatalogCategory[]; needles: string[] }[] = [
  // 外食・子連れ攻略・キッズメニュー（最大トラフィック群 → 外食お助けグッズ）
  // 抱っこ紐/ベビーカーへの的外れな代替を防ぐため最優先で拾う。
  {
    cats: ['gaishoku'],
    needles: RESTAURANT_NEEDLES,
  },
  // ベビーシッター・一時保育
  {
    cats: ['babysitter'],
    needles: [
      'shitter', 'sitter', 'ichiji-hoiku', 'ichijihoiku', 'azukari',
      'azuke', 'byoji', 'kyukan', 'oyacare', 'kazoku-tayori',
    ],
  },
  // 食育・野菜嫌い・好き嫌い
  {
    cats: ['shokuiku'],
    needles: [
      'yasai', 'sukikirai', 'suki-kirai', 'henshoku', 'tabenai',
      'shokuiku', 'eiyou', 'kanshoku', 'mukashoku',
    ],
  },
  // ベビー洗剤・肌・洗濯
  {
    cats: ['senzai'],
    needles: [
      'senzai', 'sentaku', 'hada', 'atopi', 'arai', 'shimi',
      'bihada', 'kabure',
    ],
  },
  // 絵本・読み聞かせ・シールブック
  {
    cats: ['ehon'],
    needles: ['ehon', 'yomikikase', 'yomi-kikase', 'seal', 'book', 'zukan'],
  },
  // 宅食・ごはん・レシピ・お弁当
  {
    cats: ['takushoku'],
    needles: [
      'asagohan', 'bento', 'obento', 'kyaraben', 'reitou', 'reitougyoza',
      'tsukurioki', 'gaisyoku', 'recipe', 'jitan-recipe', 'kondate',
      'gohan', 'yuushoku', 'rinyuushoku', 'youjishoku', 'yojishoku',
      'shumatsu-gohan', 'hoikuen-kaeri', 'takushoku',
    ],
  },
  // ベビーチェア・離乳食まわりの椅子
  {
    cats: ['baby-chair'],
    needles: ['baby-chair', 'shokuji-isu', 'highchair', 'hai-chair'],
  },
  // 知育サブスク・知育玩具・遊び・工作
  {
    cats: ['educational-toy', 'chiiku-subsc'],
    needles: [
      'chiiku', 'monte', 'omocha', 'asobi', 'kousaku', 'craft',
      'subsc', 'rental', 'youtube-kawari', 'kyoudai-asobi',
      'iyaiya-shuuchu', 'tsumiki', 'block-asobi',
    ],
  },
  // 時短家電・キッズ家電
  {
    cats: ['jitan-kaden', 'kids-appliance'],
    needles: [
      'jitanhaden', 'jitan-kaden', 'kashitsu', 'monitor', 'baby-monitor',
      'hamigaki', 'taion', 'roomba', 'shokusenki', 'kansouki', 'kaden',
    ],
  },
  // ベビーカー・お出かけ・スポット
  {
    cats: ['babycar'],
    needles: [
      'odekake', 'stroller', 'babycar', 'sakura-ohanami', 'ohanami',
      'spots', 'moushobi', 'shizen-spot', 'amenohi-stroller',
      'amenohi-indoor', 'kosodate-muryou', 'kouen', 'park',
    ],
  },
  // 抱っこ紐・赤ちゃん・寝かしつけ
  {
    cats: ['dakkohimo'],
    needles: [
      'akachan', '0-1sai', 'baby-', 'dakkohimo', 'yonaki', 'ohirune',
      'ko-ga-nenai', 'nenne', 'nezukashi',
    ],
  },
  // 平日・保育園・ワンオペ（汎用の時短系を最後に）
  {
    cats: ['jitan-kaden', 'takushoku'],
    needles: [
      'hoikuen', 'heijitsu', 'wanope', 'routine', '19ji', 'asa-30pun',
      'oyasumi-ato', 'youchien-nyuuen', 'jitan',
    ],
  },
];

/**
 * 記事の slug / category / title から関連商品を推定して返す。
 * マッチしなかった場合は空配列。呼び出し側は length===0 で非表示制御すること。
 *
 * @param slug     記事 slug
 * @param category 記事 category slug
 * @param title    記事タイトル（任意・精度を上げるための補助情報）
 * @param opts.allowCategoryFallback
 *   キーワード未マッチ時に記事カテゴリ単位のフォールバックを許可するか（既定 true）。
 *   本文途中の控えめなインライン CTA では false を渡し、的確にマッチした記事のみに絞る。
 */
export function getRelatedItemsForArticle(
  slug: string,
  category?: string,
  title?: string,
  opts: { allowCategoryFallback?: boolean } = {},
): AffiliateLinkProps[] {
  const { allowCategoryFallback = true } = opts;

  // 0) 面（surface）単位のオファーが定義されていれば最優先で返す。
  //    slug個別指定より先に評価するのは、クリックが集まるのは個別記事ではなく
  //    「面」だから（GSC実測: mizuasobi-* 45本3,672clk に対し、slug指定51本は合計13clk）。
  //    ここで拾わないと下の HINT_RULES の needle 'asobi' が mizu-asobi を誤爆して
  //    水遊び記事に木製積み木を出してしまう（2026-07-27 本番HTMLで実測した不具合）。
  const surface = getSurfaceOffers(slug, category, title);
  if (surface && surface.length > 0) return surface;

  // 1) 既存の明示的マッピング対象なら手作りデータ（画像付き）を返す。
  //    ただし対象スラッグでも商品カードが0件の記事（本文リンク型の収益記事）は、
  //    空配列で打ち切らずキーワード推定（2以降）へフォールスルーさせる。
  //    → これらの記事も上部/末尾の関連商品CTAを得てCVRの取りこぼしを防ぐ。
  if ((AFFILIATE_TARGET_SLUGS as readonly string[]).includes(slug)) {
    const explicit = getAffiliateProducts(slug).map((p) => ({
      href: p.href,
      title: p.title,
      subtitle: p.subtitle,
      price: p.price,
      imageUrl: p.imageUrl,
      provider: p.provider,
      pr: p.pr,
    }));
    if (explicit.length > 0) return explicit;
  }

  // 1.5) `{店名/施設名}-baby-chair` は「その店・施設にベビーチェアがあるか」を調べている面。
  //      自宅用ハイチェアを買いたい面ではない。
  //
  //      【2026-08-03 実測・不具合の修正】RESTAURANT_NEEDLES に店名トークンが無い／綴りが
  //      実slugと違うチェーン（needle `kurazushi` ≠ 実slug `kurasushi`、`shabuyou` ≠ `shabuyo`、
  //      `royalhost` ≠ `royal-host`、marukame/nakau/anrakutei/ringerhut/hanamarudon は欠落）と、
  //      そもそも外食ではないテーマパーク（puroland/tds）が下の `baby-chair` ルールへ落ち、
  //      **自宅用ハイチェア（ストッケ トリップトラップ / リッチェル / 大和屋・¥13,000〜30,000級）**
  //      を出していた。本番HTMLで実測（HTTP 200）:
  //        kurasushi-baby-chair → ストッケ トリップトラップ / リッチェル / 大和屋
  //      GSC 28日（2026-07-04〜07-31・アンカー行除外）で 10面 501clk が該当。
  //      読者の実クエリは「くら寿司 子供椅子 49clk」「くら寿司 赤ちゃん 椅子 22clk」で、
  //      店の椅子の有無を知りたい人に自宅用の高額チェアは意図が合わない。
  //
  //      直し方は「兄弟記事と同じ着地に揃える」だけに留める（hamasushi-baby-chair /
  //      sukiya-baby-chair 等は既に gaishoku＝携帯チェアベルト等が出ている）。
  //
  //      ⚠️ RESTAURANT_NEEDLES 側は意図的に変更していない。あれを触ると
  //      `isRestaurantContext` 経由で `getRestaurantReservationOffer`（ホットペッパー予約）と
  //      `getRestaurantBridgeOffer`（幼児食宅配）まで点灯し、PR枠が純増して
  //      AdSense の視認可能率（実測 64.03%→54.47% と悪化中）に別の影響が出る。
  //      本修正は「出す商品を直す」だけで、ページあたりのPR枠数を1枠も増やさない。
  //
  //      `baby-chair-ranking` / `gaishoku-baby-chair-matome` 等は末尾が `-baby-chair` では
  //      ないためここに入らない（自宅用ハイチェアの面として正しく従来どおり）。
  if (/^[a-z0-9]+(?:-[a-z0-9]+)*-baby-chair$/.test(slug)) {
    const venueChairItems = pickFromCategories(['gaishoku'], 3);
    if (venueChairItems.length > 0) return venueChairItems;
  }

  // 2) slug / category / title からキーワード推定
  const hay = [slug, category ?? '', title ?? ''];
  for (const rule of HINT_RULES) {
    if (containsAny(hay, rule.needles)) {
      const items = pickFromCategories(rule.cats, 3);
      if (items.length > 0) return items;
    }
  }

  // 3) キーワード未マッチ -> 記事カテゴリ単位のフォールバック
  //    （items-catalog.ts の ARTICLE_CATEGORY_TO_CATALOG を再利用）
  if (allowCategoryFallback && category) {
    const catItems = getPopularItemsForArticleCategory(category, 2);
    if (catItems.length > 0) return catItems.map(catalogToProps);
  }

  // どれにも該当しない -> 空配列（CTA セクションそのものを出さない）
  return [];
}

/**
 * 外食文脈か判定する。記事 slug / category / title に restaurant トークンが
 * 含まれれば true。外食トラフィック → 高単価ブリッジの出し分けに使う。
 */
export function isRestaurantContext(
  slug: string,
  category?: string,
  title?: string,
): boolean {
  return containsAny([slug, category ?? '', title ?? ''], RESTAURANT_NEEDLES);
}

/**
 * 離乳食（0-1歳期）シグナルの判定トークン。
 * GSC実数で「ガスト 離乳食」「サイゼ 離乳食 持ち込み」等の離乳食意図が
 * 外食kodzureページに月2,885imp集中している（=0-1歳の親）。
 * この層には1-3歳向け幼児食（mogumo）より、月齢別の離乳食宅配が年齢一致で刺さる。
 */
const RINYUSHOKU_NEEDLES = ['離乳食', 'rinyushoku', 'rinyuushoku'];

/**
 * 外食文脈向けの「高単価ブリッジ」オファーを1点返す（非外食文脈なら null）。
 *
 * 外食トラフィック（全体の約7割）は楽天低単価グッズしか刺さらず収益天井が低い。
 * 「外食が続く週は家では宅配でラクに」という文脈的に正直な導線で、
 * 1件¥1,000〜の高単価アフィ（冷凍宅配 / A8）へ橋渡しする。
 * 低単価グッズCTAとは別枠で、控えめな1点に絞って表示する。
 *
 * 意図ズレ対策（2026-06）: ページが離乳食(0-1歳)シグナルを持つなら
 * 離乳食宅配「ファーストスプーン」、それ以外は幼児食(1-3歳)「mogumo」に出し分け。
 * 0-1歳の親に1-3歳幼児食を出しても年齢が合わず成約しないため。
 */
export function getRestaurantBridgeOffer(
  slug: string,
  category?: string,
  title?: string,
  body?: string,
): AffiliateLinkProps | null {
  if (!isRestaurantContext(slug, category, title)) return null;

  // 離乳食が「記事の主題」のときだけ離乳食宅配に出し分ける。判定は
  //  - タイトル/slug に離乳食トークンを含む、または
  //  - 本文に離乳食 H2 セクションを持つ（= 中盤挿入が起きるページと一致）
  // 本文テキストの通りすがり言及（キッズメニュー記事内の一言等）では反応させない。
  const hasRinyushokuSection = body
    ? splitBodyAtRinyushokuSection(body) !== null
    : false;
  const isRinyushoku =
    containsAny([slug, title ?? ''], RINYUSHOKU_NEEDLES) || hasRinyushokuSection;
  if (isRinyushoku) {
    const firstspoon = CATALOG_ITEMS.find((it) => it.id === 'sk-firstspoon');
    if (firstspoon) {
      return {
        href: firstspoon.href,
        title: '離乳食の冷凍宅配「ファーストスプーン」',
        subtitle:
          '外出先は持ち込み、家では解凍するだけ。月齢に合わせて届く0-1歳の冷凍離乳食（国産食材・アレルゲン明記）',
        price: firstspoon.price,
        provider: firstspoon.provider,
        pr: true,
      };
    }
  }

  const mogumo = CATALOG_ITEMS.find((it) => it.id === 'ts-mogumo');
  if (!mogumo) return null;
  return {
    href: mogumo.href,
    title: '幼児食の冷凍宅配「mogumo」',
    subtitle:
      '外食が続く週も、家ではチンするだけで栄養バランス。1-3歳向け・栄養士監修の幼児食宅配',
    price: mogumo.price,
    provider: mogumo.provider,
    pr: true,
  };
}

/**
 * 生協(資料請求)の末尾CTAが出ている食文脈ページのうち、冷凍離乳食/幼児食宅配ブリッジ
 * (getRestaurantBridgeOffer・A8高EPC)を「併載」してよい濃い意図面(GSC実流入あり)の明示allowlist。
 *
 * 背景: これらの離乳食持ち込み/子連れ攻略ページは isFoodContext のため getCoopOffer が
 * 末尾スロットを取り、getRestaurantBridgeOffer が page.tsx の showBridge=false で抑制されていた
 * (本番curl実測: 生協◯ / 宅配ブリッジ0)。生協=資料請求、宅配ブリッジ=実食材の宅配で補完関係のため、
 * この濃い意図面に限り両方を1枠ずつ点灯させる。王将等の高AdSense面には広げない(明示列挙のみ)。
 * 併載されるブリッジのオファーは getRestaurantBridgeOffer の年齢一致ロジックに従う
 * (タイトル/slug が離乳食=0-1歳意図を含む → ファーストスプーン / それ以外 → mogumo)。
 */
export const FOOD_BRIDGE_COEXIST_SLUGS: readonly string[] = [
  'hamasushi-rinyushoku-mochikomi',
  'gusto-kodzure-koryaku',
  'cocos-kodzure-koryaku',
  'royal-host-kodzure-koryaku',
  'marukame-rinyushoku-mochikomi',
  'kurasushi-rinyushoku-mochikomi',
  'saizeriya-rinyushoku-mochikomi',
  'dennys-rinyushoku-mochikomi',
];

/** 上記 allowlist に含まれ、生協CTAと冷凍宅配ブリッジを併載してよいページか。 */
export function allowsFoodBridgeAlongsideCoop(slug: string): boolean {
  return FOOD_BRIDGE_COEXIST_SLUGS.includes(slug);
}

/**
 * 本文HTMLを「離乳食」H2セクションの末尾で2分割する（中盤に高単価ブリッジを挿す用）。
 *
 * 離乳食意図の読者は離乳食セクションで意図がピークに立つが、ブリッジは従来FAQより下の
 * 最下部にしか無く見られていなかった。離乳食H2の直後にある次のH2の手前（=離乳食セクション
 * 末尾）で分割し、そこへ離乳食宅配ブリッジを差し込むことで、意図ピーク位置で訴求する。
 *
 * 離乳食H2が見つからなければ null（=分割せず、従来どおり末尾ブリッジにフォールバック）。
 */
export function splitBodyAtRinyushokuSection(
  bodyHtml: string,
): [string, string] | null {
  return splitBodyAtSection(bodyHtml, /離乳食/);
}

/**
 * splitBodyAtRinyushokuSection の一般化（レバー1 移植物3・2026-08-04）。
 * 見出しテキストが headingPattern に一致する最初のH2セクションの末尾
 * （＝次のH2の直前）で本文HTMLを2分割する。一致H2が無ければ null。
 *
 * 用途: 治療群（venue-chair / venue-rinyushoku 面）の本文中に、意図ピーク
 * セクションの直後で InlineItemCTA を1枚だけ差し込む（getBodySurfaceOffer と併用）。
 */
export function splitBodyAtSection(
  bodyHtml: string,
  headingPattern: RegExp,
): [string, string] | null {
  if (!bodyHtml) return null;
  const h2Re = /<h2\b[^>]*>([\s\S]*?)<\/h2>/gi;
  let m: RegExpExecArray | null;
  let headingEnd = -1;
  while ((m = h2Re.exec(bodyHtml)) !== null) {
    const headingText = m[1].replace(/<[^>]+>/g, '');
    if (headingPattern.test(headingText)) {
      headingEnd = m.index + m[0].length;
      break;
    }
  }
  if (headingEnd === -1) return null;
  const nextH2Rel = bodyHtml.slice(headingEnd).search(/<h2\b/i);
  const splitAt = nextH2Rel === -1 ? bodyHtml.length : headingEnd + nextH2Rel;
  return [bodyHtml.slice(0, splitAt), bodyHtml.slice(splitAt)];
}

/**
 * 本文HTMLから「子連れチェックリスト」H2セクションを抜き出し、残り本文と分離する。
 *
 * 戦略(docs/strategy-2026-07.md §7): 親は説明文でなくGO/NO-GO判定をしたい。
 * 判定ボックス(チェックリスト表)を1画面目=ヒーロー直下に前出しするため、
 * 本文中の該当H2セクション(次のH2手前まで)を抽出する。
 * 対象見出しは「子連れチェックリスト」を含むもののみ(「30秒チェックリスト」等は対象外)。
 * 見つからなければ null(=従来どおり本文をそのまま描画)。
 */
export function extractChecklistSection(
  bodyHtml: string,
): { checklist: string; rest: string } | null {
  if (!bodyHtml) return null;
  const h2Re = /<h2\b[^>]*>([\s\S]*?)<\/h2>/gi;
  let m: RegExpExecArray | null;
  let start = -1;
  let headingEnd = -1;
  while ((m = h2Re.exec(bodyHtml)) !== null) {
    const headingText = m[1].replace(/<[^>]+>/g, '');
    if (headingText.includes('子連れチェックリスト')) {
      start = m.index;
      headingEnd = m.index + m[0].length;
      break;
    }
  }
  if (start === -1) return null;
  const nextH2Rel = bodyHtml.slice(headingEnd).search(/<h2\b/i);
  const end = nextH2Rel === -1 ? bodyHtml.length : headingEnd + nextH2Rel;
  return {
    checklist: bodyHtml.slice(start, end),
    rest: bodyHtml.slice(0, start) + bodyHtml.slice(end),
  };
}

/** 外食記事 → 食事系の高単価ハブ記事への回遊リンク1件分。 */
export type HubLink = {
  href: string;
  title: string;
  description: string;
  eyebrow: string;
};

/**
 * 食事文脈の高単価ハブ記事（宅食/幼児食/離乳食の比較・宅配）。アンカーは
 * 商用クエリに寄せた説明的文言にする。集客の弱い money ページへ、外食という
 * 勝っているトラフィックから内部リンク（権益＋回遊）を流すための導線。
 */
const RESTAURANT_FOOD_HUBS: HubLink[] = [
  {
    href: '/article/yojishoku-reitou-tsukurioki',
    title: '幼児食の冷凍作り置き・宅配で平日をラクに',
    description: '外食続きで栄養が気になる週に。1〜5歳の幼児食を冷凍でまわす方法と宅配サービス。',
    eyebrow: '食事の準備',
  },
  {
    href: '/article/takushoku-service-hikaku-3sha',
    title: '宅食サービス比較3社｜共働きの夜ごはん',
    description: '温めるだけで一食完結。料金・品数・対応エリアで主要3社を比較。',
    eyebrow: '食事の準備',
  },
  {
    href: '/article/rinyuushoku-frozen-gekkabetsu',
    title: '離乳食の冷凍宅配を月齢別に比較',
    description: '5〜6か月のゴックン期から完了期まで。月齢に合う冷凍離乳食の選び方。',
    eyebrow: '食事の準備',
  },
];

/**
 * 外食文脈の記事に出す「1日プランに組み込む」導線（/today への送客）。
 * チェーン記事はエリア不定のため店舗の実在は断定せず、駅選択から始まる
 * 「今日の流れ」ツールへ汎用CTAで送る（店舗実在の推定は執筆規約で禁止）。
 * 非外食文脈では null。
 */
export function getDayPlanCta(
  slug: string,
  category?: string,
  title?: string,
): HubLink | null {
  if (!isRestaurantContext(slug, category, title)) return null;
  return {
    href: '/today',
    title: 'お店を決めたら、1日の流れも組む｜今日どこ行く？',
    description:
      '駅を選ぶと「午前あそぶ→お昼→午後」を、設備を確認した実在スポットだけで提案します。お昼の候補にこのお店も組み込めます。',
    eyebrow: '1日プラン',
  };
}

/**
 * 外食文脈の記事に出す「食事の準備に役立つ記事」回遊リンク（高単価ハブ）。
 * 非外食文脈、または自身が対象ハブの場合は空配列。
 */
export function getRestaurantFoodHubLinks(
  slug: string,
  category?: string,
  title?: string,
): HubLink[] {
  if (!isRestaurantContext(slug, category, title)) return [];
  return RESTAURANT_FOOD_HUBS.filter((h) => !h.href.endsWith(`/${slug}`));
}

/**
 * チェーン店 slug → 日本語表示名。
 * `{chain}-kids-menu` と `{chain}-baby-chair` の両方が実在するチェーンのみ列挙する
 * （= 姉妹記事クロスリンクを張れるペア）。ここに無いチェーンには姉妹リンクを出さない。
 */
const CHAIN_DISPLAY_NAMES: Record<string, string> = {
  anrakutei: '安楽亭',
  bamiyan: 'バーミヤン',
  bigboy: 'ビッグボーイ',
  cocos: 'ココス',
  dennys: 'デニーズ',
  disney: '東京ディズニーランド',
  gusto: 'ガスト',
  hanamarudon: 'はなまるうどん',
  jonathan: 'ジョナサン',
  legoland: 'レゴランド・ジャパン',
  matsuya: '松屋',
  nakau: 'なか卯',
  ohsho: '餃子の王将',
  ringerhut: 'リンガーハット',
  'royal-host': 'ロイヤルホスト',
  saizeriya: 'サイゼリヤ',
  shabuyo: 'しゃぶ葉',
  steakgusto: 'ステーキガスト',
  sukiya: 'すき家',
  sushiro: 'スシロー',
  tenya: 'てんや',
  'yakiniku-king': '焼肉キング',
  yayoiken: 'やよい軒',
  yoshinoya: '吉野家',
};

/** テーマパーク（ファミレス系チェーン比較ハブの対象外にする）。姉妹リンクは出す。 */
const THEME_PARK_CHAINS = new Set(['disney', 'legoland']);

/**
 * `{chain}-kodzure-koryaku`（来店ロジ記事）と `{chain}-kids-menu`（メニュー記事）が
 * **同一stemで両方実在する**チェーン。来店ロジ記事は流入主力で pos4-6 と強く、
 * メニュー記事は pos7-8 で停滞しがち。強→弱へ「キッズメニュー」アンカーの内部リンクを
 * 降らせて menu クラスタの順位を押し上げる（getChainCrossLinks の kodzure 分岐で使用）。
 * スラッグ命名が一致する16チェーンのみ列挙（denny-s/dennys 等の不一致stemは対象外）。
 */
const CHAINS_WITH_KIDS_MENU = new Set([
  'anrakutei', 'bamiyan', 'cocos', 'gusto', 'jonathan',
  // 2026-10-17 実験13: cocoichi（攻略→kids-menu統合）・gyukaku（kids-menu→攻略統合）は姉妹ページが無くなったので除外
  'matsuya', 'nakau', 'ohsho', 'royal-host', 'sukiya', 'sushiro',
  'yakiniku-king', 'yayoiken', 'yoshinoya',
]);

const ARTICLE_REDIRECT_TO = new Map(ARTICLE_REDIRECTS.map((r) => [r.from, r.to]));

/** 転送先への張り替えを判定まで見送る面（凍結中・測定中の記事と、転送先が凍結中の記事）。 */
const LINK_HOLD_SLUGS = new Set([
  'bamiyan-kids-menu',
  'cocos-kids-menu',
  'gusto-kids-menu',
  'yakiniku-king-kids-menu',
  'yayoiken-kids-menu',
]);

/**
 * チェーン×子連れ記事（`{chain}-kids-menu` / `{chain}-baby-chair`）から、
 * 勝ちクラスタ内部を相互リンクする回遊リンクを返す。
 *
 * 流入の主力である「○○に子連れで行ける？」系の個別チェーン記事は、これまで
 * 同じチェーンの姉妹記事（キッズメニュー↔ベビーチェア）や比較ハブへの内部リンクが
 * 欠落しており、クラスタとしてのSEO評価が分散していた。レンダリング層でクロスリンクを
 * 補うことで、本文（markdown）を一切編集せず58記事に一貫した導線を張る。
 *
 * - 姉妹リンク: CHAIN_DISPLAY_NAMES に登録（=両記事が実在）したチェーンのみ。
 * - 比較ハブ: キッズメニュー記事→キッズメニュー比較/早見表、ベビーチェア記事→自宅用ランキング。
 * - 自分自身・テーマパークの不適合ハブは除外する。
 */
export function getChainCrossLinks(slug: string): HubLink[] {
  const isKidsMenu = slug.endsWith('-kids-menu');
  const isBabyChair = slug.endsWith('-baby-chair');

  // 来店ロジ記事（{chain}-kodzure-koryaku, pos4-6で稼ぐ強ページ）から、同チェーンの
  // メニュー記事（{chain}-kids-menu, pos7-8で停滞）へ「キッズメニュー」アンカーで
  // 内部リンクを降らせ、menuクラスタの順位を押し上げる。markdownを編集せずレンダリング層で
  // 勝ちクラスタの票を集約する（SEOプレイブック §A 内部リンク集中の実装）。
  if (slug.endsWith('-kodzure-koryaku')) {
    const chain = slug.replace(/-kodzure-koryaku$/, '');
    const name = CHAIN_DISPLAY_NAMES[chain];
    if (!name || !CHAINS_WITH_KIDS_MENU.has(chain)) return [];
    return [
      {
        href: `/article/${chain}-kids-menu`,
        title: `${name}のキッズメニューは何歳から？値段・年齢別ガイド`,
        description: `${name}のキッズメニューの値段・対象年齢・アレルゲン対応と、子どもに人気の取り分けメニューを解説。`,
        eyebrow: '同じお店のメニュー',
      },
      {
        href: '/article/kids-menu-chain-15-hikaku',
        title: '子連れOKチェーン店のキッズメニュー比較15選',
        description: '主要ファミレス・チェーンのキッズメニューを価格/対象年齢/アレルゲンで一覧比較。',
        eyebrow: 'チェーン比較',
      },
    ];
  }

  if (!isKidsMenu && !isBabyChair) return [];

  const chain = slug.replace(/-(kids-menu|baby-chair)$/, '');
  const name = CHAIN_DISPLAY_NAMES[chain];
  const links: HubLink[] = [];

  // 1) 同じチェーンの姉妹記事（両記事が実在するペアのみ）
  if (name) {
    if (isKidsMenu) {
      links.push({
        href: `/article/${chain}-baby-chair`,
        title: `${name}のベビーチェア・子ども椅子はある？`,
        description: `${name}にベビーチェアやお座敷席はある？月齢別の入店のしやすさをチェック。`,
        eyebrow: '同じお店の設備',
      });
    } else {
      links.push({
        href: `/article/${chain}-kids-menu`,
        title: `${name}のキッズメニュー・取り分けガイド`,
        description: `${name}にキッズメニューはある？子どもに人気の取り分けと年齢別の食べさせ方。`,
        eyebrow: '同じお店のメニュー',
      });
    }
  }

  // 2) 比較ハブ
  if (isKidsMenu) {
    if (!THEME_PARK_CHAINS.has(chain)) {
      links.push({
        href: '/article/kids-menu-chain-15-hikaku',
        title: '子連れOKチェーン店のキッズメニュー比較15選',
        description: '主要ファミレス・チェーンのキッズメニューを価格/対象年齢/アレルゲンで一覧比較。',
        eyebrow: 'チェーン比較',
      });
      links.push({
        href: '/article/kids-menu-nansai-kara-hayami',
        title: '子供メニューは何歳から？早見表',
        description: 'ファミレス各社の年齢制限・無料/有料を0-6歳の早見表でまとめてチェック。',
        eyebrow: '早見表',
      });
    }
  } else {
    links.push({
      href: '/article/gaishoku-baby-chair-matome',
      title: '子連れOKチェーンのベビーチェア完全まとめ',
      description: '外食チェーン33店のベビーチェア事情を横断比較。何ヶ月から・タイプ・確保のコツ。',
      eyebrow: 'チェーン横断',
    });
    links.push({
      href: '/article/baby-chair-ranking',
      title: '自宅用ベビーチェア 買ってよかった10選',
      description: '外出先でベビーチェアを探すなら、自宅にも1台。0-6歳で長く使える定番を比較。',
      eyebrow: '自宅用に',
    });
  }

  // 統合で転送になった姉妹記事は、転送先を直接指す。凍結中・測定中の面は判定まで変えない。
  const direct = LINK_HOLD_SLUGS.has(slug)
    ? links
    : links.map((l) => {
        const to = ARTICLE_REDIRECT_TO.get(l.href.replace('/article/', ''));
        return to ? { ...l, href: `/article/${to}` } : l;
      });

  // 自分自身へのリンクは除外
  return direct.filter((l) => !l.href.endsWith(`/${slug}`));
}

// ----------------------------------------------------------------------
// 同ジャンル他チェーン比較（回遊モジュール）
// ----------------------------------------------------------------------

/**
 * チェーン定義。slugの表記ゆれ（kurasushi / kura-sushi 等）は aliases で吸収する。
 * genres は複数所属可（例: バーミヤンはファミレスと中華の両方で比較される）。
 */
type RivalChain = {
  name: string;
  genres: string[];
  /** 記事slugの stem 候補。先に見つかったものを使う。 */
  aliases: string[];
};

const RIVAL_CHAINS: RivalChain[] = [
  // 回転寿司
  { name: 'くら寿司', genres: ['kaitenzushi'], aliases: ['kurasushi', 'kura-sushi'] },
  { name: 'スシロー', genres: ['kaitenzushi'], aliases: ['sushiro'] },
  { name: 'はま寿司', genres: ['kaitenzushi'], aliases: ['hamasushi', 'hama-sushi'] },
  { name: 'かっぱ寿司', genres: ['kaitenzushi'], aliases: ['kappa-sushi'] },
  { name: '魚べい', genres: ['kaitenzushi'], aliases: ['uobei'] },
  { name: 'がってん寿司', genres: ['kaitenzushi'], aliases: ['gatten-sushi'] },
  { name: 'すし銚子丸', genres: ['kaitenzushi'], aliases: ['choushimaru'] },
  // ファミレス
  { name: 'ガスト', genres: ['famires'], aliases: ['gusto'] },
  { name: 'サイゼリヤ', genres: ['famires'], aliases: ['saizeriya', 'saize'] },
  { name: 'バーミヤン', genres: ['famires', 'chuka'], aliases: ['bamiyan'] },
  { name: 'ジョナサン', genres: ['famires'], aliases: ['jonathan'] },
  { name: 'デニーズ', genres: ['famires'], aliases: ['dennys', 'denny-s'] },
  { name: 'ココス', genres: ['famires'], aliases: ['cocos'] },
  { name: 'ロイヤルホスト', genres: ['famires'], aliases: ['royal-host'] },
  { name: 'びっくりドンキー', genres: ['famires'], aliases: ['bikkuri-donkey'] },
  { name: 'ビッグボーイ', genres: ['famires'], aliases: ['bigboy'] },
  { name: 'ブロンコビリー', genres: ['famires'], aliases: ['bronco-billy'] },
  { name: 'フライングガーデン', genres: ['famires'], aliases: ['flying-garden'] },
  { name: 'さわやか', genres: ['famires'], aliases: ['sawayaka'] },
  { name: 'ステーキガスト', genres: ['famires'], aliases: ['steakgusto', 'steak-gusto'] },
  { name: 'ステーキ宮', genres: ['famires'], aliases: ['steak-miya'] },
  // カフェ・喫茶
  { name: 'コメダ珈琲店', genres: ['cafe'], aliases: ['komeda'] },
  { name: '星乃珈琲店', genres: ['cafe'], aliases: ['hoshino'] },
  { name: 'スターバックス', genres: ['cafe'], aliases: ['starbucks'] },
  { name: 'ドトール', genres: ['cafe'], aliases: ['doutor'] },
  { name: 'タリーズコーヒー', genres: ['cafe'], aliases: ['tullys-coffee'] },
  { name: '上島珈琲店', genres: ['cafe'], aliases: ['ueshima-coffee'] },
  { name: 'サンマルクカフェ', genres: ['cafe'], aliases: ['sanmarc-cafe'] },
  { name: 'ベローチェ', genres: ['cafe'], aliases: ['veloce'] },
  { name: 'むさしの森珈琲', genres: ['cafe'], aliases: ['musashinomori-coffee'] },
  // バーガー・ファストフード
  { name: 'マクドナルド', genres: ['burger'], aliases: ['mcdonalds'] },
  { name: 'モスバーガー', genres: ['burger'], aliases: ['mos-burger'] },
  { name: 'バーガーキング', genres: ['burger'], aliases: ['burger-king'] },
  { name: 'ケンタッキー', genres: ['burger'], aliases: ['kfc'] },
  { name: 'フレッシュネスバーガー', genres: ['burger'], aliases: ['freshness-burger'] },
  { name: 'ゼッテリア', genres: ['burger'], aliases: ['zetteria'] },
  // うどん・そば
  { name: '丸亀製麺', genres: ['udon'], aliases: ['marukame', 'marugame'] },
  { name: 'はなまるうどん', genres: ['udon'], aliases: ['hanamarudon', 'hanamaru-udon'] },
  { name: '資さんうどん', genres: ['udon'], aliases: ['sukesan-udon'] },
  { name: '山田うどん食堂', genres: ['udon'], aliases: ['yamada-udon'] },
  // 牛丼・定食
  { name: 'すき家', genres: ['gyudon'], aliases: ['sukiya'] },
  { name: '松屋', genres: ['gyudon'], aliases: ['matsuya'] },
  { name: '吉野家', genres: ['gyudon'], aliases: ['yoshinoya'] },
  { name: 'なか卯', genres: ['gyudon'], aliases: ['nakau'] },
  { name: 'やよい軒', genres: ['gyudon'], aliases: ['yayoiken'] },
  { name: '大戸屋', genres: ['gyudon'], aliases: ['ootoya'] },
  { name: 'まいどおおきに食堂', genres: ['gyudon'], aliases: ['maido-ookini-shokudo'] },
  // 中華・ラーメン
  { name: '餃子の王将', genres: ['chuka'], aliases: ['ohsho'] },
  { name: '日高屋', genres: ['chuka', 'ramen'], aliases: ['hidakaya'] },
  { name: '幸楽苑', genres: ['chuka', 'ramen'], aliases: ['kourakuen'] },
  { name: '一蘭', genres: ['ramen'], aliases: ['ichiran'] },
  { name: '天下一品', genres: ['ramen'], aliases: ['tenkaippin'] },
  { name: '丸源ラーメン', genres: ['ramen'], aliases: ['marugen-ramen'] },
  // 焼肉・しゃぶしゃぶ
  { name: '焼肉きんぐ', genres: ['yakiniku'], aliases: ['yakiniku-king'] },
  { name: '牛角', genres: ['yakiniku'], aliases: ['gyukaku'] },
  { name: '安楽亭', genres: ['yakiniku'], aliases: ['anrakutei'] },
  { name: 'しゃぶ葉', genres: ['yakiniku'], aliases: ['shabuyo', 'shabuyou'] },
  { name: 'しゃぶしゃぶ温野菜', genres: ['yakiniku'], aliases: ['onyasai'] },
  // 和食
  { name: '華屋与兵衛', genres: ['washoku'], aliases: ['hanaya-yohei'] },
  { name: '和食さと', genres: ['washoku'], aliases: ['washoku-sato'] },
  { name: '夢庵', genres: ['washoku'], aliases: ['yumean'] },
  { name: 'ゆず庵', genres: ['washoku'], aliases: ['yuzuan'] },
  { name: 'かごの屋', genres: ['washoku'], aliases: ['kagonoya'] },
  { name: '味の民芸', genres: ['washoku'], aliases: ['ajino-mingei'] },
  { name: 'ばんどう太郎', genres: ['washoku'], aliases: ['bandotaro'] },
];

const GENRE_LABELS: Record<string, string> = {
  kaitenzushi: '回転寿司',
  famires: 'ファミレス',
  cafe: 'カフェ・喫茶',
  burger: 'ハンバーガー・ファストフード',
  udon: 'うどん',
  gyudon: '牛丼・定食',
  chuka: '中華',
  ramen: 'ラーメン',
  yakiniku: '焼肉・しゃぶしゃぶ',
  washoku: '和食',
};

/** 条件サフィックス → 表示ラベル。 */
const RIVAL_SUFFIXES: Record<string, string> = {
  'kids-menu': 'キッズメニュー',
  'kodzure-koryaku': '子連れ攻略',
  'baby-chair': 'ベビーチェア',
  'morning-kosodate': 'モーニング',
  'rinyushoku-mochikomi': '離乳食持ち込み',
  'koshitsu': '個室',
  'stroller': 'ベビーカー',
};

/** 「同ジャンル他チェーン比較」の見出し情報つき戻り値。 */
export type GenreRivalBlock = {
  heading: string;
  links: HubLink[];
};

/**
 * チェーン×条件記事から、同ジャンルの他チェーン×同条件記事への回遊リンクを返す。
 *
 * 読者は「くら寿司かスシローか」をまさに比較検討しているので、同条件の
 * 競合チェーン記事への直行導線は回遊（=AdSenseのPV）とサイト内クラスタ評価の両方に効く。
 * 同条件の記事が無いチェーンは、その子連れ攻略記事（-kodzure-koryaku）で代替する。
 *
 * @param slug 現在の記事slug
 * @param existingSlugs 実在するインデックス可能な記事slug集合（noindexは除外済みで渡す）
 */
export function getGenreRivalLinks(
  slug: string,
  existingSlugs: Set<string>,
): GenreRivalBlock | null {
  const m = slug.match(
    /^(.+)-(kids-menu|kodzure-koryaku|baby-chair|morning-kosodate|rinyushoku-mochikomi|koshitsu|stroller)$/,
  );
  if (!m) return null;
  const [, stem, suffix] = m;

  const self = RIVAL_CHAINS.find((c) => c.aliases.includes(stem));
  if (!self) return null;

  // モーニングだけはジャンルをまたいで「モーニングをやっている店」同士で比較する
  // （その場合も同ジャンルの競合を先頭に出す：コメダ→星乃が最優先）
  const isMorning = suffix === 'morning-kosodate';
  const sameGenre = (c: RivalChain) => c.genres.some((g) => self.genres.includes(g));
  const rivals = RIVAL_CHAINS.filter((c) => {
    if (c === self) return false;
    if (isMorning) return true;
    return sameGenre(c);
  }).sort((a, b) => Number(sameGenre(b)) - Number(sameGenre(a)));

  const links: HubLink[] = [];
  for (const rival of rivals) {
    // 同条件の記事を最優先、無ければ子連れ攻略記事で代替
    // （モーニングは「モーニング記事があるチェーン」同士でのみ比較し、代替はしない）
    const candidates = [
      ...rival.aliases.map((a) => `${a}-${suffix}`),
      ...(suffix !== 'kodzure-koryaku' && !isMorning
        ? rival.aliases.map((a) => `${a}-kodzure-koryaku`)
        : []),
    ];
    const found = candidates.find((s) => existingSlugs.has(s));
    if (!found) continue;
    const foundSuffix = found.endsWith(`-${suffix}`) ? suffix : 'kodzure-koryaku';
    const label = RIVAL_SUFFIXES[foundSuffix];
    links.push({
      href: `/article/${found}`,
      title: `${rival.name}の${label}`,
      description:
        foundSuffix === suffix
          ? `${rival.name}の${label}事情を同じ目線でチェック。`
          : `${rival.name}の子連れ事情（設備・メニュー・取り分け）をまとめてチェック。`,
      eyebrow: GENRE_LABELS[rival.genres[0]] ?? 'チェーン比較',
    });
    if (links.length >= 4) break;
  }

  if (links.length < 2) return null;

  return {
    heading: isMorning
      ? 'モーニングを他チェーンと比べる'
      : `${GENRE_LABELS[self.genres[0]] ?? ''}チェーンの${RIVAL_SUFFIXES[suffix]}を比べる`,
    links,
  };
}
