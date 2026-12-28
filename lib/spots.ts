/**
 * 47都道府県の子連れおすすめスポットデータ。
 *
 * 方針:
 * - 全国的に知名度の高い、閉業リスクの低い大型施設/公園を中心にキュレーション
 * - 各スポットに年齢適性・屋内/屋外・ざっくりカテゴリを付与
 * - Plan/記事ページで area が絞られているときに具体的な場所を提示する用途
 * - いこーよ等の情報サイトを参考に、「2026年時点で営業していると思われる」代表的な場所に絞る
 * - 住所・電話番号は意図的に持たない（変更リスクがあるため）。
 *   ユーザーは公式サイトで必ず最新情報を確認する前提。
 */

import type { AreaSlug } from './area';
import { KID_REPORTS } from './kid-reports';
import { SPOT_FACILITIES } from './spot-facilities';
import {
  FACILITY_KEYS,
  RESTAURANT_AMENITY_EVIDENCE,
  RESTAURANT_VENUE,
  type AmenityEvidenceMap,
} from './spot-restaurant-amenities';
import { SPOT_VERIFICATION } from './spot-verification-data';
import { SPOT_SEASON, type SpotSeasonWindow } from './spot-season';
import { getSpotParking, type SpotParking } from './spot-parking';
import { getSpotPlayground, type SpotPlayground } from './spot-playground';
import { SPOT_OFFICIAL_URLS } from './spot-official-urls';
import { SPOT_ACCESS, SPOT_ACCESS_BY_SLUG } from './spot-access';
import { resolveStationSlugByName } from './all-stations';
import { SPOTS_EXTRA } from './spots-extra';
import { BUNDLED_SPOT_OVERRIDES, mergeSpot, type SpotOverridesMap } from './spot-overrides';

export type SpotCategory =
  | 'zoo'          // 動物園
  | 'aquarium'     // 水族館
  | 'park'         // 公園・大型緑地
  | 'museum'       // 博物館・科学館
  | 'amusement'    // 遊園地・テーマパーク
  | 'indoor'       // 屋内遊戯施設（雨の日）
  | 'farm'         // 牧場（動物ふれあい・乳搾り）
  | 'harvest'      // 農場・農園（芋掘り・栗拾い・果物狩り・きのこ狩りなどの収穫体験）
  | 'seasonal'     // 観光スポット（洞窟・温泉街・寺社・展望など）
  | 'restaurant';  // 子連れOKレストラン

export type SpotPlace = 'indoor' | 'outdoor' | 'mixed';

export type AgeTag = '0-1' | '2-3' | '4-6';

/** 公園内の遊具タイプ（park カテゴリで使うタグ）。 */
export type PlaygroundFeature =
  | 'large-slide'   // 大型滑り台（ジャンボ滑り台）
  | 'long-slide'    // ロングすべり台/ローラーすべり台（50m〜）
  | 'fuwafuwa'      // ふわふわドーム/エアトランポリン
  | 'athletic'      // アスレチック・複合遊具
  | 'tarzan'        // ターザンロープ/ジップライン
  | 'climbing'      // クライミングウォール/ボルダリング
  | 'spider-net'    // クモの巣ネット/ロープジム
  | 'swing'         // 大型ブランコ
  | 'sandbox'       // 砂場
  | 'bbq'           // BBQエリア
  | 'cycling'       // サイクリングコース/レンタサイクル
  | 'mini-train';   // 子供向けミニ電車

/**
 * 運営者が実際に子連れで訪問して記録した一次情報レポート。
 * ※ここに入れるのは運営者ながみーの実体験のみ。公開情報・口コミは混ぜない。
 * UI では「運営者が訪問して確認」バッジ付きで表示する。
 */
export type KidReport = {
  /** 情報の出どころ。'visited' = 運営者が実際に子連れで訪問して確認 */
  source: 'visited';
  /**
   * 以下は任意。**覚えていない項目は埋めない**のが原則。
   * 全項目必須にしていたため「行ったが一部しか覚えていない」施設を記録できず、
   * 埋めようとすると推測を書くことになる（架空の施設情報を載せた過去の事故と同じ道）。
   * 描画側は値のある項目だけを出す。
   */
  /** 訪問した時期の子の年齢感（例: '1歳ごろ', '0歳の散歩〜4歳'） */
  visitAge?: string;
  /** ベビーカー動線（押しやすさ・押しにくい場所・置き場・館内可否など） */
  strollerNote?: string;
  /** 土日の混雑と、空いている狙い目の時間帯 */
  crowdNote?: string;
  /** おむつ替え・授乳ができる場所 */
  diaperNote?: string;
  /** 実際に過ごせた滞在時間の目安 */
  stayNote?: string;
  /** ヒヤッとした点・年齢的に注意したい場所 */
  cautionNote?: string;
};

/**
 * このスポットの情報を最後に確認した記録。
 * lib/spot-verification-data.ts から name 一致で自動マージされる（生成元は
 * spot-facilities.ts の公式裏取りと kid-reports.ts の実訪問記録）。
 * 記録が無い＝未確認。UI では未確認と正直に出す（推測日を入れない）。
 */
export type SpotVerification = {
  /** 確認した日（YYYY-MM-DD） */
  verifiedAt: string;
  /** official = 公式サイト/自治体公式で裏取り / visited = 運営者が実際に訪問 */
  method: 'official' | 'visited';
  /** 補足（任意） */
  note?: string;
};

export type Spot = {
  name: string;
  /**
   * URL slug の固定値。ふつうは持たない（spotToSlug が name・市区町村から作る）。
   * 上書きで別の施設に差し替わった枠だけ、name を差し替え後に直しても URL が変わらないようにここへ入れる
   * （このファイル末尾の「差し替え枠の名寄せ」を参照）。手で書かない。
   */
  slug?: string;
  category: SpotCategory;
  place: SpotPlace;      // 屋内なら雨天OK
  ages: AgeTag[];        // 特に楽しめる年齢層
  city?: string;         // 市区町村（ざっくり）
  note?: string;         // 一言メモ（30-50文字）
  /**
   * 差し替え用の hero 画像（URL または /img/... のサイト内パス）。
   * admin（/admin/spots/edit）でアップロード/URL指定。未指定はカテゴリ自動画像。
   * @deprecated images[0] に統合。後方互換のため残す（images が無ければ image を使う）。
   */
  image?: string;
  /**
   * 差し替え画像（最大3枚）。images[0]=hero、images[1]=中段、images[2]=下段に分散表示。
   * admin（/admin/spots/edit）でアップロード/URL指定。未指定はカテゴリ自動画像。
   */
  images?: string[];
  /**
   * 画像の種別（§5-1 画像ポリシー）。実在施設のAI偽写真リスク管理のため、
   * 全画像に種別・出典を持たせる。未指定＝カテゴリ自動画像（＝イメージ扱い）。
   * - 実写: 運営/取材の実写   - 提供: 施設/自治体提供   - streetview: SV埋め込み
   * - UGC: 投稿写真（P1-8b, 「みんなの写真 / by ニックネーム」）  - イメージ: AI/素材
   */
  imageKind?: '実写' | '提供' | 'streetview' | 'UGC' | 'イメージ';
  /** 画像の出典/クレジット（例: '◯◯市提供' / 'by ゆうママ'）。 */
  imageCredit?: string;
  /** 地図の検索語（施設名＋市区町村で建物が中央に来ないときだけ。住所など） */
  mapQuery?: string;
  /** カテゴリの表示名をスポット単位で差し替える（例: 喫茶店を「子連れOKカフェ」と表示）。絞り込みや集計は category のまま */
  categoryLabel?: string;
  budget?: 'free' | 'low' | 'mid' | 'high';  // 入園料目安
  /** トップ写真のすぐ下に出す注記（例: 家具・設備が掲載写真と異なる場合がある旨） */
  imageNote?: string;
  /** 「行く前に知っておきたいこと」の本文をスポット単位で差し替える（自動文が施設の実態に合わないとき） */
  preVisitNote?: string;
  /** ページの見出しで、名称をこの文字列の後ろで改行する（1行に収まる幅では改行しない）。name の先頭と一致させる */
  nameBreakAfter?: string;
  /** 「対象年齢」の表示をスポット単位で差し替える（例: '0歳〜12歳'）。絞り込みやタグは ages のまま */
  agesLabel?: string;
  /** 施設ページの見出し・表示名をスポット単位で差し替える（施設の希望があるときだけ。未指定なら共通の表示） */
  displayLabels?: {
    /** 基本情報の「対象年齢」の行を出さない */
    hideAges?: boolean;
    /** 年齢のタグと「年齢別の楽しみ方」の見出し（例: { '2-3': '1〜3歳' }）。絞り込みは ages のまま */
    ages?: Partial<Record<AgeTag, string>>;
    /** 「運営者のひとこと」の見出し */
    hiddenTip?: string;
    /** 「運営者のひとこと」の段落の区切り（未指定なら2文ずつの自動の区切り）。つなげると hiddenTip と同じ文になること */
    hiddenTipParagraphs?: string[];
    /** 料金詳細の「小学生」「幼児」の見出し */
    elementary?: string;
    preschool?: string;
    /** 公式サイトの表示（未指定ならURLのホスト名から www を外して出す） */
    officialUrl?: string;
  };
  /** 「料金の目安」の表示をスポット単位で差し替える（例: '〜1,500円'）。絞り込みは budget のまま */
  budgetLabel?: string;
  /** 「最寄り駅」の表示の後ろに（ ）で添える注記（例: '土日祝のみ市営バス運行あり'） */
  stationNote?: string;
  /**
   * 切り取り（16:9 の枠への cover）をしない画像の位置（images の添字・0始まり）。
   * 作品画像など、施設が「トリミング不可」と指定したものに使う。元の縦横比のまま全体を見せる。
   */
  imageNoCrop?: number[];
  /** 「持ち物のおすすめ」から外す商品のラベル（施設のルールに合わないもの。例: 靴下必須の施設で室内シューズ） */
  excludeRecommendedItems?: string[];
  /** 雨の日の表示を施設ごとに指定する（未指定は place から自動）。note は表示に補足として添える。 */
  rainyOverride?: { label: string; note?: string };
  /** 基本情報の「屋内/屋外」の表示を施設ごとに指定する（未指定なら place から決める）。 */
  placeLabelOverride?: string;
  // ---- Instagram人気アカウントから学んだ情報密度UP項目 ----
  pricing?: {
    adult?: string;      // '2,300円'
    /** 小学生と幼児を分けずに「子ども」1行で書く施設用（施設が年齢で料金を分けていないとき） */
    child?: string;
    elementary?: string; // '1,100円'
    preschool?: string;  // '400円（3歳以上）'
    infant?: string;     // '無料（3歳未満）'
  };
  /** 「料金詳細」の表の下に出す注記（別料金・ほかの区間の案内など。値があるときだけ） */
  pricingNote?: string;
  reservation?: 'required' | 'recommended' | 'none';  // 予約制の有無
  /**
   * 公式サイトURL（§P1-4）。詳細ページに「公式サイトで最新情報・料金を確認」の
   * 二次リンクを出す（予約アフィCTAの下＝アフィを取りこぼさない位置）。発リンクなので
   * rel="noopener"（sponsored は付けない=通常の引用リンク）。
   */
  officialUrl?: string;
  crowdLevel?: {
    weekday?: 'low' | 'mid' | 'high';
    holiday?: 'low' | 'mid' | 'high';
  };
  hiddenTip?: string;    // 穴場ポイント「予約制で混雑回避」「平日午前が狙い目」等
  /** hiddenTip を1段落あたり何文で区切るか（未指定は2文。大きい値で1段落にまとめる） */
  hiddenTipPer?: number;
  nearby?: string;       // 近隣セット提案「徒歩10分の海の中道海浜公園と1日セット」等
  /**
   * 「近くのスポット」に表示する slug を運営者が手動指定する上書き。
   * 指定すると自動算出（同駅/同区）より優先し、この順番で表示する。
   * admin（/admin/spots/edit）から施設ごとに選択できる。
   */
  nearbySlugs?: string[];
  /**
   * 「関連記事」の先頭に固定表示する記事 slug の手動指定。
   * 未指定分は従来の年齢帯マッチで自動補完する（合計6件）。
   */
  relatedArticleSlugs?: string[];
  /**
   * 年齢別の楽しみ方の個別上書き。未指定の年齢はカテゴリ共通の自動文を使う。
   * admin（/admin/spots/edit）から施設ごとに編集できる。
   */
  ageGuide?: {
    '0-1'?: string;
    '2-3'?: string;
    '4-6'?: string;
  };
  /**
   * 「混雑を避けるコツ」の本文上書き。未指定なら crowdLevel / reservation /
   * hiddenTip から自動生成（lib/spot-narratives.ts buildCrowdAvoidanceText）。
   * admin（/admin/spots/edit）から施設ごとに編集できる。
   */
  crowdTips?: string;
  /**
   * 「アクセスのコツ」の本文上書き。未指定なら nearestStation / walkMinutes /
   * place / category から自動生成（buildAccessTipsText）。
   * admin（/admin/spots/edit）から施設ごとに編集できる。
   */
  accessTips?: string;
  /**
   * よくある質問（FAQ）の個別追加・上書き。
   * 指定したものは自動生成のFAQより前に表示する（同じ質問は自動生成側を抑制）。
   * admin から施設固有のQ&A（例:「ペットは入れる？」）を足せる。
   */
  faq?: Array<{ q: string; a: string }>;
  /**
   * true のとき faq を「完成版」として扱い、自動生成FAQを一切追加しない。
   * admin で FAQ を読み込んで編集・削除したスポットに付与し、削除が確実に効くようにする。
   */
  faqComplete?: boolean;
  /**
   * 「このスポットを軸にした1日の流れ」を施設の案内どおりの内容に差し替える。
   * 指定すると自動生成（近くの店・別スポットへの移動）を使わない。無料掲載の施設から依頼があったときだけ入れる。
   */
  dayPlanOverride?: {
    intro: string;
    steps: Array<{ slot: string; icon: string; title: string; note?: string }>;
  };
  popular?: boolean;     // エディターが「ママに人気」として推すスポット（トップページ表示用）
  ward?: string;         // 東京23区の区名（例: '中野区'）、その他市区町村
  /** TOKYO_RESTAURANTS にあるが東京ではない店の都道府県（URL の slug は 'tokyo' のまま。ページの地域表示・近隣イベント用）。 */
  areaSlug?: AreaSlug;
  // レストラン向けフラグ
  strollerAccess?: boolean;  // ベビーカー入店可
  babyChair?: boolean;       // ベビーチェア完備
  kidsMenu?: boolean;        // キッズメニューあり
  privateRoom?: boolean;     // 個室あり
  babyFood?: boolean;        // 離乳食持ち込みOK / 提供あり
  /** 座敷・小上がりあり（privateRoom＝個室とは別）。公式に記載があるときだけ true にする */
  zashiki?: boolean;
  /**
   * 営業時間・定休日（公式の記載どおりの短い文。例: '月〜土 10:00〜17:00（LO 16:30）・日祝定休'）。
   * スポットページの「基本情報」に、値があるときだけ出す。
   */
  businessHours?: string;
  /**
   * 喫煙の扱い（公式に記載があるときだけ）。'no-smoking'=全席禁煙 / 'separated'=分煙（喫煙室・喫煙席あり）/ 'allowed'=喫煙可。
   * 「基本情報」に値があるときだけ出す。
   */
  smoking?: 'no-smoking' | 'separated' | 'allowed';
  /**
   * その店自身の予約ページURL（公式の予約フォーム・LINE予約・ホットペッパー等の**その店の個別ページ**）。
   * restaurant のスポットページは、これがあるときだけ予約導線を出す（無ければ出さない）。
   * 一般の検索結果・特集一覧（他店が並ぶページ）のURLは入れない。
   */
  reservationUrl?: string;
  /**
   * restaurant の種別（lib/spot-restaurant-amenities.ts の RESTAURANT_VENUE から name 一致でマージ）。
   * shop=個別店 / chain=チェーン総称 / complex=商業施設・飲食店の集まり。complex はテナント単位の設備を表示しない。
   */
  venueType?: 'shop' | 'chain' | 'complex';
  /**
   * restaurant の設備ごとの出典（公式サイト・公式SNS・店からの回答・公式裏取り台帳）。
   * restaurant のページは、出典がある設備だけを表示する（lib/spot-restaurant-amenities.ts の gateRestaurantAmenities）。
   */
  amenityEvidence?: import('./spot-restaurant-amenities').AmenityEvidenceMap;
  // ---- 夏季向けフラグ ----
  /** 水遊び可（じゃぶじゃぶ池/噴水/プール/水族館タッチプール等） */
  waterPlay?: boolean;
  /** 無料の水遊び場（じゃぶじゃぶ池等、入園料/利用料が0円） */
  freeWaterPlay?: boolean;
  /** 真夏に涼しい屋内（冷房完備、外気と遮断された施設） */
  summerCool?: boolean;
  /** 屋外の噴水/水場/水深目安（10-30cm等の浅瀬）。waterPlay=true で使う補助情報 */
  waterDepth?: string;
  // ---- 子連れ向け必須設備情報 ----
  /**
   * 子連れで訪問する前に必ず知りたい設備情報。
   * UI ではどの施設にも統一して表示し、未確認なら「公式サイトでご確認ください」と注記する。
   * 'yes' = あり、'no' = なし、未指定 = 未確認（unknown 扱い）
   */
  facilities?: {
    /** 多目的トイレ/ベビーカーで入れるトイレ */
    bathroom?: 'yes' | 'no';
    /** おむつ替えシート/台 */
    diaperChange?: 'yes' | 'no';
    /** 授乳室・授乳スペース */
    nursingRoom?: 'yes' | 'no';
    /** 屋内のキッズスペース/プレイエリア */
    kidsSpace?: 'yes' | 'no';
    /** ベビーカー貸出（無料/有料問わず） */
    strollerRental?: 'yes' | 'no';
    /** 補足メモ（「2階のみ」「土日は予約優先」など、運営者が現地で確認した一言） */
    note?: string;
  };
  // ---- 駅近フラグ（A+B：駅×施設の橋渡し）----
  /**
   * 最寄り駅 slug（lib/tokyo-stations.ts / kansai-stations.ts /
   * kanagawa-stations.ts / saitama-chiba-stations.ts のいずれか）。
   * 駅ページから「近隣のおでかけスポット」セクションで参照される。
   */
  nearestStation?: string;
  /** 最寄り駅からの徒歩分数（公式情報・取材記事ベース） */
  walkMinutes?: number;
  /** 徒歩分数を「約N分」と表示する（公式が「徒歩約N分」と書いている場合。SPOT_ACCESS の walkApprox から入る） */
  walkApprox?: boolean;
  // ---- 公園遊具タグ ----
  /**
   * 公園内に設置されている遊具タイプ。park カテゴリで使うフラグ。
   * - large-slide: 大型滑り台（ジャンボ滑り台/巨大滑り台）
   * - long-slide: ロングすべり台（ローラー含む50m〜）
   * - fuwafuwa: ふわふわドーム/エアトランポリン
   * - athletic: アスレチック（複合遊具）
   * - tarzan: ターザンロープ/ジップライン
   * - climbing: クライミングウォール/ボルダリング
   * - spider-net: クモの巣ネット/ロープジム
   * - swing: ブランコ（複数または大型）
   * - sandbox: 砂場
   * - bbq: BBQエリア
   * - cycling: サイクリングコース/レンタサイクル
   * - mini-train: 子供向けミニ電車・パークトレイン
   */
  playgroundFeatures?: PlaygroundFeature[];
  // ---- 運営者の一次情報（実際に子連れで訪問して記録）----
  kidReport?: KidReport;
  /**
   * 情報の最終確認記録。SPOT_VERIFICATION から name 一致でマージされる。
   * ※ここに入れておくことで、spot-overrides で表示名を変えても鮮度判定が外れない
   *   （name をキーに描画時に引くと、名前を変えた瞬間に「未確認」に化ける）。
   */
  verification?: SpotVerification;
  /**
   * 季節営業の会期。SPOT_SEASON から name 一致でマージされる（lib/spot-season.ts）。
   *
   * ※じゃぶじゃぶ池・区民プール・ふれあい農園のように「毎年ある」かつ「会期がある」施設は、
   *   spots（永続・会期なし）と events（単発・会期あり）のどちらにも収まらず、
   *   従来は会期が note の自然文に散っていた（2026-08-19 に舎人公園で2025年の会期が
   *   残ったままになる事故が発生）。会期はここ一箇所に年つきで持ち、本文・FAQ には直書きしない。
   */
  season?: SpotSeasonWindow[];
  /**
   * 駐車場。SPOT_PARKING から name 一致でマージされる（lib/spot-parking.ts）。
   *
   * ※駐車場の台数・時間・料金は従来 記事本文に直書きされ、同じ施設の同じ事実が
   *   最大19本に複製されていた（2026-08-20 の監査）。直すたびに全複製を grep する
   *   必要があり必ず取りこぼすため、事実はデータ層に一本化して表示はここから生成する。
   *   exists は boolean だけでなく 'unknown' を取る（「確認できていない」を
   *   「ある」に倒さないため）。
   */
  parking?: SpotParking;
  /**
   * 遊具・アスレチック（公式確認）。SPOT_PLAYGROUND から name 一致でマージされる（lib/spot-playground.ts）。
   * playgroundFeatures（タグ）と違い、どこに・どんな遊具が・何歳向けかを公式記載の範囲で持つ。
   */
  playground?: SpotPlayground;
  /**
   * 期間限定の告知（例: イベント開催で噴水が終日停止）。
   *
   * until（YYYY-MM-DD）を過ぎたら描画しない。恒久の本文に「◯月◯日まで停止」と
   * 書き足すと、期間が終わったあとに誰も消さず古い注意書きが residue として残る。
   * 期限を持たせて自動で消えるようにするのが、確認日と同じ考え方。
   */
  notice?: {
    /** 表示文。いつからいつまでかを文中にも書く */
    text: string;
    /** この日を過ぎたら表示しない（YYYY-MM-DD） */
    until: string;
    /** 出どころ（施設公式など） */
    source?: string;
  };
};

/** 47都道府県分のスポットマップ。不足県は一般的な推奨のみ。 */
export const SPOTS: Partial<Record<AreaSlug, Spot[]>> = {
  // ===== 北海道・東北 =====
  hokkaido: [
    {
      name: '旭山動物園', category: 'zoo', place: 'outdoor', ages: ['0-1', '2-3', '4-6'], city: '旭川市', note: '行動展示で動物の動きが間近、雪の中のペンギン散歩も有名', budget: 'low',
      pricing: { adult: '1,000円', elementary: '無料（中学生以下）', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: '冬季（12-3月）限定のペンギン散歩は11時・14時半頃、開始30分前に場所取り推奨',
      popular: true,
      facilities: {
        bathroom: 'yes',
        diaperChange: 'yes',
        nursingRoom: 'yes',
        strollerRental: 'yes',
      },
    },
    {
      name: '札幌市円山動物園', category: 'zoo', place: 'mixed', ages: ['2-3', '4-6'], city: '札幌市', note: '屋内展示も多く悪天候でも遊べる', budget: 'low',
      pricing: { adult: '800円', elementary: '無料（中学生以下）', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '屋内展示多く冬・雨の日でも楽しめる。円山公園（桜の名所）と徒歩5分',
    },
    {
      name: 'のぼりべつクマ牧場', category: 'zoo', place: 'outdoor', ages: ['4-6'], city: '登別市', note: 'ロープウェイで山頂へ、ヒグマに餌やり体験', budget: 'mid',
      // 2026-10-02 公式で確認: 大人3,200円・小人（4歳〜小学6年）1,600円（ロープウェイ往復込）・3歳以下無料
      pricing: { adult: '3,200円（ロープウェイ込）', elementary: '1,600円', preschool: '1,600円（4歳以上）', infant: '無料（3歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '登別温泉と組み合わせて1泊コース。天気悪いとロープウェイ運休の可能性あり、事前確認を',
    },
    {
      name: 'サンピアザ水族館', category: 'aquarium', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '札幌市', note: '駅直結、コンパクトで小さい子も疲れない', budget: 'low',
      // 2026-10-02 公式で確認: 大人（高校生以上）1,200円・子供（3歳以上中学生まで）400円
      pricing: { adult: '1,200円', elementary: '400円', preschool: '400円（3歳以上）', infant: '無料（2歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '新さっぽろ駅直結、1時間で回れる手頃なサイズ。小さい子連れで疲れない',
      summerCool: true,
      waterPlay: true,
    },
    {
      name: '北海道こどもの国', category: 'park', place: 'mixed', ages: ['2-3', '4-6'], city: '砂川市', note: '世界の七不思議を再現した遊具群', budget: 'free',
      pricing: { adult: '無料', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '入園無料、有料遊具（乗り物各100-200円）のみ任意。砂川ハイウェイオアシス隣接',
    },
  ],
  aomori: [
    {
      name: '浅虫水族館', category: 'aquarium', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '青森市', note: 'イルカショーとトンネル水槽', budget: 'low',
      // 2026-10-02 公式で確認: 一般1,200円・こども（高校生以下）無料（2025-04-01改定）
      pricing: { adult: '1,200円', elementary: '無料（高校生以下）', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '本州最北の水族館、イルカパフォーマンスは1日3回。青森駅から青い森鉄道で20分',
      summerCool: true,
      waterPlay: true,
    },
    {
      name: 'The Kids（ザ・キッズ）', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '青森市', note: '0歳から遊べる全天候型の室内遊び場。大型遊具で全身を使って遊べる', budget: 'low',
      summerCool: true,
    },
    {
      name: 'こどもはっち', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3'], city: '八戸市', note: '八戸市中心街にある、0歳〜就学前の親子向け屋内施設', budget: 'free',
      summerCool: true,
    },
    {
      name: '八食センター', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '八戸市', note: '約60店舗の市場。無料の遊具スペース「わんぱく広場」（市場棟2F・小2まで）と、忍者テーマの複合遊具がある有料の「くりやランド」（1歳〜小2は45分500円）を併設', budget: 'free', budgetLabel: 'わんぱく広場は無料／くりやランドは45分500円（1歳〜小2）',
      summerCool: true,
    },
    {
      name: '八戸公園（こどもの国）', category: 'amusement', place: 'outdoor', ages: ['2-3', '4-6'], city: '八戸市', note: '無料で遊べる遊園地。実際に使われた機関車・消防車の展示もある', budget: 'free',
    },
    {
      name: '新青森県総合運動公園', category: 'park', place: 'outdoor', ages: ['0-1', '2-3', '4-6'], city: '青森市', note: '無料の遊具広場に大型複合遊具。広々とした空間で乳幼児向け遊具も', budget: 'free',
      playgroundFeatures: ['athletic'],
    },
  ],
  iwate: [
    {
      name: '盛岡市動物公園 ZOOMO', category: 'zoo', place: 'outdoor', ages: ['2-3', '4-6'], city: '盛岡市', note: '自然豊かでゾウ・キリンも', budget: 'low',
      // 2026-10-02 公式で確認: 大人（高校生以上）1,000円・小中学生500円（料金区分は小学生以上）
      pricing: { adult: '1,000円', elementary: '500円', preschool: '無料（未就学児）', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '2023年リニューアルで体験型に進化、盛岡駅からバス35分',
    },
    {
      name: '岩手県立児童館 いわて子どもの森', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '一戸町', note: '雨の日・冬の屋内遊び場の定番', budget: 'free',
      pricing: { adult: '無料', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '入館完全無料、大型屋内遊具とアスレチック、雪国の冬に最適',
      summerCool: true,
    },
  ],
  miyagi: [
    {
      name: '仙台うみの杜水族館', category: 'aquarium', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '仙台市', note: 'イルカのダイナミックショーと三陸の海水槽', budget: 'mid',
      pricing: { adult: '2,400円', elementary: '1,200円', preschool: '700円（4歳以上）', infant: '無料（3歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: 'JR中野栄駅から徒歩15分、シャトルバスあり。イルカパフォーマンスは1日4-5回',
      summerCool: true,
      waterPlay: true,
    },
    {
      name: '八木山動物公園 フジサキの杜', category: 'zoo', place: 'outdoor', ages: ['2-3', '4-6'], city: '仙台市', note: '地下鉄でアクセス良好、アフリカ園が人気', budget: 'low',
      // 2026-10-02 公式で確認（料金表画像）: 一般（高校生以上）480円・小中学生120円・未就学児無料
      pricing: { adult: '480円', elementary: '120円（小・中学生）', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '地下鉄東西線八木山動物公園駅直結、駅からスムーズ。園内は坂多めベビーカー必須',
    },
    {
      name: '仙台市科学館', category: 'museum', place: 'indoor', ages: ['4-6'], city: '仙台市', note: '体験型展示で4歳以上が楽しめる', budget: 'low',
      // 2026-10-02 公式で確認: 一般550円・高校生320円・小中学生210円。公式の入館料ページにプラネタリウムの記載なし、最寄りは南北線旭ヶ丘駅
      pricing: { adult: '550円', elementary: '210円', preschool: '無料（未就学児）', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '地下鉄南北線旭ヶ丘駅から徒歩約5分。体験型展示は小学生以上がおすすめ',
      summerCool: true,
    },
  ],
  akita: [
    {
      name: '秋田市大森山動物園', category: 'zoo', place: 'outdoor', ages: ['2-3', '4-6'], city: '秋田市', note: 'ゾウ・キリンに近づける設計', budget: 'low',
      // 2026-10-02 公式で確認: 大人1,000円・高校生以下無料
      pricing: { adult: '1,000円', elementary: '無料（高校生以下）', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'キリンと近接できる数少ない動物園。秋田駅からバスで25分',
    },
    {
      name: '男鹿水族館 GAO', category: 'aquarium', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '男鹿市', note: '日本海の大水槽、シロクマも', budget: 'mid',
      pricing: { adult: '1,300円', elementary: '500円', preschool: '無料（未就学児）', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '日本海を望む絶景水族館、ホッキョクグマ「豪太」が人気',
      summerCool: true,
      waterPlay: true,
    },
  ],
  yamagata: [
    {
      name: '加茂水族館', category: 'aquarium', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '鶴岡市', note: 'クラゲ展示数世界一、幻想的で静か', budget: 'low',
      // 2026-10-02 公式で確認: 一般1,500円・小中学生500円・幼児無料
      pricing: { adult: '1,500円', elementary: '500円', preschool: '無料（未就学児）', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'クラゲ展示種類数世界一、ギネス記録、直径5mのクラゲ水槽が圧巻',
      popular: true,
      summerCool: true,
      waterPlay: true,
      facilities: {
        bathroom: 'yes',
        diaperChange: 'yes',
        nursingRoom: 'yes',
        strollerRental: 'yes',
      },
    },
  ],
  fukushima: [
    {
      name: 'アクアマリンふくしま', category: 'aquarium', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: 'いわき市', note: '海底トンネルと体験型展示が充実', budget: 'mid',
      pricing: { adult: '1,850円', elementary: '900円', preschool: '無料（未就学児）', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'タッチプール、海獣展示、屋外遊び場もあり一日遊べる',
      summerCool: true,
      waterPlay: true,
    },
    {
      name: 'スパリゾートハワイアンズ', category: 'amusement', place: 'indoor', ages: ['2-3', '4-6'], city: 'いわき市', note: '年中温水プール、雨天・冬もOK', budget: 'high',
      // 2026-10-02 公式で確認: 変動価格制。通常料金 大人（中学生以上）3,570円・小人2,250円・幼児（3歳以上）1,640円、10月の土日は大人4,120円
      pricing: { adult: '3,570円〜（変動価格）', elementary: '2,250円〜（変動価格）', preschool: '1,640円〜（3歳以上・変動価格）', infant: '無料（2歳以下）' },
      reservation: 'recommended',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: 'ウォーターパーク「ウォーターパーク パレス」は小さい子向けプールあり、温泉と組み合わせ1泊2日が王道',
      summerCool: true,
      waterPlay: true,
    },
  ],

  // ===== 関東（ibaraki/tochigi/gunma は下部に詳細版あり）=====
  saitama: [
    {
      name: '明治なるほどファクトリー坂戸', category: 'museum', place: 'indoor', ages: ['4-6'], city: '坂戸市',
      note: 'チョコレートの製造工程を学べる明治の工場見学。入館無料だが4歳未満は入場できないため、年齢の確認が要る。', budget: 'free',
      pricing: { adult: '入館無料', elementary: '入館無料', preschool: '入館無料（4歳以上）', infant: '4歳未満は入場不可' },
      reservation: 'required',
      crowdLevel: { weekday: 'mid', holiday: 'low' },
      hiddenTip: '対象は4歳以上で、4歳未満はきょうだいでも入場できない。平日のみ1日3回（9:40／11:30／14:00）・所要約80分。WEB予約は2名以上で、30日前の午前0時から受付が始まる',
      accessTips: '埼玉県坂戸市。土日祝は見学がなく平日のみです。下の子が4歳未満の場合は預け先を考えてから予約してください。',
    },
    {
      // 工場見学。通年・屋内・予約制で、季節に左右されない資産。
      name: 'グリコピア・イースト', category: 'museum', place: 'indoor', ages: ['2-3', '4-6'], city: '北本市',
      note: 'ポッキー＆プリッツの製造工程を見学できるグリコの企業ミュージアム。見学は無料で、所要70分の完全予約制。', budget: 'free',
      pricing: { adult: '見学無料（有料体験コーナーあり）', elementary: '見学無料', preschool: '見学無料', infant: '見学無料' },
      reservation: 'required',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: '対象は全年齢で0歳から見学人数に数える。子どもだけの見学は不可で大人の同伴が必要。土日祝はジャイアントポッキーのデコレーション体験（有料）がある',
      accessTips: '埼玉県北本市中丸9-55。完全予約制（2〜8名はWEB、9名以上は電話048-593-8811）。1日4回の入替制で、9:30／11:00／12:30／14:00の回に分かれています。',
    },
    {
      // 秋の味覚狩り面。イベント（会期もの）ではなく永続スポットとして持つ。
      // 芋掘りは毎年の季節営業なので、年ごとの日付ではなく「毎年◯月〜◯月」で表現する。
      name: '荒幡農園（川越いもほり）', category: 'harvest', place: 'outdoor', ages: ['2-3', '4-6'], city: '川越市',
      relatedArticleSlugs: ['imohori-chiba-saitama-ibaraki-kodzure'],
      note: '毎年9月中旬〜11月上旬に営業する川越のいも掘り農園。10:00〜16:00で、予約制なので当日行って掘れないということがない。', budget: 'low',
      reservation: 'required',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '予約制なので土日でも待ち時間が読める。駐車場あり、関越道 川越ICから5分。西武新宿線 南大塚駅から徒歩15〜20分',
      accessTips: '西武新宿線 南大塚駅 南口から徒歩15〜20分。車は関越自動車道 川越ICから5分で駐車場あり。畑は足元が土なので、ベビーカーより抱っこ紐が動きやすいです。',
    },
    {
      // 実験7（判定 2026-10-01、docs/experiments-active.md）の凍結面。判定後に category を 'harvest' へ移す
      name: '小松沢レジャー農園', category: 'seasonal', place: 'mixed', ages: ['2-3', '4-6'], city: '横瀬町',
      relatedArticleSlugs: ['imohori-chiba-saitama-ibaraki-kodzure'],
      note: '秩父・横瀬町の観光農園。椎茸狩りが通年の体験メニューとして用意されていて、他の収穫体験と組み合わせられる。', budget: 'low',
      reservation: 'recommended',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '公式に「日によっては営業していない場合がございます」と明記されているので、営業カレンダーの確認か電話（0494-24-0412）をしてから向かうこと',
      accessTips: '埼玉県秩父郡横瀬町大字横瀬1408。料金・営業時間は年により変わるため公式サイトで確認してください。',
    },
    {
      name: '@FARM（アット・ファーム）', category: 'harvest', place: 'mixed', ages: ['2-3', '4-6'], city: '川越市',
      relatedArticleSlugs: ['imohori-chiba-saitama-ibaraki-kodzure'],
      note: '川越でいちご狩り・さつまいも掘りができる農園。直売所とカフェが併設されていて、収穫のあとそのまま食事にできる。', budget: 'low',
      reservation: 'recommended',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '併設の @FARM Café（10:00〜17:00・L.O.16:15）で収穫後そのまま昼食にできる。直売所は9:00〜17:00、どちらも月曜定休（祝日なら翌火曜）',
      accessTips: '埼玉県川越市大字今福1043-3。駐車場あり。月曜定休（月曜が祝日の場合は翌日の火曜）なので、月曜の予定には入れないこと。',
    },
    {
      name: '東武動物公園', category: 'zoo', place: 'outdoor', ages: ['2-3', '4-6'], city: '宮代町', note: '動物園＋遊園地のハイブリッド', budget: 'mid',
      pricing: { adult: '1,900円（入園のみ）', elementary: '1,000円', preschool: '無料（未就学児）', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '動物園・遊園地・プール（夏季）の複合施設。0-3歳向けアトラクションも充実',
    },
    {
      name: '鉄道博物館', category: 'museum', place: 'indoor', ages: ['2-3', '4-6'], city: 'さいたま市', note: '実車展示と運転シミュレータ、雨天OK', budget: 'mid',
      pricing: { adult: '1,600円', elementary: '600円', preschool: '300円（3歳以上）', infant: '無料（2歳以下）' },
      reservation: 'recommended',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: 'てっぱく抽選（シミュレータ）は入館時にエントリー必須。D51運転台は常時体験可',
      summerCool: true,
    },
    {
      name: 'トーベ・ヤンソンあけぼの子どもの森公園', category: 'park', place: 'outdoor', ages: ['2-3', '4-6'], city: '飯能市', note: 'ムーミン童話の世界観を再現した無料公園', budget: 'free',
      pricing: { adult: '無料', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'キノコ型の小屋が点在する無料公園。春は桜、秋は紅葉。近所の隠れスポット',
      nearby: 'ムーミンバレーパークと合わせて1日',
    },
    {
      name: 'ムーミンバレーパーク', category: 'amusement', place: 'outdoor', ages: ['2-3', '4-6'], city: '飯能市', note: '湖畔のテーマパーク、散策も楽しい', budget: 'mid',
      pricing: { adult: '2,800円（1デーパス）', elementary: '1,600円', preschool: '無料（4歳未満）', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '入園無料（メッツァビレッジ側）、ムーミンバレーパークのみ有料。カフェ・ショップだけなら無料で楽しめる',
    },
    // ===== 商業施設・体験（埼玉）=====
    {
      name: 'ららぽーと富士見', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '富士見市', note: '東武東上線沿線最大級、屋内遊び場併設', budget: 'low',
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: 'モーリーファンタジー（屋内遊園地）とノエビアスタジアム（無料広場）',
      summerCool: true,
    },
    {
      name: 'コクーンシティ（さいたま新都心）', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: 'さいたま市', note: 'さいたま新都心駅直結', budget: 'low',
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'コクーン2のキッズエリアと授乳室、駅直結でベビーカー動線最良',
      summerCool: true,
    },
    {
      name: '西武園ゆうえんち', category: 'amusement', place: 'outdoor', ages: ['2-3', '4-6'], city: '所沢市', note: '昭和レトロな世界観、未就学児向け乗り物多数', budget: 'mid',
      pricing: { adult: '4,400円（1日券）', elementary: '3,300円', preschool: '2,200円（3歳以上）', infant: '無料（2歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '2021年リニューアル、ゴジラ・ザ・ライドは身長制限あり。小さい子向けエリアあり',
    },
    {
      name: '埼玉県こども動物自然公園', category: 'zoo', place: 'outdoor', ages: ['0-1', '2-3', '4-6'], city: '東松山市', note: 'カピバラとふれあい、コアラ展示', budget: 'low',
      pricing: { adult: '700円', elementary: '200円', preschool: '無料（未就学児）', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'カピバラ温泉（冬季）が大人気、彩ポッポ（園内バス）でラクラク移動',
    },
    {
      name: '武蔵丘陵森林公園', category: 'park', place: 'outdoor', ages: ['2-3', '4-6'], city: '滑川町', note: '国営公園、春のチューリップとアスレチック', budget: 'low',
      pricing: { adult: '450円', elementary: '無料（中学生以下）', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: '巨大エアートランポリン「ぽんぽこマウンテン」が無料、4月のチューリップが絶景',
      playgroundFeatures: ['athletic'],
    },
    {
      name: 'NACK5スタジアム大宮・大宮公園', category: 'park', place: 'outdoor', ages: ['2-3', '4-6'], city: 'さいたま市', note: '小動物園と児童遊園地、入園無料', budget: 'free',
      pricing: { adult: '無料', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '小動物園と児童遊園地（飛行塔 大人300円・小人（2歳以上）200円、バッテリーカー100円）が無料、桜の名所',
    },
    {
      name: '川越まつり会館＆菓子屋横丁', category: 'seasonal', place: 'outdoor', ages: ['2-3', '4-6'], city: '川越市', note: '小江戸川越散策、駄菓子屋巡り', budget: 'low',
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: '菓子屋横丁の駄菓子・芋スイーツが安く、子どもが喜ぶ。蔵造りの街並み散策',
    },
    {
      name: '所沢航空発祥記念館', category: 'museum', place: 'indoor', ages: ['2-3', '4-6'], city: '所沢市', note: '【長期休館中】大規模改修工事のため2025年9月1日から休館・2027年5月1日リニューアルオープン予定（2026-10-28 公式で確認）。航空公園駅前、実機展示と大型映像', budget: 'low',
      pricing: { adult: '520円', elementary: '100円', preschool: '無料（未就学児）', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '実機展示30機以上、未就学児無料。隣接の航空公園も広大',
      summerCool: true,
    },
    {
      name: 'むさしの村', category: 'amusement', place: 'outdoor', ages: ['0-1', '2-3', '4-6'], city: '加須市', note: '幼児向け遊園地と動物ふれあい', budget: 'mid',
      // 2026-10-02 公式で確認: 入園料 おとな（中学生以上）1,200円・こども（3歳〜小学生）650円、入園＋乗物フリーパス おとな3,200円・こども2,600円
      pricing: { adult: '1,200円（入園）', elementary: '650円', preschool: '650円（3歳以上）', infant: '無料（2歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '未就学児向けに特化、絶叫マシンなし。入園＋乗物フリーパスのセット（おとな3,200円・こども2,600円）あり',
    },
    // ===== さいたま市大宮区 子連れOKレストラン（大宮駅の大型商業施設・デパート。実在施設のみ） =====
    {
      name: 'ルミネ大宮', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
      ward: 'さいたま市大宮区', city: 'さいたま市', budget: 'mid',
      note: '大宮駅直結。ベビーカーで回れ、子連れOK・キッズメニューのある飲食店やカフェが入る。館内にベビー休憩室・おむつ替えあり',
      nearestStation: 'omiya', walkMinutes: 1,
      pricing: { adult: 'ランチ1,200円〜', preschool: 'キッズメニューのある店あり' },
      strollerAccess: true, babyChair: true, kidsMenu: true,
      facilities: { diaperChange: 'yes', nursingRoom: 'yes', strollerRental: 'yes' },
    },
    {
      name: '大宮タカシマヤ', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
      ward: 'さいたま市大宮区', city: 'さいたま市', budget: 'mid',
      note: '大宮駅徒歩のデパート。子連れOK・キッズメニューのある飲食店が入り、館内にベビー休憩室・授乳室・おむつ替えあり',
      nearestStation: 'omiya', walkMinutes: 5,
      pricing: { preschool: 'キッズメニューのある店あり' },
      strollerAccess: true,
      facilities: { diaperChange: 'yes', nursingRoom: 'yes', strollerRental: 'yes' },
    },
    {
      name: 'そごう大宮', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
      ward: 'さいたま市大宮区', city: 'さいたま市', budget: 'mid',
      note: '大宮駅東口直結のデパート。レストラン街は子連れOKの店が入り、館内にベビー休憩室・おむつ替えあり',
      nearestStation: 'omiya', walkMinutes: 3,
      pricing: { preschool: 'キッズメニューのある店あり' },
      strollerAccess: true,
      facilities: { diaperChange: 'yes', nursingRoom: 'yes', strollerRental: 'yes' },
    },
    {
      // 2026-08-13追加。設備はららぽーと新三郷公式の施設・サービス案内から。
      name: 'ららぽーと新三郷', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '三郷市',
      note: '新三郷駅直結。ベビールーム（授乳室）は館内5か所、コイン式ベビーカーは8か所に設置',
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: 'ベビールームは1F中央トイレ・1F南モール ららほっとみさと・2Fスカイガーデン・2Fみさとキッチン（フードコート）横・2F南モールのアカチャンホンポ内',
      strollerAccess: true, kidsMenu: true,
      facilities: { bathroom: 'yes', diaperChange: 'yes', nursingRoom: 'yes', strollerRental: 'yes' },
      summerCool: true,
    },
  ],
  chiba: [
      {
      name: '佐倉きのこ園', category: 'harvest', place: 'indoor', ages: ['2-3', '4-6'], city: '佐倉市',
      note: '入園無料・通年でしいたけ狩りができる農園。採った分だけの量り売りなので、子どもが10分で飽きても損しない。', budget: 'free',
      pricing: { adult: '入園無料＋しいたけ100gあたり324円（持ち帰り）／330円（BBQ）', elementary: '入園無料', preschool: '入園無料', infant: '入園無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '公式に「ハサミが使えるお子様でしたら大丈夫」とあり、年齢でなく道具が使えるかが基準（3歳前後が目安）。大きいきのこが無くなり次第終了なので午前が確実。定休は月曜・火曜',
      accessTips: '千葉県佐倉市太田2395。8:30〜（最終入場14:00）。予約はできず先着順なので、当日の状況を公式で見てから向かうこと。BBQは別途予約可。',
    },
      {
      name: '東京ドイツ村', category: 'park', place: 'outdoor', ages: ['2-3', '4-6'], city: '袖ケ浦市', note: '冬のイルミネーションが関東有数', budget: 'mid',
      relatedArticleSlugs: ['imohori-chiba-saitama-ibaraki-kodzure'],
      pricing: { adult: '1,000円（入園・車1台）', elementary: '500円', preschool: '無料（4歳未満）', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: '冬のイルミネーション（11-3月）は関東三大イルミネーション、車利用前提',
      popular: true,
      facilities: {
        bathroom: 'yes',
        diaperChange: 'yes',
      },
    },
    {
      name: '鴨川シーワールド', category: 'aquarium', place: 'mixed', ages: ['0-1', '2-3', '4-6'], city: '鴨川市', note: 'シャチのショーが圧巻、海岸併設', budget: 'high',
      pricing: { adult: '3,300円', elementary: '2,000円', preschool: '1,300円（4歳以上）', infant: '無料（3歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: '日本で唯一シャチのパフォーマンスが見られる。最前列は水しぶきで濡れる、レインコート推奨',
      nearby: '鴨川温泉と合わせて1泊プランが鉄板',
      popular: true,
      summerCool: true,
      waterPlay: true,
      facilities: {
        bathroom: 'yes',
        diaperChange: 'yes',
        nursingRoom: 'yes',
        strollerRental: 'yes',
      },
    },
    {
      name: 'マザー牧場', category: 'farm', place: 'outdoor', ages: ['0-1', '2-3', '4-6'], city: '富津市', note: '動物と触れ合い＋収穫体験＋ミニ遊園地', budget: 'mid',
      pricing: { adult: '1,500円', elementary: '800円', preschool: '無料（未就学児）', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '春は菜の花・秋はコスモス畑が圧巻。東京湾アクアラインでアクセス良好',
    },
    {
      name: 'ふなばしアンデルセン公園', category: 'park', place: 'outdoor', ages: ['2-3', '4-6'], city: '船橋市', note: '大型遊具とアスレチック、一日遊べる', budget: 'low',
      pricing: { adult: '900円', elementary: '200円', preschool: '100円（4歳以上）', infant: '無料（3歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: 'ボート池・アスレチック・美術館・動物ふれあい全部ある総合公園。春の花、夏の水遊び、秋の紅葉とオールシーズン',
      playgroundFeatures: ['athletic'],
    },
    // ===== 商業施設・体験（千葉）=====
    {
      name: '東京ディズニーランド', category: 'amusement', place: 'mixed', ages: ['0-1', '2-3', '4-6'], city: '浦安市', note: '世界的に有名なテーマパーク、ベビーセンター完備', budget: 'high',
      nearestStation: 'maihama',
      walkMinutes: 5,
      pricing: { adult: '7,900〜10,900円', elementary: '4,700〜6,500円', preschool: '4,700〜6,500円（4歳以上）', infant: '無料（3歳以下）' },
      reservation: 'recommended',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: 'ベビーセンター（離乳食レンジ・授乳室・調乳器）が完備、0歳から入園可。日付指定券推奨',
      popular: true,
    },
    {
      name: '東京ディズニーシー', category: 'amusement', place: 'mixed', ages: ['2-3', '4-6'], city: '浦安市', note: '海をテーマにしたディズニーパーク', budget: 'high',
      nearestStation: 'maihama',
      walkMinutes: 12,
      pricing: { adult: '7,900〜10,900円', elementary: '4,700〜6,500円', preschool: '4,700〜6,500円（4歳以上）', infant: '無料（3歳以下）' },
      reservation: 'recommended',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: '2024年「ファンタジースプリングス」開業、未就学児向けにマーメイドラグーンが定番',
      popular: true,
      facilities: {
        bathroom: 'yes',
        diaperChange: 'yes',
        nursingRoom: 'yes',
        strollerRental: 'yes',
      },
    },
    {
      name: '三井アウトレットパーク幕張', category: 'indoor', place: 'mixed', ages: ['0-1', '2-3', '4-6'], city: '千葉市', note: '海浜幕張駅徒歩1分、子連れ動線◎', budget: 'low',
      nearestStation: 'kaihimmakuhari',
      walkMinutes: 1,
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'モーリーファンタジー（屋内遊園地）と幕張海浜公園が徒歩圏',
      summerCool: true,
    },
    {
      name: 'イオンモール幕張新都心', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '千葉市', note: '日本最大級のイオンモール', budget: 'low',
      nearestStation: 'kaihimmakuhari',
      walkMinutes: 17,
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: 'カンドゥー（職業体験施設、4歳〜）が併設、雨天1日コース可',
      summerCool: true,
    },
    {
      name: 'カンドゥー（イオンモール幕張新都心）', category: 'indoor', place: 'indoor', ages: ['4-6'], city: '千葉市', note: 'キッザニア類似の職業体験', budget: 'mid',
      // 2026-10-02 公式で確認: WEB入場券 大人（16歳以上）2,000〜2,500円・小人（3〜15歳）3,250〜4,500円・3歳未満無料（料金カレンダーで日により変動）
      pricing: { adult: '2,000〜2,500円', elementary: '3,250〜4,500円', preschool: '3,250〜4,500円（3歳以上）', infant: '無料（3歳未満・アクティビティ体験不可）' },
      reservation: 'recommended',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: 'キッザニア東京より予約取りやすい、平日午後がベスト',
      summerCool: true,
    },
    {
      name: '航空科学博物館', category: 'museum', place: 'indoor', ages: ['2-3', '4-6'], city: '芝山町', note: '成田空港隣接、飛行機の離発着が見える', budget: 'low',
      // 2026-10-02 公式で確認: 2025-10-01改定 大人900円・中高生400円・こども（4歳以上）300円・3歳以下無料。シミュレーター等の体験は別料金
      pricing: { adult: '900円', elementary: '300円', preschool: '300円（4歳以上）', infant: '無料（3歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '展望台から成田空港の滑走路一望、フライトシミュレーター等の体験（有料・要整理券）も',
      summerCool: true,
    },
    {
      name: '千葉市動物公園', category: 'zoo', place: 'outdoor', ages: ['2-3', '4-6'], city: '千葉市', note: '立ちポーズで有名な「風太」のいる動物園', budget: 'low',
      // 2026-10-02 公式で確認: 大人（高校生以上）800円・中学生以下無料
      pricing: { adult: '800円', elementary: '無料（中学生以下）', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'モノレール「動物公園駅」直結、レッサーパンダ「風太」が今もいる',
    },
    {
      name: '休暇村館山', category: 'park', place: 'outdoor', ages: ['2-3', '4-6'], city: '館山市', note: '海水浴・磯遊び・自然観察', budget: 'low',
      reservation: 'recommended',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '宿泊型施設、夏の磯遊びとマザー牧場・鴨川シーワールドへのハブ',
      waterPlay: true,
    },
    {
      name: '酒々井プレミアム・アウトレット', category: 'indoor', place: 'mixed', ages: ['0-1', '2-3', '4-6'], city: '酒々井町', note: '成田空港近く、ベビールーム充実', budget: 'low',
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '無料キッズプレイランド「アシナガランド」併設、芝生でピクニック可',
      summerCool: true,
    },
    // ===== 千葉市中央区／船橋市 子連れOKレストラン（実在の大型商業施設・デパートのみ） =====
    {
      name: 'そごう千葉（千葉そごう）', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
      ward: '千葉市中央区', city: '千葉市', budget: 'mid',
      note: '千葉駅徒歩のデパート。レストラン街は子連れOK・キッズメニューのある店が入り、館内にベビー休憩室・授乳室・おむつ替えあり',
      nearestStation: 'chiba', walkMinutes: 7,
      pricing: { preschool: 'キッズメニューのある店あり' },
      strollerAccess: true,
      facilities: { diaperChange: 'yes', nursingRoom: 'yes', strollerRental: 'yes' },
    },
    {
      name: 'ペリエ千葉', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
      ward: '千葉市中央区', city: '千葉市', budget: 'mid',
      note: '千葉駅直結の駅ビル。ベビーカーで回れ、子連れOK・キッズメニューのある飲食店やカフェが入る。館内におむつ替え・授乳室あり',
      nearestStation: 'chiba', walkMinutes: 1,
      pricing: { adult: 'ランチ1,200円〜', preschool: 'キッズメニューのある店あり' },
      strollerAccess: true, babyChair: true, kidsMenu: true,
      facilities: { diaperChange: 'yes', nursingRoom: 'yes', strollerRental: 'yes' },
    },
    {
      name: '三井ショッピングパーク ららぽーとTOKYO-BAY', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
      ward: '船橋市', city: '船橋市', budget: 'low',
      note: '南船橋駅徒歩の大型商業施設。子連れ向けの飲食店が非常に多く、ベビーカー貸出・ベビー休憩室・授乳室・おむつ替えが充実',
      nearestStation: 'minami-funabashi', walkMinutes: 5,
      pricing: { adult: 'ランチ1,000円〜', preschool: 'キッズメニュー多数' },
      strollerAccess: true, babyChair: true, kidsMenu: true,
      facilities: { diaperChange: 'yes', nursingRoom: 'yes', strollerRental: 'yes', kidsSpace: 'yes' },
    },
    {
      // 2026-08-13追加。設備はららぽーと柏の葉公式の施設・サービス案内から。
      name: 'ららぽーと柏の葉', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '柏市',
      note: '柏の葉キャンパス駅から徒歩圏。ベビールームは本館3か所（うち1つはアカチャンホンポ内）と北館1か所',
      nearestStation: 'kashiwa-no-ha-campus', walkMinutes: 2,
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: 'ベビールームにオムツ替えシート・紙パック飲料の自販機・給湯設備あり。ベビーカーはB型（生後2ヶ月〜3歳）で100円リターン式、北館2階のキッズプレイエリア前などで借りられる',
      strollerAccess: true, kidsMenu: true,
      facilities: { bathroom: 'yes', diaperChange: 'yes', nursingRoom: 'yes', strollerRental: 'yes', kidsSpace: 'yes' },
      summerCool: true,
    },
  ],
  tokyo: [
    {
      // 見学施設（工場ではない）。公式は「小学生以上を対象」「小学生以下は保護者同伴」、公式FAQは「0歳児も予約人数に含まれます」。
      // 授乳室・おむつ替え・ベビーカーは公式（トップ・予約・施設マップ・アクセス・予約サイトFAQ）に記載なし＝facilities は入れない（2026-10-23確認）。
      name: 'キユーピー マヨテラス', category: 'museum', place: 'indoor', ages: ['4-6'], city: '調布市',
      agesLabel: '小学生以上（公式。小学生以下は保護者同伴で見学）', // 2026-10-23 公式で確認（data/tokyo-facility-official-ages-2026-10.json）
      note: 'マヨネーズについて学べるキユーピーの無料の見学施設。完全予約制で、公式は小学生以上が対象（小学生以下は保護者同伴・0歳児も予約人数に含める）。', budget: 'free',
      reservation: 'required',
      crowdLevel: { weekday: 'mid' }, // 土・日・祝日は休館（公式）のため holiday は持たない
      hiddenTip: '土・日・祝日は休館（土曜に臨時開館する場合あり）。館内へ入れるのは見学開始20分前からで待合スペースはなく、館内での食事は不可（水分補給は可）。',
      accessTips: '京王線 仙川駅から徒歩7分（新宿駅から仙川駅まで京王線快速で17分）。完全予約制で、翌月分の予約が毎月月初の営業日10時から始まります。平日のみで土日祝は休館。料金は公式サイトでご確認ください。',
    },
    {
      // 通年・ハウス内の味覚狩り面。芋掘り（9〜11月の数週間）と違い雨でも季節外でも成立する。
      name: '東京きのこランド', category: 'harvest', place: 'indoor', ages: ['2-3', '4-6'], city: '練馬区', ward: '練馬区',
      note: '東京23区内でしいたけ狩りができる珍しい農園。ハウス内なので雨でも行けて、収穫体験は1グループ単位の料金設定。', budget: 'low',
      pricing: { adult: '1グループ 2,000円（体験料＋400g分込み・人数制限なし）', elementary: '同上（グループ料金）', preschool: '同上（グループ料金）', infant: '同上（グループ料金）' },
      reservation: 'required',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '料金が人数でなく1グループ2,000円なので家族が多いほど得。しいたけは9月〜翌6月、きくらげは5月〜12月。営業は10:00〜12:00の2時間だけで不定休なので、公式カレンダーを見てから予約する',
      accessTips: '東京都練馬区大泉町1-58-48。収穫体験は予約制（直売は予約不要）。午後は営業していないので午前の予定に組むこと。',
    },
    {
      name: '上野動物園', category: 'zoo', place: 'outdoor', ages: ['0-1', '2-3', '4-6'], city: '台東区', note: 'ゾウやキリンに会える、駅近', budget: 'low',
      nearestStation: 'ueno',
      walkMinutes: 5,
      pricing: { adult: '600円', elementary: '無料（小学生以下）', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: '平日は9時30分の開園直後が狙い目。休園は月曜（祝日などの場合は翌日）と年末年始',
      nearby: '上野公園の噴水広場・国立科学博物館と組み合わせて1日コース',
      popular: true,
      kidReport: {
        source: 'visited',
        visitAge: '1.5〜4歳ごろが特に反応が良い（0歳でも散歩需要あり）',
        strollerNote: '貸出ベビーカーあり、基本は回れる。ただし坂と西園・東園の移動がある。',
        crowdNote: '土日はかなり並ぶので開園直後がおすすめ。',
        diaperNote: '園内はかなり整備されていて、多目的トイレも多め。',
        stayNote: '2〜5時間。子によって差が大きい。',
        cautionNote: 'とにかく広く、坂で親が疲れる。子の目線だと動物が見えにくく抱っこが増えがち。夏はかなり暑い。',
      },
      facilities: {
        bathroom: 'yes',
        diaperChange: 'yes',
        nursingRoom: 'yes',
        strollerRental: 'yes',
      },
    },
    {
      name: '多摩動物公園', category: 'zoo', place: 'outdoor', ages: ['2-3', '4-6'], city: '日野市', note: '広大で歩きがい、ライオンバスが名物', budget: 'low',
      pricing: { adult: '600円', elementary: '無料（小学生以下）', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'ベビーカー貸出あり。園内は坂が多いため抱っこ紐併用推奨',
    },
    {
      name: '葛西臨海水族園', category: 'aquarium', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '江戸川区', note: 'マグロの群泳大水槽、広い公園に併設', budget: 'low',
      nearestStation: 'kasai-rinkai-koen',
      walkMinutes: 5,
      pricing: { adult: '700円', elementary: '無料（小学生以下）', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: '雨の日の平日は空いていてのんびり回れる。ペンギン舎の裏側が穴場',
      nearby: '葛西臨海公園の芝生広場（無料）でピクニックとセット',
      popular: true,
      kidReport: {
        source: 'visited',
        visitAge: '0〜3歳と相性が良い（暗い空間が平気なら0歳でも）',
        strollerNote: '館内はスロープが多くかなり回りやすい。ベビーカー置き場は入口付近にあるが、押したまま回る人も多い。',
        crowdNote: '入場は比較的スムーズで、上野動物園よりかなり楽。',
        diaperNote: 'おむつ替え・授乳設備あり。多目的トイレも比較的使いやすい。',
        stayNote: '1.5〜3時間くらい。隣接の葛西臨海公園と合わせると半日コースになりやすい。',
        cautionNote: '暗くて怖がる子もいる。マグロの大水槽は人が集まりやすい。海風が強い日はかなり寒い。',
      },
      summerCool: true,
      waterPlay: true,
      facilities: {
        bathroom: 'yes',
        diaperChange: 'yes',
        nursingRoom: 'yes',
        strollerRental: 'yes',
      },
    },
    {
      name: 'サンシャイン水族館', category: 'aquarium', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '豊島区', note: '屋上「天空のペンギン」が人気、池袋直結', budget: 'mid',
      nearestStation: 'ikebukuro',
      walkMinutes: 10,
      pricing: { adult: '2,600〜2,800円', elementary: '1,300〜1,400円', preschool: '800〜900円（4歳〜）', infant: '無料（3歳以下）' },
      reservation: 'recommended',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: '公式サイトで日時指定券が購入可能、休日は予約必須レベル',
      nearby: '同ビル内のプラネタリウム・ショッピングモールで雨天1日コース',
      summerCool: true,
      waterPlay: true,
    },
    {
      name: 'キッザニア東京', category: 'indoor', place: 'indoor', ages: ['4-6'], city: '江東区', note: '100種以上の職業体験、人気で予約推奨', budget: 'high',
      agesLabel: '3〜15歳（公式。2歳以下は入場無料・仕事体験は対象外）', // 2026-10-23 公式で確認（data/tokyo-facility-official-ages-2026-10.json）
      nearestStation: 'toyosu',
      walkMinutes: 8,
      pricing: { adult: '2,000〜3,500円', elementary: '4,500〜7,000円', preschool: '4,500〜7,000円', infant: '無料（2歳以下）' },
      reservation: 'required',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: '公式予約サイトで3ヶ月前から受付、平日第2部（16-21時）が比較的取りやすい',
      summerCool: true,
    },
    {
      name: '井の頭恩賜公園', category: 'park', place: 'outdoor', ages: ['0-1', '2-3', '4-6'], city: '武蔵野市', note: '池のボート・動物園・散策、無料で過ごせる', budget: 'free',
      pricing: { adult: '無料（公園入場）', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      // 2026-10-02 公式で確認: 入園無料。ボートはローボート800円・サイクル/スワンボート1,000円（各30分）
      hiddenTip: '桜シーズンは朝7-9時が狙い目。ボート（別料金800〜1,000円/30分）は休日混雑',
      nearby: '吉祥寺駅徒歩5分、ランチは駅前のアトレでベビーカーOKの店多数',
      kidReport: {
        source: 'visited',
        visitAge: '1歳ごろ',
        strollerNote: '池の周りは舗装路が多く基本は回りやすい。一部の砂利道・動物園側の坂・池沿いの細道は押しにくい。',
        crowdNote: 'かなり混む。吉祥寺駅側の入口・ボート周辺・カフェ周辺は昼前〜15時がピーク。朝8〜10時か16時以降が狙い目で、午前中はかなり快適。',
        diaperNote: '比較的しっかりある。スポーツ施設管理センターや井の頭自然文化園が使いやすく、授乳室はカーテン式＋おむつ台あり。動物園側はおむつ替え設備が多め。',
        stayNote: '1歳の子で約2時間が目安。',
        cautionNote: '砂利道・坂・池沿いの細道はベビーカーが進みにくいので、抱っこ紐の併用が安心。',
      },
    },
    {
      name: '国立科学博物館', category: 'museum', place: 'indoor', ages: ['4-6'], city: '台東区', note: '恐竜化石と日本の自然史、雨天の鉄板', budget: 'low',
      nearestStation: 'ueno',
      walkMinutes: 5,
      pricing: { adult: '630円', elementary: '無料（高校生以下）', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '特別展開催中は混雑、常設展目当てなら比較的空いている。ベビーカーOK',
      summerCool: true,
    },
    // ===== 商業施設・モール（東京）=====
    {
      name: '二子玉川ライズ・ショッピングセンター', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '世田谷区', ward: '世田谷区', note: '全館ベビーカー動線完備、ルーフガーデンで休憩可', budget: 'low',
      nearestStation: 'futako-tamagawa',
      walkMinutes: 2,
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: 'タウンフロント4階のベビールームと、リボン通り屋外エリアで雨でも晴れでも回遊しやすい',
      popular: true,
      summerCool: true,
      facilities: {
        bathroom: 'yes',
        diaperChange: 'yes',
        kidsSpace: 'yes',
      },
    },
    {
      name: '麻布台ヒルズ', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '港区', ward: '港区', note: '2023年開業、ベビールーム複数で乳児連れに優しい', budget: 'low',
      nearestStation: 'kamiyacho',
      walkMinutes: 1,
      reservation: 'none',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: '中央広場「ヒルズプラザ」の芝生で休憩、屋内動線でベビーカーOK',
      summerCool: true,
    },
    {
      name: 'IKEA Tokyo-Bay（船橋）', category: 'indoor', place: 'indoor', ages: ['2-3', '4-6'], city: '船橋市', note: 'スモーランド（無料一時預かり）と広いレストラン', budget: 'low',
      reservation: 'recommended',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: 'スモーランドは身長条件あり（おむつ外れ・身長100-135cm）、1時間無料で利用可',
      summerCool: true,
    },
    {
      name: '日本橋三越本店', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '中央区', ward: '中央区', note: '7階「こどもの街」とベビー休憩室が手厚い', budget: 'low',
      nearestStation: 'mitsukoshimae',
      walkMinutes: 1,
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '本館7階のベビー休憩室は授乳室・調乳器・離乳食レンジ完備、土日も比較的空いている',
      summerCool: true,
    },
    {
      name: 'GINZA SIX', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '中央区', ward: '中央区', note: '屋上庭園「GINZA SIX ガーデン」で芝生休憩可', budget: 'low',
      nearestStation: 'ginza',
      walkMinutes: 2,
      reservation: 'none',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: '4階に広めのベビールーム、屋上庭園は無料開放で都心の散歩スポット',
      summerCool: true,
    },
    {
      name: '渋谷スクランブルスクエア', category: 'indoor', place: 'indoor', ages: ['2-3', '4-6'], city: '渋谷区', ward: '渋谷区', note: '駅直結、SHIBUYA SKYは4歳以上におすすめ', budget: 'mid',
      nearestStation: 'shibuya',
      walkMinutes: 1,
      reservation: 'recommended',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: 'SHIBUYA SKYは事前予約推奨、ベビーカーは展望台前で預ける必要あり',
      summerCool: true,
    },
    {
      name: 'KITTE丸の内', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '千代田区', ward: '千代田区', note: '東京駅直結、屋上庭園から駅が見える', budget: 'free',
      nearestStation: 'tokyo',
      walkMinutes: 1,
      reservation: 'none',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: '屋上庭園「KITTEガーデン」は無料、東京駅丸の内駅舎を間近に見られる電車好きキッズの聖地',
      summerCool: true,
    },
    {
      name: '東京ミッドタウン（六本木）', category: 'indoor', place: 'mixed', ages: ['0-1', '2-3', '4-6'], city: '港区', ward: '港区', note: '芝生広場と屋内モール、通年で過ごせる', budget: 'low',
      nearestStation: 'roppongi',
      walkMinutes: 1,
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'ミッドタウン・ガーデンの芝生でピクニック、冬はイルミネーション、夏は水遊び（噴水）',
      summerCool: true,
    },
    {
      name: '東京ミッドタウン日比谷', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '千代田区', ward: '千代田区', note: '日比谷公園隣接、6階パークビューガーデン', budget: 'low',
      nearestStation: 'hibiya',
      walkMinutes: 1,
      reservation: 'none',
      crowdLevel: { weekday: 'mid', holiday: 'mid' },
      hiddenTip: '6階の屋上庭園は無料で日比谷公園を一望、屋内ベビールームも完備',
      summerCool: true,
    },
    {
      name: 'ダイバーシティ東京プラザ', category: 'indoor', place: 'indoor', ages: ['2-3', '4-6'], city: '江東区', ward: '江東区', note: '実物大ガンダム立像、お台場の老舗モール', budget: 'low',
      nearestStation: 'daiba',
      walkMinutes: 5,
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: '夜のガンダム演出（19時/19時半/20時）は無料、フェスティバル広場で休憩しやすい',
      summerCool: true,
    },
    {
      name: 'アクアシティお台場', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '港区', ward: '港区', note: 'レインボーブリッジを望むモール、ベビールーム複数', budget: 'low',
      nearestStation: 'odaiba-kaihinkoen',
      walkMinutes: 1,
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: '海側のデッキで景色＋写真、ベビーカー貸出（無料）あり',
      summerCool: true,
    },
    {
      name: '有明ガーデン', category: 'indoor', place: 'mixed', ages: ['0-1', '2-3', '4-6'], city: '江東区', ward: '江東区', note: '4Fの無料キッズスペースと5Fの噴水で、買物ついでに半日遊べる', budget: 'free',
      images: ['/photos/spot-ariake-garden-kids-ariake-2026-08.webp', '/photos/spot-ariake-garden-mizu-no-terrace-2026-08.webp', '/photos/spot-ariake-garden-bornelund-2026-08.webp'],
      imageKind: '実写',
      imageCredit: '実写（2026年8月・運営者撮影／一部の写真は人物を除去）',
      nearestStation: 'ariake',
      walkMinutes: 4,
      officialUrl: 'https://www.shopping-sumitomo-rd.com/ariake/',
      pricing: { adult: '無料（入館）', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: '4Fの「キッズ有明ガーデン」（0〜6歳・無料）は平日フリー入場、土日祝は30分毎の完全入替制。平日午前が一番ラク',
      nearby: '有料でしっかり遊ぶなら同じ4Fの「ボーネルンド あそびのせかい 有明ガーデン店」。5Fフードコートに子連れ優先エリアあり',
      waterPlay: true,
      freeWaterPlay: true,
      summerCool: true,
      relatedArticleSlugs: ['shitsunai-asobi-koto-tokyo', 'mizuasobi-koto-tokyo'],
      accessTips: '最短はゆりかもめ「有明テニスの森」駅から徒歩3分（約210m）。ゆりかもめ「有明」駅から徒歩4分、りんかい線「国際展示場」駅から徒歩6分で、2路線3駅から歩ける（公式アクセス）。',
      crowdTips: '平日はキッズ有明ガーデンがフリー入場なので一番ラク。土日祝は30分毎の完全入替制で、当日10:00から受付で整理券を配る（1枠あたりおとな・こども合わせて最大75名、整理券は1組1枚）。夏休みなどの繁忙期は平日も時間帯によって整理券制に切り替わることがあるので、公式のお知らせを見てから出るのが安全。',
      faq: [
        {
          q: 'キッズ有明ガーデンは予約が必要？料金は？',
          a: '事前予約は不要で、利用は無料です。平日は10:00〜20:30のフリー入場、土日祝は10:30〜20:30（最終受付20:00）の30分毎の完全入替制で、当日10:00から受付で整理券を発行します。対象は0〜6歳で、7歳以上の利用はできません。18歳以上の保護者の同伴が必須です。（公式のお知らせより）',
        },
        {
          q: '5Fの噴水はいつ出ている？着替えはどこでする？',
          a: 'モール5F「水のテラス」のぴょんぴょん噴水は毎日10:00〜23:00に放出され、10:00〜18:00は30分おきに噴水ショーがあります。ただし公式に「館内に着替えスペースのご用意はございません」と明記されているので、濡れる前提なら着替えとタオルは持参してください。冬季など床面が凍結する時期は運転を停止することがあります。',
        },
        {
          q: '授乳室・おむつ替えはある？',
          a: '4Fと5FのFエレベーター横に赤ちゃん休憩室があります。おむつ交換台4台、着替え台1台、授乳コーナー5室、お食事スペース、シンク、電子レンジ、ミルク用給湯器を備えています。対応時間は4Fが10:00〜21:00、5Fが10:00〜23:00。こども用トイレも同じく4F・5FのFエレベーター横です。（公式の施設案内より）',
        },
        {
          q: 'ベビーカーは借りられる？',
          a: '2Fインフォメーション横でベビーカーシェアリング「Share Buggy」を5台貸し出しています（専用アプリでの申込・決済が必要、1時間220円／3時間550円／6時間880円、生後1ヶ月〜48ヶ月）。このほか1F・2F・5Fにセルフ式のベビーカー置き場があり、100円硬貨のコインキーロック式（返却時に100円は戻ります／生後4ヶ月〜48ヶ月・館内のみ）です。',
        },
        {
          q: '営業時間は？',
          a: 'ショッピング・サービスが全日10:00〜21:00、レストラン・カフェが全日11:00〜23:00です（一部店舗で異なります）。同じ4Fの「ボーネルンド あそびのせかい 有明ガーデン店」のあそび場は10:00〜19:00（最終入場18:30）で、こちらは有料かつ事前のアカウント登録が必要です。',
        },
      ],
    },
    {
      name: '大井町トラックス（OIMACHI TRACKS）', category: 'indoor', place: 'mixed', ages: ['0-1', '2-3', '4-6'], city: '品川区', ward: '品川区', note: '大井町駅直結。山手線の車両基地を見下ろせる広場と、4,600㎡の芝生が子連れ向き', budget: 'free',
      images: ['/photos/spot-oimachi-tracks-train-view-2026-05.webp', '/photos/spot-oimachi-tracks-gaikan-2026-05.webp', '/photos/spot-oimachi-tracks-shiogamako-sushi-2026-05.webp'],
      imageKind: '実写',
      imageCredit: '実写（2026年5月・運営者撮影／一部の写真は人物を除去）',
      nearestStation: 'oimachi',
      walkMinutes: 1,
      officialUrl: 'https://www.oimachi-tracks.com/',
      pricing: { adult: '無料（入館）', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: '「STATION PLAZA」から山手線の車両基地が一望できる。電車好きの子はここだけで長く持つうえ、広場なので無料',
      nearby: '「TRACKS PARK」は4,600㎡で大きな芝生あり。テイクアウトを買って芝生で休むのが一番ラク',
      summerCool: true,
      relatedArticleSlugs: ['tokyo-shinagawa-ooimachi-weekend', 'shitsunai-asobi-shinagawa-tokyo'],
      accessTips: 'JR大井町駅から直結で、京浜東北線は「トラックス口」または西口、東急大井町線は東急線改札口、りんかい線はりんかい線改札が最寄り。雨でもほとんど濡れずに入れる一方、施設が立体的なのでエレベーターの位置は先に把握しておくと動きやすい。',
      crowdTips: '2026年3月28日開業で、開業直後は施設全体がかなり混んでいた（平日11:30のシズラーで6組待ち・約30分待ちの実績）。開業から時間が経った今は落ち着いてきている。屋外の「TRACKS PARK」は5:30〜24:30と開放時間が長いので、館内が混む昼どきは芝生に逃げるのが有効。',
      faq: [
        {
          q: '子連れで一番のおすすめは？お金はかかる？',
          a: '入館は無料です。大井町駅直結の「STATION PLAZA」から北側に広がる山手線の車両基地とスカイラインが見渡せて、電車好きの子はここだけでかなり持ちます。もうひとつが4,600㎡の「TRACKS PARK」で、大きな芝生と桜などの植栽、カフェ・レストランがあります。どちらも屋外の広場で無料です。（公式「広場・屋外を楽しむ」より）',
        },
        {
          q: 'ベビー休憩室・授乳室はどこ？',
          a: '1F（TRACKS PARK 建物内／5:30〜24:30）、2F（TRACKS STREET-WEST 通路脇／7:00〜23:00）、3F（フードコート「WELLSIDE TABLE」内／平日8:00〜21:00・土日祝10:00〜21:00）の3か所です。おむつ替え台・調乳専用給湯器・授乳室を備えています。お子さま連れならどなたでも入室でき、授乳室は女性とお子さまに限られ施錠できます。多目的トイレ（1F・2F・3F×2・4F）にもおむつ替え台とベビーチェアがあります。（公式インフォメーションより）',
        },
        {
          q: 'キッズメニューのあるお店は？',
          a: '公式が8店を案内しています。1F「ピチピチミートで山本のハンバーグ」、2F「Soup Stock Tokyo」「どうとんぼり神座」、3F「そば道」「シズラー」「玉」「鰹水・肉汁つけうどん凜」、4F「銭場精肉店」です。3Fにはフードコート「WELLSIDE TABLE」もあります。',
        },
        {
          q: '芝生でボール遊びはできる？',
          a: 'できません。敷地内はボール遊び・スケートボード・ラジコン、自転車やバイクの乗り入れ、植栽内への立ち入りが禁止されています。芝生は走り回るというより、レジャーシートを敷いて座って過ごす使い方が向いています。（公式「まちをご利用のみなさまへ」より）',
        },
        {
          q: '車で行ける？駐車場は？',
          a: 'P1（287台）・P2（93台）の駐車場が24時間営業で、通常30分300円です。ショップ＆レストランで税込2,000円以上の買物で1時間、4,000円以上で2時間、10,000円以上で3時間のサービスがあります（複数店舗の合算可・TOHOシネマズ大井町ほか一部対象外）。バリアフリー駐車場はP1地下2階に2車室、P1・1階に1車室、P2地下1階に1車室です。',
        },
      ],
    },
    {
      name: 'グランベリーパーク（南町田）', category: 'indoor', place: 'mixed', ages: ['0-1', '2-3', '4-6'], city: '町田市', note: 'スヌーピーミュージアム併設、屋外型モール', budget: 'low',
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: '隣接の鶴間公園（無料）で芝生遊び、駅直結でベビーカー動線最良',
      nearby: 'スヌーピーミュージアム＋鶴間公園で1日コース',
      summerCool: true,
    },
    {
      name: '東京ソラマチ', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '墨田区', ward: '墨田区', note: 'スカイツリー併設、子連れ動線が広い', budget: 'low',
      nearestStation: 'oshiage',
      walkMinutes: 1,
      reservation: 'none',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      // 2026-12-08 公式で再確認: すみだ水族館は「東京スカイツリータウン・ソラマチ5F・6F」、プラネタリウム天空は「イーストヤード7階」、
      // ベビールームは 1F 7番地・3F 3番地・4F 7番地・6F 9番地の4か所（7階にはない）。旧記述「4階「すみだ水族館」」「7階のベビールーム」を訂正
      hiddenTip: 'すみだ水族館（5・6階）とプラネタリウム「天空」（イーストヤード7階）が同じ建物。ベビールームは1・3・4・6階の4か所（公式）',
      summerCool: true,
    },
    {
      name: 'ららぽーと立川立飛', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '立川市', note: '駅直結、ベビーカーで全館回遊可能', budget: 'low',
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: '2階の「あそびにキッチン」やキッズスペース、1階のベビールームが広い',
      summerCool: true,
    },
    {
      name: 'イオンモールむさし村山', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '武蔵村山市', note: '都内有数の大型モール、屋内遊び場も併設', budget: 'low',
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '無料キッズスペース＋有料のモーリーファンタジー（屋内遊園地）併設',
      summerCool: true,
    },
    {
      name: 'ららテラス武蔵小杉', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '川崎市', note: '駅直結、コンパクトで子連れ動線◎', budget: 'low',
      nearestStation: 'musashi-kosugi',
      walkMinutes: 1,
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'グランツリー武蔵小杉と合わせて回遊しやすい、3階のキッズスペース無料',
      summerCool: true,
    },
    {
      name: '吉祥寺アトレ・キラリナ京王吉祥寺', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '武蔵野市', note: '駅直結、井の頭公園に近く子連れランチ充実', budget: 'low',
      reservation: 'none',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: 'アトレ吉祥寺東館にベビールーム、井の頭公園散歩前後に立ち寄りやすい',
      summerCool: true,
    },
    {
      name: 'マルイファミリー溝口', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '川崎市', note: '駅直結で「ファミリー」と名がつく通り子育て層向き', budget: 'low',
      nearestStation: 'mizonokuchi',
      walkMinutes: 1,
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '4階のキッズフロア、ベビーカー貸出と授乳室の場所が分かりやすい',
      summerCool: true,
    },
    {
      name: 'ルミネ町田', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '町田市', note: '駅直結のファッション系モール、子連れ動線あり', budget: 'low',
      reservation: 'none',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: 'ルミネ7階のベビー休憩室は授乳・調乳器・離乳食レンジ完備で本格的',
      summerCool: true,
    },

    // ===== 屋内遊び場（東京）=====
    {
      name: 'ASOBono!（東京ドームシティ アソボーノ）', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '文京区', ward: '文京区', note: '都内最大級の屋内遊び場、雨の日の鉄板', budget: 'mid',
      agesLabel: '6ヶ月〜小学生（公式）', // 2026-10-23 公式で確認（data/tokyo-facility-official-ages-2026-10.json）
      nearestStation: 'korakuen',
      walkMinutes: 3,
      pricing: { adult: '1,000円', preschool: '1,000円（6ヶ月〜小学生）', infant: '無料（6ヶ月未満）' },
      reservation: 'recommended',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: 'プラレールエリア・ボールプール・ままごとエリアが揃う。土日は1日券（1,800円）と整理券制併用',
      popular: true,
      kidReport: {
        source: 'visited',
        visitAge: '1〜5歳ごろが特に楽しめる（0歳専用エリアあり）',
        strollerNote: '館内はエレベーターありで回れるが、休日はかなり混むので、押し続けるより入口近くのベビーカー置き場に置いて遊ぶスタイルが現実的。',
        crowdNote: '休日は入場で並ぶ。開場直後がかなり重要で、昼前から一気に混む。',
        diaperNote: 'かなり充実。ラクーア周辺も含めて赤ちゃん設備が強い。',
        stayNote: '1.5〜4時間くらい。',
        cautionNote: '土日はかなりカオス。ハイハイ期の子は踏まれないよう注意。休日午後は人密度が高い。雨の日の逃げ場として非常に人気。',
      },
      summerCool: true,
    },
    {
      name: '東京おもちゃ美術館', category: 'museum', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '新宿区', ward: '新宿区', note: '木のおもちゃで遊べる体験型ミュージアム', budget: 'mid',
      // 2026-10-02 公式で確認: オンライン 大人（中学生以上）1,100円・子ども（6ヶ月〜小学生）800円／窓口は各1,300円・1,000円。6ヶ月未満無料
      pricing: { adult: '1,100円（オンライン）／1,300円（窓口）', elementary: '800円（オンライン）／1,000円（窓口）', preschool: '800円（オンライン）／1,000円（窓口）（6ヶ月〜）', infant: '無料（6ヶ月未満）' },
      reservation: 'recommended',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: '四谷の旧校舎を活用、木のぬくもりに包まれた空間。日時指定予約制で混雑が緩やか',
      summerCool: true,
    },
    {
      name: 'レゴランド・ディスカバリー・センター東京', category: 'indoor', place: 'indoor', ages: ['2-3', '4-6'], city: '港区', ward: '港区', note: 'お台場、3-10歳向けの屋内レゴ施設', budget: 'mid',
      agesLabel: '3〜10歳（公式）', // 2026-10-23 公式で確認（data/tokyo-facility-official-ages-2026-10.json）
      pricing: { adult: '2,800円', elementary: '2,800円', preschool: '2,800円（3歳以上）', infant: '無料（2歳以下）' },
      reservation: 'recommended',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: 'デックス東京ビーチ内、平日朝一が空いている。WEB事前購入で割安',
      summerCool: true,
    },
    {
      name: 'サンリオピューロランド', category: 'amusement', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '多摩市', note: '全天候型インドアテーマパーク', budget: 'mid',
      // 2026-12-08 公式で再確認: パスポートは来場日で変動。当日窓口のデイパスポートは大人3,900〜6,900円・小人（3〜17歳・高校生）/シニア2,800〜5,800円の10区分
      // （/passport/ の料金表と /passport/list/ の「大人 3,900円〜」）。2026年12月〜2027年2月のカレンダーで使われている大人の上限は6,600円。2歳以下無料。公式eパスポートは窓口より100円安い
      pricing: { adult: '3,900〜6,900円（18〜64歳・日により変動）', elementary: '2,800〜5,800円（3〜17歳・日により変動）', preschool: '2,800〜5,800円（3歳以上）', infant: '無料（2歳以下）' },
      reservation: 'recommended',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      // 2026-12-07 公式で再確認: ベビーカー貸出の記載なし（抱っこ紐も「貸し出しはございません」）。土日祝と18時閉館の平日は1・2階でベビーカー不可
      hiddenTip: '完全屋内型。土日祝と18時閉館の平日は1・2階でベビーカーが使えない（公式）ので抱っこ紐があると安心。アフタヌーンパスポートは14時から入場',
      popular: true,
      summerCool: true,
      facilities: {
        bathroom: 'yes',
        diaperChange: 'yes',
        nursingRoom: 'yes',
      },
    },
    {
      // お台場店は閉店済み（lib/spot-closed.ts）。この枠は spot-overrides.json の
      // `-n26s` で「ファンタジーキッズリゾート 武蔵村山（武蔵村山市）」に差し替えている。
      // ward は override 層では消せない（空文字＝override自体の削除／マージは spread）ため、
      // ここで持たないのが正。これで merge 後は ward=undefined → city='武蔵村山市' に落ちる。
      // ※ city は slug のハッシュ入力（spotToSlug の `ward ?? city`）。ここを '武蔵村山市' に
      //   直すと slug が -n26s から変わり、override が外れて URL も切れる。触らないこと。
      name: 'ファンタジーキッズリゾート お台場', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '江東区', note: 'ふわふわ遊具・砂遊び・乗り物が揃う', budget: 'mid',
      pricing: { adult: '1,200〜1,800円', preschool: '1,200〜1,800円（6ヶ月〜）', infant: '無料（6ヶ月未満）' },
      reservation: 'recommended',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: 'ヴィーナスフォート跡地の東京ベイ有明ワシントンホテル近辺、平日フリーパス推奨',
      summerCool: true,
    },
    {
      name: 'キドキドよみうりランド店', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '稲城市', note: 'ボーネルンド運営、よみうりランド内', budget: 'mid',
      agesLabel: '6ヶ月〜12歳（公式）', // 2026-10-23 公式で確認（data/tokyo-facility-official-ages-2026-10.json）
      pricing: { adult: '600円', preschool: '1,500円（30分＋延長）', infant: '600円（6ヶ月〜）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: 'よみうりランド入園料別、雨天時の屋内避難先として便利',
      summerCool: true,
    },
    {
      name: 'スモールワールズTOKYO', category: 'indoor', place: 'indoor', ages: ['2-3', '4-6'], city: '江東区', ward: '江東区', note: '世界最大級のミニチュア・テーマパーク', budget: 'mid',
      // 2026-10-02 公式で確認: 入場パスポート 大人（18歳以上）3,200円・中人（12〜17歳）2,100円・小人（4〜11歳）1,700円・3歳以下無料（税込）
      pricing: { adult: '3,200円', elementary: '1,700円（4〜11歳）', preschool: '1,700円（4歳以上）', infant: '無料（3歳以下）' },
      reservation: 'recommended',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '有明、写真映え抜群。完全屋内で雨天OK、ベビーカー入場可',
      summerCool: true,
    },
    {
      name: '科学技術館（北の丸公園）', category: 'museum', place: 'indoor', ages: ['4-6'], city: '千代田区', ward: '千代田区', note: '体験型展示で4歳以上が楽しめる科学館', budget: 'low',
      nearestStation: 'kudanshita',
      walkMinutes: 7,
      // 2026-10-02 公式で確認: 大人950円・中高生600円・子ども（4歳以上）500円（一般料金・税込）
      pricing: { adult: '950円', elementary: '500円', preschool: '500円（4歳以上）', infant: '無料（3歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '北の丸公園内、皇居散歩と組み合わせやすい。ボタン・ハンドル操作の体験展示が多い',
      summerCool: true,
    },
    {
      name: '日本科学未来館', category: 'museum', place: 'indoor', ages: ['4-6'], city: '江東区', ward: '江東区', note: 'お台場、ASIMOやGeo-Cosmosが目玉', budget: 'low',
      nearestStation: 'telecom-center',
      walkMinutes: 4,
      pricing: { adult: '630円', elementary: '210円', preschool: '無料（未就学児）', infant: '無料' },
      reservation: 'recommended',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: 'ドームシアター（プラネタリウム的）は別料金、当日整理券。平日午前が狙い目',
      summerCool: true,
    },
    {
      name: 'ベビーパーク KIDS PARK（複数）', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3'], city: '複数', note: '0-3歳特化の屋内遊び場', budget: 'mid',
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '0-3歳特化のため4歳以上の兄姉がいる家族はやや物足りない場合あり',
      summerCool: true,
    },
    {
      name: '東京都現代美術館 こどもアトリエ', category: 'museum', place: 'indoor', ages: ['4-6'], city: '江東区', ward: '江東区', note: '木場公園隣接、子ども向けプログラムあり', budget: 'low',
      nearestStation: 'kiyosumi-shirakawa',
      walkMinutes: 9,
      pricing: { adult: '500円（コレクション展）', elementary: '無料（中学生以下）', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'コレクション展は中学生以下無料、木場公園と合わせて半日コース',
      nearby: '木場公園と組み合わせ',
      summerCool: true,
    },
    {
      name: 'すみだ水族館', category: 'aquarium', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '墨田区', ward: '墨田区', note: 'スカイツリータウン内、ベビーカー入場可', budget: 'mid',
      nearestStation: 'oshiage',
      walkMinutes: 7,
      // 2026-10-02 公式で確認: 一般料金 大人2,700円・高校生2,000円・中小学生1,400円・幼児（3歳以上）900円
      pricing: { adult: '2,700円', elementary: '1,400円', preschool: '900円（3歳以上）', infant: '無料（2歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: 'ベビーカーのまま入場OK、屋内型で雨天最適。ペンギン水槽が大人気',
      popular: true,
      summerCool: true,
      waterPlay: true,
      facilities: {
        bathroom: 'yes',
        diaperChange: 'yes',
        nursingRoom: 'yes',
        // 2026-12-07 公式FAQ「貸し出し用のベビーカーはありますか？ ございません。」
        strollerRental: 'no',
      },
    },
    {
      name: 'マクセル アクアパーク品川', category: 'aquarium', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '港区', ward: '港区', note: '品川駅徒歩2分、音と光の演出', budget: 'mid',
      nearestStation: 'shinagawa',
      walkMinutes: 2,
      pricing: { adult: '2,500円', elementary: '1,300円', preschool: '800円（4歳以上）', infant: '無料（3歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: 'イルカパフォーマンスの照明演出が圧巻、品川プリンスホテル内アクセス良好',
      summerCool: true,
      waterPlay: true,
    },
    {
      name: 'カワスイ 川崎水族館', category: 'aquarium', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '川崎市', note: '川崎駅直結、世界の淡水魚展示', budget: 'mid',
      nearestStation: 'kawasaki',
      walkMinutes: 1,
      pricing: { adult: '2,000円', elementary: '1,200円', preschool: '600円（未就学児）', infant: '無料（3歳未満）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '川崎ルフロン10階、駅直結で雨天最強。アマゾン川エリアが見応えあり',
      summerCool: true,
      waterPlay: true,
    },
    {
      name: 'ラ チッタデッラ', category: 'amusement', place: 'outdoor', ages: ['2-3', '4-6'], city: '川崎市', note: 'イタリアの街並みを模した川崎駅東口の複合施設。映画館・噴水・季節イベント', budget: 'low',
      nearestStation: 'kawasaki',
      walkMinutes: 5,
      reservation: 'none',
      hiddenTip: '中央の噴水広場は休憩に最適。チネチッタで子ども向け上映も。飲食店が多くランチ難民になりにくい',
    },
    {
      name: '東京都水の科学館', category: 'museum', place: 'indoor', ages: ['2-3', '4-6'], city: '江東区', ward: '江東区', note: '有明、入館無料の体験型施設', budget: 'free',
      nearestStation: 'kokusai-tenjijo',
      walkMinutes: 8,
      pricing: { adult: '無料', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '完全無料、水の循環体験が楽しい。有明スポーツセンター隣接で1日コース',
      summerCool: true,
    },
    {
      name: '東京消防庁 消防博物館', category: 'museum', place: 'indoor', ages: ['2-3', '4-6'], city: '新宿区', ward: '新宿区', note: '四谷三丁目駅直結、入館無料', budget: 'free',
      nearestStation: 'yotsuya-sanchome',
      walkMinutes: 1,
      pricing: { adult: '無料', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '消防車・ヘリコプター展示、消防士なりきり体験が無料で楽しい',
      summerCool: true,
    },
    {
      name: '地下鉄博物館（葛西）', category: 'museum', place: 'indoor', ages: ['2-3', '4-6'], city: '江戸川区', ward: '江戸川区', note: '葛西駅高架下、運転シミュレータあり', budget: 'low',
      nearestStation: 'kasai',
      walkMinutes: 1,
      // 2026-10-02 公式で確認: 大人220円・こども（満4歳以上中学生まで）100円
      pricing: { adult: '220円', elementary: '100円', preschool: '100円（4歳以上）', infant: '無料（3歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '電車好きキッズの聖地、運転シミュレータ無料、220円で1日遊べる',
      summerCool: true,
    },

    // ===== 公園（東京）=====
    {
      name: '砧公園', category: 'park', place: 'outdoor', ages: ['0-1', '2-3', '4-6'], city: '世田谷区', ward: '世田谷区', note: '広大な芝生広場とみんなのひろば（遊具）', budget: 'free',
      nearestStation: 'seijogakuen-mae',
      walkMinutes: 15,
      pricing: { adult: '無料', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'みんなのひろばはバリアフリー設計の大型遊具、ベビーカーでアクセス可。世田谷美術館併設',
      popular: true,
    },
    {
      name: '駒沢オリンピック公園', category: 'park', place: 'outdoor', ages: ['0-1', '2-3', '4-6'], city: '世田谷区', ward: '世田谷区', note: 'チリリンランド（自転車練習場）と大型遊具', budget: 'free',
      nearestStation: 'komazawa-daigaku',
      walkMinutes: 15,
      pricing: { adult: '無料', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'チリリンランド（自転車3歳〜）は無料貸出、補助輪外しの練習に最適',
      kidReport: {
        source: 'visited',
        visitAge: '0歳の散歩〜4歳ごろ（歩き始め前後に特に活躍）',
        strollerNote: 'かなり良い。道幅が広く舗装もきれいで段差が少ない。ただしサイクリングコース横やランナーが多い時間帯は注意。',
        crowdNote: '午前〜昼は人が多めだが、広いので圧迫感は少ない。朝8〜10時か夕方が狙い目。',
        diaperNote: '公園管理所周辺・売店近く・体育館側に多目的トイレあり。授乳設備は簡易的なので、車内やケープを使う人も多い。',
        stayNote: '0〜1歳で1.5〜3時間。2歳以降は遊具＋自転車で半日コースになりやすい。',
        cautionNote: '自転車のスピードが速い人がいるので動線に注意。真夏はかなり暑く、遊具エリアは休日混雑する。',
      },
      playgroundFeatures: ['athletic'],
    },
    {
      name: '小金井公園', category: 'park', place: 'outdoor', ages: ['0-1', '2-3', '4-6'], city: '小金井市', note: '園路が広くフラットでベビーカーが快適、江戸東京たてもの園を併設', budget: 'free',
      pricing: { adult: '無料（公園入場）', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '井の頭公園より道幅が広く人が分散するので、ベビーカーでもストレスが少ない',
      kidReport: {
        source: 'visited',
        visitAge: '1歳ごろ',
        strollerNote: 'かなり優秀。園路が広くフラットで、井の頭公園より道幅が広く人も分散するのでストレスが少ない。芝生エリアは押しにくいが、メインの導線は問題なし。',
        crowdNote: '広いので「激混み感」は井の頭より弱い。ただし遊具周辺・桜の時期・BBQエリアは混む。朝9〜10時か15時以降が狙い目。',
        diaperNote: 'サービスセンターや江戸東京たてもの園周辺に授乳・おむつ替えあり。多目的トイレやビジターセンターが使いやすい。',
        stayNote: '長く居られるタイプ。0〜1歳でもピクニック・散歩・シート遊びで2〜4時間。2歳を超えると半日〜1日コースになりやすい。',
        cautionNote: '夏は日陰が少ないエリアがある。とにかく広いので親が疲れやすく、自転車エリアの近くは要注意。遊具は休日かなり混む。',
      },
    },
    {
      name: '木場公園', category: 'park', place: 'outdoor', ages: ['0-1', '2-3', '4-6'], city: '江東区', ward: '江東区', note: 'ふれあい広場と都市緑化植物園', budget: 'free',
      nearestStation: 'kiba',
      walkMinutes: 5,
      pricing: { adult: '無料', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '木場公園大橋からの眺めが良い、東京都現代美術館と組み合わせやすい',
      nearby: '東京都現代美術館',
    },
    {
      name: '国営昭和記念公園', category: 'park', place: 'outdoor', ages: ['0-1', '2-3', '4-6'], city: '立川市', note: '都内最大級、こどもの森・水遊び広場', budget: 'low',
      pricing: { adult: '450円', elementary: '無料（中学生以下）', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: 'こどもの森のふわふわドームと雲の海（巨大トランポリン）が大人気。レンタサイクル必須級の広さ',
      popular: true,
      kidReport: {
        source: 'visited',
        visitAge: '0歳〜小学生まで（年齢を問わず使いやすい）',
        strollerNote: '最強クラス。園路が広くスロープが多く段差が少ない。レンタルベビーカーもあり。芝生や日本庭園側は少しガタつく。',
        crowdNote: '広すぎて全体には分散されるが、ふわふわドーム・水遊び・花イベントは激混み。開園直後が狙い目。',
        diaperNote: 'かなり充実。授乳室・おむつ台が多く、赤ちゃん連れへの配慮が強い。',
        stayNote: '普通に半日〜1日。0歳でもピクニックで3〜5時間は過ごせる。',
        cautionNote: 'とにかく広く親が疲れる。西立川口からの入園がかなり楽。夏は暑さ対策が必須。',
      },
      waterPlay: true,
      facilities: {
        bathroom: 'yes',
        diaperChange: 'yes',
      },
    },
    // ===== 運営者が実際に子連れで訪問したスポット（kidReport は lib/kid-reports.ts から name 一致でマージ）=====
    {
      name: '石神井公園', category: 'park', place: 'outdoor', ages: ['0-1', '2-3', '4-6'], city: '練馬区', ward: '練馬区', note: '2つの池を囲む緑地、ボートと木陰の散策路', budget: 'free',
    },
    {
      name: '野川公園', category: 'park', place: 'outdoor', ages: ['0-1', '2-3', '4-6'], city: '調布市', note: '野川沿いの広大な自然公園、自然観察園とわき水', budget: 'free',
    },
    {
      name: '武蔵野公園', category: 'park', place: 'outdoor', ages: ['0-1', '2-3', '4-6'], city: '府中市', note: '野川沿いの自然豊かな公園、苗圃とくじら山', budget: 'free',
    },
    {
      name: '府中の森公園', category: 'park', place: 'outdoor', ages: ['0-1', '2-3', '4-6'], city: '府中市', note: '大型遊具と芝生広場、府中市美術館に隣接', budget: 'free',
      playgroundFeatures: ['athletic'],
    },
    {
      name: '武蔵国分寺公園', category: 'park', place: 'outdoor', ages: ['0-1', '2-3', '4-6'], city: '国分寺市', note: '円形広場と霧の噴水、広い芝生でのんびり', budget: 'free',
      waterPlay: true,
    },
    {
      name: '神代植物公園', category: 'park', place: 'outdoor', ages: ['0-1', '2-3'], city: '調布市', note: 'バラ園と大温室、舗装された散策路でベビーカー快適', budget: 'low',
    },
    {
      name: '林試の森公園', category: 'park', place: 'outdoor', ages: ['0-1', '2-3', '4-6'], city: '品川区', ward: '品川区', note: '巨木と木陰が多い緑地、夏はじゃぶじゃぶ池', budget: 'free',
      nearestStation: 'musashi-koyama',
      walkMinutes: 10,
      waterPlay: true,
    },
    {
      name: '多摩六都科学館', category: 'museum', place: 'indoor', ages: ['2-3', '4-6'], city: '西東京市', note: '世界最大級のプラネタリウムと体験型展示', budget: 'low',
      summerCool: true,
    },
    {
      name: '杉並アニメーションミュージアム', category: 'museum', place: 'indoor', ages: ['4-6'], city: '杉並区', ward: '杉並区', note: '日本のアニメの歴史を学べる体験型ミュージアム、入館無料', budget: 'free',
      agesLabel: '小さな子どもから大人まで（公式）', // 2026-10-23 公式で確認（data/tokyo-facility-official-ages-2026-10.json）
      summerCool: true,
    },
    {
      name: '0123吉祥寺・0123はらっぱ', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3'], city: '武蔵野市', note: '0〜3歳の親子のための武蔵野市の屋内施設', budget: 'free',
      summerCool: true,
    },
    {
      name: '京王あそびの森 HUGHUG', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '日野市', note: '高幡不動駅前の屋内遊び場、大型ネット遊具が名物', budget: 'mid',
      agesLabel: '6ヶ月〜小学生向けの遊具が中心（公式）', // 2026-10-23 公式で確認（data/tokyo-facility-official-ages-2026-10.json）
      summerCool: true,
    },
    {
      name: 'しながわ水族館', category: 'aquarium', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '品川区', ward: '品川区', note: 'トンネル水槽とイルカショー、しながわ区民公園内', budget: 'low',
      nearestStation: 'omori-kaigan',
      walkMinutes: 8,
      summerCool: true,
      waterPlay: true,
    },
    {
      name: '板橋区立こども動物園', category: 'zoo', place: 'outdoor', ages: ['2-3', '4-6'], city: '板橋区', ward: '板橋区', note: 'モルモットふれあいとポニー乗馬、入園無料', budget: 'free',
    },
    {
      name: '江戸川区自然動物園（行船公園）', category: 'zoo', place: 'outdoor', ages: ['2-3', '4-6'], city: '江戸川区', ward: '江戸川区', note: '行船公園内のふれあい動物園、入園無料', budget: 'free',
    },
    {
      name: '足立区生物園', category: 'zoo', place: 'indoor', ages: ['2-3', '4-6'], city: '足立区', ward: '足立区', note: '昆虫から大型動物まで、屋内中心で雨の日もOK', budget: 'low',
      summerCool: true,
    },
    {
      name: '江戸東京たてもの園', category: 'museum', place: 'mixed', ages: ['2-3', '4-6'], city: '小金井市', note: '小金井公園内、復元建造物を歩いて見学できる野外博物館', budget: 'low',
      summerCool: true,
    },
    {
      name: '京王れーるランド', category: 'museum', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '日野市', note: '多摩動物公園駅前、運転シミュレーターとプラレール', budget: 'low',
      summerCool: true,
    },
    {
      name: '府中市郷土の森博物館', category: 'museum', place: 'mixed', ages: ['2-3', '4-6'], city: '府中市', note: '復元建物とプラネタリウム、梅園と自然観察', budget: 'low',
      summerCool: true,
    },
    {
      name: '葛西臨海公園', category: 'park', place: 'outdoor', ages: ['0-1', '2-3', '4-6'], city: '江戸川区', ward: '江戸川区', note: '水族園併設、芝生広場と観覧車', budget: 'free',
      nearestStation: 'kasai-rinkai-koen',
      walkMinutes: 1,
      pricing: { adult: '無料（公園）', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      // 2026-10-02 公式で確認: 入園無料。ダイヤと花の大観覧車は一般（3歳以上）800円（泉陽興業）
      hiddenTip: '葛西臨海水族園とセット、観覧車は3歳以上800円',
      nearby: '葛西臨海水族園',
    },
    {
      name: '浮間公園', category: 'park', place: 'outdoor', ages: ['0-1', '2-3', '4-6'], city: '板橋区', ward: '板橋区', note: '浮間舟渡駅前、池と風車のある親水公園', budget: 'free',
      pricing: { adult: '無料', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'JR埼京線浮間舟渡駅徒歩1分、釣り場と幼児プール（夏）あり',
    },
    {
      name: '善福寺公園', category: 'park', place: 'outdoor', ages: ['0-1', '2-3', '4-6'], city: '杉並区', ward: '杉並区', note: '上下2つの池、ボートと自然観察', budget: 'free',
      pricing: { adult: '無料', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      // 2026-10-02 公式で確認: 入園無料。ボート場は土日祝のみ（12〜2月は冬季休業）、ローボート800円・サイクル/アニマルボート1,000円（各30分）
      hiddenTip: '井の頭公園より空いている、ボート（土日祝のみ・800〜1,000円/30分）でゆったり過ごせる',
    },
    {
      name: '光が丘公園', category: 'park', place: 'outdoor', ages: ['2-3', '4-6'], city: '練馬区', ward: '練馬区', note: '都内有数の広さ、芝生広場とアスレチック', budget: 'free',
      nearestStation: 'hikarigaoka',
      walkMinutes: 8,
      pricing: { adult: '無料', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '60ha超の広さ、バーベキュー広場（要予約）も併設',
      playgroundFeatures: ['athletic'],
    },
    {
      name: '水元公園', category: 'park', place: 'outdoor', ages: ['2-3', '4-6'], city: '葛飾区', ward: '葛飾区', note: '水郷の景観、菖蒲園が見事', budget: 'free',
      pricing: { adult: '無料', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '6月の花菖蒲が圧巻、バードサンクチュアリで野鳥観察',
    },
    {
      name: '舎人公園', category: 'park', place: 'outdoor', ages: ['2-3', '4-6'], city: '足立区', ward: '足立区', note: '日暮里舎人ライナー舎人公園駅前、大型遊具', budget: 'free',
      nearestStation: 'toneri-koen',
      walkMinutes: 1,
      pricing: { adult: '無料', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '園内に「あさひの広場」のローラーすべり台、夏は噴水で水遊び',
      playgroundFeatures: ['athletic'],
    },
    {
      name: '東京港野鳥公園', category: 'park', place: 'outdoor', ages: ['4-6'], city: '大田区', ward: '大田区', note: '大井埠頭、自然観察と探鳥', budget: 'low',
      nearestStation: 'ryutsu-center',
      walkMinutes: 15,
      pricing: { adult: '300円', elementary: '無料（中学生以下）', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '都心とは思えない自然、4歳以上の自然観察デビューに最適',
    },
    {
      name: '夢の島公園', category: 'park', place: 'outdoor', ages: ['2-3', '4-6'], city: '江東区', ward: '江東区', note: '熱帯植物館と広い芝生、BBQ可', budget: 'low',
      nearestStation: 'shin-kiba',
      walkMinutes: 5,
      // 2026-12-08 公式で確認: 公園は入園無料（一部有料施設あり）https://www.tokyo-park.or.jp/park/yumenoshima/ ／
      // 夢の島熱帯植物館は一般250円・65歳以上120円・中学生（都外）100円・都内在住在学の中学生と小学生以下は無料 https://www.yumenoshima.jp/botanicalhall/access
      budgetLabel: '入園無料（夢の島熱帯植物館は一般250円）',
      pricing: { adult: '250円（熱帯植物館）', elementary: '無料（小学生以下・都内在住/在学の中学生。都外の中学生は100円・熱帯植物館）', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '熱帯植物館は雨天時の屋内避難に便利、冬も暖かい',
      playgroundFeatures: ['bbq'],
    },
    {
      name: '清澄庭園', category: 'park', place: 'outdoor', ages: ['2-3', '4-6'], city: '江東区', ward: '江東区', note: '回遊式庭園、池に大きな鯉と亀', budget: 'low',
      nearestStation: 'kiyosumi-shirakawa',
      walkMinutes: 3,
      // 2026-10-02 公式で確認: 一般150円・65歳以上70円（小学生以下及び都内在住・在学の中学生は無料）。鯉の餌の記載は公式に無し
      // 2026-12-08 公式で再確認（料金は同じ）: https://www.tokyo-park.or.jp/park/kiyosumi/
      pricing: { adult: '150円', elementary: '無料（小学生以下・都内在住/在学の中学生）', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '150円で本格庭園、池の大きな鯉や亀に子どもが喜ぶ',
    },
    {
      name: '小石川後楽園', category: 'park', place: 'outdoor', ages: ['4-6'], city: '文京区', ward: '文京区', note: '東京ドーム隣接、季節の花が見事', budget: 'low',
      nearestStation: 'iidabashi',
      walkMinutes: 8,
      // 2026-10-02 公式で確認: 一般300円・65歳以上150円（小学生以下及び都内在住・在学の中学生は無料）
      pricing: { adult: '300円', elementary: '無料（小学生以下・都内在住/在学の中学生）', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '東京ドームシティ・後楽園遊園地とセットで半日コース',
    },
    {
      name: '新宿御苑', category: 'park', place: 'outdoor', ages: ['0-1', '2-3', '4-6'], city: '新宿区', ward: '新宿区', note: '広大な芝生と複数の庭園様式', budget: 'low',
      nearestStation: 'shinjuku-gyoemmae',
      walkMinutes: 5,
      pricing: { adult: '500円', elementary: '無料（中学生以下）', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: 'ベビーカー貸出（無料・先着）あり、芝生でピクニック向き。ボール遊び・自転車・ペット入園は禁止',
      popular: true,
      facilities: {
        bathroom: 'yes',
        diaperChange: 'yes',
      },
    },

    // ===== 季節限定（東京）=====
    {
      name: '高尾山', category: 'park', place: 'outdoor', ages: ['2-3', '4-6'], city: '八王子市', note: 'ケーブルカー利用で未就学児もOK', budget: 'low',
      pricing: { adult: '950円（ケーブルカー往復）', elementary: '480円', preschool: '無料（未就学児）', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: '1号路（舗装路）はベビーカーOK、山頂までケーブルカー＋徒歩30分。秋の紅葉と春の桜が絶景',
      popular: true,
    },
    {
      name: '等々力渓谷', category: 'park', place: 'outdoor', ages: ['2-3', '4-6'], city: '世田谷区', ward: '世田谷区', note: '都心の自然渓谷、夏は涼スポット', budget: 'free',
      nearestStation: 'todoroki',
      walkMinutes: 3,
      pricing: { adult: '無料', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '世田谷区内とは思えない渓谷美、夏でも涼しい。階段急で抱っこ紐推奨',
    },
    {
      name: 'お台場海浜公園', category: 'park', place: 'outdoor', ages: ['2-3', '4-6'], city: '港区', ward: '港区', note: 'お台場ビーチで夏の水遊び', budget: 'free',
      nearestStation: 'odaiba-kaihinkoen',
      walkMinutes: 3,
      pricing: { adult: '無料', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: '遊泳は禁止だが水際遊びはOK、シャワー設備あり。夕日とレインボーブリッジの撮影スポット',
      waterPlay: true,
    },
    {
      name: '浅草寺・仲見世', category: 'seasonal', place: 'outdoor', ages: ['2-3', '4-6'], city: '台東区', ward: '台東区', note: '初詣・七五三、和菓子も楽しめる', budget: 'free',
      nearestStation: 'asakusa',
      walkMinutes: 5,
      pricing: { adult: '無料（参拝）', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'high', holiday: 'high' },
      hiddenTip: '人混みが激しいため抱っこ紐推奨、雷門前の写真は早朝が空いている',
      popular: true,
    },
    // ===== 追加スポット =====
    {
      name: '東京都美術館 アートスタディルーム', category: 'museum', place: 'indoor', ages: ['4-6'], city: '台東区', ward: '台東区', note: '上野、子ども向けアートワークショップ', budget: 'free',
      nearestStation: 'ueno',
      walkMinutes: 10,
      pricing: { adult: '無料（常設）', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'recommended',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '常設展は無料、子ども向けワークショップ「とびらラボ」が定期開催',
      summerCool: true,
    },
    {
      name: '東京国立博物館', category: 'museum', place: 'indoor', ages: ['4-6'], city: '台東区', ward: '台東区', note: '上野、ファミリー向けプログラムあり', budget: 'low',
      nearestStation: 'ueno',
      walkMinutes: 10,
      pricing: { adult: '1,000円', elementary: '無料（高校生以下）', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '高校生以下無料、月1の「親子ギャラリーツアー」が好評',
      summerCool: true,
    },
    {
      name: '東京タワー', category: 'amusement', place: 'mixed', ages: ['2-3', '4-6'], city: '港区', ward: '港区', note: '展望台と隣接の芝公園', budget: 'mid',
      nearestStation: 'akabanebashi',
      walkMinutes: 5,
      pricing: { adult: '1,500〜3,300円', elementary: '900〜2,200円', preschool: '700〜1,500円（4歳以上）', infant: '無料（3歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      // 2026-12-07 公式で再確認: フットタウンの階別案内は1F・2F・3F・5F・屋上・地下で、屋内アスレチックの記載なし（旧記述の「4階のフォレストパーク」を削除）
      hiddenTip: '雨の日もフットタウン（屋内）と展望台で過ごせる。ベビーカーはフットタウン1階インフォメーションで貸出（4歳未満・予約不可）、隣の芝公園も無料',
      popular: true,
      facilities: {
        bathroom: 'yes',
        diaperChange: 'yes',
        nursingRoom: 'yes',
        strollerRental: 'yes',
      },
    },
    {
      name: '東京スカイツリー展望デッキ', category: 'amusement', place: 'indoor', ages: ['2-3', '4-6'], city: '墨田区', ward: '墨田区', note: '世界最高クラスの自立式電波塔', budget: 'mid',
      nearestStation: 'tokyo-skytree',
      walkMinutes: 1,
      // 2026-12-08 公式で確認: 天望デッキは大人（15歳以上）1,800円〜・こども（6〜14歳）900円〜（来場日で変動・WEB価格。4Fの窓口・券売機は1枚500円の発券料が加算）。
      // 5歳以下の幼児と6歳以下の未就学児は無料。天望デッキ＆天望回廊は大人3,000円〜 https://www.tokyo-skytree.jp/ticket/individual/
      pricing: { adult: '1,800円〜（天望デッキ・来場日で変動・15歳以上）', elementary: '900円〜（天望デッキ・来場日で変動・6〜14歳）', preschool: '無料（5歳以下・6歳の未就学児）', infant: '無料' },
      reservation: 'recommended',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: 'ベビーカーOK、ガラス床は2歳以降に大ヒット。日時指定券で並ばずに済む',
      popular: true,
      summerCool: true,
      facilities: {
        bathroom: 'yes',
        diaperChange: 'yes',
        nursingRoom: 'yes',
        strollerRental: 'yes',
      },
    },
    {
      name: '城南島海浜公園', category: 'park', place: 'outdoor', ages: ['2-3', '4-6'], city: '大田区', ward: '大田区', note: '羽田の飛行機が間近に見える', budget: 'free',
      pricing: { adult: '無料', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '飛行機の離発着が真上、ファミリーキャンプ場（要予約）も併設',
    },
    {
      name: '東京駅前 行幸通り・丸の内仲通り', category: 'seasonal', place: 'outdoor', ages: ['2-3', '4-6'], city: '千代田区', ward: '千代田区', note: '冬のイルミネーション散策', budget: 'free',
      reservation: 'none',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: '11月下旬〜2月の丸の内イルミネーションは無料、KITTEと組み合わせ',
    },
    {
      name: 'チームラボプラネッツTOKYO DMM', category: 'museum', place: 'indoor', ages: ['2-3', '4-6'], city: '江東区', ward: '江東区', note: '豊洲、没入型デジタルアート', budget: 'mid',
      pricing: { adult: '3,800円', elementary: '1,500円', preschool: '無料（4歳以下）', infant: '無料' },
      reservation: 'recommended',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: '4歳以下無料、水のエリアあるので濡れてもいい服装で。日時指定推奨',
      popular: true,
      summerCool: true,
      facilities: {
        bathroom: 'yes',
        diaperChange: 'yes',
        nursingRoom: 'yes',
      },
    },
    {
      name: 'チームラボボーダレス（麻布台ヒルズ）', category: 'museum', place: 'indoor', ages: ['2-3', '4-6'], city: '港区', ward: '港区', note: '2024年移転オープン、デジタルアート', budget: 'mid',
      pricing: { adult: '3,800円', elementary: '1,500円', preschool: '無料（4歳以下）', infant: '無料' },
      reservation: 'recommended',
      crowdLevel: { weekday: 'high', holiday: 'high' },
      hiddenTip: '麻布台ヒルズ内、2024年2月オープン。混雑激しく事前予約必須',
      summerCool: true,
    },
    {
      name: '羽村市動物公園', category: 'zoo', place: 'outdoor', ages: ['2-3', '4-6'], city: '羽村市', note: 'コンパクトな動物園、入園料安い', budget: 'low',
      // 2026-09-26 公式（ヒノトントンZOO）で確認: 18才以上65才未満500円・65才以上200円・18才未満無料
      pricing: { adult: '500円', elementary: '無料（18才未満）', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'low' },
      hiddenTip: '1時間程度で回れる規模、18才未満は入園無料。愛称はヒノトントンZOO',
    },
    {
      name: '井の頭自然文化園', category: 'zoo', place: 'outdoor', ages: ['2-3', '4-6'], city: '武蔵野市', note: '井の頭公園内、リスの小径が人気', budget: 'low',
      pricing: { adult: '400円', elementary: '無料（小学生以下）', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '小学生以下は無料。リスの放し飼いコーナーがある',
      nearby: '井の頭恩賜公園',
    },
    {
      name: 'よみうりランド', category: 'amusement', place: 'outdoor', ages: ['2-3', '4-6'], city: '稲城市', note: '幼児エリア「らんらんらんど」充実', budget: 'high',
      pricing: { adult: '3,900〜5,800円', elementary: '3,100〜4,600円', preschool: '2,200〜3,400円（3歳以上）', infant: '無料（2歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: 'らんらんらんどに身長制限ゼロのアトラクション多数、グッジョバ!! も人気',
      popular: true,
      facilities: {
        bathroom: 'yes',
        diaperChange: 'yes',
        nursingRoom: 'yes',
        strollerRental: 'yes',
      },
    },
    {
      name: '池袋防災館', category: 'museum', place: 'indoor', ages: ['4-6'], city: '豊島区', ward: '豊島区', note: '池袋駅徒歩5分、無料の防災体験', budget: 'free',
      agesLabel: '体験ごとに年齢制限あり（地震体験は3歳以上・公式）', // 2026-10-23 公式で確認（data/tokyo-facility-official-ages-2026-10.json）
      pricing: { adult: '無料', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'recommended',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '無料、地震・消火・煙体験など2時間コース。4歳以上に教育的',
      summerCool: true,
    },
    {
      name: '本所防災館（墨田区）', category: 'museum', place: 'indoor', ages: ['4-6'], city: '墨田区', ward: '墨田区', note: '東京消防庁、無料防災体験ツアー', budget: 'free',
      agesLabel: '体験ごとに年齢制限あり（地震体験は満3歳以上・公式）', // 2026-10-23 公式で確認（data/tokyo-facility-official-ages-2026-10.json）
      pricing: { adult: '無料', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'recommended',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '完全無料、4歳以上の防災体験。事前予約でツアー型見学',
      summerCool: true,
    },
    {
      name: 'グランパーク田町・キッズスペース', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3'], city: '港区', ward: '港区', note: 'オフィスビル内の無料キッズスペース', budget: 'free',
      pricing: { adult: '無料', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'low' },
      hiddenTip: '田町駅徒歩3分、無料の屋内キッズスペース。空いていて穴場',
      summerCool: true,
    },
    {
      name: '昭和記念公園 こどもの森レインボーハンモック', category: 'park', place: 'outdoor', ages: ['2-3', '4-6'], city: '立川市', note: '昭和記念公園内の名物遊具', budget: 'low',
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: 'こどもの森内の巨大トランポリン、雨上がりは入場制限あり',
      nearby: '国営昭和記念公園',
    },
    {
      name: '東京競馬場（パドックひろば）', category: 'park', place: 'mixed', ages: ['2-3', '4-6'], city: '府中市', note: '入場200円で家族で楽しめる', budget: 'low',
      // 2026-10-02 公式で確認: 東京競馬開催日は原則200円（15歳未満無料）、平日・場外発売日は無料
      // 2026-12-08 公式で再確認: 競馬開催時 原則200円（15歳未満無料）・パークウインズ時（場外発売時）無料・日吉が丘公園（馬場内）は平日・場外発売日 無料
      // https://www.jra.go.jp/facilities/race/tokyo/access/hours.html （特別料金の開催日あり）
      budgetLabel: '競馬開催日は原則200円（15歳未満無料）・平日の馬場内開放日と場外発売日は無料',
      pricing: { adult: '200円（競馬開催日。平日・場外発売日は無料）', elementary: '無料（15歳未満）', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '200円で大型遊具・芝生・噴水・ポニー（土日のみ）が楽しめる穴場',
    },
    {
      name: '上野恩賜公園', category: 'park', place: 'outdoor', ages: ['0-1', '2-3', '4-6'], city: '台東区', ward: '台東区', note: '動物園・博物館の集合スポット', budget: 'free', budgetLabel: '無料（ただし、ボート場、各文化施設は有料）', // 2026-12-16 管理者（東京都東部公園緑地事務所）の訂正
      nearestStation: 'ueno',
      walkMinutes: 1,
      pricing: { adult: '無料', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: '春の桜は屋台＋花見、噴水広場のベンチで休憩。動物園・博物館のハブ',
      nearby: '上野動物園・国立科学博物館・東京国立博物館',
    },
    {
      name: '日比谷公園', category: 'park', place: 'outdoor', ages: ['0-1', '2-3', '4-6'], city: '千代田区', ward: '千代田区', note: '都心の歴史ある公園、噴水と遊具', budget: 'free',
      nearestStation: 'hibiya',
      walkMinutes: 1,
      pricing: { adult: '無料', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'mid', holiday: 'mid' },
      hiddenTip: 'にれの木広場の遊具、夏のイベント多数。日比谷ミッドタウンと組み合わせ',
      waterPlay: true,
    },
    {
      name: '代々木公園', category: 'park', place: 'outdoor', ages: ['0-1', '2-3', '4-6'], city: '渋谷区', ward: '渋谷区', note: '広大な芝生でピクニック', budget: 'free',
      nearestStation: 'harajuku',
      walkMinutes: 3,
      pricing: { adult: '無料', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: 'A地区の中央広場でピクニック、B地区のサイクリングコースで自転車練習',
    },
    {
      name: 'お台場 シンボルプロムナード公園', category: 'park', place: 'outdoor', ages: ['2-3', '4-6'], city: '港区', ward: '港区', note: 'お台場の中心、レインボーブリッジ眺望', budget: 'free',
      nearestStation: 'odaiba-kaihinkoen',
      walkMinutes: 5,
      pricing: { adult: '無料', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: '夏の水遊び広場（無料）、夜のライトアップが美しい',
    },
    {
      // 2026-08-13追加。設備は虎ノ門ヒルズ公式のインフォメーション（toranomonhills.com/information/）から。
      name: '虎ノ門ヒルズ', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], ward: '港区',
      note: '虎ノ門ヒルズ駅直結。森タワー・ビジネスタワー・ステーションタワーの各棟にベビールーム（授乳・オムツ交換）あり',
      nearestStation: 'toranomon-hills', walkMinutes: 1,
      reservation: 'none',
      crowdLevel: { weekday: 'mid', holiday: 'mid' },
      hiddenTip: '公式にベビールームは「授乳やオムツ交換などの際にご利用ください」と案内。各棟にオムツ交換台・オムツ用ごみ箱・椅子あり',
      facilities: { bathroom: 'yes', diaperChange: 'yes', nursingRoom: 'yes' },
      summerCool: true,
    },
    {
      // 2026-08-13追加。設備はららぽーと豊洲公式の施設・サービス案内から。
      name: 'アーバンドック ららぽーと豊洲', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], ward: '江東区',
      note: '豊洲駅直結。授乳室・おむつ交換室が館内5か所、おむつ交換室のみも5か所。セルフ式ベビーカーの貸出あり',
      nearestStation: 'toyosu', walkMinutes: 5,
      reservation: 'none',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: 'ベビーカーはコインリターン式で4ヶ月〜48ヶ月未満・身長100cmまで対応。ららぽーと豊洲1の1F〜3Fに複数設置',
      strollerAccess: true, kidsMenu: true,
      facilities: { bathroom: 'yes', diaperChange: 'yes', nursingRoom: 'yes', strollerRental: 'yes' },
      summerCool: true,
    },
    {
      // 2026-08-13追加。設備はオリナス錦糸町公式のサービス案内（olinas.jp/service/）から。
      name: 'オリナス錦糸町', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], ward: '墨田区',
      note: '錦糸町駅から徒歩圏。ベビーカーの貸出が無料で、授乳室はモール3Fとコア地下1Fの2か所',
      nearestStation: 'kinshicho', walkMinutes: 5,
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'ベビーカー貸出は10:00〜18:30・料金無料だが、貸出時に本人確認書類の提示が必要。台数に限りあり',
      facilities: { bathroom: 'yes', nursingRoom: 'yes', strollerRental: 'yes' },
      summerCool: true,
    },
    {
      // 2026-08-13追加。設備はアルカキット錦糸町公式の施設/サービス案内から。
      name: 'アルカキット錦糸町', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], ward: '墨田区',
      note: '錦糸町駅北口直結。授乳室は5Fのアカチャンホンポ内にあり、オムツ替用ベッドと多目的トイレも館内に用意',
      nearestStation: 'kinshicho', walkMinutes: 2,
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '授乳室はオムツ替えシート・紙パック飲料の自販機・給湯設備つき。10Fがレストラン街で11:00〜22:30',
      facilities: { bathroom: 'yes', diaperChange: 'yes', nursingRoom: 'yes' },
      summerCool: true,
    },
    {
      // 2026-08-13追加。設備はららテラス北綾瀬公式の施設・サービス案内から。
      name: 'ららテラス北綾瀬', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], ward: '足立区',
      note: '北綾瀬駅直結。2Fフードコート内に0〜3歳向けキッズコーナー、4Fにベビー休憩室（授乳室・調乳機・哺乳瓶洗浄シンク）',
      nearestStation: 'kita-ayase', walkMinutes: 1,
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'キッズコーナーは2Fフードコート内で対象0〜3歳。ベビーカーは地下駐車場の南側エレベーターホール外に100円リターン式（4ヶ月〜48ヶ月未満）',
      facilities: { bathroom: 'yes', diaperChange: 'yes', nursingRoom: 'yes', kidsSpace: 'yes', strollerRental: 'yes' },
      summerCool: true,
    },
    {
      // 2026-08-13追加。設備はららテラス HARUMI FLAG 公式の施設・サービス案内から。
      // 公式の「お子さま連れのお客さま」に記載があるのはオムツ交換室のみで、授乳室・ベビーカー貸出の
      // 記載は無い。無いものを書かないため facilities も diaperChange だけにしている。
      name: 'ららテラス HARUMI FLAG', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], ward: '中央区',
      note: '晴海の HARUMI FLAG 内。全館10:00〜21:00。公式に案内があるのはオムツ交換室で、授乳室・ベビーカー貸出の記載は無い',
      nearestStation: 'kachidoki', walkMinutes: 20,
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '2024年3月開業。授乳が必要な月齢なら、公式に授乳室の案内が無い点を見込んで行きたい',
      facilities: { bathroom: 'yes', diaperChange: 'yes' },
      summerCool: true,
    },
    {
      // 2026-08-13追加。設備は三井ショッピングパークアーバン公式「小さなお子さまをお連れのお客さまへ」から。
      name: 'コレド室町', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], ward: '中央区',
      note: '三越前駅直結。コレド室町1〜3・室町テラスに授乳室とおむつ交換台。ベビーカーレンタルあり',
      nearestStation: 'mitsukoshimae', walkMinutes: 1,
      reservation: 'none',
      crowdLevel: { weekday: 'mid', holiday: 'mid' },
      hiddenTip: 'ベビーカー貸出はコレド室町1地下1階の日本橋案内所で3台のみ。平日11:30〜19:30、土日祝11:30〜18:30。近くの福徳の森とコレド室町テラス大屋根広場が休憩に使える',
      facilities: { bathroom: 'yes', diaperChange: 'yes', nursingRoom: 'yes', strollerRental: 'yes' },
      summerCool: true,
    },
    {
      // 2026-08-13追加。設備は東武百貨店池袋店公式「お子様連れのお客様へのサービス」から。
      name: '東武百貨店 池袋店', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], ward: '豊島区',
      note: '池袋駅西口直結。ベビー休憩室が7Fと11Fの2か所にあり、7Fは授乳室3室・おむつ交換台5台・ベビーチェア6台と規模が大きい',
      nearestStation: 'ikebukuro', walkMinutes: 1,
      reservation: 'none',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: '7F2番地のベビー休憩室は給湯器・電子レンジ・おむつ/飲料の自販機つきで着替台も2台。11F1番地は個室3室＋ソファ席。ベビーカーは1F3番地入口でコインロック式（生後4ヶ月〜4歳・身長100cmまで）',
      facilities: { bathroom: 'yes', diaperChange: 'yes', nursingRoom: 'yes', strollerRental: 'yes' },
      summerCool: true,
    },
    {
      // 2026-08-13追加。設備は錦糸町マルイ公式のサービス・施設情報（0101.co.jp/054/facility/）から。
      name: '錦糸町マルイ', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], ward: '墨田区',
      note: '錦糸町駅北口直結。4Fにベビールーム（授乳室）。ベビーキープ付きオムツ交換台はB1F・2F〜7Fに設置',
      nearestStation: 'kinshicho', walkMinutes: 1,
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'ベビーカーは1Fエレベーターホールで貸出、生後1ヵ月〜4才（48ヵ月）まで対応と対象月齢が広い。ベビーチェア付きトイレは3F〜7Fの女子トイレ内',
      facilities: { bathroom: 'yes', diaperChange: 'yes', nursingRoom: 'yes', strollerRental: 'yes' },
      summerCool: true,
    },
    {
      // 2026-08-13追加。設備は南砂町ショッピングセンターSUNAMO公式の施設営業案内から。
      name: '南砂町ショッピングセンター SUNAMO', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], ward: '江東区',
      note: '南砂町駅から徒歩圏。授乳室が2F・3F・4Fの3か所にあり、個室授乳ブース・調乳用温水器・ベビー体重計まで揃う',
      nearestStation: 'minami-sunamachi', walkMinutes: 5,
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '授乳室は2Fインセンス奥・3F＃C-pla奥・4F回転寿司みさき奥。3階には足が伸ばせる授乳ソファ、3・4階にベビー体重計と身長計がある。ベビーカーは1Fインフォメーションカウンターで無料貸出、4Fに屋内遊び場「らくがキッズ」',
      facilities: { bathroom: 'yes', diaperChange: 'yes', nursingRoom: 'yes', strollerRental: 'yes', kidsSpace: 'yes' },
      summerCool: true,
    },
    {
      // 2026-08-13追加。フロア構成は ヨドバシ.com 公式のマルチメディア池袋フロア情報
      //   （yodobashi.com/ec/store/floor/0016/）から。旧・西武池袋本店の建物に2026年6月30日開業。
      // ※授乳室・おむつ替えの公式表記は確認できていないため facilities は立てていない
      //   （未指定＝未確認として「公式サイトでご確認ください」と表示される）。
      name: 'ヨドバシカメラ マルチメディア池袋', category: 'indoor', place: 'indoor', ages: ['2-3', '4-6'], ward: '豊島区',
      note: '池袋駅東口直結。5階がまるごとおもちゃフロアで、8階はレストランフロア。雨の日に子どもと時間をつぶせる',
      nearestStation: 'ikebukuro', walkMinutes: 2,
      officialUrl: 'https://www.yodobashi.com/ec/store/floor/0016/',
      reservation: 'none',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: '5階はトミカ・プラレール・アンパンマン・シルバニアファミリー・リカちゃん・メルちゃんに加えて幼児玩具/知育玩具/乗用玩具まで揃い、カプセルトイコーナーもある。食事は8階の飲食店フロア「LINKS DINING」。9:30〜22:00で年中無休なので、雨や猛暑の日の時間調整に使いやすい',
      nearby: '地下1階〜5階の各階に西武池袋本店への連絡口があり、行き来できる',
      summerCool: true,
    },
  ],
  kanagawa: [
      {
      name: '崎陽軒 横浜工場', category: 'museum', place: 'indoor', ages: ['2-3', '4-6'], city: '横浜市',
      note: 'シウマイとシウマイ弁当の製造ラインを見学できる工場。無料で、最後にできたてのシウマイの試食がある。', budget: 'free',
      // 2026-10-02 公式で確認: 参加費無料。工場ページ・予約ページに「15歳以下のみの参加不可」「ベビーカー不可」の記載はあるが、3歳未満の入場不可の記載は確認できず
      pricing: { adult: '見学無料', elementary: '見学無料', preschool: '見学無料', infant: '見学無料' },
      reservation: 'required',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: '15歳以下だけでは参加できず大人の同伴が必要で、見学中はベビーカーを使えない（公式）。開催は火・水・金・土の1日4回、定員45名・所要約90分と枠が小さく、予約は見学日の3か月前の同日0時から始まるので争奪戦になりやすい',
      accessTips: '神奈川県横浜市。完全予約制で、土曜の枠は特に埋まりやすいです。3歳未満のきょうだいは同伴できないため、事前に預け先を決めてから予約してください。',
    },
    {
      // 通年で味覚狩りが切り替わる永続スポット（いちご→さつまいも→みかん）。
      // 会期ものではないのでイベントのように失効しない。
      name: '津久井浜観光農園', category: 'harvest', place: 'outdoor', ages: ['2-3', '4-6'], city: '横須賀市',
      relatedArticleSlugs: ['imohori-kanagawa-kodzure'],
      note: '季節で「いちご狩り・さつまいも掘り・みかん狩り」が切り替わる横須賀の観光農園。同じ場所で年に3回ちがう収穫体験ができる。', budget: 'low',
      // 2026-10-02 公式で確認: いちご狩り 1/1〜4/5 2,800円・4/6〜5/5 2,000円、みかん狩り 大人（小学生以上）1,200円・3歳以上の幼児600円
      pricing: { adult: 'さつまいも掘り 5株1,500円（JAよこすか葉山公式・2026-09-18確認）／いちご狩り 2,000〜2,800円／みかん狩り 1,200円', elementary: 'みかん狩り 1,200円（小学生以上）', preschool: 'みかん狩り 600円（3歳以上）', infant: 'さつまいも掘りは1人5株 1,500円' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: 'いちご狩りは1/1〜5/5で4/6以降は2,000円に値下がり。さつまいも掘り・みかん狩りは秋。行く前に事務局 046-849-4506（平日9〜15時）で今どれをやっているか確認するのが確実',
      accessTips: '横須賀市津久井5-15-20。京急線 津久井浜駅から徒歩20分。畑は足元が土なので、ベビーカーより抱っこ紐が動きやすいです。',
    },
      {
      name: '日本民家園', category: 'museum', place: 'outdoor', ages: ['4-6'], city: '川崎市', note: '生田緑地内、古民家野外博物館', budget: 'low',
      pricing: { adult: '500円', elementary: '無料（高校生以下）', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '高校生以下無料、囲炉裏体験など昔遊び。雨でも軒下で過ごせる',
      nearby: '生田緑地',
      summerCool: true,
    },
    {
      name: '横浜・八景島シーパラダイス', category: 'aquarium', place: 'mixed', ages: ['2-3', '4-6'], city: '横浜市', note: '水族館＋遊園地＋海、1日コース', budget: 'high',
      // 2026-10-02 公式で確認: アクアリゾーツパス 大人・高校生3,500円・小中2,200円・幼児（4才以上）1,200円、ワンデーパス 5,900円・4,300円・2,600円、3才以下チケット不要（FAQ）
      pricing: { adult: '3,500円（水族館のみ）〜5,900円（ワンデーパス）', elementary: '2,200〜4,300円', preschool: '1,200〜2,600円（4歳以上）', infant: '無料（3歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: 'ワンデーパス（全施設）が割安。16時以降の楽園ナイトパスもある',
      nearby: '八景島駅直結、1日フルで遊べる',
      popular: true,
      summerCool: true,
      waterPlay: true,
      facilities: {
        bathroom: 'yes',
        diaperChange: 'yes',
        nursingRoom: 'yes',
        strollerRental: 'yes',
      },
    },
    {
      name: 'よこはま動物園ズーラシア', category: 'zoo', place: 'outdoor', ages: ['2-3', '4-6'], city: '横浜市', note: '世界の気候帯別展示、広大', budget: 'low',
      pricing: { adult: '800円', elementary: '200円', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '53ヘクタールの広さ、ベビーカー貸出あり。オカピ・インドライオンが見どころ',
    },
    {
      name: '新江ノ島水族館', category: 'aquarium', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '藤沢市', note: '相模湾大水槽とクラゲ展示', budget: 'mid',
      // 2026-10-02 公式で確認: 大人2,800円・高校生1,800円・中学生1,300円・小学生1,300円・幼児（3歳以上）900円
      pricing: { adult: '2,800円', elementary: '1,300円', preschool: '900円（3歳以上）', infant: '無料（2歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: 'イルカショー最終回（16時台）が空いている。江ノ島観光と組み合わせ',
      nearby: '江ノ島展望台・鎌倉大仏と合わせて1日コース',
      summerCool: true,
      waterPlay: true,
    },
    {
      name: '箱根彫刻の森美術館', category: 'museum', place: 'outdoor', ages: ['2-3', '4-6'], city: '箱根町', note: '野外彫刻＋子ども向けアート遊具', budget: 'mid',
      // 2026-10-02 公式で確認: 当日窓口 一般2,000円・大学高校生1,600円・中小学生800円・未就学児無料
      pricing: { adult: '2,000円', elementary: '800円（小中）', preschool: '無料（未就学児）', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '「ネットの森」（巨大ハンモック型遊具）が子どもに大人気。箱根登山鉄道彫刻の森駅から徒歩2分',
      nearby: '箱根湯本温泉と合わせて1泊プラン',
      summerCool: true,
    },
    // ===== 商業施設・モール（神奈川）=====
    {
      name: 'MARK IS みなとみらい', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '横浜市', note: '駅直結、屋上ガーデンとキッズエリア', budget: 'low',
      nearestStation: 'minato-mirai',
      walkMinutes: 1,
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: '4階のキッズエリアと授乳室、屋上「みんなの庭」で芝生休憩',
      summerCool: true,
    },
    {
      name: '横浜ベイクォーター', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '横浜市', note: '横浜駅徒歩7分、海沿いのモール', budget: 'low',
      nearestStation: 'yokohama',
      walkMinutes: 7,
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'デッキで電車・船が見える、ベビールームと多目的トイレが各階あり',
      summerCool: true,
    },
    {
      name: 'コレットマーレ桜木町', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '横浜市', note: '桜木町駅直結、映画館とレストラン', budget: 'low',
      nearestStation: 'sakuragicho',
      walkMinutes: 2,
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '5階のキッズエリアと授乳室、桜木町駅から徒歩2分',
      summerCool: true,
    },
    {
      name: 'グランツリー武蔵小杉', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '川崎市', note: '武蔵小杉駅徒歩4分、子連れ向け店舗多数', budget: 'low',
      nearestStation: 'musashi-kosugi',
      walkMinutes: 4,
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: '4階「キッズパーク」屋上庭園とふわふわドーム（無料）、雨でも晴れでも遊べる',
      summerCool: true,
    },
    {
      name: 'テラスモール湘南', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '藤沢市', note: '辻堂駅直結、ファミリー向け大型モール', budget: 'low',
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: '4階「リトルプラネット」（屋内デジタル遊び場）あり、雨天時の避難先',
      summerCool: true,
    },
    {
      name: 'みなとみらい東急スクエア', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '横浜市', note: 'みなとみらい駅直結、子連れ動線◎', budget: 'low',
      nearestStation: 'minato-mirai',
      walkMinutes: 1,
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'みなとみらい線駅直結、横浜美術館も近い',
      summerCool: true,
    },

    // ===== 屋内遊び場・体験（神奈川）=====
    {
      name: '原鉄道模型博物館', category: 'museum', place: 'indoor', ages: ['2-3', '4-6'], city: '横浜市', note: '世界最大級のジオラマ、電車好き必訪', budget: 'mid',
      nearestStation: 'yokohama',
      walkMinutes: 5,
      // 2026-10-02 公式で確認: 大人1,500円・中学高校生1,000円・小人（4歳以上）750円
      pricing: { adult: '1,500円', elementary: '750円', preschool: '750円（4歳以上）', infant: '無料（3歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '横浜駅徒歩5分、世界最大級の鉄道模型ジオラマ。日時指定推奨',
      summerCool: true,
    },
    {
      name: 'カップヌードルミュージアム横浜', category: 'museum', place: 'indoor', ages: ['2-3', '4-6'], city: '横浜市', note: 'みなとみらい、オリジナルカップヌードル作り', budget: 'low',
      nearestStation: 'minato-mirai',
      walkMinutes: 8,
      pricing: { adult: '500円', elementary: '無料（高校生以下）', preschool: '無料', infant: '無料' },
      reservation: 'recommended',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: 'マイカップヌードルファクトリー（500円/個）の予約は当日整理券、午前狙い目',
      summerCool: true,
    },
    {
      name: '川崎市 藤子・F・不二雄ミュージアム', category: 'museum', place: 'mixed', ages: ['2-3', '4-6'], city: '川崎市', note: 'ドラえもんの世界観、登戸駅シャトルバス', budget: 'mid',
      nearestStation: 'noborito',
      walkMinutes: 16,
      // 2026-10-02 公式で確認: 大人・大学生1,000円・高校中学生700円・子ども（4歳以上）500円・3歳以下無料
      pricing: { adult: '1,000円', elementary: '500円', preschool: '500円（4歳以上）', infant: '無料（3歳以下）' },
      reservation: 'required',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: '完全予約制（10時/12時/14時/16時の4回入場）、ローソンで前売り購入',
      popular: true,
      summerCool: true,
      facilities: {
        bathroom: 'yes',
        diaperChange: 'yes',
        nursingRoom: 'yes',
      },
    },
    {
      name: 'シルク博物館', category: 'museum', place: 'indoor', ages: ['4-6'], city: '横浜市', note: '横浜開港の歴史、繭から糸取り体験', budget: 'low',
      nearestStation: 'kannai',
      walkMinutes: 8,
      // 2026-10-02 公式で確認: 一般500円・大学生300円・高校生・小中学生100円。未就学児の料金は公式に記載なし（幼児区分を削除）
      pricing: { adult: '500円', elementary: '100円（小・中・高校生）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'low' },
      hiddenTip: '繭から糸取り体験（要予約・無料）が珍しい、馬車道駅徒歩3分',
      summerCool: true,
    },
    {
      name: '神奈川県立 生命の星・地球博物館', category: 'museum', place: 'indoor', ages: ['4-6'], city: '小田原市', note: '小田原、恐竜骨格と地球の歴史', budget: 'low',
      pricing: { adult: '520円', elementary: '無料（中学生以下）', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '入生田駅徒歩3分、巨大な恐竜骨格と動物剥製。中学生以下無料で良コスパ',
      summerCool: true,
    },
    {
      name: '小田原こどもの森公園わんぱくらんど', category: 'park', place: 'outdoor', ages: ['2-3', '4-6'], city: '小田原市', note: '無料の大型公園、SLや遊具豊富', budget: 'free',
      budgetLabel: '入園無料',
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '入園無料、列車・ロードトレイン（大人300円・小学生100円/片道、未就学児無料）と自然遊具で1日遊べる',
    },
    {
      name: 'こどもの国（横浜）', category: 'park', place: 'outdoor', ages: ['2-3', '4-6'], city: '横浜市', note: '広大な丘陵公園、牧場・プール・SL', budget: 'low',
      pricing: { adult: '600円', elementary: '200円', preschool: '200円（3歳以上）', infant: '無料（2歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '東急こどもの国線終点、牧場・プール（夏）・スケート（冬）と通年型',
      popular: true,
      waterPlay: true,
      facilities: {
        bathroom: 'yes',
        diaperChange: 'yes',
      },
    },
    {
      name: '辻堂海浜公園', category: 'park', place: 'outdoor', ages: ['2-3', '4-6'], city: '藤沢市', note: '夏の交通公園とジャンボプール', budget: 'low',
      pricing: { adult: '無料（公園）', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: '交通公園で自転車練習無料、夏は本格プール（別料金）併設',
      waterPlay: true,
    },
    {
      name: '湘南台文化センターこども館', category: 'museum', place: 'indoor', ages: ['2-3', '4-6'], city: '藤沢市', note: '湘南台駅直結、体験型の科学展示とプラネタリウム', budget: 'low',
      // 2026-10-02 公式で確認: 展示ホール おとな300円・こども（小中学生）100円・幼児無料、宇宙劇場 おとな500円・こども200円（座席を使う幼児はこども料金）
      pricing: { adult: '300円（展示ホール）', elementary: '100円（小・中学生）', preschool: '無料（展示ホール・大人の同伴が必要）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '展示ホールは大人300円・小中学生100円、宇宙劇場（プラネタリウム）は大人500円・小中学生200円。雨天時の救世主',
      summerCool: true,
    },
    {
      name: 'はまぎん こども宇宙科学館', category: 'museum', place: 'indoor', ages: ['2-3', '4-6'], city: '横浜市', note: '洋光台、プラネタリウムと体験展示', budget: 'low',
      pricing: { adult: '400円', elementary: '200円', preschool: '無料（未就学児）', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '5階建ての宇宙テーマ館、未就学児無料で良コスパ',
      summerCool: true,
    },
    {
      name: '箱根湯本駅前 旧街道周辺', category: 'seasonal', place: 'outdoor', ages: ['2-3', '4-6'], city: '箱根町', note: '日帰り温泉と寄木細工体験', budget: 'mid',
      reservation: 'none',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: '箱根登山鉄道で雨天も移動楽、寄木細工体験（畑宿）2歳から可',
    },
    {
      name: '江ノ島水族館前ビーチ・片瀬東浜', category: 'seasonal', place: 'outdoor', ages: ['2-3', '4-6'], city: '藤沢市', note: '夏の海水浴、駅近・トイレ完備', budget: 'free',
      pricing: { adult: '無料', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: '小田急片瀬江ノ島駅徒歩3分、家族用海の家多数。シャワー有料',
      waterPlay: true,
    },
    {
      name: '生田緑地', category: 'park', place: 'outdoor', ages: ['2-3', '4-6'], city: '川崎市', note: '日本民家園・科学館・プラネタリウム', budget: 'low',
      nearestStation: 'noborito',
      walkMinutes: 12,
      // 2026-10-02 公式で確認: 日本民家園 一般550円・高校大学生330円・中学生以下無料
      // 2026-12-08 公式で再確認: 日本民家園 一般550円 https://www.nihonminkaen.jp/information ／かわさき宙と緑の科学館は入場無料（プラネタリウムは一般400円）https://www.nature-kawasaki.jp/
      // 緑地そのものの入園料は公式に書かれていないので「施設ごと」と書く
      budgetLabel: '施設ごとに異なる（日本民家園は一般550円・科学館の展示は無料）',
      pricing: { adult: '550円（日本民家園）', elementary: '無料（中学生以下）', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '広大な丘陵公園と複数施設の複合、藤子・F・不二雄ミュージアムも隣接',
      nearby: '川崎市 藤子・F・不二雄ミュージアム',
    },
    // ===== 横浜市 子連れOKレストラン（大型商業施設・デパートのレストラン街。実在施設のみ） =====
    {
      name: '横浜タカシマヤ レストラン（横浜駅西口）', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
      ward: '横浜市西区', city: '横浜市', budget: 'mid',
      note: '横浜駅直結のデパート。ベビーカーで回れ、子連れOK・キッズメニューのある飲食店が入る。館内にベビー休憩室・授乳室・おむつ替えあり',
      nearestStation: 'yokohama', walkMinutes: 1,
      pricing: { preschool: 'キッズメニューのある店あり' },
      strollerAccess: true,
      facilities: { diaperChange: 'yes', nursingRoom: 'yes', strollerRental: 'yes' },
    },
    {
      name: 'そごう横浜 レストラン街（横浜駅東口）', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
      ward: '横浜市西区', city: '横浜市', budget: 'mid',
      note: '横浜駅東口直結のデパート。10Fダイニングパーク等。ベビーカー入店OK・子連れ向けの店が入り、館内にベビー休憩室・おむつ替えあり',
      nearestStation: 'yokohama', walkMinutes: 3,
      pricing: { preschool: 'キッズメニューのある店あり' },
      strollerAccess: true,
      facilities: { diaperChange: 'yes', nursingRoom: 'yes', strollerRental: 'yes' },
    },
    {
      name: 'ランドマークプラザ（みなとみらい）', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
      ward: '横浜市西区', city: '横浜市', budget: 'mid',
      note: '横浜ランドマークタワー低層の商業施設。ベビーカーで回れる広い通路、子連れOK・キッズメニューのある飲食店が複数。おむつ替え・授乳室あり',
      nearestStation: 'minato-mirai', walkMinutes: 3,
      pricing: { adult: 'ランチ1,200円〜', preschool: 'キッズメニューのある店あり' },
      strollerAccess: true, babyChair: true, kidsMenu: true,
      facilities: { diaperChange: 'yes', nursingRoom: 'yes', strollerRental: 'yes' },
    },
    {
      name: 'クイーンズスクエア横浜（みなとみらい）', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
      ward: '横浜市西区', city: '横浜市', budget: 'mid',
      note: 'みなとみらい駅直結の複合施設。ベビーカーで回れ、子連れOK・キッズメニューのある飲食店が入る。館内にベビー休憩室・おむつ替えあり',
      nearestStation: 'minato-mirai', walkMinutes: 1,
      pricing: { adult: 'ランチ1,200円〜', preschool: 'キッズメニューのある店あり' },
      strollerAccess: true, babyChair: true, kidsMenu: true,
      facilities: { diaperChange: 'yes', nursingRoom: 'yes', strollerRental: 'yes' },
    },
    {
      name: 'ジョイナス（横浜駅西口）', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
      ward: '横浜市西区', city: '横浜市', budget: 'low',
      note: '横浜駅西口直結のショッピングセンター。ベビーカー入店OK・ファミリー向けやカフェが入り、館内におむつ替え・授乳室あり',
      nearestStation: 'yokohama', walkMinutes: 1,
      pricing: { adult: 'ランチ1,000円〜', preschool: 'キッズメニューのある店あり' },
      strollerAccess: true, babyChair: true, kidsMenu: true,
      facilities: { diaperChange: 'yes', nursingRoom: 'yes', strollerRental: 'yes' },
    },
    {
      // 2026-08-13追加。設備はららぽーと海老名公式の施設・サービス案内から。
      name: 'ららぽーと海老名', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '海老名市',
      note: '海老名駅直結。完全個室のベビーケアルーム「mamaro」が3Fに3か所。おむつ替え室は1F〜4Fに計10か所',
      nearestStation: 'ebina', walkMinutes: 2,
      reservation: 'none',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: 'ベビー休憩室は3Fの coasis もぐもぐの森（ベビーチェア・調乳機）とゲンキ・キッズ裏（電子レンジ・ベビーチェア）。3Fフードコート内のおむつ替え室にも電子レンジと調乳機がある',
      strollerAccess: true, kidsMenu: true,
      facilities: { bathroom: 'yes', diaperChange: 'yes', nursingRoom: 'yes', strollerRental: 'yes' },
      summerCool: true,
    },
    {
      // 2026-08-13追加。設備はららぽーと湘南平塚公式の施設・サービス案内から。
      name: 'ららぽーと湘南平塚', category: 'indoor', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '平塚市',
      note: '平塚駅から徒歩圏。ベビー休憩室は1F西側・3F東側で授乳室・オムツ交換台・給湯器つき。キッズトイレも3か所',
      nearestStation: 'hiratsuka', walkMinutes: 10,
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: '完全個室のベビーケアルーム「mamaro」が湘南Food Hall（フードコート）内キッズエリア付近にある。ベビーカーは2ヶ月〜36ヶ月・15kg以下対応で100円リターン式、屋上を含む館内10か所以上',
      strollerAccess: true, kidsMenu: true,
      facilities: { bathroom: 'yes', diaperChange: 'yes', nursingRoom: 'yes', strollerRental: 'yes', kidsSpace: 'yes' },
      summerCool: true,
    },
  ],

  // ===== 中部 =====
  niigata: [
    {
      name: 'マリンピア日本海', category: 'aquarium', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '新潟市', note: '日本海側最大級、イルカショー', budget: 'low',
      // 2026-10-02 公式で確認: 大人（高校生以上）1,500円・小人（小中学生）600円・幼児（4歳から）200円・乳児（3歳まで）無料
      pricing: { adult: '1,500円', elementary: '600円', preschool: '200円（4歳以上）', infant: '無料（3歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '日本海側最大級、イルカパフォーマンスは1日3-4回',
      summerCool: true,
      waterPlay: true,
    },
  ],
  toyama: [
    {
      name: '魚津水族館', category: 'aquarium', place: 'indoor', ages: ['2-3', '4-6'], city: '魚津市', note: '富山湾の深海魚展示', budget: 'low',
      // 2026-10-02 公式で確認: 一般（高校生以上）1,000円・小中学生500円・幼児（3歳以上）200円。3歳未満の料金は公式に記載なし
      pricing: { adult: '1,000円', elementary: '500円', preschool: '200円（3歳以上）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '富山湾特有のホタルイカやミラージュランド隣接',
      summerCool: true,
      waterPlay: true,
    },
    {
      name: 'ミラージュランド', category: 'amusement', place: 'outdoor', ages: ['2-3', '4-6'], city: '魚津市', note: '小規模で0-6歳に丁度良い遊園地', budget: 'low',
      // 2026-10-02 公式で確認: 入園料無料、のりもの券1枚200円・遊具ごとに2〜4枚、遊具は3歳以上有料・0〜2歳無料
      pricing: { adult: '無料（入園）', elementary: '乗り物各400〜800円（のりもの券200円×2〜4枚）', preschool: '乗り物各400〜800円（3歳以上）', infant: '遊具無料（0〜2歳）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '入園無料、乗り物のみ別料金。小さい子向けアトラクションが揃う',
    },
  ],
  ishikawa: [
    {
      name: 'のとじま水族館', category: 'aquarium', place: 'mixed', ages: ['2-3', '4-6'], city: '七尾市', note: 'ジンベエザメ展示、能登半島の景色も', budget: 'mid',
      // 2026-10-02 公式で確認: 一般（高校生以上）1,890円・中学生以下（3歳以上）510円・3歳未満無料
      pricing: { adult: '1,890円', elementary: '510円', preschool: '510円（3歳以上）', infant: '無料（3歳未満）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'ジンベエザメが日本海側で唯一見られる水族館、能登和倉温泉と組み合わせ',
      summerCool: true,
      waterPlay: true,
    },
  ],
  fukui: [
    {
      name: '福井県立恐竜博物館', category: 'museum', place: 'indoor', ages: ['2-3', '4-6'], city: '勝山市', note: '国内最大級の恐竜展示、子どもに大人気', budget: 'low',
      pricing: { adult: '1,000円', elementary: '500円', preschool: '無料（未就学児）', infant: '無料' },
      reservation: 'required',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: '日時指定の完全予約制、土日は数ヶ月前から埋まる。恐竜ロボットが圧巻',
      popular: true,
      summerCool: true,
      facilities: {
        bathroom: 'yes',
        diaperChange: 'yes',
        nursingRoom: 'yes',
      },
    },
    {
      name: '越前松島水族館', category: 'aquarium', place: 'indoor', ages: ['2-3', '4-6'], city: '坂井市', note: 'イルカにタッチできる', budget: 'mid',
      // 2026-10-02 公式で確認: 一般2,200円・小中学生1,200円・幼児（3歳以上）600円・3歳未満無料
      pricing: { adult: '2,200円', elementary: '1,200円', preschool: '600円（3歳以上）', infant: '無料（2歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'イルカタッチ＆給餌体験（別料金）、東尋坊から車10分',
      summerCool: true,
      waterPlay: true,
    },
  ],
  shizuoka: [
    {
      name: '富士サファリパーク', category: 'zoo', place: 'mixed', ages: ['2-3', '4-6'], city: '裾野市', note: '車から動物観察＋ふれあい', budget: 'mid',
      // 2026-10-02 公式で確認: 一般 大人3,200円・子供（4歳〜中学生）2,000円・幼児（3歳以下）無料。ジャングルバス1,500円/人
      pricing: { adult: '3,200円', elementary: '2,000円', preschool: '2,000円（4歳以上）', infant: '無料（3歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: 'マイカーorジャングルバス（別料金1,500円/人）、天気悪いとライオン等が屋内、朝一10時開園直後が見応えあり',
      popular: true,
      facilities: {
        bathroom: 'yes',
        diaperChange: 'yes',
        nursingRoom: 'yes',
        strollerRental: 'yes',
      },
    },
    {
      name: '伊豆アニマルキングダム', category: 'zoo', place: 'mixed', ages: ['2-3', '4-6'], city: '東伊豆町', note: 'ホワイトタイガーに大接近、遊具もあり', budget: 'mid',
      pricing: { adult: '2,800円', elementary: '1,400円', preschool: '700円（4歳以上）', infant: '無料（3歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'ホワイトタイガーと至近距離、動物エリア＋遊園地＋プレイゾーンが一体',
    },
    {
      name: '東海大学海洋科学博物館', category: 'aquarium', place: 'indoor', ages: ['2-3', '4-6'], city: '静岡市', note: '機械の博物館併設', budget: 'low',
      pricing: { adult: '1,800円（共通券）', elementary: '900円', preschool: '無料（未就学児）', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '海洋科学博物館と自然史博物館の共通券でお得、三保の松原もすぐ',
      summerCool: true,
      waterPlay: true,
    },
    {
      name: 'ぐりんぱ（富士山2合目）', category: 'amusement', place: 'outdoor', ages: ['2-3', '4-6'], city: '裾野市', note: 'シルバニアビレッジ等、小さい子向け', budget: 'mid',
      // 2026-10-02 公式で確認: 入園料 大人（中学生〜59歳）平日1,100円・土休日1,300円・特定日1,500円、小人（3歳〜小学生）700〜1,100円
      pricing: { adult: '1,100〜1,500円（入園のみ）', elementary: '700〜1,100円', preschool: '700〜1,100円（3歳以上）', infant: '無料（2歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'シルバニアビレッジがあり0-6歳に最適、冬季休業あり要確認',
    },
  ],
  nagano: [
    {
      name: '茶臼山動物園', category: 'zoo', place: 'outdoor', ages: ['2-3', '4-6'], city: '長野市', note: 'レッサーパンダ発祥の動物園', budget: 'low',
      pricing: { adult: '600円', elementary: '100円（小中）', preschool: '無料（未就学児）', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'レッサーパンダの飼育頭数日本有数、春秋が動物が活発',
    },
  ],
  gifu: [
    {
      name: '世界淡水魚園水族館 アクア・トトぎふ', category: 'aquarium', place: 'indoor', ages: ['2-3', '4-6'], city: '各務原市', note: '世界最大級の淡水魚水族館', budget: 'mid',
      // 2026-10-02 公式で確認: 大人1,780円・中高生1,400円・小学生900円・幼児（3歳以上）500円
      pricing: { adult: '1,780円', elementary: '900円', preschool: '500円（3歳以上）', infant: '無料（2歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'オアシスパーク（無料遊具広場）隣接、水族館は所要90分',
      nearby: '河川環境楽園オアシスパーク＋アクア・トト＋観覧車で1日コース',
      summerCool: true,
      waterPlay: true,
    },
    {
      name: '各務原市民公園', category: 'park', place: 'outdoor', ages: ['2-3', '4-6'], city: '各務原市', note: 'アクア・トトに隣接、併せて1日', budget: 'free',
      pricing: { adult: '無料', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '駐車場無料、芝生広場でピクニック可',
    },
  ],
  shiga: [
    {
      name: '琵琶湖博物館', category: 'museum', place: 'indoor', ages: ['2-3', '4-6'], city: '草津市', note: '淡水魚展示と琵琶湖の歴史、広い', budget: 'low',
      // 2026-10-02 公式で確認: 常設展示 一般840円・大学生470円・高校生以下無料
      pricing: { adult: '840円', elementary: '無料（高校生以下）', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '体験型展示「ディスカバリールーム」が人気、水族館と博物館の中間的な施設',
      nearby: '隣接のからすま半島公園で芝生遊び',
      summerCool: true,
    },
    {
      name: 'ブルーメの丘', category: 'farm', place: 'outdoor', ages: ['2-3', '4-6'], city: '日野町', note: '動物ふれあい＋収穫体験＋遊具', budget: 'low',
      pricing: { adult: '1,000円', elementary: '600円', preschool: '300円（4歳以上）', infant: '無料（3歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '季節ごとの収穫体験（いちご・ブルーベリー・芋掘り）がおすすめ',
    },
  ],
  mie: [
    {
      name: '鳥羽水族館', category: 'aquarium', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '鳥羽市', note: '飼育種類数日本一、ジュゴン展示', budget: 'mid',
      pricing: { adult: '2,800円', elementary: '1,600円', preschool: '800円（3歳以上）', infant: '無料（2歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '日本で唯一のジュゴン展示、約1,200種の魚。所要2-3時間',
      popular: true,
      summerCool: true,
      waterPlay: true,
      facilities: {
        bathroom: 'yes',
        diaperChange: 'yes',
        nursingRoom: 'yes',
        strollerRental: 'yes',
      },
    },
    {
      name: '志摩スペイン村', category: 'amusement', place: 'mixed', ages: ['2-3', '4-6'], city: '志摩市', note: 'スペイン村パルケエスパーニャ', budget: 'high',
      // 2026-10-02 公式で確認: パスポート 大人5,900円・中人4,700円・小人（3〜11歳）4,100円、2歳以下は有料大人1名につき2名まで無料
      pricing: { adult: '5,900円', elementary: '4,100円', preschool: '4,100円（3歳以上）', infant: '無料（2歳以下・有料の大人1名につき2名まで）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '他テーマパークに比べて空いていて乗り物に乗りやすい、ナイター営業日以外は14時以降のアフタヌーンパスポート（大人3,000円・電子チケット限定）もある',
    },
  ],
  kagoshima: [
    {
      name: 'いおワールドかごしま水族館', category: 'aquarium', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '鹿児島市', note: 'ジンベエザメ展示、桜島も望める', budget: 'mid',
      // 2026-10-02 公式で確認: 入館料 大人（高校生以上）市外2,000円・市内1,500円、小人（小中学生）市外1,000円・市内750円。料金区分は大人・小人のみ
      pricing: { adult: '2,000円（鹿児島市外）／1,500円（市内）', elementary: '1,000円（市外）／750円（市内）', preschool: '無料（未就学児）', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '桜島をバックにジンベエザメ、イルカパフォーマンスは1日4回',
      summerCool: true,
      waterPlay: true,
    },
    {
      name: '平川動物公園', category: 'zoo', place: 'outdoor', ages: ['2-3', '4-6'], city: '鹿児島市', note: 'コアラ舎と遊園地併設', budget: 'low',
      // 2026-10-02 公式で確認: 2025年改定 一般（高校生以上）市外1,000円・市内750円、小中学生 市外200円・市内150円、幼児無料
      pricing: { adult: '1,000円（鹿児島市外）／750円（市内）', elementary: '200円（市外）／150円（市内）', preschool: '無料（幼児）', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '桜島を望む絶景動物園、遊園地（大型遊具はのりもの券1枚100円）併設',
    },
  ],
  tochigi: [
    {
      name: '那須どうぶつ王国', category: 'zoo', place: 'mixed', ages: ['0-1', '2-3', '4-6'], city: '那須町', note: '室内外で動物と触れ合える、雨天も楽しい', budget: 'mid',
      // 2026-09-26 公式で確認: 大人（中学生以上）2,900円・こども（3歳〜小学生）1,300円・3歳未満無料
      pricing: { adult: '2,900円', elementary: '1,300円', preschool: '1,300円（3歳以上）', infant: '無料（3歳未満）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: '王国ファーム（屋内）と王国タウン（屋外）、園内バス移動あり。雨天でも楽しめる',
      popular: true,
      facilities: {
        bathroom: 'yes',
        diaperChange: 'yes',
        nursingRoom: 'yes',
        strollerRental: 'yes',
      },
    },
    {
      name: '那須ハイランドパーク', category: 'amusement', place: 'outdoor', ages: ['2-3', '4-6'], city: '那須町', note: '小さい子向けアトラクションも多い', budget: 'high',
      // 2026-10-02 公式で確認: 入園のみ おとな（中学生以上）1,600円・こども（3歳〜小学生）800円、入園＋1日乗り放題のファンタジーパスセットは時期により別料金
      pricing: { adult: '1,600円（入園）', elementary: '800円', preschool: '800円（3歳以上）', infant: '無料（2歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: '身長制限のない幼児向けアトラクション多数、入園＋1日乗り放題のファンタジーパスセットあり（料金は時期で異なる）',
    },
    {
      name: '宇都宮動物園', category: 'zoo', place: 'outdoor', ages: ['2-3', '4-6'], city: '宇都宮市', note: '遊園地併設、動物との距離が近い', budget: 'low',
      // 2026-10-02 公式で確認: 動物園・遊園地 大人（中学生以上）1,600円・小人（3才〜小学生）800円、0〜2歳無料
      pricing: { adult: '1,600円（動物園・遊園地）', elementary: '800円', preschool: '800円（3歳以上）', infant: '無料（2歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '園内で販売するエサを動物に直接あげられる、動物に近づける小規模動物園の良さ',
    },
    // ===== 体験・季節（栃木）=====
    {
      name: 'あしかがフラワーパーク', category: 'park', place: 'outdoor', ages: ['0-1', '2-3', '4-6'], city: '足利市', note: '大藤と冬のイルミネーションが有名', budget: 'mid',
      // 2026-10-02 公式で確認: 大人400〜2,300円・子供（4才〜小学生）200〜1,200円（花の咲き具合で当日決定、夜の部は大人1,500円・子供800円）
      pricing: { adult: '400〜2,300円（時期変動）', elementary: '200〜1,200円', preschool: '200〜1,200円（4歳以上）', infant: '無料（3歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: '4月下旬〜5月上旬の大藤が世界的に有名、子供料金は4歳から。冬のイルミネーション「光の花の庭」も',
      popular: true,
    },
    {
      name: 'ツインリンクもてぎ（モビリティリゾートもてぎ）', category: 'amusement', place: 'mixed', ages: ['2-3', '4-6'], city: '茂木町', note: '森と自然のアスレチック、ホンダコレクションホール', budget: 'mid',
      // 2026-10-02 公式で確認: 入場料（ゲート）大人（中学生以上）2,000円・子ども（小学生）1,000円・幼児（3歳〜未就学児）1,000円。日程により料金設定あり
      pricing: { adult: '2,000円（入場）', elementary: '1,000円', preschool: '1,000円（3歳以上）', infant: '無料（2歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: '森のアスレチック「ITADAKI」「DOKIDOKI」が大人気、ホンダの歴代車展示も',
    },
    {
      name: '日光江戸村', category: 'seasonal', place: 'mixed', ages: ['2-3', '4-6'], city: '日光市', note: '世界遺産＋江戸時代テーマパーク', budget: 'mid',
      pricing: { adult: '1,300〜5,800円（施設別）', elementary: '650〜3,000円', preschool: '無料（未就学児）', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: '江戸村は4歳以上に刺激的、東照宮は文化遺産で大人も楽しめる',
    },
    {
      name: 'りんどう湖ファミリー牧場', category: 'farm', place: 'outdoor', ages: ['0-1', '2-3', '4-6'], city: '那須町', note: '動物ふれあい・乗り物・湖畔散策', budget: 'mid',
      pricing: { adult: '1,600円', elementary: '800円', preschool: '600円（3歳以上）', infant: '無料（2歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '0歳から楽しめる動物ふれあいと乗り物、那須エリアの定番',
    },
    {
      name: '宇都宮市子ども総合科学館', category: 'museum', place: 'indoor', ages: ['2-3', '4-6'], city: '宇都宮市', note: 'プラネタリウム・体験展示・屋外SL', budget: 'low',
      pricing: { adult: '550円', elementary: '220円', preschool: '無料（未就学児）', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '屋外展示のSLと宇宙服試着が無料、屋内体験展示も豊富',
      summerCool: true,
    },
  ],
  ibaraki: [
    {
      name: 'アクアワールド茨城県大洗水族館', category: 'aquarium', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '大洗町', note: 'サメ展示種数日本一、マンボウも', budget: 'mid',
      pricing: { adult: '2,300円', elementary: '1,100円', preschool: '400円（3歳以上）', infant: '無料（2歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: 'キッズスペース（1回20分、予約制）が穴場、イルカショー最終回（15-16時）が空いている',
      nearby: '大洗海岸と大洗磯前神社で1日コース',
      summerCool: true,
      waterPlay: true,
    },
    {
      name: '国営ひたち海浜公園', category: 'park', place: 'outdoor', ages: ['2-3', '4-6'], city: 'ひたちなか市', note: 'ネモフィラ・コキアの絶景、遊具も充実', budget: 'low',
      pricing: { adult: '450円', elementary: '無料（中学生以下）', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: '4月下旬のネモフィラ・10月のコキアはSNS映え絶景、朝8-9時到着推奨',
      popular: true,
      facilities: {
        bathroom: 'yes',
        diaperChange: 'yes',
      },
    },
    // ===== 体験・季節（茨城）=====
    {
      name: '茨城県フラワーパーク', category: 'park', place: 'outdoor', ages: ['2-3', '4-6'], city: '石岡市', note: 'バラとダリアの名所、つくば山麓', budget: 'low',
      // 2026-10-02 公式で確認: 大人900〜1,800円・小人300〜600円（時期別）・未就学児無料
      pricing: { adult: '900〜1,800円（時期変動）', elementary: '300〜600円（時期変動）', preschool: '無料（未就学児）', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '春秋のバラ祭りが圧巻、未就学児無料。アクティブパーク（無料遊具）も併設',
    },
    {
      name: 'つくばエキスポセンター', category: 'museum', place: 'indoor', ages: ['2-3', '4-6'], city: 'つくば市', note: 'つくば駅徒歩5分、プラネタリウムと体験', budget: 'low',
      // 2026-10-02 公式で確認: 入館料 おとな（18歳以上）600円・こども（4歳以上）300円・3歳以下無料。プラネタリウムは別途同額
      pricing: { adult: '600円', elementary: '300円', preschool: '300円（4歳以上）', infant: '無料（3歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'プラネタリウム別料金、屋外にH-II ロケット実物大模型',
      summerCool: true,
    },
    {
      name: 'JAXA筑波宇宙センター', category: 'museum', place: 'indoor', ages: ['4-6'], city: 'つくば市', note: '宇宙開発の展示館、入館無料', budget: 'free',
      pricing: { adult: '無料', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '入場無料、実物大ロケット屋外展示。ガイド付き見学ツアー（要予約・18歳以上〈高校生除く〉は有料）あり',
      summerCool: true,
    },
    {
      name: '国営ひたち海浜公園 大観覧車', category: 'amusement', place: 'outdoor', ages: ['0-1', '2-3', '4-6'], city: 'ひたちなか市', note: 'プレジャーガーデン内のミニ遊園地', budget: 'low',
      // 2026-10-02 公式で確認: 大観覧車 600円（3才以上）、入園料は別
      pricing: { adult: '600円（観覧車）', elementary: '600円', preschool: '600円（3歳以上）', infant: '無料（2歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: '園内別エリア、未就学児向け乗り物多数。海浜公園とセット',
    },
    {
      name: '大洗わくわく科学館', category: 'museum', place: 'indoor', ages: ['2-3', '4-6'], city: '大洗町', note: '小規模だが体験型展示が充実', budget: 'low',
      // 2026-10-02 公式で確認: 大人（高校生を含む）200円・小中学生100円・小学生未満無料
      pricing: { adult: '200円', elementary: '100円', preschool: '無料（未就学児）', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'low' },
      hiddenTip: '大洗水族館の帰りに寄りやすい、未就学児無料',
      summerCool: true,
    },
  ],
  gunma: [
      {
      // GSCで「ガトーフェスタハラダ 工場見学」が4位を取れている固有名詞。無料・予約不要・屋内・通年。
      name: 'ガトーフェスタハラダ 本社工場', category: 'museum', place: 'indoor', ages: ['2-3', '4-6'], city: '高崎市',
      note: 'ガトーラスクの製造工程をギャラリーから見学できる工場。入館無料で個人なら予約不要、思い立った日に寄れる。', budget: 'free',
      pricing: { adult: '入館無料', elementary: '入館無料', preschool: '入館無料', infant: '入館無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '19名以下の個人は予約不要（20名以上・バス利用は要予約）。工場見学としては珍しく当日思い立って行ける。休館は日曜と1月1日なので、土曜は開いていて日曜は閉まっている点に注意',
      accessTips: '群馬県高崎市新町1207。10:00〜17:00（入場は16:40まで）。日曜・1月1日は休館。公式サイトに年齢制限の記載はありませんが、製造ラインはガラス越しの見学です。',
      },
      {
      name: '軽井沢おもちゃ王国', category: 'amusement', place: 'mixed', ages: ['0-1', '2-3', '4-6'], city: '嬬恋村', note: '室内プレイスペースとミニ遊園地', budget: 'mid',
      // 2026-10-02 公式で確認: 入園 大人（中学生以上）1,300円・小人（2歳〜小学生）1,000円・0歳1歳無料
      pricing: { adult: '1,300円（入園）', elementary: '1,000円', preschool: '1,000円（2歳以上）', infant: '無料（0・1歳）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: '11エリアの室内おもちゃ部屋、雨天OK、乗り放題パス（3,300円）が断然お得',
    },
    {
      name: '群馬サファリパーク', category: 'zoo', place: 'outdoor', ages: ['2-3', '4-6'], city: '富岡市', note: '車から動物に餌やりできる', budget: 'mid',
      pricing: { adult: '2,700円', elementary: '1,400円', preschool: '無料（未就学児）', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'エサやりバス（別料金1,500円）で至近距離で動物と触れ合える',
    },
    {
      name: 'ぐんまこどもの国', category: 'park', place: 'mixed', ages: ['2-3', '4-6'], city: '太田市', note: '大型遊具と体験施設、入園無料', budget: 'free',
      // 2026-10-02 公式で確認: 児童会館は入場料・駐車場無料（旧hiddenTipの「児童館200円」は公式と不一致のため削除）
      pricing: { adult: '無料', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '入場・駐車場無料（児童会館の公式に明記）。乗り物などの有料施設は別料金',
      playgroundFeatures: ['athletic'],
    },
    // ===== 体験・温泉・季節（群馬）=====
    {
      name: '伊香保おもちゃと人形 自動車博物館', category: 'museum', place: 'indoor', ages: ['2-3', '4-6'], city: '渋川市', note: '昭和レトロな世界観、駄菓子屋復元', budget: 'mid',
      // 2026-10-02 公式で確認: 大人1,500円・中高生1,000円・幼児（4歳から）と小学生500円（3歳以下の料金記載なし）
      pricing: { adult: '1,500円', elementary: '500円', preschool: '500円（4歳以上）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '伊香保温泉から車5分、おもちゃ・人形・名車の複合館。雨天時の救世主',
      summerCool: true,
    },
    {
      name: 'こんにゃくパーク', category: 'museum', place: 'indoor', ages: ['2-3', '4-6'], city: '甘楽町', note: '無料工場見学＋無料こんにゃくバイキング', budget: 'free',
      pricing: { adult: '無料', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'recommended',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: '完全無料の工場見学＋バイキング、土日は1時間待ちも。平日推奨',
      summerCool: true,
    },
    {
      name: '群馬県立 ぐんま昆虫の森', category: 'museum', place: 'mixed', ages: ['2-3', '4-6'], city: '桐生市', note: '昆虫観察と里山体験', budget: 'low',
      // 2026-10-02 公式で確認: 一般410円・大学生高校生200円・中学生以下無料
      pricing: { adult: '410円', elementary: '無料（中学生以下）', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '中学生以下無料（高校・大学生は200円）、温室の生きたチョウ観察と里山散策で1日',
      summerCool: true,
    },
    {
      name: '富岡製糸場', category: 'museum', place: 'mixed', ages: ['4-6'], city: '富岡市', note: '世界遺産、4歳以上の歴史学習', budget: 'low',
      // 2026-10-02 公式で確認: 大人1,000円・高校大学生250円・小中学生150円・未就学児無料
      pricing: { adult: '1,000円', elementary: '150円', preschool: '無料（未就学児）', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '世界遺産だがコンパクトで未就学児無料、1時間程度で回れる',
      summerCool: true,
    },
    {
      name: '草津温泉 湯畑周辺', category: 'seasonal', place: 'outdoor', ages: ['2-3', '4-6'], city: '草津町', note: '日本三大名泉、湯もみショー', budget: 'low',
      reservation: 'none',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: '湯畑は無料で見学可、熱の湯の湯もみショー（700円）は子どもに人気',
    },
  ],
  yamanashi: [
    {
      // 6月初旬〜12月初旬の半年、9種類の果物狩りがリレーする長期営業の農園。
      // 単発イベントではないので失効しない、季節をまたぐ資産。
      // 実験7（判定 2026-10-01、docs/experiments-active.md）の凍結面。判定後に category を 'harvest' へ移す
      name: '中込農園', category: 'seasonal', place: 'outdoor', ages: ['2-3', '4-6'], city: '南アルプス市',
      relatedArticleSlugs: ['budougari-yamanashi-kodzure'],
      note: '約11ヘクタールの観光果樹園。6月初旬〜12月初旬の半年間、9種類の果物狩りが入れ替わりで楽しめる。', budget: 'low',
      reservation: 'required',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'さくらんぼ6月・桃6〜8月・プラム6〜8月・ネクタリン7〜8月・梨8〜10月・ぶどう8〜10月・プルーン9月・りんご11月・甘柿11月。行きたい果物の時期を先に決めてから予約する',
      accessTips: '山梨県南アルプス市飯野2281-1。予約制（TEL 055-283-0505）。営業は6〜9月が9:00〜17:00、10〜11月が10:00〜16:00と時期で変わります。料金は果物・コースで異なるため公式サイトでご確認ください。',
    },
    {
      name: '富士急ハイランド', category: 'amusement', place: 'outdoor', ages: ['4-6'], city: '富士吉田市', note: 'トーマスランドは0-6歳向け', budget: 'high',
      // 2026-10-02 公式で確認: 入園無料。ワンデイパスは日により変動 大人（18〜64歳）6,000〜7,900円・小学生4,400〜5,100円・幼児（1歳〜）2,100〜2,600円。トーマスランドパス 大人3,000〜3,500円・小学生2,500〜2,800円・幼児2,000〜2,300円
      pricing: { adult: '6,000〜7,900円（ワンデイパス）', elementary: '4,400〜5,100円', preschool: '2,100〜2,600円（1歳以上）', infant: '入園無料（パスは1歳から）' },
      reservation: 'recommended',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: 'トーマスランドだけ乗り放題の「トーマスランドパス」（大人3,000〜3,500円・小学生2,500〜2,800円・幼児2,000〜2,300円）があり、絶叫マシン苦手な家族にも',
    },
    {
      name: '山梨県立富士湧水の里水族館', category: 'aquarium', place: 'indoor', ages: ['2-3', '4-6'], city: '忍野村', note: '淡水魚の水族館、入館料安い', budget: 'low',
      pricing: { adult: '420円', elementary: '200円', preschool: '無料（未就学児）', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '忍野八海の近く、淡水魚メインで30-60分で回れるサイズ',
      summerCool: true,
      waterPlay: true,
    },
  ],
  aichi: [
    {
      name: 'レゴランド・ジャパン', category: 'amusement', place: 'mixed', ages: ['2-3', '4-6'], city: '名古屋市', note: '2-12歳ターゲット、駅直結', budget: 'high',
      // 2026-10-02 公式で確認: 1DAYパスポートは来場日で変動 おとな（19歳以上）4,900円〜・こども（3〜18歳）3,700円〜（2歳以下の記載は料金ページになし）
      pricing: { adult: '4,900円〜（来場日で変動）', elementary: '3,700円〜（3〜18歳）', preschool: '3,700円〜（3歳以上）' },
      reservation: 'recommended',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: '公式サイトで前売り券（最大30%オフ）推奨。平日は待ち時間ほぼなし',
      nearby: '同エリアのメイカーズ・ピア＋シーライフで1日フル',
      popular: true,
      facilities: {
        bathroom: 'yes',
        diaperChange: 'yes',
        nursingRoom: 'yes',
        strollerRental: 'yes',
      },
    },
    {
      name: '名古屋港水族館', category: 'aquarium', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '名古屋市', note: 'シャチとベルーガ、屋内広い', budget: 'mid',
      pricing: { adult: '2,030円', elementary: '1,010円', preschool: '500円（4歳以上）', infant: '無料（3歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: 'イルカパフォーマンスは1日3-4回、最終回が空いている。シャチ公開トレーニングは事前確認必須',
      nearby: '南極観測船ふじ（同敷地内、大人300円）と組み合わせ',
      summerCool: true,
      waterPlay: true,
    },
    {
      name: '東山動植物園', category: 'zoo', place: 'outdoor', ages: ['0-1', '2-3', '4-6'], city: '名古屋市', note: 'コアラ・イケメンゴリラ、遊園地併設', budget: 'low',
      // 2026-10-02 公式で確認: 大人（高校生以上）800円・中学生以下無料
      pricing: { adult: '800円', elementary: '無料（中学生以下）', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '園内は広大で坂多し、抱っこ紐推奨。イケメンゴリラ「シャバーニ」を見るなら午前中',
      nearby: '園内の遊園地（乗り物1回100-200円）で半日延長可',
    },
    {
      name: 'モリコロパーク', category: 'park', place: 'outdoor', ages: ['2-3', '4-6'], city: '長久手市', note: '愛・地球博記念公園、広大で無料', budget: 'free',
      // 2026-10-02 公式で確認: 公園は入場無料。サツキとメイの家はジブリパーク「どんどこ森」のチケット（大人1,000円・子ども500円）
      pricing: { adult: '無料', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'サツキとメイの家はジブリパーク「どんどこ森」のチケット（大人1,000円・子ども500円）で入場時間指定。芝生広場は自由にピクニック可',
      nearby: 'ジブリパークと組み合わせ、1日フル',
    },
    {
      name: 'ジブリパーク', category: 'amusement', place: 'mixed', ages: ['4-6'], city: '長久手市', note: 'モリコロパーク内、予約制', budget: 'mid',
      // 2026-10-02 公式で確認: 券種と平日／土日休で異なる 大人1,000〜7,800円・子ども（4歳〜小学生）500〜3,900円・3歳以下は入場無料
      pricing: { adult: '1,000〜7,800円（券種・曜日で異なる）', elementary: '500〜3,900円', preschool: '500〜3,900円（4歳以上）', infant: '無料（3歳以下）' },
      reservation: 'required',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: '日時指定の完全予約制。各エリア別々のチケットが必要、人気エリアは2-3ヶ月前に抑える',
    },
  ],

  // ===== 関西（mie/shiga は上部に詳細版あり）=====
  kyoto: [
    {
      name: '京都水族館', category: 'aquarium', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '京都市', note: 'オオサンショウウオ、梅小路公園直結', budget: 'mid',
      // 2026-10-02 公式で確認: 大人2,600円・高校生2,000円・中小学生1,400円・幼児（3歳以上）900円（2歳以下の料金記載なし）
      pricing: { adult: '2,600円', elementary: '1,400円', preschool: '900円（3歳以上）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: 'イルカLIVE「キラメキ」は1日3-4回、開園直後が混雑前で狙い目',
      nearby: '梅小路公園＋京都鉄道博物館で半日-1日コース',
      summerCool: true,
      waterPlay: true,
    },
    {
      name: '京都市動物園', category: 'zoo', place: 'outdoor', ages: ['0-1', '2-3', '4-6'], city: '京都市', note: '岡崎エリア、平安神宮や美術館も近い', budget: 'low',
      pricing: { adult: '750円', elementary: '無料（中学生以下）', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '小さめの動物園なのでベビーカーで1時間程度で回れる。南禅寺・平安神宮と組み合わせやすい',
      nearby: '岡崎公園＋ロームシアター＋京都市美術館で大人も楽しめる',
    },
    {
      name: '梅小路公園', category: 'park', place: 'outdoor', ages: ['0-1', '2-3', '4-6'], city: '京都市', note: '水族館＋鉄道博物館のハブ、芝生広場', budget: 'free',
      pricing: { adult: '無料', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '芝生広場でお弁当、チンチン電車（市電展示）も無料で入れる',
      nearby: '京都水族館＋京都鉄道博物館で1日フル',
    },
    {
      name: '京都鉄道博物館', category: 'museum', place: 'indoor', ages: ['2-3', '4-6'], city: '京都市', note: 'SL展示と運転シミュレータ', budget: 'mid',
      pricing: { adult: '1,500円', elementary: '500円', preschool: '200円（3歳以上）', infant: '無料（2歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: 'SLスチーム号（別料金300円）は1日4-5便、午前の回が比較的空いている',
      summerCool: true,
    },
  ],
  osaka: [
    {
      name: '大阪市立科学館', category: 'museum', place: 'indoor', ages: ['2-3', '4-6'], city: '大阪市', note: '中之島の体験型科学館。プラネタリウムと「おやこで科学」展示', budget: 'low',
      nearestStation: 'higobashi', walkMinutes: 7,
      reservation: 'none',
      popular: true,
      summerCool: true,
      facilities: { bathroom: 'yes', diaperChange: 'yes', nursingRoom: 'yes' },
    },
    {
      name: '大阪城天守閣', category: 'museum', place: 'outdoor', ages: ['2-3', '4-6'], city: '大阪市', note: '大阪のシンボル。広大な公園で遊具・芝生・お弁当もOK', budget: 'low',
      nearestStation: 'osakajo-koen', walkMinutes: 15,
      reservation: 'none',
      popular: true,
      facilities: { bathroom: 'yes', diaperChange: 'yes', nursingRoom: 'yes' },
    },
    {
      name: '通天閣', category: 'amusement', place: 'indoor', ages: ['2-3', '4-6'], city: '大阪市', note: '新世界のシンボルタワー。展望台と滑り台「タワースライダー」', budget: 'mid',
      nearestStation: 'ebisucho', walkMinutes: 3,
      reservation: 'none',
      popular: true,
      facilities: { bathroom: 'yes', diaperChange: 'yes' },
    },
    {
      name: '海遊館', category: 'aquarium', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '大阪市', note: 'ジンベエザメの大水槽、世界最大級', budget: 'mid',
      // 2026-10-02 公式で確認: 価格変動制。2026年10〜11月は大人（16歳以上）2,800〜3,500円・こども（小中学生）1,400〜1,800円・幼児（3歳以上）700〜900円、2歳以下無料
      pricing: { adult: '2,800〜3,500円（日付で変動）', elementary: '1,400〜1,800円', preschool: '700〜900円（3歳以上）', infant: '無料（2歳以下）' },
      reservation: 'recommended',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: '閉館2時間前（15時以降）が狙い目、ジンベエザメ給餌タイム狙いなら11時/14時半頃',
      nearby: '天保山マーケットプレース（隣接）でランチ＋観覧車で1日コース',
      popular: true,
      summerCool: true,
      waterPlay: true,
      facilities: {
        bathroom: 'yes',
        diaperChange: 'yes',
        nursingRoom: 'yes',
        strollerRental: 'yes',
      },
    },
    {
      name: 'ニフレル', category: 'aquarium', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '吹田市', note: '「生きるミュージアム」、動物と間近', budget: 'mid',
      // 2026-10-02 公式で確認: 大人（16歳以上）2,400円・こども（小中学生）1,200円・幼児（3歳以上）700円・2歳以下無料
      pricing: { adult: '2,400円', elementary: '1,200円', preschool: '700円（3歳以上）', infant: '無料（2歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: '万博記念公園駅直結、ベビーカー可。ホワイトタイガーの展示が圧巻',
      nearby: 'EXPOCITYのららぽーと＋観覧車で雨天1日コース',
      summerCool: true,
      waterPlay: true,
    },
    {
      name: 'キッズプラザ大阪', category: 'indoor', place: 'indoor', ages: ['2-3', '4-6'], city: '大阪市', note: '体験型のこども博物館、雨天OK', budget: 'low',
      // 2026-10-02 公式で確認: 大人（16歳以上）1,500円・小人（6〜15歳）800円・幼児（3〜5歳）500円・0〜2歳無料
      pricing: { adult: '1,500円', elementary: '800円', preschool: '500円（3歳以上）', infant: '無料（0〜2歳）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: '5階「こどもタウン」の実際の店舗そっくりな作りが子どもに大ヒット。平日が圧倒的におすすめ',
      summerCool: true,
    },
    {
      name: '天王寺動物園', category: 'zoo', place: 'outdoor', ages: ['2-3', '4-6'], city: '大阪市', note: '都心の動物園、駅近', budget: 'low',
      // 2026-10-02 公式で確認: 大人800円・小中学生200円・未就学児無料
      pricing: { adult: '800円', elementary: '200円', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'あべのハルカス徒歩圏、JR天王寺駅から直結。春秋の朝夕が動物活発で狙い目',
      nearby: 'てんしば（無料芝生広場）でピクニックとセット',
    },
    {
      name: 'ひらかたパーク', category: 'amusement', place: 'outdoor', ages: ['2-3', '4-6'], city: '枚方市', note: '0-3歳向けエリアもある老舗遊園地', budget: 'mid',
      // 2026-10-02 公式で確認: 入園券は日により おとな（中学生以上）1,900〜2,000円・小学生1,100〜1,200円・キッズ（2歳以上の未就学児）1,100〜1,200円（2歳未満の料金記載なし）
      pricing: { adult: '2,000円（入園料）', elementary: '1,200円（入園料）', preschool: '1,200円（2歳以上の入園料）' },
      // 2026-12-16 施設の校正: 入園料は日により異なる金額を下限まで書かず、現行の入園料で表記する。
      budgetLabel: '入園料：おとな2,000円、2歳〜小学生：1,200円',
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: '身長90cm以下でも乗れる0-3歳向けアトラクション「ちーたのゆうえんち」が充実。平日なら乗り放題パスなしでも十分',
    },
    {
      name: '万博記念公園', category: 'park', place: 'outdoor', ages: ['0-1', '2-3', '4-6'], city: '吹田市', note: '太陽の塔と広大な自然文化園', budget: 'low',
      // 2026-10-02 公式で確認: 自然文化園・日本庭園共通入園券 大人（高校生以上）450円・小人（中学生以下）無料
      pricing: { adult: '450円', elementary: '無料（中学生以下）', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '広大すぎるため端から端まで徒歩30分超。ベビーカー必須、無料のドッグラン併設',
      nearby: 'ニフレル＋EXPOCITYと組み合わせ1日フル',
    },
    // ===== 大阪 子連れOKレストラン（梅田/難波/天王寺の大型商業施設。実在施設のみ） =====
    {
      name: 'グランフロント大阪（梅田）', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
      ward: '梅田', city: '大阪市北区', budget: 'mid',
      note: 'JR大阪駅直結の複合施設。ベビーカーで回れ、子連れOK・キッズメニューのある飲食店が多数。館内にベビー休憩室・授乳室・おむつ替えあり',
      nearestStation: 'osaka-umeda', walkMinutes: 3,
      pricing: { adult: 'ランチ1,200円〜', preschool: 'キッズメニューのある店あり' },
      strollerAccess: true, babyChair: true, kidsMenu: true,
      facilities: { diaperChange: 'yes', nursingRoom: 'yes', strollerRental: 'yes' },
    },
    {
      name: 'ルクア大阪（梅田）', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
      ward: '梅田', city: '大阪市北区', budget: 'mid',
      note: 'JR大阪駅直結の駅ビル。バルチカ等の飲食フロアに子連れOKの店が入る。館内にベビー休憩室・おむつ替えあり',
      nearestStation: 'osaka-umeda', walkMinutes: 1,
      pricing: { adult: 'ランチ1,200円〜', preschool: 'キッズメニューのある店あり' },
      strollerAccess: true, babyChair: true, kidsMenu: true,
      facilities: { diaperChange: 'yes', nursingRoom: 'yes', strollerRental: 'yes' },
    },
    {
      name: 'なんばパークス（難波）', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
      ward: '難波', city: '大阪市浪速区', budget: 'mid',
      note: '難波駅直結の複合施設。屋上庭園あり、ベビーカーで回れ、子連れOK・キッズメニューのある飲食店が多数。授乳室・おむつ替えあり',
      nearestStation: 'osaka-namba', walkMinutes: 3,
      pricing: { adult: 'ランチ1,200円〜', preschool: 'キッズメニューのある店あり' },
      strollerAccess: true, babyChair: true, kidsMenu: true,
      facilities: { diaperChange: 'yes', nursingRoom: 'yes', strollerRental: 'yes' },
    },
    {
      name: 'あべのキューズモール（天王寺・阿倍野）', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
      ward: '天王寺・阿倍野', city: '大阪市阿倍野区', budget: 'low',
      note: '天王寺駅徒歩の大型商業施設。子連れ向けの飲食店が多く、ベビーカー貸出・授乳室・おむつ替えが充実',
      nearestStation: 'osaka-tennoji', walkMinutes: 3,
      pricing: { adult: 'ランチ1,000円〜', preschool: 'キッズメニュー多数' },
      strollerAccess: true, babyChair: true, kidsMenu: true,
      facilities: { diaperChange: 'yes', nursingRoom: 'yes', strollerRental: 'yes', kidsSpace: 'yes' },
    },
    {
      name: 'あべのハルカス近鉄本店（天王寺・阿倍野）', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
      ward: '天王寺・阿倍野', city: '大阪市阿倍野区', budget: 'mid',
      note: '天王寺駅直結のデパート。レストラン街は子連れOKの店が入り、館内にベビー休憩室・授乳室・おむつ替えあり',
      nearestStation: 'osaka-tennoji', walkMinutes: 1,
      pricing: { preschool: 'キッズメニューのある店あり' },
      strollerAccess: true,
      facilities: { diaperChange: 'yes', nursingRoom: 'yes', strollerRental: 'yes' },
    },
  ],
  hyogo: [
    {
      name: '神戸どうぶつ王国', category: 'zoo', place: 'mixed', ages: ['0-1', '2-3', '4-6'], city: '神戸市', note: '全天候型、動物と距離が近い', budget: 'mid',
      // 2026-10-02 公式で確認: 大人（中学生以上）2,400円・小学生1,200円・幼児（4歳・5歳）500円（3歳以下の料金記載なし）
      pricing: { adult: '2,400円', elementary: '1,200円', preschool: '500円（4・5歳）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '屋内展示多く雨の日もOK。カピバラやハシビロコウが近い',
      nearby: 'ポートライナー「計算科学センター」駅直結、神戸空港と組み合わせ',
    },
    {
      name: '姫路セントラルパーク', category: 'zoo', place: 'mixed', ages: ['2-3', '4-6'], city: '姫路市', note: 'サファリ＋遊園地＋プール', budget: 'mid',
      // 2026-10-02 公式で確認: 入園券は入園日で変動 大人（中学生以上）4,200〜4,600円・小学生2,400〜2,800円・幼児（3歳〜小学生未満）1,300〜1,500円
      pricing: { adult: '4,200〜4,600円（入園日で変動）', elementary: '2,400〜2,800円', preschool: '1,300〜1,500円（3歳以上）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: 'マイカーサファリ（自家用車で巡回）が人気。夏はプール、冬はアイススケートも併設',
      waterPlay: true,
    },
    {
      name: '須磨シーワールド', category: 'aquarium', place: 'indoor', ages: ['2-3', '4-6'], city: '神戸市', note: '2024年リニューアル、西日本初のシャチ展示', budget: 'mid',
      // 2026-10-02 公式で確認: 1DAYは時期で変動 大人（高校生以上）2,900〜3,700円・小人（小中学生）1,700〜1,800円・幼児（4〜6歳）1,700〜1,800円（3歳以下の料金記載なし）
      pricing: { adult: '2,900〜3,700円（時期で変動）', elementary: '1,700〜1,800円', preschool: '1,700〜1,800円（4〜6歳）' },
      reservation: 'recommended',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: '2024年6月リニューアル、シャチパフォーマンス人気で事前予約必須',
      nearby: '須磨海浜公園でピクニックセット',
      summerCool: true,
      waterPlay: true,
    },
    {
      name: 'ニジゲンノモリ（淡路島）', category: 'amusement', place: 'outdoor', ages: ['4-6'], city: '淡路市', note: 'クレヨンしんちゃんアドベンチャーパーク等', budget: 'mid',
      // 2026-12-08 公式で再確認: 「入園料無料」・アトラクションごとにチケットが必要（時期で変動）https://nijigennomori.com/price/
      budgetLabel: '入園無料（アトラクションごとに別料金）',
      // 2026-10-02 公式で確認: 入園料無料、アトラクションごとに有料。主要4エリアの基本チケットは時期で変動 大人（中学生以上）2,800〜4,500円・小人（5〜11歳）1,800〜2,500円
      pricing: { adult: '入園無料・アトラクション別2,800〜4,500円', elementary: '1,800〜2,500円（小人5〜11歳）', preschool: '5歳以上は小人料金' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'エリアごとのチケット制、小さい子は「クレヨンしんちゃん」と「ドラゴンクエストアイランド」が楽しめる',
    },
  ],
  nara: [
    {
      name: '奈良公園', category: 'park', place: 'outdoor', ages: ['0-1', '2-3', '4-6'], city: '奈良市', note: '鹿と触れ合える、東大寺と一緒に', budget: 'free',
      pricing: { adult: '無料', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: 'シカせんべい（200円）で餌やり体験、2歳以降に。小さい子は怖がる場合あり距離感注意',
      popular: true,
      nearby: '東大寺・興福寺・奈良国立博物館と徒歩圏',
      facilities: {
        bathroom: 'yes',
        diaperChange: 'yes',
      },
    },
    {
      name: '生駒山上遊園地', category: 'amusement', place: 'outdoor', ages: ['2-3', '4-6'], city: '生駒市', note: '小さい子向けレトロ遊園地', budget: 'low',
      // 2026-10-02 公式で確認: 遊園地の入園料は無料、アトラクションは有料（乗り物ごとに300〜600円）
      pricing: { adult: '無料（入園）', elementary: '乗り物ごと300〜600円', preschool: '乗り物ごと300〜600円', infant: '無料（入園）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '入園無料、生駒ケーブルで山頂へ。大阪を一望できる絶景遊園地',
    },
  ],
  wakayama: [
    {
      name: 'アドベンチャーワールド', category: 'zoo', place: 'mixed', ages: ['0-1', '2-3', '4-6'], city: '白浜町', note: 'サファリ・遊園地の複合型', budget: 'high',
      // 2026-10-02 公式で確認: 大人（18歳以上）5,300円・中人（12〜17歳）4,300円・小人（4〜11歳＝幼児・小学生）3,300円
      pricing: { adult: '5,300円', elementary: '3,300円', preschool: '3,300円（4歳以上）', infant: '無料（3歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: 'ジャイアントパンダは現在ご覧いただけません（公式FAQ）。動物園＋水族館＋サファリ＋遊園地の複合型',
      nearby: '白浜温泉と合わせて1-2泊プラン',
    },
  ],

  // ===== 中国・四国 =====
  tottori: [
    {
      name: '鳥取砂丘', category: 'park', place: 'outdoor', ages: ['2-3', '4-6'], city: '鳥取市', note: '砂遊びの究極形、らくだ体験も', budget: 'free',
      pricing: { adult: '無料', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'ラクダ乗車体験（別料金600円〜）、砂の美術館（有料）併設',
      popular: true,
      nearby: '砂の美術館＋鳥取砂丘こどもの国で1日コース',
      facilities: {
        bathroom: 'yes',
        diaperChange: 'yes',
      },
    },
    {
      name: '鳥取砂丘こどもの国', category: 'park', place: 'mixed', ages: ['2-3', '4-6'], city: '鳥取市', note: 'アスレチックと体験工房', budget: 'low',
      // 2026-10-02 公式で確認: 2026年4月1日改定 おとな800円・高校生600円・小中学生300円・幼児（3歳以上）200円・0〜2歳無料
      pricing: { adult: '800円', elementary: '300円', preschool: '200円（3歳以上）', infant: '無料（0〜2歳）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '砂丘隣接、大型遊具と屋内プレイエリアの複合',
      playgroundFeatures: ['athletic'],
    },
  ],
  shimane: [
    {
      name: '島根県立しまね海洋館アクアス', category: 'aquarium', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '浜田市', note: 'シロイルカのバブルリングが名物', budget: 'low',
      // 2026-10-02 公式で確認: 大人1,700円・小中高校生500円・幼児（未就学児童）無料
      pricing: { adult: '1,700円', elementary: '500円', preschool: '無料（未就学児）', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'シロイルカのバブルリングは1日4-5回公演、無料で見られる',
      summerCool: true,
      waterPlay: true,
    },
  ],
  okayama: [
    {
      name: 'おもちゃ王国（岡山）', category: 'amusement', place: 'mixed', ages: ['0-1', '2-3', '4-6'], city: '玉野市', note: 'おもちゃの部屋が多数、0-6歳に最適', budget: 'mid',
      // 2026-10-02 公式で確認: 入園券 おとな（中学生以上）1,000円・こども（2歳以上）800円・1歳以下無料。フリーパスセット券 おとな3,500円・こども3,300円
      pricing: { adult: '1,000円（入園）', elementary: '800円', preschool: '800円（2歳以上）', infant: '無料（1歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '室内おもちゃ部屋が11以上、雨天OK、フリーパスセット券（入園＋乗り放題、おとな3,500円・こども3,300円）がある',
      popular: true,
      facilities: {
        bathroom: 'yes',
        diaperChange: 'yes',
        nursingRoom: 'yes',
        strollerRental: 'yes',
      },
    },
    {
      name: '渋川動物公園', category: 'zoo', place: 'outdoor', ages: ['2-3', '4-6'], city: '玉野市', note: '動物にエサやり、リーズナブル', budget: 'low',
      // 2026-10-02 公式で確認: 大人1,500円・中人（小中学生）1,000円・小人（2歳以上）600円
      pricing: { adult: '1,500円', elementary: '1,000円', preschool: '600円（2歳以上）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '動物との距離が近く、餌やり（100円）が豊富。渋川海岸に近い',
    },
  ],
  hiroshima: [
    {
      name: '安佐動物公園', category: 'zoo', place: 'outdoor', ages: ['2-3', '4-6'], city: '広島市', note: '起伏ある園内、キリン舎が見どころ', budget: 'low',
      // 2026-10-02 公式で確認: 大人510円・高校生等170円・乳幼児と小中学生は無料
      pricing: { adult: '510円', elementary: '無料（中学生以下）', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '園内坂多し、ベビーカー＋抱っこ紐併用推奨。広島駅から車30分',
    },
    {
      name: 'みろくの里', category: 'amusement', place: 'outdoor', ages: ['2-3', '4-6'], city: '福山市', note: '昭和レトロなミニ遊園地', budget: 'mid',
      // 2026-10-02 公式で確認: 入園券（通常料金）は期間で変動 おとな1,500〜1,800円・こども（3歳〜小学生）1,200〜1,500円。フリーパス おとな3,600〜4,100円
      pricing: { adult: '1,500〜1,800円（入園・時期で変動）', elementary: '1,200〜1,500円', preschool: '1,200〜1,500円（3歳以上）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'いつか来た道エリア（昭和30年代再現）が大人も懐かしい。フリーパス（入園込み、おとな3,600〜4,100円・期間で変動）がある',
    },
    {
      name: '広島市こども文化科学館', category: 'museum', place: 'indoor', ages: ['2-3', '4-6'], city: '広島市', note: 'プラネタリウムと体験展示、入館無料', budget: 'free',
      pricing: { adult: '無料', elementary: '無料', preschool: '無料', infant: '無料', },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '入館完全無料、プラネタリウム別料金510円。原爆ドーム隣接でアクセス最高',
      summerCool: true,
    },
  ],
  yamaguchi: [
    {
      name: '秋吉台サファリランド', category: 'zoo', place: 'outdoor', ages: ['2-3', '4-6'], city: '美祢市', note: 'マイカーサファリと遊園地', budget: 'mid',
      // 2026-10-02 公式で確認: 入園料 大人（中学生以上）2,600円・小人（3才以上）1,600円
      pricing: { adult: '2,600円', elementary: '1,600円', preschool: '1,600円（3歳以上）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'マイカー入園可（動物たちが間近）、遊園地もあり1日コース',
    },
    {
      name: '下関市立しものせき水族館 海響館', category: 'aquarium', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '下関市', note: 'フグ展示種類世界一', budget: 'mid',
      // 2026-10-02 公式で確認: 大人（高校生含む）2,500円・小中学生1,200円・幼児（3歳以上）500円
      pricing: { adult: '2,500円', elementary: '1,200円', preschool: '500円（3歳以上）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'フグ展示種類世界一、イルカ・アシカショーは1日3回。下関駅から徒歩7分',
      summerCool: true,
      waterPlay: true,
    },
  ],
  tokushima: [
    {
      name: '徳島県立あすたむらんど', category: 'park', place: 'mixed', ages: ['2-3', '4-6'], city: '板野町', note: '科学館と大型遊具、無料エリアあり', budget: 'free',
      // 2026-10-02 公式で確認: 入園料・駐車料金無料。子ども科学館の常設展示場は一般510円・小中学生200円
      pricing: { adult: '無料（入園）', elementary: '科学館別料金', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '入園完全無料、大型遊具「子ども科学館」（常設展示 一般510円・小中学生200円）と芝生広場',
      playgroundFeatures: ['athletic'],
    },
  ],
  kagawa: [
    {
      name: 'NEWレオマワールド', category: 'amusement', place: 'outdoor', ages: ['2-3', '4-6'], city: '丸亀市', note: '0-6歳向けアトラクション充実', budget: 'mid',
      // 2026-10-02 公式で確認: 入園券 大人（中学生以上）2,000円・小人（3歳〜小学生）1,500円・2歳以下無料
      pricing: { adult: '2,000円（入園）', elementary: '1,500円', preschool: '1,500円（3歳以上）', infant: '無料（2歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '0-6歳向けアトラクション「ドキドキタウン」が充実、フリーパス4,300円',
    },
    {
      name: '四国水族館', category: 'aquarium', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '宇多津町', note: '2020年開業、瀬戸内海の生き物', budget: 'mid',
      // 2026-10-02 公式で確認: 大人（高校生・16歳以上）2,600円・こども1,400円・幼児（3歳以上）700円・3歳未満無料
      pricing: { adult: '2,600円', elementary: '1,400円', preschool: '700円（3歳以上）', infant: '無料（3歳未満）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: '2020年開業で綺麗、夕方は夕日シルエットの演出が美しい',
      summerCool: true,
      waterPlay: true,
    },
  ],
  ehime: [
    {
      name: 'とべ動物園', category: 'zoo', place: 'outdoor', ages: ['2-3', '4-6'], city: '砥部町', note: '西日本有数の動物園、ホッキョクグマ', budget: 'low',
      // 2026-10-02 公式で確認: 大人600円・高校生200円・小中学生100円・幼児（6歳未満）無料
      pricing: { adult: '600円', elementary: '100円', preschool: '無料（6歳未満）', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '西日本最大級、ホッキョクグマ「ピース」が人気。松山駅から車40分',
    },
    {
      name: 'えひめこどもの城', category: 'park', place: 'mixed', ages: ['2-3', '4-6'], city: '松山市', note: '大型遊具と工作体験、無料入場', budget: 'free',
      pricing: { adult: '無料', elementary: '無料', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '入場無料の大型こども向け複合施設。モノレールやボートは別料金300-400円',
      playgroundFeatures: ['athletic'],
    },
  ],
  kochi: [
    {
      name: 'のいち動物公園', category: 'zoo', place: 'outdoor', ages: ['2-3', '4-6'], city: '香南市', note: '展示のクオリティ高さで評価高い', budget: 'low',
      // 2026-10-02 公式で確認: 大人470円・18歳未満／高校生以下無料
      pricing: { adult: '470円', elementary: '無料', preschool: '無料', infant: '無料' },
      // 2026-12-24 施設の校正に合わせた表示
      budgetLabel: '大人 470円（18歳未満・高校生以下は無料）',
      placeLabelOverride: '屋外・屋内',
      stationNote: '土日祝のみ市営バス運行あり',
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '全国ランキング常連の動物園、展示の質が高く小規模でも見応え十分',
    },
    {
      name: '桂浜水族館', category: 'aquarium', place: 'indoor', ages: ['2-3', '4-6'], city: '高知市', note: '小規模だが見せ方が独創的', budget: 'low',
      // 2026-10-02 公式で確認: 大人1,600円・小中学生600円・幼児（3才より）400円
      pricing: { adult: '1,600円', elementary: '600円', preschool: '400円（3歳以上）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '桂浜の海辺、レトロな昭和水族館の味わい、坂本龍馬像とセット',
      summerCool: true,
      waterPlay: true,
    },
  ],

  // ===== 九州・沖縄 =====
  fukuoka: [
    {
      name: 'マリンワールド海の中道', category: 'aquarium', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '福岡市', note: 'イルカ・アシカショーとパノラマ水槽', budget: 'mid',
      // 2026-10-02 公式で確認: 大人2,500円・小中学生1,200円・幼児（3才以上小学生未満）700円（旧データの「4歳以上」「3歳以下無料」は誤り）
      pricing: { adult: '2,500円', elementary: '1,200円', preschool: '700円（3歳以上）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'イルカショー後の17時前が比較的空いている。九州の海再現水槽が大人も楽しい',
      nearby: '海の中道海浜公園と1日セット（駅共通）',
      popular: true,
      summerCool: true,
      waterPlay: true,
      facilities: {
        bathroom: 'yes',
        diaperChange: 'yes',
        nursingRoom: 'yes',
        strollerRental: 'yes',
      },
    },
    {
      name: '海の中道海浜公園', category: 'park', place: 'outdoor', ages: ['0-1', '2-3', '4-6'], city: '福岡市', note: '動物の森＋大型遊具＋花、1日遊べる', budget: 'low',
      pricing: { adult: '450円', elementary: '無料（中学生以下）', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '300ha超の広大公園、レンタサイクルで周遊推奨。春のネモフィラ、秋のコスモスが絶景',
      nearby: 'マリンワールド海の中道と組み合わせ1日フル',
      playgroundFeatures: ['athletic'],
    },
    {
      name: '福岡市動物園', category: 'zoo', place: 'outdoor', ages: ['2-3', '4-6'], city: '福岡市', note: 'リニューアル後の植物園併設', budget: 'low',
      pricing: { adult: '600円', elementary: '無料（中学生以下）', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'リニューアル済、ベビーカー貸出あり。天神から地下鉄＋バスで20分程度',
      nearby: '隣接の福岡市植物園（同入場料共通）も合わせて半日',
    },
  ],
  saga: [
    {
      name: '佐賀県立宇宙科学館', category: 'museum', place: 'indoor', ages: ['2-3', '4-6'], city: '武雄市', note: 'プラネタリウムと体験展示', budget: 'low',
      // 2026-10-02 公式で確認: 展示観覧 大人520円・高校生310円・小中学生200円・幼児（4歳以上）100円・0〜3歳児は免除
      pricing: { adult: '520円', elementary: '200円', preschool: '100円（4歳以上）', infant: '無料（0〜3歳）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'プラネタリウム別料金（大人520円）、武雄温泉と組み合わせ',
      summerCool: true,
    },
    {
      name: '神野公園こども遊園地', category: 'amusement', place: 'outdoor', ages: ['2-3', '4-6'], city: '佐賀市', note: '入園無料の昔ながらの遊園地', budget: 'low',
      // 2026-10-02 公式で確認: 入園料無料、アトラクションは1歳から有料（1人用フリーパス1,800円・親子用2,800円）
      pricing: { adult: '無料（入園）', elementary: 'アトラクション有料（1人用フリーパス1,800円）', preschool: 'アトラクション有料（1人用フリーパス1,800円）', infant: '入園無料（アトラクションは1歳から有料）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '入園無料、乗り物のみ別料金。懐かしいレトロ遊具',
    },
  ],
  nagasaki: [
    {
      name: 'ハウステンボス', category: 'amusement', place: 'mixed', ages: ['0-1', '2-3', '4-6'], city: '佐世保市', note: 'ヨーロッパ風テーマパーク、1日コース', budget: 'high',
      // 2026-10-02 公式で確認: 1DAYパスポート 大人7,600円〜・中人6,600円〜・小人5,000円〜・未就学児（4歳〜）3,800円〜・3歳以下無料
      pricing: { adult: '7,600円〜（1DAY・日付で変動）', elementary: '5,000円〜', preschool: '3,800円〜（4歳以上）', infant: '無料（3歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: '夜のイルミネーション「光の王国」は17時以降のナイトチケットがお得。佐世保駅から直通バス1時間',
      nearby: '佐世保市内のホテルで1泊必須級の広さ',
    },
    {
      name: '長崎バイオパーク', category: 'zoo', place: 'outdoor', ages: ['2-3', '4-6'], city: '西海市', note: 'カバや鹿に直接触れられる', budget: 'mid',
      // 2026-10-02 公式で確認: 入園料 大人2,100円・中高生1,500円・3歳〜小学生1,100円
      pricing: { adult: '2,100円', elementary: '1,100円', preschool: '1,100円（3歳以上）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'フリーフライングエリアで鳥が肩に乗る体験。餌やり（エサ代200-300円）が大人気',
    },
    {
      name: '長崎ペンギン水族館', category: 'aquarium', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '長崎市', note: 'ペンギン種類数日本一', budget: 'low',
      // 2026-10-02 公式で確認: 一般800円・小学生〜高校生400円・未就学児無料
      pricing: { adult: '800円', elementary: '400円', preschool: '無料（未就学児）', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '世界最多9種類のペンギン展示、ふれあいビーチでペンギン散歩（土日祝）',
      summerCool: true,
      waterPlay: true,
    },
  ],
  kumamoto: [
    {
      name: '熊本市動植物園', category: 'zoo', place: 'outdoor', ages: ['2-3', '4-6'], city: '熊本市', note: '動物園＋植物園＋遊園地の複合', budget: 'low',
      pricing: { adult: '500円', elementary: '100円', preschool: '無料（未就学児）', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '動物園＋遊園地（10種類の乗り物、各100-200円）＋植物園で1日フル。熊本駅から市電で30分',
    },
    {
      name: '阿蘇カドリー・ドミニオン', category: 'zoo', place: 'outdoor', ages: ['2-3', '4-6'], city: '阿蘇市', note: 'クマ牧場とミニブタショー', budget: 'mid',
      // 2026-10-02 公式で確認: 大人（高校生以上）平日2,600円・土日祝特定日2,900円・子供（小中学生）1,400円・幼児（3歳以上）800円
      pricing: { adult: '2,600円（土日祝・特定日2,900円）', elementary: '1,400円', preschool: '800円（3歳以上）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'みやざわ劇場のミニブタ・犬のパフォーマンスが大人気。阿蘇山観光とセットで1日コース',
      nearby: '阿蘇ファームランドと組み合わせ',
    },
  ],
  oita: [
    {
      name: 'うみたまご', category: 'aquarium', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '大分市', note: 'セイウチショーとタッチプール', budget: 'mid',
      // 2026-10-02 公式で確認: 大人3,000円・小中学生1,500円・幼児（4才以上）1,000円・3才以下無料
      pricing: { adult: '3,000円', elementary: '1,500円', preschool: '1,000円（4歳以上）', infant: '無料（3歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'セイウチとのふれあい、タッチプール、高崎山と隣接で1日コース',
      summerCool: true,
      waterPlay: true,
    },
    {
      name: '高崎山自然動物園', category: 'zoo', place: 'outdoor', ages: ['2-3', '4-6'], city: '大分市', note: '野生の猿の群れが来る、うみたまご隣接', budget: 'low',
      // 2026-10-02 公式で確認: 一般500円・高校生等（18歳到達年度末まで）250円・小学生未満無料
      pricing: { adult: '500円', elementary: '250円', preschool: '無料（小学生未満）', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '野生の猿1000頭以上が山から下りてくる、エサやりタイム11時/14時',
      nearby: 'うみたまごと徒歩5分、セットで半日-1日コース',
    },
    {
      name: 'ハーモニーランド', category: 'amusement', place: 'outdoor', ages: ['0-1', '2-3', '4-6'], city: '日出町', note: 'サンリオの屋外テーマパーク', budget: 'mid',
      // 2026-10-02 公式で確認: デイパスポートは年齢共通で3,600円・4,200円（日により異なる）・4歳未満無料
      pricing: { adult: '3,600〜4,200円（デイパスポート）', elementary: '3,600〜4,200円', preschool: '3,600〜4,200円（4歳以上）', infant: '無料（4歳未満）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: 'サンリオの屋外テーマパーク、小さい子向けアトラクション充実、アフタヌーンパス（昼以降割引）も',
    },
  ],
  miyazaki: [
    {
      name: '宮崎市フェニックス自然動物園', category: 'zoo', place: 'outdoor', ages: ['2-3', '4-6'], city: '宮崎市', note: '遊園地併設、フラミンゴショー', budget: 'low',
      // 2026-10-02 公式で確認: 大人（高校生以上）840円・中学生420円・小学生310円・未就学児無料
      pricing: { adult: '840円', elementary: '310円', preschool: '無料（未就学児）', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'フラミンゴショーが珍しい、遊園地乗り物も別料金100-400円',
    },
  ],
  // kagoshima は上部の詳細版を参照
  okinawa: [
    {
      name: '沖縄美ら海水族館', category: 'aquarium', place: 'indoor', ages: ['0-1', '2-3', '4-6'], city: '本部町', note: 'ジンベエザメとマンタの大水槽', budget: 'mid',
      // 2026-10-02 公式で確認: 大人2,180円・高校生1,440円・小中学生710円・6歳未満（未就学児）無料。「4時からチケット」（1,510円）は2023-03-31で販売終了のため hiddenTip から削除
      pricing: { adult: '2,180円', elementary: '710円（小中）', preschool: '無料（6歳未満）', infant: '無料' },
      reservation: 'recommended',
      crowdLevel: { weekday: 'mid', holiday: 'high' },
      hiddenTip: '那覇から車で約2時間、日帰り強行はキツイ',
      nearby: '海洋博公園内にエメラルドビーチ（無料）、オキちゃん劇場（イルカショー）で1日フル',
      popular: true,
      summerCool: true,
      waterPlay: true,
      facilities: {
        bathroom: 'yes',
        diaperChange: 'yes',
        nursingRoom: 'yes',
        strollerRental: 'yes',
      },
    },
    {
      name: '沖縄こどもの国', category: 'zoo', place: 'mixed', ages: ['0-1', '2-3', '4-6'], city: '沖縄市', note: '動物園＋こどもの遊具、リーズナブル', budget: 'low',
      // 2026-10-02 公式で確認: 一般入園料 16才以上1,000円・15才以下無料（学生割引 高校生等500円）
      pricing: { adult: '1,000円（16歳以上）', elementary: '無料（15歳以下）', preschool: '無料', infant: '無料' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: '那覇から車で45分、リーズナブルで1日遊べる。チルドレンズセンター（屋内）も併設',
    },
    {
      name: 'ネオパークオキナワ', category: 'zoo', place: 'outdoor', ages: ['2-3', '4-6'], city: '名護市', note: '鳥類メイン、放し飼いで近い', budget: 'low',
      // 2026-10-02 公式で確認: 入園料 大人（13歳以上）1,600円・小人（4歳〜12歳）800円。3歳以下の入園料は公式料金表に記載なし（区分が4歳から）。おやつあげ体験の金額は公式に記載なしのため hiddenTip から削除
      pricing: { adult: '1,600円（13歳以上）', elementary: '800円（4〜12歳）', preschool: '800円（4歳以上）', infant: '公式の料金表は4歳以上のみ記載' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'mid' },
      hiddenTip: 'フラミンゴ・オウムが放し飼いで大接近。おやつあげ体験が人気',
      nearby: '名護市内、許田ICから20分。美ら海水族館と組み合わせやすい',
    },
    {
      name: 'DMMかりゆし水族館', category: 'aquarium', place: 'indoor', ages: ['2-3', '4-6'], city: '豊見城市', note: '2020年開業、プロジェクションマッピング演出', budget: 'mid',
      // 2026-10-02 公式で確認: 個人料金は日により バリュー/レギュラー/ピーク の3段階。大人（18歳以上）2,800/2,950/3,200円・中人（13〜17歳）2,200/2,350/2,600円・小人（4〜12歳）1,700/1,850/2,100円・3歳以下無料。2026-10-15から大人3,100/3,250/3,500円・中人2,500/2,650/2,900円・小人2,000/2,150/2,400円に改定
      // 2026-12-08 公式で確認（改定後）: 大人（18歳以上）3,100/3,250/3,500円・中人（13〜17歳）2,500/2,650/2,900円・小人（4〜12歳）2,000/2,150/2,400円・3歳以下無料 https://kariyushi-aquarium.com/fee-ticket/
      pricing: { adult: '3,100〜3,500円（18歳以上・日により変動）', elementary: '2,000〜2,400円（4〜12歳・日により変動）', preschool: '2,000〜2,400円（4歳以上・日により変動）', infant: '無料（3歳以下）' },
      reservation: 'none',
      crowdLevel: { weekday: 'low', holiday: 'high' },
      hiddenTip: '那覇空港から車で20分、イーアス沖縄豊崎内で買い物とセット。雨天時の強い味方',
      nearby: 'イーアス沖縄豊崎（大型商業施設）で1日滞在可',
      summerCool: true,
      waterPlay: true,
    },
  ],
};

/**
 * エリアに紐づくスポット一覧を取得。
 * 未登録の都道府県は空配列を返す。
 */
export function getSpotsForArea(area: string | undefined): Spot[] {
  if (!area || area === 'all') return [];
  return SPOTS[area as AreaSlug] ?? [];
}

/**
 * 条件フィルタでスポットを絞り込む。
 *
 * @param area 都道府県 slug
 * @param opts 絞り込み条件
 */
export function filterSpots(
  area: string | undefined,
  opts: {
    age?: AgeTag;
    place?: 'indoor' | 'outdoor';
    budget?: 'free' | 'low' | 'mid' | 'high';
    limit?: number;
  } = {}
): Spot[] {
  let list = getSpotsForArea(area);
  if (opts.age) list = list.filter((s) => s.ages.includes(opts.age!));
  if (opts.place === 'indoor') list = list.filter((s) => s.place === 'indoor' || s.place === 'mixed');
  if (opts.place === 'outdoor') list = list.filter((s) => s.place === 'outdoor' || s.place === 'mixed');
  if (opts.budget) {
    const order = { free: 0, low: 1, mid: 2, high: 3 };
    const cap = order[opts.budget];
    list = list.filter((s) => (s.budget ? order[s.budget] <= cap : true));
  }
  // 一次情報レポート（運営者が訪問して確認した実体験）付きのスポットを優先表示。
  // limit で件数が絞られても、独自性の高いスポットが埋もれないようにする。
  list = [...list].sort(
    (a, b) => Number(Boolean(b.kidReport)) - Number(Boolean(a.kidReport)),
  );
  if (opts.limit) list = list.slice(0, opts.limit);
  return list;
}

/**
 * エディターがキュレーションした人気スポットを返す。
 * - popular: true フラグ付きのスポットを対象
 * - 全都道府県横断で area 情報も併せて返す
 * - 将来 GA4 PV連動に差し替え可能な設計
 */
export function getPopularSpots(limit = 6): { area: AreaSlug; spot: Spot }[] {
  const result: { area: AreaSlug; spot: Spot }[] = [];
  for (const [areaKey, list] of Object.entries(SPOTS)) {
    if (!list) continue;
    for (const spot of list) {
      if (spot.popular) {
        result.push({ area: areaKey as AreaSlug, spot });
      }
    }
  }
  // slug 的ソートで毎回同じ順番（deterministic）
  result.sort((a, b) => a.spot.name.localeCompare(b.spot.name, 'ja'));
  return result.slice(0, limit);
}

/**
 * eat×外で食べる モード用：エリア内の子連れOKレストラン（restaurant カテゴリ）を返す。
 * - エリア未指定（all）なら人気レストラン横断で
 * - エリア指定なら都道府県内のrestaurantのみ
 * - 年齢で絞り込み（その年齢が ages に含まれる店）
 * - 上位 limit 件を popular フラグ優先で並べる
 */
export function getKidFriendlyRestaurants(
  area: string | undefined,
  opts: { age?: AgeTag; budget?: 'free' | 'low' | 'mid' | 'high'; limit?: number } = {}
): { area: AreaSlug; spot: Spot }[] {
  const result: { area: AreaSlug; spot: Spot }[] = [];

  const targetAreas: [AreaSlug, Spot[]][] =
    !area || area === 'all'
      ? (Object.entries(SPOTS) as [AreaSlug, Spot[]][])
      : SPOTS[area as AreaSlug]
        ? [[area as AreaSlug, SPOTS[area as AreaSlug]!]]
        : [];

  for (const [areaKey, list] of targetAreas) {
    for (const spot of list) {
      if (spot.category !== 'restaurant') continue;
      if (opts.age && !spot.ages.includes(opts.age)) continue;
      if (opts.budget) {
        const order = { free: 0, low: 1, mid: 2, high: 3 };
        if (spot.budget && order[spot.budget] > order[opts.budget]) continue;
      }
      result.push({ area: areaKey, spot });
    }
  }

  // popular優先 → 名前ソート
  result.sort((a, b) => {
    if (a.spot.popular && !b.spot.popular) return -1;
    if (!a.spot.popular && b.spot.popular) return 1;
    return a.spot.name.localeCompare(b.spot.name, 'ja');
  });

  return result.slice(0, opts.limit ?? 12);
}

/**
 * 駅slugから「徒歩X分以内」のスポットを取得。
 * 駅ページの「近隣のおでかけスポット」セクションで使用。
 * walkMinutes 昇順、最大 limit 件。
 */
export function getSpotsByNearestStation(stationSlug: string, opts: { maxWalkMinutes?: number; limit?: number } = {}): Spot[] {
  return getSpotsByNearestStationWithSlug(stationSlug, opts).map((x) => x.spot);
}

/** getSpotsByNearestStation と同じ並び・件数で、施設の slug（上書きの照合に使う）も返す。 */
export function getSpotsByNearestStationWithSlug(
  stationSlug: string,
  opts: { maxWalkMinutes?: number; limit?: number } = {},
): Array<{ slug: string; spot: Spot }> {
  const max = opts.maxWalkMinutes ?? 15;
  const result: Array<{ slug: string; spot: Spot }> = [];
  for (const [area, list] of Object.entries(SPOTS)) {
    if (!list) continue;
    for (const s of list) {
      if (s.nearestStation !== stationSlug) continue;
      if ((s.walkMinutes ?? Infinity) > max) continue;
      result.push({ slug: spotToSlug(s, area), spot: s });
    }
  }
  result.sort((a, b) => (a.spot.walkMinutes ?? 99) - (b.spot.walkMinutes ?? 99));
  return result.slice(0, opts.limit ?? 8);
}

/** 東京23区名で絞り込み（city または ward を見る） */
export function getSpotsForWard(ward: string): Spot[] {
  const result: Spot[] = [];
  for (const list of [SPOTS.tokyo ?? [], TOKYO_RESTAURANTS]) {
    for (const s of list) {
      const target = s.ward ?? s.city ?? '';
      if (target.includes(ward)) result.push(s);
    }
  }
  return result;
}

/**
 * 任意エリア（都道府県SPOTSキー）× 地域ラベル（区名/市名等）で絞り込む汎用版。
 * getSpotsForWard の東京限定を一般化し、横浜(kanagawa)・大阪(osaka)等にも対応。
 * 東京のときだけ TOKYO_RESTAURANTS も合流（外食データの所在に合わせる）。
 */
export function getSpotsForRegion(areaKey: string, regionLabel: string): Spot[] {
  const lists: Spot[][] = [SPOTS[areaKey as AreaSlug] ?? []];
  if (areaKey === 'tokyo') lists.push(TOKYO_RESTAURANTS);
  const result: Spot[] = [];
  for (const list of lists) {
    for (const s of list) {
      const target = s.ward ?? s.city ?? '';
      // 前方一致で判定する。includes だと「神戸市中央区」が東京の「中央区」に
      // 部分一致して関西の店が混入する（接尾辞衝突）。前方一致なら
      // 「神戸市中央区」.startsWith('中央区')=false で排除できる。
      if (regionLabel && target.startsWith(regionLabel)) result.push(s);
    }
  }
  return result;
}

/**
 * スポット名から URL slug を生成する。
 * 日本語スポット名 → 英数字 slug。
 * - 全角→半角、記号削除
 * - 同名スポット衝突回避のため、エリア名＋市区町村名のハッシュを末尾に付ける
 *
 * 例: 'よみうりランド (川崎市)' → 'yomiuri-land-kawasaki-1a2b'
 */
export function spotToSlug(spot: Spot, area: AreaSlug | string): string {
  if (spot.slug) return spot.slug;
  const base = spot.name
    .replace(/[（(].*?[）)]/g, '') // 括弧書き除外
    .trim();
  // 簡易ローマ字化はしない。代わりに crc32 風の短ハッシュ + name の安全なエンコードで一意性確保。
  const cityPart = spot.ward ?? spot.city ?? '';
  const hashInput = `${area}|${base}|${cityPart}`;
  // 簡易ハッシュ（衝突防止用、短く 4文字）
  let h = 0;
  for (let i = 0; i < hashInput.length; i++) {
    h = ((h << 5) - h + hashInput.charCodeAt(i)) | 0;
  }
  const hash = Math.abs(h).toString(36).padStart(4, '0').slice(-4);
  // URL slug 部分は日本語タイトルから安全な文字だけを残す（最大40文字）
  const safe = encodeURIComponent(base).replace(/%[0-9A-F]{2}/gi, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
  return `${safe}-${hash}`;
}

/**
 * 全エリアの全スポットをフラットに列挙（一意slug付き）。
 * sitemap, app/spot/[slug] の静的生成で使う。
 */
export function getAllSpotsWithSlug(
  ovMap?: SpotOverridesMap,
): Array<{ slug: string; area: AreaSlug | string; spot: Spot }> {
  const all: Array<{ slug: string; area: AreaSlug | string; spot: Spot }> = [];
  const seen = new Set<string>();
  for (const [area, list] of Object.entries(SPOTS)) {
    if (!list) continue;
    for (const s of list) {
      const slug = spotToSlug(s, area);
      if (seen.has(slug)) continue;
      seen.add(slug);
      all.push({ slug, area, spot: mergeSpot(s, slug, ovMap) });
    }
  }
  for (const s of TOKYO_RESTAURANTS) {
    const slug = spotToSlug(s, 'tokyo');
    if (seen.has(slug)) continue;
    seen.add(slug);
    all.push({ slug, area: s.areaSlug ?? 'tokyo', spot: mergeSpot(s, slug, ovMap) });
  }
  return all;
}

/**
 * 「おでかけ先」スポットのみ（外食=restaurant を除外）。
 *
 * レストランは TOKYO_RESTAURANTS としてデータは分かれているが、URL/sitemap互換のため
 * getAllSpotsWithSlug() には含めている（/spot/[slug] は外食でも引ける）。
 * 一方で「おでかけスポット一覧/エリア/ランキング/人気」のような“遊びに行く先”の文脈では
 * 外食を混ぜない。種別を分離する唯一の入口がこの関数。外食は「今日の流れ お昼 / slot=lunch /
 * 外食記事」側に集約する。
 */
export function getOutingSpotsWithSlug(
  ovMap?: SpotOverridesMap,
): Array<{ slug: string; area: AreaSlug | string; spot: Spot }> {
  return getAllSpotsWithSlug(ovMap).filter((x) => x.spot.category !== 'restaurant');
}

/**
 * スポットが個別ページとして「中身が十分」かを判定する品質ゲート。
 * 6つの実データ項目（メモ・設備・料金・穴場メモ・最寄り駅・市区町村）のうち
 * 3つ以上を満たすものだけを indexable とする。
 * spot/[slug] の noindex 判定・周辺スポット表示・他テンプレからの参照で共用する。
 */
export function isSpotIndexable(s: Spot): boolean {
  let score = 0;
  if (s.note && s.note.length >= 25) score++;
  if (s.facilities && Object.keys(s.facilities).length >= 2) score++;
  if (s.pricing && Object.keys(s.pricing).length >= 1) score++;
  if (s.hiddenTip && s.hiddenTip.length >= 15) score++;
  if (s.nearestStation) score++;
  if (s.ward || s.city) score++;
  return score >= 3;
}

/**
 * slug からスポットを取得（個別ページ用）。
 */
export function getSpotBySlug(
  slug: string,
  ovMap?: SpotOverridesMap,
): { slug: string; area: AreaSlug | string; spot: Spot } | undefined {
  return getAllSpotsWithSlug(ovMap).find((x) => x.slug === slug);
}

/** スポットカテゴリを日本語ラベルに変換 */
export const SPOT_CATEGORY_LABEL: Record<SpotCategory, string> = {
  zoo: '動物園',
  aquarium: '水族館',
  park: '公園',
  museum: '博物館・科学館',
  amusement: '遊園地',
  indoor: '屋内施設',
  farm: '牧場',
  harvest: '農場・農園',
  seasonal: '観光スポット',
  restaurant: '子連れOKレストラン',
};

/** 東京23区の子連れOKレストラン（ベビーカー入店・キッズメニュー等の情報付き） */
export const TOKYO_RESTAURANTS: Spot[] = [
  {
    name: 'IKEA レストラン（新三郷・立川・原宿等）', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    ward: '複数', city: '新三郷/立川/原宿/渋谷ほか',
    note: 'キッズメニュー100円、ベビーカーそのまま、離乳食無料',
    pricing: { adult: '800-1,500円', elementary: '100円〜（キッズメニュー）', preschool: '100円〜', infant: '離乳食無料' },
    strollerAccess: true, babyChair: true, kidsMenu: true, babyFood: true,
    hiddenTip: '離乳食（レトルトと同等）は無料で提供、ベビーチェア大量に完備',
      summerCool: true,
  },
  {
    name: 'ココス', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    ward: '複数', city: 'ファミレスチェーン',
    note: 'キッズメニュー豊富、バルーン配布、塗り絵サービス',
    pricing: { adult: '900-1,500円', elementary: '499円〜', preschool: '499円〜', infant: '離乳食200円' },
    strollerAccess: true, babyChair: true, kidsMenu: true, babyFood: true,
    hiddenTip: '離乳食（5ヶ月〜）200円、誕生日デザート無料サービス',
      summerCool: true,
  },
  {
    name: 'ガスト', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    ward: '複数', city: 'ファミレスチェーン',
    note: 'キッズメニュー豊富、猫型配膳ロボット、離乳食あり',
    pricing: { adult: '700-1,300円', elementary: '329円〜', preschool: '329円〜', infant: '離乳食214円' },
    strollerAccess: true, babyChair: true, kidsMenu: true, babyFood: true,
    hiddenTip: '配膳ロボット「BellaBot」が子どもに大人気、離乳食メニュー常設',
      summerCool: true,
  },
  {
    name: 'サイゼリヤ', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    ward: '複数', city: 'ファミレスチェーン',
    note: 'コスパ最強、ミラノ風ドリア300円、子ども食器あり',
    pricing: { adult: '800円目安', elementary: '子ども食器無料', preschool: 'ミニサイズメニューあり', infant: '持ち込み可' },
    strollerAccess: true, babyChair: true, kidsMenu: false,
    hiddenTip: 'ソフトドリンクバー190円、ミニサイズや子ども食器・スプーン無料',
      summerCool: true,
  },
  {
    name: 'くら寿司', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    ward: '複数', city: '回転寿司チェーン',
    note: '大手で唯一“皿が回る”回転レーン、鮮度くん抗菌カバーで衛生的、ビッくらポンで子供大喜び',
    pricing: { adult: '1,000-1,500円', elementary: '500円〜', preschool: '無料（取り皿のみ）', infant: '無料' },
    strollerAccess: true, babyChair: true, kidsMenu: true, babyFood: true,
    hiddenTip: '回るお皿は抗菌寿司カバー「鮮度くん」で衛生的。5皿で1回「ビッくらポン」抽選、全国47都道府県にあり旅行先でも安心',
      summerCool: true,
  },
  {
    name: 'スシロー', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    ward: '複数', city: '回転寿司チェーン',
    note: 'タッチパネル注文、キッズメニューセット500円',
    pricing: { adult: '1,000-1,500円', elementary: '500円〜（キッズセット）', preschool: '500円〜', infant: '無料' },
    strollerAccess: true, babyChair: true, kidsMenu: true,
    hiddenTip: 'キッズプレート500円（エビフライ+デザート+ジュース）、子ども専用前掛けあり',
      summerCool: true,
  },
  {
    name: 'ジョナサン', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    ward: '複数', city: 'ファミレスチェーン',
    note: '離乳食・塗り絵・キッズプレート、すかいらーく系',
    pricing: { adult: '1,000-1,500円', elementary: '399円〜', preschool: '399円〜', infant: '離乳食214円' },
    strollerAccess: true, babyChair: true, kidsMenu: true, babyFood: true,
    hiddenTip: 'キッズプレート399円（5歳以下100円）、ハッピーセット的に',
      summerCool: true,
  },
  {
    name: '上島珈琲店・キッズ向けカフェ', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    ward: '複数', city: 'カフェチェーン',
    note: 'キッズドリンク、子連れ歓迎、ベビーカー入店可',
    pricing: { adult: '500-800円', elementary: '250円〜', preschool: '250円〜', infant: 'お湯提供' },
    strollerAccess: true, babyChair: false, kidsMenu: false,
    hiddenTip: '赤ちゃん連れにもやさしく、お湯や離乳食の温めに対応してくれる店舗多数',
      summerCool: true,
  },
  {
    name: 'ビバパエリア／スペインバル（中野・吉祥寺）', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    ward: '中野区', city: '中野',
    note: 'スペイン料理、パエリア、個室あり',
    pricing: { adult: '2,000-3,000円', elementary: 'シェア可', preschool: '取り分けOK', infant: '持ち込み可' },
    strollerAccess: true, babyChair: true, kidsMenu: false, privateRoom: true,
    hiddenTip: '予約推奨、個室でママ会にも',
      summerCool: true,
  },
  {
    name: '東京ドームシティ ラクーア内 キッズOK店舗群', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    ward: '文京区', city: '水道橋',
    note: 'ドームシティ内、子連れOK店舗多数、キッズスペース併設も',
    pricing: { adult: '1,500-2,500円', elementary: '子どもメニューあり店多数', preschool: '取り分け可', infant: '持ち込み可店あり' },
    strollerAccess: true, babyChair: true, kidsMenu: true,
    hiddenTip: '遊んだ後に便利、ラクーアフロアマップで「ファミリーOK」店を確認',
      summerCool: true,
  },
  // ===== 全国チェーン系 ファミレス =====
  {
    name: 'デニーズ', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    ward: '複数', city: 'ファミレスチェーン',
    note: 'キッズメニュー・ベビーチェア完備、離乳食提供あり',
    pricing: { adult: '1,000-1,800円', elementary: '500円〜', preschool: '500円〜', infant: '離乳食提供あり' },
    strollerAccess: true, babyChair: true, kidsMenu: true, babyFood: true,
    hiddenTip: 'お子様プレートにおもちゃ付き、塗り絵・クレヨン配布',
      summerCool: true,
      waterPlay: true,
  },
  {
    name: 'バーミヤン', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    ward: '複数', city: '中華ファミレスチェーン',
    note: 'すかいらーく系中華、キッズメニュー豊富、配膳ロボット',
    pricing: { adult: '800-1,500円', elementary: '399円〜', preschool: '399円〜', infant: '離乳食214円' },
    strollerAccess: true, babyChair: true, kidsMenu: true, babyFood: true,
    hiddenTip: '猫型配膳ロボットが大人気、点心セットは取り分けしやすい',
      summerCool: true,
  },
  {
    name: 'ビッグボーイ', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    ward: '複数', city: 'ハンバーグチェーン',
    note: 'サラダ・スープ・カレーバー食べ放題、キッズメニューあり',
    pricing: { adult: '1,200-2,000円', elementary: '499円〜', preschool: '無料（小学生未満、条件あり）', infant: '無料' },
    strollerAccess: true, babyChair: true, kidsMenu: true,
    hiddenTip: '未就学児はサラダバー無料の店舗あり、長居しても嫌な顔されない',
      summerCool: true,
  },
  {
    name: 'フォルクス', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    ward: '複数', city: 'ステーキ・ファミレスチェーン',
    note: 'サラダバー充実、ステーキハウス系ファミレス',
    pricing: { adult: '1,800-2,800円', elementary: '800円〜', preschool: '800円〜' },
    strollerAccess: true, babyChair: true, kidsMenu: true,
    hiddenTip: 'サラダバー付きランチは子どもに野菜を食べさせやすい',
      summerCool: true,
  },
  {
    name: 'ロイヤルホスト', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    ward: '複数', city: 'ファミレスチェーン',
    note: 'やや高級志向、ベビーチェア・キッズメニュー完備',
    pricing: { adult: '1,500-2,500円', elementary: '680円〜', preschool: '680円〜', infant: '離乳食提供あり' },
    strollerAccess: true, babyChair: true, kidsMenu: true, babyFood: true,
    hiddenTip: 'ゆったりした席配置でベビーカーのまま入店しやすい',
      summerCool: true,
      waterPlay: true,
  },
  {
    name: '和食さと', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    ward: '複数', city: '和食ファミレスチェーン',
    note: '和食中心、しゃぶしゃぶ食べ放題、キッズメニュー充実',
    pricing: { adult: '1,500-2,500円', elementary: '499円〜', preschool: '無料（未就学児、食べ放題時）' },
    strollerAccess: true, babyChair: true, kidsMenu: true,
    hiddenTip: '食べ放題コースは未就学児無料の店舗多く、コスパ良し',
      summerCool: true,
  },
  {
    name: '華屋与兵衛', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    ward: '複数', city: '和食ファミレスチェーン',
    note: '和食ファミレス、個室風座敷席あり',
    pricing: { adult: '1,200-2,200円', elementary: '550円〜', preschool: '550円〜' },
    strollerAccess: true, babyChair: true, kidsMenu: true,
    hiddenTip: '座敷席多く赤ちゃん連れでも寝かせられる、おむつ替え台完備',
      summerCool: true,
  },
  {
    name: 'ステーキガスト', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    ward: '複数', city: 'ステーキファミレスチェーン',
    note: 'ガスト系、サラダバー・カレーバー、キッズメニュー',
    pricing: { adult: '1,200-2,000円', elementary: '399円〜', preschool: '399円〜' },
    strollerAccess: true, babyChair: true, kidsMenu: true,
    hiddenTip: 'サラダバー食べ放題で子どもも飽きにくい、席間広め',
      summerCool: true,
  },
  {
    name: 'びっくりドンキー', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    ward: '複数', city: 'ハンバーグチェーン',
    note: 'ハンバーグ専門、キッズメニュー・おもちゃ付き',
    pricing: { adult: '1,000-1,800円', elementary: '550円〜', preschool: '550円〜' },
    strollerAccess: true, babyChair: true, kidsMenu: true,
    hiddenTip: 'ミニハンバーグ150g単位で注文可、取り分けに便利',
      summerCool: true,
  },
  {
    name: 'カプリチョーザ', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    ward: '複数', city: 'イタリアンチェーン',
    note: 'シェアサイズのパスタ、子どもも食べやすい味付け',
    pricing: { adult: '1,500-2,500円', elementary: '取り分け可', preschool: '取り分け可' },
    strollerAccess: true, babyChair: true, kidsMenu: true,
    hiddenTip: 'パスタ1皿シェア前提の量、家族3人で2皿注文が定番',
      summerCool: true,
  },
  // ===== 全国チェーン系 ファストフード =====
  {
    name: 'マクドナルド', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    ward: '複数', city: 'ハンバーガーチェーン',
    note: 'ハッピーセット、プレイランド併設店舗あり',
    pricing: { adult: '600-1,000円', elementary: '520円〜（ハッピーセット）', preschool: '520円〜' },
    strollerAccess: true, babyChair: true, kidsMenu: true,
    hiddenTip: '一部店舗にプレイランド完備、雨の日の遊び場として便利',
      summerCool: true,
  },
  {
    name: 'モスバーガー', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    ward: '複数', city: 'ハンバーガーチェーン',
    note: '注文後調理で素材にこだわり、モスワイワイセット',
    pricing: { adult: '700-1,200円', elementary: '590円〜', preschool: '590円〜' },
    strollerAccess: true, babyChair: true, kidsMenu: true,
    hiddenTip: 'ワイワイセットにおもちゃ付き、離乳食提供店舗もあり',
      summerCool: true,
  },
  {
    name: 'ケンタッキーフライドチキン', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    ward: '複数', city: 'ファストフードチェーン',
    note: 'キッズセットあり、骨なしケンタッキーが食べやすい',
    pricing: { adult: '800-1,500円', elementary: '550円〜', preschool: '550円〜' },
    strollerAccess: true, babyChair: true, kidsMenu: true,
    hiddenTip: 'カーネルキッズセットにおもちゃ付き、骨なしケンタッキー注文で子どもも安心',
      summerCool: true,
  },
  {
    name: 'フレッシュネスバーガー', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    ward: '複数', city: 'ハンバーガーチェーン',
    note: '素材にこだわるハンバーガー、店内広めで子連れ向き',
    pricing: { adult: '900-1,500円', elementary: '取り分け可', preschool: '取り分け可' },
    strollerAccess: true, babyChair: true,
    hiddenTip: 'バンズ・パティが比較的小さめで子どもも食べやすい',
      summerCool: true,
  },
  // ===== 全国チェーン系 麺・丼 =====
  {
    name: 'リンガーハット', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    ward: '複数', city: '長崎ちゃんぽんチェーン',
    note: '野菜たっぷり、麺少なめ注文可、キッズメニューあり',
    pricing: { adult: '800-1,200円', elementary: '480円〜', preschool: '480円〜' },
    strollerAccess: true, babyChair: true, kidsMenu: true,
    hiddenTip: '野菜たっぷり麺は子どもの野菜不足解消に、麺少なめ注文も可',
      summerCool: true,
  },
  {
    name: '丸亀製麺', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    ward: '複数', city: 'うどんチェーン',
    note: 'うどん・天ぷらセルフ、キッズうどん280円',
    pricing: { adult: '500-900円', elementary: '280円〜（キッズうどん）', preschool: '280円〜', infant: 'うどん小分け可' },
    strollerAccess: true, babyChair: true, kidsMenu: true,
    hiddenTip: 'キッズうどん280円（小盛+いなり）、麺を柔らかめに茹で直してくれる店舗も',
      summerCool: true,
  },
  {
    name: 'なか卯', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    ward: '複数', city: '丼・うどんチェーン',
    note: '親子丼・うどん中心、キッズメニューあり',
    pricing: { adult: '500-900円', elementary: '390円〜', preschool: '390円〜' },
    strollerAccess: true, babyChair: true, kidsMenu: true,
    hiddenTip: 'ミニ親子丼+ミニうどんセットで取り分けにも便利',
      summerCool: true,
  },
  {
    name: '松屋', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    ward: '複数', city: '牛丼チェーン',
    note: '牛丼・定食、サイドメニュー豊富',
    pricing: { adult: '500-900円', elementary: '取り分け可', preschool: '取り分け可' },
    strollerAccess: true,
    hiddenTip: '朝定食は子どもも食べやすい、味噌汁無料がうれしい',
      summerCool: true,
  },
  {
    name: 'すき家', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    ward: '複数', city: '牛丼チェーン',
    note: '牛丼チェーンでキッズメニューあり、ベビーチェア完備店多い',
    pricing: { adult: '500-900円', elementary: '390円〜（お子様牛丼）', preschool: '390円〜' },
    strollerAccess: true, babyChair: true, kidsMenu: true,
    hiddenTip: 'お子様牛丼セット（おもちゃ付き）あり、牛丼チェーンでは一番子連れ向き',
      summerCool: true,
      waterPlay: true,
  },
  {
    name: '吉野家', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    ward: '複数', city: '牛丼チェーン',
    note: '牛丼・定食、カウンター席多めだがテーブル席もあり',
    pricing: { adult: '500-900円', elementary: 'ミニ牛丼348円〜', preschool: '取り分け可' },
    strollerAccess: true, babyChair: true,
    hiddenTip: 'ミニ牛丼は子どもサイズ、カウンター席の店舗ではテーブル席確認を',
      summerCool: true,
  },
  // ===== 全国チェーン系 その他 =====
  {
    name: '築地銀だこ', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    ward: '複数', city: 'たこ焼きチェーン',
    note: 'たこ焼き、イートインスペースあり店舗も',
    pricing: { adult: '600-900円', elementary: '取り分け可', preschool: '取り分け可' },
    strollerAccess: true,
    hiddenTip: 'フードコート併設店舗がベビーカー連れに便利、たこ小さめの「たこ焼き」注文可',
      summerCool: true,
  },
  {
    name: 'ミスタードーナツ', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    ward: '複数', city: 'ドーナツチェーン',
    note: 'ドーナツ・ドリンク、キッズセットあり',
    pricing: { adult: '500-900円', elementary: '380円〜（キッズセット）', preschool: '380円〜' },
    strollerAccess: true, babyChair: true, kidsMenu: true,
    hiddenTip: 'ポン・デ・キッズセットにおもちゃ付き、ベビーチェア完備店多い',
      summerCool: true,
  },
  {
    name: '焼肉きんぐ', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    ward: '複数', city: '焼肉食べ放題チェーン',
    note: '食べ放題、未就学児無料、テーブルオーダー式',
    pricing: { adult: '3,000-4,500円（食べ放題）', elementary: '半額前後', preschool: '無料（未就学児）', infant: '無料' },
    strollerAccess: true, babyChair: true, kidsMenu: true,
    hiddenTip: '未就学児無料＋キッズメニュー（ソフトクリーム・ポテト等）で家族コスパ最強',
      summerCool: true,
  },
  {
    name: 'しゃぶ葉', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    ward: '複数', city: 'しゃぶしゃぶ食べ放題チェーン',
    note: 'すかいらーく系、しゃぶしゃぶ食べ放題、未就学児無料',
    pricing: { adult: '1,800-2,800円', elementary: '半額', preschool: '無料（未就学児）', infant: '無料' },
    strollerAccess: true, babyChair: true, kidsMenu: true,
    hiddenTip: '未就学児無料、うどん・おにぎり・ソフトクリーム食べ放題で子どもも満足',
      summerCool: true,
  },
  {
    name: 'かっぱ寿司', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    ward: '複数', city: '回転寿司チェーン',
    note: '新幹線レーン・キッズメニュー、子ども大喜び',
    pricing: { adult: '1,000-1,500円', elementary: '480円〜', preschool: '480円〜', infant: '無料' },
    strollerAccess: true, babyChair: true, kidsMenu: true,
    hiddenTip: '新幹線型レーンでお寿司が運ばれてくる演出が子どもに大人気',
      summerCool: true,
  },
  {
    name: 'はま寿司', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    ward: '複数', city: '回転寿司チェーン',
    note: 'ゼンショー系、平日100円、キッズセットあり',
    pricing: { adult: '1,000-1,500円', elementary: '399円〜（キッズセット）', preschool: '399円〜', infant: '無料' },
    strollerAccess: true, babyChair: true, kidsMenu: true,
    hiddenTip: '平日一皿100円、キッズセット（おもちゃ付き）でコスパ良し',
      summerCool: true,
  },
  // ===== 関西エリア =====
  {
    name: '551蓬莱', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    city: '大阪市ほか関西',
    note: '大阪名物豚まん、イートイン席あり、取り分けやすい',
    pricing: { adult: '800-1,500円', elementary: '取り分け可', preschool: '取り分け可' },
    strollerAccess: true,
    hiddenTip: '豚まん1個から注文可、焼売・餃子も子どもに人気',
      summerCool: true,
  },
  {
    name: 'お好み焼き 鶴橋風月', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    city: '大阪市鶴橋ほか関西',
    note: '大阪お好み焼き、ボックス席あり、取り分け前提',
    pricing: { adult: '1,500-2,500円', elementary: '取り分け可', preschool: '取り分け可' },
    strollerAccess: true,
    hiddenTip: '鉄板の熱には注意、取り皿でしっかり冷ましてから',
      summerCool: true,
  },
  {
    name: '祇園辻利／都路里', category: 'restaurant', place: 'indoor', ages: ['4-6'],
    city: '京都市祇園',
    note: '抹茶パフェの名店、京都観光時の休憩に',
    pricing: { adult: '1,200-1,800円', elementary: 'シェア推奨', preschool: 'シェア推奨' },
    strollerAccess: true,
    hiddenTip: '祇園本店は行列必至、伊勢丹店のほうが比較的空いている',
    reservation: 'none',
      summerCool: true,
  },
  {
    name: '志津香', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    city: '奈良市',
    note: '奈良名物釜めし、落ち着いた和の空間',
    pricing: { adult: '1,500-2,500円', elementary: '取り分け可', preschool: '取り分け可' },
    strollerAccess: true, babyChair: true,
    hiddenTip: '奈良公園観光時のランチに、釜めしは炊き上げに25分かかるので時間に余裕を',
    reservation: 'recommended',
      summerCool: true,
  },
  // ===== 北海道 =====
  {
    name: 'すみれ（札幌ラーメン）', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    city: '札幌市',
    note: '札幌味噌ラーメンの名店、カウンター＋テーブル席',
    pricing: { adult: '1,000-1,500円', elementary: '取り分け可', preschool: '取り分け可' },
    strollerAccess: true,
    hiddenTip: '新千歳空港店はフードコート内でベビーカー連れも安心',
      summerCool: true,
  },
  {
    name: '松尾ジンギスカン', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    city: '札幌市・滝川市ほか',
    note: '北海道ジンギスカン老舗、味付けラムが食べやすい',
    pricing: { adult: '2,000-3,500円', elementary: '取り分け可', preschool: '取り分け可' },
    strollerAccess: true, babyChair: true,
    hiddenTip: '味付けジンギスカンは子どもにも食べやすい甘め、鉄板の熱に注意',
      summerCool: true,
  },
  {
    name: 'ロイズチョコレートワールド', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    city: '千歳市（新千歳空港）',
    note: '新千歳空港内、チョコ工場見学＋カフェ',
    pricing: { adult: '500-1,500円', elementary: '取り分け可', preschool: '取り分け可' },
    strollerAccess: true,
    hiddenTip: 'フライト前の時間潰しに最適、見学無料＋限定スイーツあり',
      summerCool: true,
  },
  // ===== 東北 =====
  {
    name: '牛たん炭焼 利久', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    city: '仙台市ほか',
    note: '仙台牛たんの代表、定食スタイルで取り分けやすい',
    pricing: { adult: '1,800-2,800円', elementary: '取り分け可', preschool: '取り分け可' },
    strollerAccess: true, babyChair: true,
    hiddenTip: 'テールスープは子どもも飲みやすい、仙台駅直結店が便利',
      summerCool: true,
  },
  // ===== 名古屋エリア =====
  {
    name: 'コメダ珈琲店', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    ward: '複数', city: '喫茶チェーン（名古屋発祥）',
    note: 'モーニング無料パン、ゆったりボックス席、子連れ歓迎',
    pricing: { adult: '600-1,200円', elementary: '取り分け可', preschool: '取り分け可' },
    strollerAccess: true, babyChair: true, kidsMenu: true,
    hiddenTip: 'ボックス席広くベビーカーたたまずOK、モーニング（11時まで）はドリンク代でトースト付き',
      summerCool: true,
  },
  {
    // 流入は「矢場とん キッズメニュー / 子供メニュー」がほぼ全て（GSC 28日で97クリック・平均5.2位）。
    // 2026-08-12 に公式サイト（yabaton.com）のおしながき・店舗案内・よくあるご質問を確認したところ、
    // お子様メニュー／キッズメニューの区分も、ベビーカー・ベビーチェアの記載も無かった。
    // 以前は strollerAccess/babyChair を true にしていたが根拠が無いので落とし、
    // 「お子様メニューは無い」という事実を直答として note と faq に置く。
    name: '矢場とん', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    city: '名古屋市ほか',
    note: '公式のおしながきにお子様メニュー（キッズメニュー）の設定はなし。子どもと食べるなら味噌だれを別皿にしてもらい、ひれとんかつ（中・120g）やみそかつ丼を取り分けるのが現実的です。',
    officialUrl: 'https://www.yabaton.com/',
    pricing: { adult: '1,500-2,500円', elementary: '取り分け可', preschool: '取り分け可' },
    hiddenTip: '味噌ダレ別皿に頼めば子どもはソースなしで食べられる',
    faq: [
      {
        q: '矢場とんにキッズメニュー（お子様メニュー）はありますか？',
        a: 'ありません。公式サイトのおしながきは「名物みそかつ」「フライ・コロッケ」「ご飯もの」「サラダ」「おつまみ・単品」「お飲物」の6区分で、お子様メニュー・キッズメニューの区分は設けられていません（2026年8月時点）。お子さんの分は大人のメニューからの取り分けが前提になります。',
      },
      {
        q: '子どもには何を頼めばいいですか？',
        a: 'とんかつなら小さめの「ひれとんかつ（中・120g）」、ご飯ものなら「みそかつ丼」やカレー・ハヤシライスが取り分けやすい選択です。味噌だれは別皿にしてもらえるので、お子さんにはたれをかけずに出せます。',
      },
      {
        q: 'ベビーカーで行っても大丈夫ですか？',
        a: '公式サイトにはベビーカー・ベビーチェアの可否に関する記載がありません（2026年8月時点）。矢場とんは百貨店・駅ビル・アウトレット内の店舗から路面の本店まで立地がさまざまで、フロア構成も店舗ごとに違います。来店前に行く店舗へ直接ご確認ください。',
      },
    ],
      summerCool: true,
  },
  {
    name: '世界の山ちゃん', category: 'restaurant', place: 'indoor', ages: ['4-6'],
    city: '名古屋市ほか',
    note: '名古屋名物手羽先、居酒屋だがファミリー歓迎店舗も',
    pricing: { adult: '2,000-3,000円', elementary: '取り分け可', preschool: '取り分け可' },
    strollerAccess: true,
    hiddenTip: '手羽先は小さい子には骨が危険、唐揚げ・焼き鳥のほうが安心',
      summerCool: true,
  },
  // ===== 福岡エリア =====
  // 一蘭は削除（2026-07-23 社長指示: レストランチェーンはスポットではない。
  // /spot/一蘭-pfvi は chain-spot-redirects.ts で301済み → 一蘭記事公開後は記事へ差し替え）
  {
    name: 'ひょうたん寿司', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    city: '福岡市天神',
    note: '福岡人気寿司店、ランチがお得、行列覚悟',
    pricing: { adult: '2,000-3,500円', elementary: '取り分け可', preschool: '取り分け可' },
    strollerAccess: true, babyChair: true,
    hiddenTip: 'ランチ開店前（11時）に並ぶと待ち時間短縮、2階席あり',
    reservation: 'recommended',
      summerCool: true,
  },
  {
    name: '元祖長浜屋', category: 'restaurant', place: 'indoor', ages: ['4-6'],
    city: '福岡市長浜',
    note: '長浜ラーメン元祖、回転早い庶民派',
    pricing: { adult: '500-900円', elementary: '取り分け可', preschool: '取り分け可' },
    hiddenTip: 'カウンター中心、小さい子連れには席の狭さがネック。早朝営業もあり',
      summerCool: true,
  },
  // ===== 追加100店舗：ベビーカーOK・子連れ歓迎の食事店 =====
  // ===== 東京（25店舗） =====
  {
    name: 'レストランフロイデ（としまえん跡周辺ほか）', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    ward: '練馬区', city: '練馬区',
    note: '都内ファミリーレストランの定番、ベビーカー入店OK・キッズメニューあり',
    pricing: { elementary: 'キッズメニュー600円〜', preschool: '600円〜', infant: '離乳食持ち込みOK' },
    strollerAccess: true, babyFood: true,
    hiddenTip: '広い座席で禁煙、滞在1〜1.5時間が目安。子連れに優しい接客で人気',
    popular: true,
      summerCool: true,
  },
  {
    name: '東京ステーションホテル ロビーラウンジ', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    ward: '千代田区', city: '丸の内',
    note: '東京駅丸の内側直結、ベビーカー入店OK・個室あり・禁煙',
    pricing: { adult: 'アフタヌーンティー6,000円〜', elementary: '取り分け可', preschool: '取り分け可' },
    strollerAccess: true, babyChair: true, privateRoom: true,
    reservationUrl: 'https://www.tablecheck.com/ja/shops/lobbylounge/reserve',
    hiddenTip: '東京駅地下から雨に濡れずアクセス、滞在1.5〜2時間。新幹線待ちにも',
    popular: true,
      summerCool: true,
  },
  {
    name: 'タリーズコーヒー（Tully\'s）キッズメニュー対応店', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    ward: '複数', city: '都内各所',
    note: 'カフェチェーン、ベビーカー入店OK・キッズメニューあり・禁煙',
    pricing: { adult: '500-900円', elementary: 'キッズドリンク300円〜', preschool: '300円〜', infant: 'お湯対応' },
    strollerAccess: true, babyChair: true, kidsMenu: true,
    hiddenTip: '一部店舗にキッズメニューあり、離乳食を温めてもらえる店舗多数。滞在1時間',
      summerCool: true,
  },
  {
    name: '渋谷ヒカリエ ShinQs ダイニング', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    ward: '渋谷区', city: '渋谷区道玄坂',
    note: '渋谷駅直結、ベビーカー入店OK・おむつ替え台あり・キッズチェアあり',
    pricing: { elementary: 'キッズメニュー店舗あり', preschool: '取り分け可' },
    strollerAccess: true,
    hiddenTip: '渋谷駅地下直結、ベビー休憩室完備。滞在1〜1.5時間',
    popular: true,
      summerCool: true,
  },
  {
    name: 'お台場ヴィーナスフォート跡地～アクアシティお台場 レストラン', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    ward: '港区', city: '台場',
    note: 'お台場、ベビーカー入店OK・キッズメニュー多数・おむつ替え台あり',
    pricing: { elementary: 'キッズメニュー600円〜', preschool: '取り分け可' },
    strollerAccess: true,
    hiddenTip: 'ゆりかもめ台場駅直結、フードコート利用が便利。滞在1〜1.5時間',
      summerCool: true,
  },
  {
    name: '六本木ヒルズ ヒルサイド・レストラン群', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    ward: '港区', city: '六本木',
    note: '六本木ヒルズ、ベビーカー入店OK・個室あり・禁煙',
    pricing: { adult: 'ランチ2,000円〜', elementary: '取り分け可', preschool: '取り分け可' },
    strollerAccess: true, babyChair: true, kidsMenu: true, privateRoom: true,
    hiddenTip: '日比谷線六本木駅直結、ベビールーム完備。滞在1.5〜2時間',
      summerCool: true,
  },
  {
    name: '新宿高島屋 14Fダイニング', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    ward: '渋谷区', city: '新宿（千駄ヶ谷）',
    note: 'タカシマヤタイムズスクエア内、ベビーカー入店OK・キッズチェアあり・禁煙',
    pricing: { adult: 'ランチ1,800円〜', elementary: 'キッズメニュー店舗あり', preschool: '取り分け可' },
    strollerAccess: true, babyChair: true, kidsMenu: true,
    hiddenTip: '新宿駅新南口直結、ベビールーム完備で離乳食も温めOK。滞在1.5時間',
      summerCool: true,
  },
  {
    name: 'グランスタ東京 駅構内ダイニング', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    ward: '千代田区', city: '東京駅丸の内',
    note: '東京駅構内、ベビーカー入店OK・キッズチェアあり店舗・禁煙',
    pricing: { elementary: '取り分け可', preschool: '取り分け可' },
    strollerAccess: true,
    hiddenTip: '改札内外両方にあり、新幹線移動の前後に便利。滞在1時間',
      summerCool: true,
  },
  {
    name: 'コストコ 多摩境倉庫 フードコート', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    ward: '町田市', city: '多摩境',
    note: 'コストコ会員制、ベビーカー入店OK・広い座席・禁煙',
    pricing: { adult: 'ホットドッグ200円〜', elementary: 'シェア可', preschool: 'シェア可' },
    strollerAccess: true, babyChair: false,
    hiddenTip: '会員限定、ホットドッグ＋ドリンクで200円のコスパ最強。滞在30分〜1時間',
      summerCool: true,
  },
  {
    name: '上野松坂屋 上野フロンティアタワー レストラン', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    ward: '台東区', city: '上野',
    note: '上野駅徒歩、ベビーカー入店OK・キッズメニュー店舗あり・個室あり',
    pricing: { elementary: '取り分け可', preschool: '取り分け可' },
    strollerAccess: true, privateRoom: true,
    hiddenTip: '上野動物園・科学博物館帰りに利用しやすい。滞在1〜1.5時間',
      summerCool: true,
  },
  {
    name: 'アトレ吉祥寺 レストランフロア', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    ward: '武蔵野市', city: '吉祥寺',
    note: '吉祥寺駅直結、ベビーカー入店OK・キッズメニュー店舗多数・禁煙',
    pricing: { elementary: 'キッズメニュー店舗による', preschool: '取り分け可' },
    strollerAccess: true,
    hiddenTip: '吉祥寺駅直結、ベビールーム完備。滞在1〜1.5時間',
      summerCool: true,
  },
  {
    name: '蒲田グランデュオ レストランフロア', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    ward: '大田区', city: '蒲田',
    note: '蒲田駅直結、ベビーカー入店OK・キッズチェアあり・禁煙',
    pricing: { adult: 'ランチ1,300円〜', elementary: '取り分け可', preschool: '取り分け可' },
    strollerAccess: true, babyChair: true, kidsMenu: true,
    hiddenTip: '蒲田駅東口直結、エレベーター完備で雨の日も安心。滞在1時間',
      summerCool: true,
  },
  {
    name: 'アトレ大森 レストラン', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    ward: '大田区', city: '大森',
    note: '大森駅直結、ベビーカー入店OK・キッズメニューあり・キッズチェアあり',
    pricing: { adult: 'ランチ1,300円〜' },
    strollerAccess: true,
    hiddenTip: '大森駅東口直結、滞在1〜1.5時間',
      summerCool: true,
  },
  {
    name: '中野サンモール～中野ブロードウェイ周辺 ファミレス・カフェ', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    ward: '中野区', city: '中野',
    note: '中野駅徒歩、ベビーカー入店OK・キッズメニュー店舗多数',
    pricing: { adult: 'ランチ1,200円〜', elementary: 'キッズメニュー400円〜', preschool: '400円〜' },
    strollerAccess: true, babyChair: true, kidsMenu: true,
    hiddenTip: '中野駅北口から徒歩3分、ファミリー向けチェーン多数。滞在1時間',
      summerCool: true,
  },
  {
    name: 'IKEA 立川 レストラン', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    ward: '立川市', city: '立川',
    note: 'IKEA立川店、ベビーカー入店OK・キッズメニュー100円〜・離乳食無料・キッズチェア多数',
    pricing: { adult: '800-1,500円', elementary: '100円〜（キッズメニュー）', preschool: '100円〜', infant: '離乳食無料' },
    strollerAccess: true, babyChair: true, kidsMenu: true, babyFood: true,
    hiddenTip: '立川駅から無料シャトルバスあり、キッズスペース併設で食後も遊べる。滞在1.5〜2時間',
    popular: true,
      summerCool: true,
  },
  // ===== 神奈川（8店舗） =====
  {
    name: '横浜ランドマークタワー ドックヤードガーデン レストラン', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    city: '横浜市西区みなとみらい',
    note: 'みなとみらい駅徒歩、ベビーカー入店OK・キッズメニュー多数・個室あり',
    pricing: { adult: 'ランチ1,800円〜', elementary: 'キッズメニュー600円〜', preschool: '600円〜' },
    strollerAccess: true, babyChair: true, kidsMenu: true, privateRoom: true,
    hiddenTip: 'みなとみらい線みなとみらい駅から徒歩5分、館内ベビールーム完備。滞在1.5時間',
    popular: true,
      summerCool: true,
  },
  {
    name: '横浜赤レンガ倉庫 レストランフロア', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    city: '横浜市中区',
    note: '横浜赤レンガ、ベビーカー入店OK・キッズメニュー店多数・禁煙',
    pricing: { adult: 'ランチ1,800円〜', elementary: 'キッズメニューあり', preschool: '取り分け可' },
    strollerAccess: true, babyChair: true, kidsMenu: true,
    hiddenTip: '馬車道駅から徒歩6分、海風感じる広場で食後も歩きやすい。滞在1.5時間',
      summerCool: true,
  },
  {
    name: 'IKEA 港北 レストラン', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    city: '横浜市都筑区',
    note: 'IKEA港北店、ベビーカー入店OK・キッズメニュー100円〜・離乳食無料',
    pricing: { adult: '800-1,500円', elementary: '100円〜（キッズメニュー）', preschool: '100円〜', infant: '離乳食無料' },
    strollerAccess: true, babyChair: true, kidsMenu: true, babyFood: true,
    hiddenTip: 'センター北駅から徒歩7分、平日は空いていて狙い目。滞在1.5時間',
      summerCool: true,
  },
  {
    name: '川崎アゼリア・チネチッタ周辺 レストラン', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    city: '川崎市川崎区',
    note: '川崎駅徒歩、ベビーカー入店OK・キッズメニュー店あり',
    pricing: { adult: 'ランチ1,300円〜', elementary: '取り分け可', preschool: '取り分け可' },
    strollerAccess: true, babyChair: true, kidsMenu: true,
    hiddenTip: 'JR川崎駅東口地下街、雨の日も安心。滞在1時間',
      summerCool: true,
  },
  {
    name: '湘南T-SITE（藤沢） カフェ＆レストラン', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    city: '藤沢市辻堂',
    note: '辻堂駅徒歩、ベビーカー入店OK・キッズチェアあり・禁煙',
    pricing: { elementary: 'キッズメニューあり店舗', preschool: '取り分け可' },
    strollerAccess: true,
    hiddenTip: '辻堂駅から徒歩20分、絵本に囲まれたカフェも。滞在1〜1.5時間',
      summerCool: true,
  },
  {
    name: '鎌倉小町通り ファミリー向けカフェ', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    city: '鎌倉市',
    note: '鎌倉駅徒歩、ベビーカー入店可の店舗を厳選・禁煙店多い',
    pricing: { elementary: '取り分け可', preschool: '取り分け可' },
    strollerAccess: true,
    hiddenTip: 'JR鎌倉駅東口から徒歩2分、観光途中の休憩に。滞在1時間',
      summerCool: true,
  },
  // ===== 大阪（8店舗） =====
  {
    name: 'ルクア大阪 バルチカ', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    city: '大阪市北区梅田',
    note: 'JR大阪駅直結、ベビーカー入店OK店あり・キッズチェアあり',
    pricing: { elementary: '取り分け可', preschool: '取り分け可' },
    strollerAccess: true,
    hiddenTip: 'JR大阪駅直結、ランチタイムがおすすめ。滞在1〜1.5時間',
      summerCool: true,
  },
  {
    name: 'あべのハルカス ダイニングフロア', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    city: '大阪市阿倍野区天王寺',
    note: '天王寺駅直結、ベビーカー入店OK・個室あり・禁煙',
    pricing: { adult: 'ランチ2,000円〜', elementary: 'キッズメニューあり店多数', preschool: '取り分け可' },
    strollerAccess: true, babyChair: true, kidsMenu: true, privateRoom: true,
    hiddenTip: 'JR天王寺駅直結、近鉄あべの橋駅直結。滞在1.5〜2時間',
    popular: true,
      summerCool: true,
  },
  {
    name: 'IKEA 鶴浜 レストラン', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    city: '大阪市大正区',
    note: 'IKEA鶴浜店、ベビーカー入店OK・キッズメニュー100円〜・離乳食無料',
    pricing: { adult: '800-1,500円', elementary: '100円〜（キッズメニュー）', preschool: '100円〜', infant: '離乳食無料' },
    strollerAccess: true, babyChair: true, kidsMenu: true, babyFood: true,
    hiddenTip: 'JR大正駅から無料シャトルバス、平日は混雑少なめ。滞在1.5時間',
      summerCool: true,
  },
  // ===== 愛知（6店舗） =====
  {
    name: 'スガキヤ（中京圏チェーン）', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    city: '名古屋市ほか中京圏',
    note: 'ラーメンチェーン、ベビーカー入店OK店多数・キッズメニューあり',
    pricing: { adult: '500-900円', elementary: 'キッズラーメン350円〜', preschool: '350円〜' },
    strollerAccess: true, babyChair: true, kidsMenu: true,
    hiddenTip: 'フードコート展開店舗が多くベビーカー連れに便利、ソフトクリームも有名。滞在30分〜1時間',
      summerCool: true,
  },
  {
    name: 'IKEA 長久手 レストラン', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    city: '長久手市',
    note: 'IKEA長久手店、ベビーカー入店OK・キッズメニュー100円〜・離乳食無料',
    pricing: { adult: '800-1,500円', elementary: '100円〜（キッズメニュー）', preschool: '100円〜', infant: '離乳食無料' },
    strollerAccess: true, babyChair: true, kidsMenu: true, babyFood: true,
    hiddenTip: 'リニモ公園西駅から徒歩5分、ジブリパーク帰りに利用しやすい。滞在1.5時間',
      summerCool: true,
  },
  // ===== 福岡（5店舗） =====
  {
    name: '天神地下街・ソラリアプラザ レストラン', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    city: '福岡市中央区天神',
    note: '天神駅直結、ベビーカー入店OK・キッズメニュー店あり・禁煙',
    strollerAccess: true,
    hiddenTip: '地下鉄天神駅直結、雨の日も安心。滞在1〜1.5時間',
      summerCool: true,
  },
  // ===== 北海道（5店舗） =====
  {
    name: '大丸札幌店 レストランフロア', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    city: '札幌市中央区',
    note: '札幌駅直結、ベビーカー入店OK・キッズチェアあり・禁煙',
    pricing: { adult: 'ランチ2,000円〜', elementary: '取り分け可', preschool: '取り分け可' },
    strollerAccess: true, babyChair: true, kidsMenu: true,
    hiddenTip: 'JR札幌駅南口直結、ベビー休憩室完備。滞在1.5時間',
      summerCool: true,
  },
  {
    name: 'サッポロファクトリー レストラン', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    city: '札幌市中央区',
    note: 'サッポロファクトリー、ベビーカー入店OK・キッズメニューあり店多数',
    strollerAccess: true,
    hiddenTip: '地下鉄バスセンター前駅から徒歩3分、アトリウムが開放的。滞在1.5時間',
      summerCool: true,
  },
  {
    name: 'JRタワー T38 展望レストラン', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    city: '札幌市中央区',
    note: 'JRタワー38F、ベビーカー入店OK・個室あり・禁煙',
    pricing: { adult: 'ランチ2,500円〜', elementary: '取り分け可', preschool: '取り分け可' },
    strollerAccess: true, babyChair: true, privateRoom: true,
    hiddenTip: 'JR札幌駅直結、ランチは展望料金込みでお得。滞在1.5〜2時間',
      summerCool: true,
  },
  {
    name: '新千歳空港 ターミナルビル ファミリーレストラン', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    city: '千歳市',
    note: '新千歳空港、ベビーカー入店OK・キッズメニュー多数・離乳食持ち込みOK',
    pricing: { infant: '離乳食持ち込みOK' },
    strollerAccess: true, babyFood: true,
    hiddenTip: '搭乗前の食事に、館内ベビールーム多数。滞在1〜1.5時間',
      summerCool: true,
  },
  // ===== 京都（5店舗） =====
  {
    name: '京都駅ビル ザ・キューブ・ジェイアール京都伊勢丹 レストラン', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    city: '京都市下京区',
    note: '京都駅直結、ベビーカー入店OK・キッズメニュー店多数・個室あり',
    pricing: { adult: 'ランチ1,800円〜' },
    strollerAccess: true, privateRoom: true,
    hiddenTip: 'JR京都駅直結、ベビールーム完備。滞在1.5時間',
    popular: true,
      summerCool: true,
  },
  {
    name: '京都四条河原町 OPA・高島屋 レストランフロア', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    city: '京都市下京区',
    note: '河原町駅徒歩、ベビーカー入店OK・キッズチェアあり・禁煙',
    pricing: { adult: 'ランチ1,800円〜', elementary: '取り分け可', preschool: '取り分け可' },
    strollerAccess: true, babyChair: true, kidsMenu: true,
    hiddenTip: '阪急京都河原町駅直結、観光途中のランチに。滞在1.5時間',
      summerCool: true,
  },
  {
    name: '京都ポルタ 地下街レストラン', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    city: '京都市下京区',
    note: '京都駅地下街、ベビーカー入店OK・キッズメニュー店あり',
    pricing: { adult: 'ランチ1,300円〜' },
    strollerAccess: true,
    hiddenTip: 'JR京都駅地下直結、雨の日も安心。滞在1時間',
      summerCool: true,
  },
  // ===== 兵庫（5店舗） =====
  {
    name: '神戸三宮センタープラザ レストラン', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    city: '神戸市中央区',
    note: '三宮駅徒歩、ベビーカー入店OK・キッズメニュー店あり',
    strollerAccess: true,
    hiddenTip: 'JR三宮駅から徒歩3分、地下街で雨の日も安心。滞在1時間',
      summerCool: true,
  },
  {
    name: 'IKEA 神戸 レストラン', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    city: '神戸市東灘区',
    note: 'IKEA神戸店、ベビーカー入店OK・キッズメニュー100円〜・離乳食無料',
    pricing: { adult: '800-1,500円', elementary: '100円〜（キッズメニュー）', preschool: '100円〜', infant: '離乳食無料' },
    strollerAccess: true, babyChair: true, kidsMenu: true, babyFood: true,
    hiddenTip: '阪神青木駅から徒歩約12分、平日狙い目。滞在1.5時間',
      summerCool: true,
  },
  {
    name: '姫路駅前 ピオレ姫路 レストランフロア', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    city: '姫路市', areaSlug: 'hyogo',
    note: '姫路駅直結、ベビーカー入店OK・キッズメニュー店多数',
    pricing: { adult: 'ランチ1,300円〜' },
    strollerAccess: true,
    hiddenTip: 'JR姫路駅直結、姫路城観光帰りに。滞在1〜1.5時間。ピオレ姫路は、子ども向けのワークショップやセミナーを定期的に開く「ぴおれっこくらぶ」を運営している（公式。開催日は公式のぴおれっこくらぶのページで確認）。ピオレ1の6階には、姫路市が運営する「駅前すくすくひろば」（0歳から就学前の子と保護者が遊べる場所）がある。当日受付の先着順で、各時間帯は親子15組、利用は1日1回。年末年始（12月29日〜1月3日）とピオレ姫路の休館日は休み（姫路市の公式ページ）。',
      summerCool: true,
  },
  // ===== その他37県（残り33店舗、1〜2店舗ずつ）=====
  // 青森
  {
    name: 'A-FACTORY（青森駅前）カフェ＆レストラン', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    city: '青森市',
    note: '青森駅徒歩1分、ベビーカー入店OK・キッズチェアあり・禁煙',
    pricing: { adult: 'ランチ1,300円〜', elementary: '取り分け可', preschool: '取り分け可' },
    strollerAccess: true, babyChair: true, kidsMenu: true,
    hiddenTip: 'JR青森駅徒歩1分、地元食材ビュッフェ。滞在1〜1.5時間',
      summerCool: true,
  },
  // 岩手
  // 宮城
  {
    name: '仙台パルコ・エスパル仙台 レストランフロア', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    city: '仙台市青葉区',
    note: '仙台駅直結、ベビーカー入店OK・キッズメニュー店多数・キッズチェアあり',
    strollerAccess: true,
    hiddenTip: 'JR仙台駅直結、ベビールーム完備。滞在1〜1.5時間',
    popular: true,
      summerCool: true,
  },
  // 秋田
  {
    name: 'アルヴェ・トピコ秋田 レストラン', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    city: '秋田市',
    note: '秋田駅直結、ベビーカー入店OK・キッズメニュー店あり',
    pricing: { adult: 'ランチ1,300円〜' },
    strollerAccess: true,
    hiddenTip: 'JR秋田駅直結、新幹線移動の合間に。滞在1時間',
      summerCool: true,
  },
  // 茨城
  // 栃木
  // 群馬
  // 埼玉
  // 千葉
  // 新潟
  // 富山
  {
    name: '富山駅 マルート レストラン', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    city: '富山市',
    note: '富山駅直結、ベビーカー入店OK・キッズメニュー店あり',
    pricing: { adult: 'ランチ1,300円〜' },
    strollerAccess: true,
    hiddenTip: 'JR富山駅直結、滞在1時間',
      summerCool: true,
  },
  // 石川
  {
    name: '金沢百番街 あんと レストラン', category: 'restaurant', place: 'indoor', ages: ['2-3', '4-6'],
    city: '金沢市',
    note: '金沢駅直結、ベビーカー入店OK・キッズチェアあり店あり',
    pricing: { elementary: '取り分け可', preschool: '取り分け可' },
    strollerAccess: true,
    hiddenTip: 'JR金沢駅直結、新幹線移動の前後に。滞在1〜1.5時間',
      summerCool: true,
  },
  // 長野
  // 岐阜
  {
    name: 'アスティ岐阜 レストラン', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    city: '岐阜市',
    note: '岐阜駅直結、ベビーカー入店OK・キッズメニュー店あり',
    pricing: { adult: 'ランチ1,300円〜' },
    strollerAccess: true,
    hiddenTip: 'JR岐阜駅直結、滞在1時間',
      summerCool: true,
  },
  // 静岡
  {
    name: 'パルシェ静岡 レストラン', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    city: '静岡市葵区',
    note: '静岡駅直結、ベビーカー入店OK・キッズメニュー店あり・キッズチェアあり',
    pricing: { adult: 'ランチ1,300円〜' },
    strollerAccess: true,
    hiddenTip: 'JR静岡駅直結、新幹線移動の前後に。滞在1時間',
    popular: true,
      summerCool: true,
  },
  // 三重
  // 滋賀
  // 奈良
  {
    name: '近鉄百貨店奈良店 レストランフロア', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    city: '奈良市',
    note: '近鉄奈良駅徒歩、ベビーカー入店OK・キッズメニュー店あり・禁煙',
    strollerAccess: true,
    hiddenTip: '近鉄奈良駅から徒歩5分、奈良公園観光時に。滞在1〜1.5時間',
      summerCool: true,
  },
  // 和歌山
  // 岡山
  // 広島
  // 山口
  {
    name: 'シーモール下関 レストラン', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    city: '下関市',
    note: '下関駅直結、ベビーカー入店OK・キッズメニュー店あり',
    pricing: { adult: 'ランチ1,300円〜' },
    strollerAccess: true,
    hiddenTip: 'JR下関駅直結、滞在1時間',
      summerCool: true,
  },
  // 徳島
  {
    name: 'クレメントプラザ徳島 レストラン', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    city: '徳島市',
    note: '徳島駅直結、ベビーカー入店OK・キッズメニュー店あり',
    pricing: { adult: 'ランチ1,300円〜' },
    strollerAccess: true,
    hiddenTip: 'JR徳島駅直結、滞在1時間',
      summerCool: true,
  },
  // 香川
  {
    name: '高松オルネ・コトデンそごう周辺 レストラン', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    city: '高松市',
    note: '高松駅徒歩、ベビーカー入店OK・キッズメニュー店あり',
    pricing: { adult: 'ランチ1,300円〜' },
    strollerAccess: true,
    hiddenTip: 'JR高松駅から徒歩3分、滞在1時間',
      summerCool: true,
  },
  // 愛媛
  {
    name: '松山三越 レストランフロア', category: 'restaurant', place: 'indoor', ages: ['0-1', '2-3', '4-6'],
    city: '松山市',
    note: '松山中心部、ベビーカー入店OK・キッズメニュー店あり・禁煙',
    strollerAccess: true,
    hiddenTip: '伊予鉄道大街道電停から徒歩3分、滞在1〜1.5時間',
      summerCool: true,
  },
  // 高知
  // 佐賀
  // 長崎
  // 熊本
  // 大分
  // 宮崎
  // 鹿児島
  // 沖縄
];

// ============================================================================
// スポット拡充バッチ（SPOTS_EXTRA）のマージ
//
// lib/spots-extra/ の全国47都道府県の追加スポットを、SPOTS の各都道府県配列に
// 結合する。name が既存スポットと完全一致するものは重複として除外。
// モジュール読み込み時に一度だけ実行。
// ============================================================================
for (const [area, extraList] of Object.entries(SPOTS_EXTRA) as [
  AreaSlug,
  Spot[],
][]) {
  if (!extraList || extraList.length === 0) continue;
  const existing = SPOTS[area] ?? [];
  const existingNames = new Set(existing.map((s) => s.name));
  const toAdd = extraList.filter((s) => !existingNames.has(s.name));
  SPOTS[area] = [...existing, ...toAdd];
}

/**
 * 名前一致でデータを添付する対象のスポット全部。
 *
 * ※ SPOTS だけを回すと **TOKYO_RESTAURANTS（外食スポット）が丸ごと漏れる**。
 *   getAllSpotsWithSlug() は SPOTS と TOKYO_RESTAURANTS の両方を返すので、
 *   ここを片方だけにすると「サイトには出ているのに設備も確認日も付かない」状態になる
 *   （実際に外食114件が全件そうなっていた）。新しい配列を足したらここにも足すこと。
 */
function allSpotsForMerge(): Array<{ spot: Spot; slug: string }> {
  const out: Array<{ spot: Spot; slug: string }> = [];
  for (const [area, areaList] of Object.entries(SPOTS)) {
    if (!areaList) continue;
    for (const spot of areaList) out.push({ spot, slug: spotToSlug(spot, area) });
  }
  for (const spot of TOKYO_RESTAURANTS) out.push({ spot, slug: spotToSlug(spot, 'tokyo') });
  return out;
}

/**
 * **上書き（lib/spot-overrides / KV）で「別施設」に差し替えられている slug。**
 *
 * この層は本来「同じ施設の表記ゆれを直す」ためのものだが、実際には
 * 既存スポットのエントリを丸ごと別施設の器として使っている slug が存在する。
 * 下の name 一致マージは **上書き前の name** で引くため、そのままだと
 * 表示中の施設に **別施設の駅・訪問レポート・確認日** が付いてしまう。
 *
 * 実害の実例（2026-08-22 に社長報告で発覚・本番で確認）:
 *   slug `0123-0123-t3q8` … 元スポット「0123吉祥寺・0123はらっぱ」(武蔵野市)
 *   を override が name=あらかわ遊園 / ward=荒川区 に差し替えている。結果、
 *   あらかわ遊園のページに「吉祥寺駅 徒歩12分」、武蔵野市の施設の訪問レポート、
 *   「運営者が訪問して確認（2026年5月15日時点）」が出ていた。
 *
 * ここに載せた slug は **元スポット名を鍵にした素データを一切継承しない**。
 * 元スポット名側のデータ（SPOT_ACCESS / KID_REPORTS / SPOT_VERIFICATION …）は
 * 消さずにそのまま残す（将来この上書きを外したとき元施設が正しく復元できるように）。
 * 差し替え後の施設に付ける正しいアクセスは SPOT_ACCESS_BY_SLUG に slug 単位で置く。
 *
 * ⚠️ 新しく別施設への差し替えを作らないこと。新規スポットは /admin/spots/new
 * （lib/spots-extra/admin-created.json に追記 → commit → デプロイ）で作れる。
 * ここは既に出来てしまったものの後始末専用。
 *
 * ---------------------------------------------------------------------------
 * 2026-08-22: **手で1件ずつ足す運用をやめ、自動判定に変えた。**
 *
 * 223件の上書きを全数照合したところ、name を元スポットと違う値に差し替えている
 * 上書きは17件あり、そのうち **市区町村（ward ?? city）まで変えているのは3件だけ**で、
 * その3件が「別施設への差し替え」の全部だった（-n26s / KIDS-PARK-dsq8 /
 * 0123-0123-t3q8）。残る14件は表記ゆれ・ネーミングライツ・SEOタイトルの整形で、
 * 施設は同一なので素データを継承して正しい（例:「鹿児島ふれあいスポーツランド」
 * →「フレッシュ青果スポーツランド」、「カワスイ 川崎水族館」→全角スペース違い）。
 *
 * つまり **「name が違う」だけでは足りず、「name も市区町村も違う」なら別施設**、
 * という判定が現データで誤検知ゼロ・取りこぼしゼロで成立する。手動リストは
 * 「気づいた人がいるときだけ効く」ので、あらかわ遊園の訪問バッジのように
 * 何か月も放置されうる。誤検知の代償（確認日や設備が落ちて「未確認」表示になる）
 * より、取りこぼしの代償（行っていない施設に訪問バッジ・屋外公園に冷房完備）の
 * ほうが桁違いに重いので、自動側に倒す。
 *
 * ⚠️ 判定に使うのは **バンドルされた lib/spot-overrides.json**（KVではない）。
 * モジュール読み込み時は同期処理なのでKVを読めないため。KVにしか無い差し替えは
 * 検出できないので、`node scripts/sync-spot-overrides-from-kv.mjs` でJSONをKVの
 * 写しに保つこと（2026-08-22時点では判定結果はKV版と完全一致＝3件で同じ）。
 * 自動判定が効かないケース（同一市区町村内での別施設差し替え等）は
 * MANUAL_REBRANDED_SPOT_SLUGS に手で足す。
 */
const MANUAL_REBRANDED_SPOT_SLUGS: readonly string[] = [];

/**
 * 上書きが「別施設への差し替え」かを判定する。
 * name が元スポットと違い、**かつ** 市区町村（ward ?? city）も違うことを条件にする。
 */
function isRebrandedOverride(spot: Spot, ov: SpotOverridesMap[string]): boolean {
  if (!ov?.name || ov.name === spot.name) return false;
  const ovLocation = ov.ward ?? ov.city;
  if (!ovLocation) return false;
  return ovLocation !== (spot.ward ?? spot.city ?? '');
}

const REBRANDED_SPOT_SLUGS: Set<string> = (() => {
  const set = new Set<string>(MANUAL_REBRANDED_SPOT_SLUGS);
  for (const { spot, slug } of allSpotsForMerge()) {
    const ov = BUNDLED_SPOT_OVERRIDES[slug];
    if (ov && isRebrandedOverride(spot, ov)) set.add(slug);
  }
  return set;
})();

/**
 * 差し替えられた slug から取り除く、**上書き層では表現できない**素スポットのフィールド。
 *
 * 上書き（/admin/spots/edit）で設定できるフィールド（name/city/ward/note/budget/
 * reservation/hiddenTip/crowdTips/accessTips/nearby/waterDepth/image/images/pricing/
 * facilities/ageGuide/category/place/ages/faq/faqComplete/nearbySlugs）は
 * 「編集者が責任を持って入れた値」なのでそのまま使う。
 * 一方ここに挙げたフィールドは管理画面から直せないので、放置すると
 * **元施設の属性が新施設の顔で出続ける**。実例:
 *   - `summerCool`（ベビーパーク KIDS PARK → 新河岸東公園）… 屋外公園なのに
 *     構造化データに `冷房完備: true` が出ていた（本番HTMLで確認）。
 *   - `verification` / `kidReport`（0123吉祥寺 → あらかわ遊園）… 行っていない施設に
 *     「運営者が訪問して確認」バッジ。
 * アクセス（nearestStation / walkMinutes）だけは落としたあと
 * SPOT_ACCESS_BY_SLUG から slug 単位の正データを入れ直す。
 */
const REBRANDED_STRIP_FIELDS = [
  'crowdLevel', 'popular', 'strollerAccess', 'babyChair', 'kidsMenu', 'privateRoom',
  'babyFood', 'waterPlay', 'freeWaterPlay', 'summerCool', 'playgroundFeatures',
  'kidReport', 'verification', 'season', 'parking', 'officialUrl',
  'nearestStation', 'walkMinutes', 'notice', 'relatedArticleSlugs',
  'imageKind', 'imageCredit',
] as const satisfies readonly (keyof Spot)[];

for (const { spot, slug } of allSpotsForMerge()) {
  if (!REBRANDED_SPOT_SLUGS.has(slug)) continue;
  for (const field of REBRANDED_STRIP_FIELDS) delete spot[field];
}

// ============================================================================
// 一次情報レポート（KID_REPORTS）のマージ
//
// lib/kid-reports.ts の KID_REPORTS を、スポット name の完全一致で
// 各スポットに添付する。モジュール読み込み時に一度だけ実行。
// すでにインラインで kidReport を持つスポット（先行7件）は尊重し、上書きしない。
// ============================================================================
for (const { spot, slug } of allSpotsForMerge()) {
  if (REBRANDED_SPOT_SLUGS.has(slug)) continue;
  if (!spot.kidReport && KID_REPORTS[spot.name]) {
    spot.kidReport = KID_REPORTS[spot.name];
  }
}

// ============================================================================
// 設備データ（SPOT_FACILITIES）のマージ
//
// lib/spot-facilities.ts の公式確認済み設備情報を、スポット name の完全一致で
// 各スポットに添付する。すでにインラインで facilities を持つスポットは
// 尊重し、上書きしない（インライン値が優先）。
// ============================================================================
{
  for (const { spot, slug } of allSpotsForMerge()) {
    // 別施設に差し替えられた slug は、元スポット名を鍵にした素データを継承しない。
    // アクセスだけは slug 単位の正データがあれば付ける（下）。
    if (REBRANDED_SPOT_SLUGS.has(slug)) {
      const bySlug = SPOT_ACCESS_BY_SLUG[slug];
      if (bySlug) {
        if (!spot.nearestStation) {
          spot.nearestStation =
            resolveStationSlugByName(bySlug.nearestStation) ?? bySlug.nearestStation;
        }
        if (spot.walkMinutes == null && bySlug.walkMinutes != null) {
          spot.walkMinutes = bySlug.walkMinutes;
        }
      }
      continue;
    }
    if (!spot.facilities && SPOT_FACILITIES[spot.name]) {
      spot.facilities = SPOT_FACILITIES[spot.name];
    }
    // restaurant: 公式裏取り台帳（SPOT_FACILITIES）と値が一致する設備は、その設備の出典として記録する（2026-10-27）。
    // インラインの facilities でも、台帳に同じ値があれば台帳が出典になる。台帳に無い・値が違うものは出典なし扱い。
    if (spot.category === 'restaurant' && spot.facilities && SPOT_FACILITIES[spot.name]) {
      const reg = SPOT_FACILITIES[spot.name];
      const ev: AmenityEvidenceMap = { ...(spot.amenityEvidence ?? {}) };
      const ver = SPOT_VERIFICATION[spot.name];
      const checkedAt = ver?.method === 'official' ? ver.verifiedAt : undefined;
      for (const k of FACILITY_KEYS) {
        if (spot.facilities[k] !== undefined && spot.facilities[k] === reg[k] && !ev[k]) {
          ev[k] = { kind: 'official-registry', ref: 'lib/spot-facilities.ts', checkedAt, value: reg[k] };
        }
      }
      spot.amenityEvidence = ev;
    }
    // restaurant の種別と設備ごとの出典（lib/spot-restaurant-amenities.ts）。上書き前の name で引いて焼き付ける。
    if (spot.category === 'restaurant') {
      if (!spot.venueType && RESTAURANT_VENUE[spot.name]) spot.venueType = RESTAURANT_VENUE[spot.name].type;
      const own = RESTAURANT_AMENITY_EVIDENCE[spot.name];
      if (own) spot.amenityEvidence = { ...(spot.amenityEvidence ?? {}), ...own };
    }
    // 最終確認記録（SPOT_VERIFICATION）のマージ。overrides で表示名を変えても
    // 鮮度判定が外れないよう、上書き前の name で引いてスポットに焼き付ける。
    if (!spot.verification && SPOT_VERIFICATION[spot.name]) {
      spot.verification = SPOT_VERIFICATION[spot.name];
    }
    // 季節営業の会期（SPOT_SEASON）のマージ。verification と同じく、overrides で
    // 表示名を変えても外れないよう上書き前の name で引いて焼き付ける。
    if (!spot.season && SPOT_SEASON[spot.name]) {
      spot.season = SPOT_SEASON[spot.name];
    }
    // 駐車場（SPOT_PARKING）のマージ。season と同じく、overrides で表示名を変えても
    // 外れないよう上書き前の name で引いて焼き付ける。
    // じゃぶじゃぶ池のような園内エリアは getSpotParking() が親公園に寄せる。
    if (!spot.parking) {
      const parking = getSpotParking(spot.name);
      if (parking) spot.parking = parking;
    }
    // 遊具（SPOT_PLAYGROUND）のマージ。parking と同じく上書き前の name で引いて焼き付ける。
    if (!spot.playground) {
      const playground = getSpotPlayground(spot.name);
      if (playground) spot.playground = playground;
    }
    // 公式サイトURL（SPOT_OFFICIAL_URLS）のマージ。インライン値が優先。
    // 収録は取得検証済みのものだけ（lib/spot-official-urls.ts のヘッダ参照）。
    if (!spot.officialUrl && SPOT_OFFICIAL_URLS[spot.name]) {
      spot.officialUrl = SPOT_OFFICIAL_URLS[spot.name];
    }
    // アクセスデータ（SPOT_ACCESS）のマージ。インライン値が優先。
    const access = SPOT_ACCESS[spot.name];
    if (access) {
      if (!spot.nearestStation) {
        // SPOT_ACCESS は駅名（"天王寺駅"）。エンジンは slug を見るので、
        // マスタにある駅名は slug に変換する（変換不可の地方駅は名前のまま＝表示用）。
        spot.nearestStation =
          resolveStationSlugByName(access.nearestStation) ?? access.nearestStation;
      }
      if (spot.walkMinutes == null && access.walkMinutes != null) {
        spot.walkMinutes = access.walkMinutes;
        if (access.walkApprox) spot.walkApprox = true;
      }
    }
  }
}

// ============================================================================
// 差し替え枠の名寄せ（必ずこのファイルの最後に置く）
// ============================================================================
/**
 * 上書きで別の施設に差し替わっている枠は、素データの name・市区町村が**元の施設のまま**残る。
 * スポットページは上書き後の施設を表示するが、SPOTS を直接読む一覧・おすすめ枠
 * （「今日の流れ」・駅ページの近くのスポット・ランキングなど）は元の施設名で案内していた。
 * 実例（2026-10-08）: 荒川遊園地前駅の「今日の流れ」に「0123吉祥寺・0123はらっぱ」（武蔵野市の施設）が出て、
 * リンク先はあらかわ遊園のページ。「上柚木公園 じゃぶじゃぶ池」は実在しない（公園に水遊び施設は無い）。
 *
 * ここで、差し替え枠の素データそのものを上書き後の施設に直す（name・市区町村・カテゴリ・屋内外・
 * 対象年齢・説明・料金帯）。URL は変えない（slug を固定する）。name を鍵にした素データの継承
 * （アクセス・訪問レポート・確認日など）は上で済んでいるので、順番を入れ替えないこと。
 *
 * 対象 = 自動判定の差し替え枠（REBRANDED_SPOT_SLUGS）＋ 下の手動リスト。
 * 新しく name を変える上書きを足したら `node scripts/check-spot-identity.mjs` が止める。
 */
const IDENTITY_SWAP_EXTRA_SLUGS: readonly string[] = [
  // 「上柚木公園 じゃぶじゃぶ池」→「上柚木公園」。同じ市内なので自動判定に掛からないが、じゃぶじゃぶ池は実在しない
  '-upgm',
];
const IDENTITY_FIELDS = ['name', 'city', 'ward', 'category', 'place', 'ages', 'note', 'budget'] as const;

/** 差し替え枠の slug（検査スクリプト用）。 */
export const IDENTITY_SWAP_SLUGS: ReadonlySet<string> = new Set([...REBRANDED_SPOT_SLUGS, ...IDENTITY_SWAP_EXTRA_SLUGS]);

for (const { spot, slug } of allSpotsForMerge()) {
  if (!IDENTITY_SWAP_SLUGS.has(slug)) continue;
  const ov = BUNDLED_SPOT_OVERRIDES[slug];
  if (!ov) continue;
  spot.slug = slug;
  for (const f of IDENTITY_FIELDS) {
    if (ov[f] !== undefined) (spot as Record<string, unknown>)[f] = ov[f];
  }
}

// ============================================================================
// 施設の正式名称への表示名の改名（必ずこのファイルの最後に置く）
//
// 名前を変えると spotToSlug が別の URL を作ってしまうので、slug を現行のまま固定してから name を直す。
// SPOT_ACCESS・SPOT_FACILITIES・SPOT_VERIFICATION などの素データは**元の name を鍵に**しており、
// 上の名寄せで焼き付け済み。順番を入れ替えない（先に改名すると設備・確認日・アクセスが外れる）。
// 本番の上書き（KV）に name が入っていれば、そちらが優先される（mergeSpot）。
// ============================================================================
const OFFICIAL_NAME_BY_SLUG: Readonly<Record<string, string>> = {
  '-z8ap': '栃木県なかがわ水遊園',
  '-jc4b': '江戸ワンダーランド日光江戸村',
  '-wmsv': '高知県立のいち動物公園',
};

for (const { spot, slug } of allSpotsForMerge()) {
  const officialName = OFFICIAL_NAME_BY_SLUG[slug];
  if (!officialName) continue;
  spot.slug = slug;
  spot.name = officialName;
}
