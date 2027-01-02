/**
 * 子連れ向けイベントデータ管理。
 *
 * 設計方針:
 * - Walker Plus 等の他社サイトの内容は転載しない。kyounoko 編集部が
 *   独自に確認・整理したイベント情報のみ掲載する。
 * - 日付ベースで「現在開催中 / 今週 / 来週 / 今月」を自動抽出する API を提供。
 * - スポットや特集ページから「このエリアの今週のイベント」として引ける。
 * - SEO: /event/[slug] で個別ページ、/events で一覧。Event JSON-LD 出力。
 *
 * データソース:
 *   ここに配列で直接定義する（運営が手動メンテ）。
 *   microCMS 化する場合は将来このファイルを置き換えれば呼び出し側は変更不要。
 */

import { AREAS, type AreaSlug } from './area';
import { BUNDLED_EVENT_OVERRIDES, type EventOverridesMap } from './event-overrides';
import type { KidReport } from './spots';
// 管理画面「新規イベント」で作成したイベント（/api/admin/event-create が GitHub commit で追記）。
import EVENTS_EXTRA from './events-extra.json';

export type EventCategory =
  | 'matsuri'       // 祭り・縁日
  | 'illumination'  // イルミネーション
  | 'workshop'      // ワークショップ
  | 'rinyushoku'    // 離乳食教室
  | 'rhythm'        // リトミック
  | 'reading'       // 読み聞かせ
  | 'sport'         // スポーツイベント
  | 'seasonal'      // 季節催事（節分・七夕・ハロウィン等）
  | 'market'        // マルシェ・物販
  | 'show'          // ショー・人形劇
  | 'other';

/** 出典つきの事実1件（去年の記録などで使う）。出典の本文で確かめたことだけを書く。 */
export type EventSourcedFact = {
  /** 見出し（例: '来場者数' '混雑' '開催日'） */
  label: string;
  /** 本文。出典に書いてあることだけ。推測・言い換えで数字を変えない */
  text: string;
  /** 出典のURL（主催者・施設・自治体の公式、または報道） */
  sourceUrl: string;
  /** 出典の表示名（例: '主催者の開催報告' '横浜市消防局'） */
  sourceLabel: string;
  /** 出典を開いて確かめた日（YYYY-MM-DD） */
  checkedAt: string;
};

/**
 * 前回までの開催の記録（2026-12-13 追加）。出典つきで確かめた事実だけを入れる。
 * 毎年の行事で、前回の来場者数・混雑・待ち時間・整理券・売り切れ・天候による変更などを、
 * 出典つきで回ごとに積む。年をまたいで同じページに積むので、2年目からは他に無い台帳になる。
 */
export type EventPastRecord = {
  /** 何回目・何年の開催か（例: '2026年' '2025-2026シーズン'） */
  edition: string;
  facts: EventSourcedFact[];
};

/**
 * 主催者に直接たずねて得た回答（公式ページに書いていない子連れの事実）。
 * 主催者の返信に書かれたことだけを載せる。返信の無い項目は埋めない。
 */
export type EventOrganizerAnswers = {
  /** 回答を受け取った日（YYYY-MM-DD） */
  answeredAt: string;
  /** 回答者の表示名（団体名・部署名まで。個人名は出さない） */
  organizer: string;
  items: { label: string; text: string }[];
};

export type EventEntry = {
  /** URL slug（英数 + ハイフン） */
  slug: string;
  /** 表示名 */
  title: string;
  /** 短い説明（一覧用、80-120 字） */
  lede: string;
  /** カテゴリ */
  category: EventCategory;
  /** 開催開始日（YYYY-MM-DD） */
  startDate: string;
  /** 開催終了日（YYYY-MM-DD）。1日完結なら startDate と同じ */
  endDate: string;
  /** 開催場所の表示名（例: 'サンシャインシティ 文化会館 4F'） */
  venue: string;
  /** エリア slug（都道府県レベル） */
  area: AreaSlug;
  /** 区市町村名（任意） */
  city?: string;
  /** 対象年齢の表示文字列（例: '0〜6歳' '3歳以上'） */
  ageLabel?: string;
  /** 料金表示文字列（例: '無料' '大人500円・子ども無料'） */
  price?: string;
  /** 公式サイト URL */
  officialUrl?: string;
  /** 詳細記事の slug（特集記事 or 記事に飛ばす場合）。なければ /event/[slug] 内で完結 */
  articleSlug?: string;
  /** ヒーロー画像のパス。/hero-ai/ 配下推奨 */
  hero?: string;
  /** タグ */
  tags?: string[];
  /** 編集部のひとことメモ */
  note?: string;
  /**
   * 毎年くり返し開催される行事（祭り・花火・水族館ナイト・開山など）。
   * 'annual' を付けると、期限切れになっても削除せず翌年の日付に繰り上げて再利用する。
   * scripts/events-maintenance.mjs が繰り上げ候補として一覧化する。
   */
  recurring?: 'annual';
  /**
   * その回の開催日を公式で確認できていない（startDate/endDate は例年の時期からの目安）。
   * true のときは具体的な日付を表示せず「例年◯月ごろ（開催日は公式で未確認）」とだけ出し、
   * 開催中・今週・今月の一覧からも外す。公式で日程を確認したら外して日付を入れ直す。
   * 2026-09-26: 登録時の仮期間（のとじま）や手作業の年繰り上げ（愛染まつり）が
   * 「2026年は7/1〜9/30」「今年は開催中」と本番に出ていた事故への対策。
   */
  datesUnverified?: boolean;
  /** 施設・イベント自体が公式で営業終了・廃止になった。「来年も開催される場合があります」を出さない。 */
  closed?: boolean;
  /**
   * 運営者が実際に子連れで行った記録（スポットの kidReport と同じ形）。
   * 運営者本人の実体験だけを書く。覚えていない項目は埋めない。
   * 毎年開く行事は、前回行ったときの記録を次回の回に残す（何年の訪問かを visitAge に書く）。
   */
  kidReport?: KidReport;
  /** 前回までの開催の記録（出典つき） */
  pastRecords?: EventPastRecord[];
  /** 主催者への問い合わせの回答 */
  organizerAnswers?: EventOrganizerAnswers;
};

/**
 * イベントデータ本体。運営が随時追加・更新する。
 * 期限切れになったら手動 or スクリプトで削除する想定。
 *
 * **書き方**: 編集部が一次確認したイベントのみ。情報源（公式サイト）を
 * 必ず officialUrl に入れること。
 */
/**
 * 実イベント（編集部キュレーション）。
 * 各イベントの基本情報（タイトル・日付・会場）は公式発表ベース。
 * 説明文（lede / note）は編集部オリジナル。情報源は officialUrl 参照。
 * 期限切れになったら手動で削除する想定。
 */
const BASE_EVENTS: EventEntry[] = [
  // ===== 関東圏の長期開催イベント（子連れOK） =====
  // ===== 神奈川・横浜 =====
  // ===== 埼玉 =====

  // ===== 東京 23区 — 大型施設 =====
  {
    slug: 'sunshine-aquarium-summer-night',
    title: 'サンシャイン水族館 夜の水族館 2026',
    lede: '日没後の特別演出で、昼とは全く違う幻想的な水中世界が楽しめる夏の恒例イベント。',
    category: 'show',
    startDate: '2026-07-12', endDate: '2026-09-23',
    venue: 'サンシャイン水族館', area: 'tokyo', city: '豊島区',
    ageLabel: '0〜小学生', price: '大人 2,800円・小学生 1,400円・幼児 800円',
    officialUrl: 'https://sunshinecity.jp/aquarium/',
    hero: '/hero-ai/tokyo-toshima-ikebukuro-rain.webp',
    tags: ['水族館', '夜', '室内'],
    note: '池袋駅から徒歩8分。ベビーカー入場可、屋上エリアは雨具推奨。',
  },
  {
    slug: 'ueno-zoo-summer-camp',
    title: '上野動物園 サマースクール',
    lede: '飼育員さんから動物の暮らしを直接学べる夏休み特別プログラム。観察ノートをもらって園内を回ります。',
    category: 'workshop',
    startDate: '2026-07-20', endDate: '2026-08-31',
    venue: '恩賜上野動物園', area: 'tokyo', city: '台東区',
    ageLabel: '4歳〜小学生', price: '大人 600円・中学生 200円・小学生以下 無料',
    officialUrl: 'https://www.tokyo-zoo.net/zoo/ueno/',
    hero: '/hero-ai/cat-nature-02.webp',
    tags: ['動物園', '体験型', '屋外'],
    note: 'JR上野駅徒歩5分。夏は混雑するので朝イチ来園推奨。',
  },
  {
    slug: 'sumida-aquarium-jellyfish',
    title: 'すみだ水族館 クラゲの新展示',
    lede: 'スカイツリータウン内の水族館で、新設された巨大クラゲ水槽がオープン。幻想的な癒しの空間です。',
    category: 'show',
    startDate: '2026-06-01', endDate: '2026-12-31',
    venue: 'すみだ水族館', area: 'tokyo', city: '墨田区',
    ageLabel: '0〜小学生', price: '大人 2,500円・高校生 1,800円・小中学生 1,200円・幼児 800円',
    officialUrl: 'https://www.sumida-aquarium.com/',
    hero: '/hero-ai/cat-family-01.webp',
    tags: ['水族館', '室内', '雨の日OK'],
    note: '押上駅・スカイツリー前駅直結。授乳室・おむつ替え完備。',
  },

  // ===== 東京 — 公園・自然 =====
  {
    slug: 'showa-kinen-park-summer-water',
    title: '昭和記念公園 レインボープール',
    lede: '【営業終了】国営昭和記念公園の公式サイトで、レインボープールと水あそび広場は施設の老朽化や再整備のため営業を終了したと案内されています（2026-09-26確認）。2026年夏に営業したかは公式で確認できませんでした。掲載の期間・料金は過去の営業時の目安で、現在は利用できません。',
    category: 'seasonal',
    startDate: '2026-07-12', endDate: '2026-09-07',
    venue: '国営昭和記念公園', area: 'tokyo', city: '立川市',
    ageLabel: '0〜小学生', price: '大人 2,500円・小中学生 1,400円・幼児 500円',
    officialUrl: 'https://www.showakinen-koen.jp/',
    hero: '/hero-ai/cat-summer-01.webp',
    tags: ['プール', '夏', '屋外'],
    note: '立川駅徒歩10分。幼児用プールは水深30cm、浮き輪持参可。【2026-09-26 公式で確認】公式の施設ページ（https://www.showakinen-koen.jp/facility/facility-615/）は「レインボープール（営業終了）」となっており、「水あそび広場」および「レインボープール」は施設の老朽化や昭島口周辺エリアの再整備などのため営業を終了したと掲載されています。今後は再整備で通年の「親水空間」にする予定と案内されています。',
    // recurring: 'annual' は外した（2026-09-26: 公式でレインボープールは営業終了。翌年への繰り上げを止める）
    closed: true,
  },
  {
    slug: 'mizumoto-park-aji-festival',
    title: '水元公園 あじさい祭り',
    lede: '都内最大の水郷公園で14,000株のあじさいが見頃。広大な芝生でピクニックもできます。',
    category: 'seasonal',
    startDate: '2026-06-06', endDate: '2026-06-21',
    venue: '都立水元公園', area: 'tokyo', city: '葛飾区',
    ageLabel: '0〜小学生', price: '入園無料',
    officialUrl: 'https://www.tokyo-park.or.jp/park/format/index014.html',
    hero: '/hero-ai/cat-nature-01.webp',
    tags: ['あじさい', '公園', '無料', '屋外'],
    note: '金町駅からバス15分。広い園内なのでベビーカー＋飲み物推奨。【2027年の開催日程は公式未発表。発表され次第、翌年日付へ繰り上げ予定】',
  },
  {
    slug: 'minami-ikebukuro-summer-marche',
    title: '南池袋公園 サマーマルシェ',
    lede: '池袋駅徒歩5分、芝生が気持ちいい公園で開かれる週末マルシェ。キッチンカーやワークショップが並びます。',
    category: 'market',
    startDate: '2026-07-04', endDate: '2026-08-30',
    venue: '南池袋公園', area: 'tokyo', city: '豊島区',
    ageLabel: '全年齢', price: '入場無料',
    officialUrl: 'https://minamiikebukuropark.jp/',
    hero: '/hero-ai/tokyo-toshima-ikebukuro-rain.webp',
    tags: ['マルシェ', '無料', '屋外'],
    note: '毎週末開催。芝生でレジャーシート歓迎、ベビーカーOK。',
  },

  // ===== 東京 — 室内遊び場・商業施設 =====
  {
    slug: 'roppongi-hills-art-night',
    title: '六本木ヒルズ こどもアートナイト',
    lede: '夜の屋上で星空とアート作品を楽しむ親子イベント。展望台のフロアも特別開放。',
    category: 'show',
    startDate: '2026-08-08', endDate: '2026-08-15',
    venue: '六本木ヒルズ 屋上スカイデッキ', area: 'tokyo', city: '港区',
    ageLabel: '4歳〜小学生', price: '大人 2,000円・小学生 500円',
    officialUrl: 'https://www.roppongihills.com/',
    hero: '/hero-ai/cat-summer-02.webp',
    tags: ['アート', '夜', '室内'],
    note: '六本木駅徒歩3分。雨天時は屋内展示のみ。',
  },

  // ===== 東京 — 図書館・地域施設 =====
  {
    slug: 'setagaya-himawari-festival',
    title: '世田谷区 ひまわり祭り',
    lede: '区内で育てた1万本のひまわりを背景に、子ども向けスタンプラリーや屋台が並びます。',
    category: 'seasonal',
    startDate: '2026-07-25', endDate: '2026-07-26',
    venue: '世田谷公園', area: 'tokyo', city: '世田谷区',
    ageLabel: '全年齢', price: '入場無料',
    officialUrl: 'https://www.city.setagaya.lg.jp/',
    hero: '/hero-ai/cat-nature-03.webp',
    tags: ['ひまわり', '無料', '屋外'],
    note: '三軒茶屋駅徒歩15分。日陰少ないので帽子必須。',
  },

  // ===== 東京 — 季節・祭り =====
  {
    slug: 'sumida-river-fireworks-2026',
    title: '隅田川花火大会 2026',
    lede: '東京の夏の風物詩。約2万発の打ち上げ花火を親子で楽しめます。事前にトイレ場所のチェックを。',
    category: 'seasonal',
    startDate: '2026-07-25', endDate: '2026-07-25',
    venue: '隅田川沿い 第一・第二会場', area: 'tokyo', city: '台東区',
    ageLabel: '3歳〜小学生', price: '観覧無料',
    officialUrl: 'https://www.sumidagawa-hanabi.com/',
    hero: '/hero-ai/cat-summer-02.webp',
    tags: ['花火', '夏', '屋外', '無料'],
    note: '浅草駅周辺は大混雑。スカイツリー側の方が比較的見やすい。',
  },
  {
    slug: 'edogawa-fireworks-2026',
    title: '江戸川区花火大会',
    lede: '区民先着順で河川敷の有料席あり。家族でゆったり座って花火を楽しめます。',
    category: 'seasonal',
    startDate: '2026-08-01', endDate: '2026-08-01',
    venue: '江戸川河川敷', area: 'tokyo', city: '江戸川区',
    ageLabel: '3歳〜小学生', price: '無料（有料席別途）',
    officialUrl: 'https://edogawa-hanabi.jp/',
    hero: '/hero-ai/cat-summer-01.webp',
    tags: ['花火', '夏', '屋外', '無料'],
    note: '篠崎駅・小岩駅から徒歩。早めの場所取り推奨。',
  },
  {
    slug: 'jingu-gaien-fireworks-2026',
    title: '神宮外苑花火大会',
    lede: '都心で楽しめる花火大会。神宮球場・秩父宮ラグビー場の有料席は子連れにも安全。',
    category: 'seasonal',
    startDate: '2026-08-22', endDate: '2026-08-22',
    venue: '明治神宮外苑', area: 'tokyo', city: '新宿区',
    ageLabel: '3歳〜小学生', price: '有料席のみ（3,000円〜）',
    officialUrl: 'https://www.jinguhanabi.com/',
    hero: '/hero-ai/cat-summer-02.webp',
    tags: ['花火', '夏', '屋外'],
    note: '信濃町駅徒歩5分。座席指定なのでベビーカー利用しやすい。',
  },
  {
    slug: 'mitama-matsuri-yasukuni',
    title: 'みたままつり（靖国神社）',
    lede: '3万を超える提灯が境内を彩る幻想的な夏祭り。屋台もあり親子で楽しめます。',
    category: 'matsuri',
    startDate: '2026-07-13', endDate: '2026-07-16',
    venue: '靖国神社', area: 'tokyo', city: '千代田区',
    ageLabel: '0〜小学生', price: '入場無料',
    officialUrl: 'https://www.yasukuni.or.jp/',
    hero: '/hero-ai/cat-summer-02.webp',
    tags: ['祭り', '夜', '無料'],
    note: '九段下駅徒歩5分。混雑時はベビーカーより抱っこ紐推奨。',
  },
  {
    slug: 'kichijoji-summer-festival',
    title: '吉祥寺秋まつり',
    lede: '吉祥寺の街全体で開催される祭り。子ども神輿・盆踊り・屋台が並びます。',
    category: 'matsuri',
    startDate: '2026-09-12', endDate: '2026-09-13',
    venue: '吉祥寺商店街一帯', area: 'tokyo', city: '武蔵野市',
    ageLabel: '全年齢', price: '入場無料',
    officialUrl: 'https://www.kichijoji.jp/',
    hero: '/hero-ai/cat-summer-01.webp',
    tags: ['祭り', '無料', '屋外'],
    note: '吉祥寺駅徒歩すぐ。日中の子ども神輿は3-6歳が主役。',
  },

  // ===== 神奈川 =====
  {
    slug: 'hakone-glass-no-mori-summer',
    title: '箱根ガラスの森美術館 夏のサマーガーデン',
    lede: '庭園に展示されたガラスのオブジェがキラキラ輝く夏限定演出。涼しい高原での1日。',
    category: 'show',
    startDate: '2026-07-19', endDate: '2026-08-31',
    venue: '箱根ガラスの森美術館', area: 'kanagawa', city: '足柄下郡',
    ageLabel: '0〜小学生', price: '大人 1,800円・大高生 1,300円・小中学生 600円',
    officialUrl: 'https://www.ciao3.com/',
    hero: '/hero-ai/cat-nature-02.webp',
    tags: ['美術館', '高原', '屋外'],
    note: '箱根湯本駅からバス。標高が高く涼しい、夏の避暑におすすめ。',
  },
  {
    slug: 'sagamihara-aji-festival',
    title: '相模原市 あじさいの里 開花祭',
    lede: '相模原の山あいで30種類15,000株のあじさいを楽しめる季節限定イベント。',
    category: 'seasonal',
    startDate: '2026-06-13', endDate: '2026-06-28',
    venue: '相模原北公園', area: 'kanagawa', city: '相模原市',
    ageLabel: '0〜小学生', price: '入園無料',
    officialUrl: 'https://www.city.sagamihara.kanagawa.jp/',
    hero: '/hero-ai/cat-nature-03.webp',
    tags: ['あじさい', '無料', '屋外'],
    note: '橋本駅からバス20分。坂道多いので抱っこ紐推奨。【2027年の開催日程は公式未発表。発表され次第、翌年日付へ繰り上げ予定】',
  },
  {
    slug: 'yokohama-redbrick-summer',
    title: '横浜赤レンガ倉庫 サマーフェスタ',
    lede: 'レンガ倉庫前広場でキッチンカー・ライブ・キッズワークショップが集合する週末イベント。',
    category: 'market',
    startDate: '2026-07-19', endDate: '2026-08-25',
    venue: '横浜赤レンガ倉庫', area: 'kanagawa', city: '横浜市',
    ageLabel: '全年齢', price: '入場無料',
    officialUrl: 'https://www.yokohama-akarenga.jp/',
    hero: '/hero-ai/cat-commerce-02.webp',
    tags: ['マルシェ', '無料', '屋外'],
    note: '馬車道駅徒歩6分。日中は日陰少ない、帽子・水分必須。',
  },

  // ===== 千葉 =====
  {
    slug: 'kasai-funabashi-andersen-summer',
    title: 'ふなばしアンデルセン公園 サマーフェスタ',
    lede: 'トリップアドバイザー国内ランキング上位の常連、子どもの遊び場が広大なテーマパーク。',
    category: 'seasonal',
    startDate: '2026-07-12', endDate: '2026-08-31',
    venue: 'ふなばしアンデルセン公園', area: 'chiba', city: '船橋市',
    ageLabel: '0〜小学生', price: '大人 900円・高校生 600円・小中学生 200円・幼児 100円',
    officialUrl: 'https://www.park-funabashi.or.jp/and/',
    hero: '/hero-ai/cat-nature-01.webp',
    tags: ['公園', 'アスレチック', '屋外'],
    note: '新京成三咲駅からバス15分。1日では遊びきれない広さ、お弁当持参可。',
  },
  {
    slug: 'mother-bokujo-summer',
    title: 'マザー牧場 サマーフェスタ',
    lede: '広大な牧場で羊の毛刈り・牛の乳搾り・うさぎ抱っこなど、夏休みの動物体験が大充実。',
    category: 'workshop',
    startDate: '2026-07-19', endDate: '2026-08-31',
    venue: 'マザー牧場', area: 'chiba', city: '富津市',
    ageLabel: '0〜小学生', price: '大人 1,800円・小学生 1,000円・幼児 無料',
    officialUrl: 'https://www.motherfarm.co.jp/',
    hero: '/hero-ai/cat-nature-02.webp',
    tags: ['牧場', '動物', '屋外'],
    note: '君津駅からバス35分。広大なので園内バス活用推奨。',
  },
  {
    slug: 'chiba-zoo-night',
    title: '千葉市動物公園 ナイトズー',
    lede: '夜行性動物の活発な姿を観察できる夏限定夜間開園。涼しくて家族連れに人気。',
    category: 'seasonal',
    startDate: '2026-08-08', endDate: '2026-08-16',
    venue: '千葉市動物公園', area: 'chiba', city: '千葉市',
    ageLabel: '3歳〜小学生', price: '大人 700円・中学生以下 無料',
    officialUrl: 'https://www.city.chiba.jp/zoo/',
    hero: '/hero-ai/cat-nature-03.webp',
    tags: ['動物園', '夜', '夏'],
    note: '動物公園駅徒歩1分。20時閉園、虫除けスプレー持参。',
  },

  // ===== 埼玉 =====
  {
    slug: 'tobu-zoo-summer-pool',
    title: '東武動物公園 プールサマーオープン',
    lede: '動物園＋遊園地＋プールの3in1施設。夏限定で大型プールがオープン、1日では遊びきれません。',
    category: 'seasonal',
    startDate: '2026-07-12', endDate: '2026-09-07',
    venue: '東武動物公園', area: 'saitama', city: '南埼玉郡',
    ageLabel: '0〜小学生', price: '大人 2,400円・小学生 1,200円・幼児 800円',
    officialUrl: 'https://www.tobuzoo.com/',
    hero: '/hero-ai/cat-summer-01.webp',
    tags: ['プール', '動物園', '屋外'],
    note: '東武動物公園駅徒歩10分。動物園とプール両方なら朝イチ来園推奨。',
  },
  {
    slug: 'kawagoe-summer-festa',
    title: '小江戸川越 夏祭り',
    lede: '蔵造りの街並みで開かれる夏祭り。山車巡行・盆踊り・縁日が並び、浴衣で散策にぴったり。',
    category: 'matsuri',
    startDate: '2026-07-19', endDate: '2026-07-20',
    venue: '川越市街地', area: 'saitama', city: '川越市',
    ageLabel: '0〜小学生', price: '入場無料',
    officialUrl: 'https://www.koedo.or.jp/',
    hero: '/hero-ai/cat-summer-02.webp',
    tags: ['祭り', '夏', '屋外', '無料'],
    note: '川越駅徒歩15分。混雑時はベビーカーより抱っこ紐推奨。',
  },
  {
    slug: 'chichibu-sakura-cherry',
    title: '秩父羊山公園 芝桜まつり',
    lede: '40万株の芝桜が斜面一面に咲き誇る春の絶景。広場で親子撮影スポット多数。',
    category: 'seasonal',
    startDate: '2026-04-12', endDate: '2026-05-06',
    venue: '羊山公園', area: 'saitama', city: '秩父市',
    ageLabel: '0〜小学生', price: '高校生以上 300円・中学生以下 無料',
    officialUrl: 'https://www.city.chichibu.lg.jp/',
    hero: '/hero-ai/cat-nature-03.webp',
    tags: ['花', '春', '屋外'],
    note: '西武秩父駅から徒歩20分。坂道なのでベビーカーは要注意。【2027年の開催日程は公式未発表。発表され次第、翌年日付へ繰り上げ予定】',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '会期', text: '2026年は4月3日（金）〜5月6日（水）の8時〜17時に開かれました。', sourceUrl: 'https://www.chichibuji.gr.jp/shiba2026/', sourceLabel: '秩父観光協会', checkedAt: '2026-12-13' },
          { label: '入園料', text: '開花の状況を踏まえ、5月1日（金）から芝桜の丘の入園料が無料になりました。', sourceUrl: 'https://www.chichibuji.gr.jp/shiba2026/', sourceLabel: '秩父観光協会', checkedAt: '2026-12-13' },
          { label: '混雑', text: '芝桜の対策期間中は園内と周辺道路が大変混雑するとして、公共交通機関での来場が案内されていました。', sourceUrl: 'https://www.chichibuji.gr.jp/shiba2026/', sourceLabel: '秩父観光協会', checkedAt: '2026-12-13' },
          { label: '駐車場・交通規制', text: '羊山公園の駐車場は約300台分で、4月3日〜5月7日は公園内で交通規制などの対策が行われました。', sourceUrl: 'https://www.chichibuji.gr.jp/shiba2026/', sourceLabel: '秩父観光協会', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'saitama-aqua-paradise',
    title: 'しらこばと水上公園 サマープール',
    lede: '埼玉県営の屋外プール。流れるプール・スライダー・幼児プールが揃い、家族連れに最適。',
    category: 'seasonal',
    startDate: '2026-07-12', endDate: '2026-09-07',
    venue: 'しらこばと水上公園', area: 'saitama', city: '越谷市',
    ageLabel: '0〜小学生', price: '大人 740円・小中学生 210円・幼児 無料',
    officialUrl: 'https://www.parks.or.jp/shirakobato/',
    hero: '/hero-ai/cat-summer-01.webp',
    tags: ['プール', '夏', '屋外'],
    note: 'せんげん台駅からバス15分。幼児プール水深30cm、浮輪持参可。',
  },

  // ===== 茨城・栃木・群馬 =====
  {
    slug: 'nasu-safari-night',
    title: '那須サファリパーク ナイトサファリ',
    lede: 'ライオン・トラの夜の活発な姿を専用バスで観察できる夏の人気イベント。',
    category: 'show',
    startDate: '2026-07-12', endDate: '2026-09-30',
    venue: '那須サファリパーク', area: 'tochigi', city: '那須郡',
    ageLabel: '3歳〜小学生', price: '大人 4,500円・小学生 3,000円',
    officialUrl: 'https://www.nasusafari.com/',
    hero: '/hero-ai/fuji-safari-park-kosodate.webp',
    tags: ['動物', '夜', '屋外'],
    note: '那須塩原駅からバス。完全予約制、ベビーカーは車外不可。',
  },
  {
    slug: 'gunma-flower-park-rose',
    title: 'ぐんまフラワーパーク バラまつり',
    lede: '460種類7,000株のバラが咲き誇る春のフェスティバル。広い園内でピクニックも可。',
    category: 'seasonal',
    startDate: '2026-05-10', endDate: '2026-06-15',
    venue: 'ぐんまフラワーパーク', area: 'gunma', city: '前橋市',
    ageLabel: '0〜小学生', price: '大人 700円・中学生以下 無料',
    officialUrl: 'https://www.flower-park.jp/',
    hero: '/hero-ai/cat-nature-02.webp',
    tags: ['花', '春', '屋外'],
    note: '前橋駅からバス40分。広いのでベビーカー貸出を活用。【2027年の開催日程は公式未発表（施設はGunma Flower Park+へリニューアル済のため名称・内容の継続も要確認）】',
  },
  {
    slug: 'ibaraki-kasumi-aji-festival',
    title: 'かすみがうら市 あじさい祭り',
    lede: '霞ヶ浦のほとり、5,000株のあじさいを楽しめる初夏のイベント。湖畔のピクニックもおすすめ。',
    category: 'seasonal',
    startDate: '2026-06-13', endDate: '2026-06-28',
    venue: 'かすみがうら市あじさい園', area: 'ibaraki', city: 'かすみがうら市',
    ageLabel: '全年齢', price: '入園無料',
    officialUrl: 'https://www.city.kasumigaura.lg.jp/',
    hero: '/hero-ai/cat-nature-03.webp',
    tags: ['あじさい', '無料', '屋外'],
    note: '土浦駅からバス40分。広く歩くため動きやすい服装で。【2027年の開催日程は公式未発表。発表され次第、翌年日付へ繰り上げ予定】',
  },

  // ===== 夏休み定番（広域） =====
  {
    slug: 'tokyo-bay-firework-cruise',
    title: '東京湾 親子クルーズで花火観覧',
    lede: '船上から東京湾の夏祭りや花火を観賞できる親子向けクルーズ。揺れも少なく0歳もOK。',
    category: 'seasonal',
    startDate: '2026-07-26', endDate: '2026-08-08',
    venue: '日の出桟橋発', area: 'tokyo', city: '港区',
    ageLabel: '0〜小学生', price: '大人 4,500円・小学生 2,500円・幼児 無料',
    officialUrl: 'https://www.symphony-cruise.co.jp/',
    hero: '/hero-ai/cat-summer-02.webp',
    tags: ['船', '花火', '夏'],
    note: '日の出駅徒歩1分。トイレ・授乳スペースは船内利用可。',
  },

  // ===== 9月以降の秋イベント =====

  // ===== 各種ワークショップ =====

  // ===== 商業施設 =====

  // ===== 関東広域季節物 =====

  // ===== 追加分 =====
  {
    slug: 'tokyo-tsukishima-fireworks',
    title: '月島花火 親子鑑賞ナイト',
    lede: '月島の波止場から東京湾の花火を間近で観賞。小規模だが家族にちょうど良い距離感。',
    category: 'seasonal',
    startDate: '2026-08-01', endDate: '2026-08-15',
    venue: '月島第二児童公園', area: 'tokyo', city: '中央区',
    ageLabel: '3歳〜小学生', price: '無料',
    officialUrl: 'https://www.city.chuo.lg.jp/',
    hero: '/hero-ai/cat-summer-02.webp',
    tags: ['花火', '夜', '無料'],
    note: '月島駅徒歩5分。レジャーシート持参でゆっくり鑑賞可。',
  },
  {
    slug: 'tokyo-shinagawa-aquarium-jellyfish',
    title: 'マクセル アクアパーク品川 クラゲ特別水槽',
    lede: '駅近の都市型水族館で、新設の大型クラゲ水槽がオープン。光と音の演出が幻想的。',
    category: 'show',
    startDate: '2026-06-15', endDate: '2026-12-31',
    venue: 'マクセル アクアパーク品川', area: 'tokyo', city: '港区',
    ageLabel: '0〜小学生', price: '大人 2,500円・小中学生 1,300円・幼児 800円',
    officialUrl: 'https://www.aqua-park.jp/',
    hero: '/hero-ai/cat-family-01.webp',
    tags: ['水族館', '室内', '雨の日OK'],
    note: '品川駅徒歩2分。授乳室・おむつ替え完備、夜のショーも人気。',
  },
  {
    slug: 'tokyo-ariake-sky-circus',
    title: '東京スカイサーカス サンシャイン60展望台',
    lede: '空を歩く感覚を体験できる体感型展望台。VR体験や巨大トランポリンが新登場。',
    category: 'show',
    startDate: '2026-06-01', endDate: '2026-12-31',
    venue: 'サンシャイン60展望台', area: 'tokyo', city: '豊島区',
    ageLabel: '3歳〜小学生', price: '大人 1,200円・高校生 900円・小中学生 600円・幼児 300円',
    officialUrl: 'https://sunshinecity.jp/observatory/',
    hero: '/hero-ai/tokyo-toshima-ikebukuro-rain.webp',
    tags: ['展望台', '体験', '室内'],
    note: '池袋駅徒歩8分。雨の日や暑い日も室内で快適。',
  },

  // ===== 全国展開バッチ（2026年6〜7月・編集部Web確認） =====
  // 東北
  {
    slug: 'sagae-sakuranbo-festival-2026',
    title: 'さがえさくらんぼFestival',
    lede: 'さくらんぼ日本一のまち寒河江で開かれる初夏の収穫祭。旬を迎えたさくらんぼの直売や食べ比べ、ステージイベントでにぎわいます。家族で「赤い宝石」を味わえる6月ならではのお出かけスポットです。',
    category: 'market',
    startDate: '2026-06-14', endDate: '2026-06-14',
    venue: '最上川ふるさと総合公園', area: 'yamagata', city: '寒河江市',
    ageLabel: '全年齢', price: '入場無料（一部有料）',
    officialUrl: 'https://www.city.sagae.yamagata.jp/kanko/event/sakuranbosaiten.html',
    tags: ['味覚狩り', 'グルメ', '屋外'],
    note: '【2027年の開催日程は公式未発表。開催日は年ごとに変動するため、発表され次第、翌年日付へ繰り上げ予定】',
  },
  {
    slug: 'tsuchizaki-minato-hikiyama-matsuri-2026',
    title: '土崎港曳山まつり',
    lede: 'ユネスコ無形文化遺産にも登録された秋田を代表する夏祭り。武者人形や見返しで飾られた20数台の曳山が、勇壮なお囃子とともに町を練り歩きます。間近で迫力ある山車を見られ、夏の到来を体感できます。',
    category: 'matsuri',
    startDate: '2026-07-20', endDate: '2026-07-21',
    venue: '土崎地区一帯', area: 'akita', city: '秋田市',
    ageLabel: '全年齢', price: '観覧無料',
    officialUrl: 'https://hikiyama.akitalink.com/',
    tags: ['祭り', '山車', '屋外'],
  },
  {
    slug: 'hachinohe-sansha-taisai-2026',
    title: '八戸三社大祭',
    lede: '約300年の歴史を誇る日本屈指の山車祭り。高さ10mにもなる豪華絢爛な大型山車27台が、おはやしとともに八戸の街を巡行します。動く芸術ともいえる山車の迫力に子どもも大人も圧倒されます。',
    category: 'matsuri',
    startDate: '2026-07-31', endDate: '2026-08-04',
    venue: '八戸市中心街', area: 'aomori', city: '八戸市',
    ageLabel: '全年齢', price: '観覧無料（有料席あり）',
    officialUrl: 'https://visithachinohe.com/stories/sannshataisai_schedule/',
    tags: ['祭り', '山車', '屋外'],
  },

  // 中部
  {
    slug: 'namerikawa-nebuta-nagashi-2026',
    title: '滑川のネブタ流し',
    lede: '国指定重要無形民俗文化財。和田の浜海岸で大たいまつ「ネブタ」に火を灯し、一斉に海へ流して無病息災を願う夏の伝統行事。炎が夜の海面を照らす光景は圧巻です。',
    category: 'matsuri',
    startDate: '2026-07-31', endDate: '2026-07-31',
    venue: '和田の浜海岸', area: 'toyama', city: '滑川市',
    ageLabel: '全年齢', price: '観覧無料',
    officialUrl: 'https://www.city.namerikawa.toyama.jp/soshiki/22/2/594.html',
    tags: ['祭り', '夜', '屋外'],
  },
  {
    slug: 'notojima-night-aquarium-2026',
    title: 'のとじま水族館「夜の水族館」',
    lede: '夏から秋にかけて夜間開館を実施してきたイベント（公式ページの日程は2023年分まで。2026年の開催日は公式で未確認）。夜のイルカショーやトンネル水槽のライトアップなど、昼とは違う幻想的な雰囲気の中で生き物たちを観察できる特別なイベントです。開催日は公式サイトでご確認ください。',
    category: 'show',
    startDate: '2026-07-01', endDate: '2026-09-30',
    venue: 'のとじま水族館', area: 'ishikawa', city: '七尾市',
    ageLabel: '全年齢', price: '別途入館料',
    officialUrl: 'https://www.notoaqua.jp/night/',
    tags: ['水族館', '夜', '室内'],
    note: '2026-09-26 に公式ページを確認したところ、掲載されている開催日は令和5年（2023年）の7〜9月の計8日間のみで、2026年の開催日は公式に記載を確認できませんでした。この期間は例年の開催時期の目安です。行く前に必ず公式サイトで最新の開催状況を確認してください。',
    recurring: 'annual',
    datesUnverified: true,
  },
  {
    slug: 'angelland-tanabata-2026',
    title: 'エンゼルランドふくい ひらめき星の七夕まつり',
    lede: '児童科学館エンゼルランドふくいの七夕イベント。願いごとを飾る七夕飾りや、七夕と夏の星座をテーマにしたプラネタリウム番組など、星空に親しめる催しが揃います。',
    category: 'seasonal',
    startDate: '2026-06-20', endDate: '2026-07-07',
    venue: '福井県児童科学館 エンゼルランドふくい', area: 'fukui', city: '坂井市',
    ageLabel: '幼児〜', price: '入館料',
    officialUrl: 'https://angelland.or.jp/',
    tags: ['七夕', '科学館', '雨の日OK'],
  },
  {
    slug: 'mtfuji-yoshida-opening-2026',
    title: '富士山 吉田ルート開山（夏山シーズン）',
    lede: '山梨県側・吉田ルートが7月1日に山開き。富士スバルライン五合目は夏山シーズンを迎え、雄大な富士の自然を間近に感じられます。五合目散策なら小さな子連れでも楽しめます。',
    category: 'seasonal',
    startDate: '2026-07-01', endDate: '2026-09-10',
    venue: '富士スバルライン五合目・吉田ルート', area: 'yamanashi', city: '富士吉田市',
    ageLabel: '全年齢（登山は別）', price: '五合目散策無料',
    officialUrl: 'https://www.fujisan-climb.jp/',
    tags: ['自然', '絶景', '屋外'],
  },
  {
    slug: 'suwako-summer-night-hanabi-2026',
    title: '諏訪湖サマーナイト花火',
    lede: '7月下旬から8月にかけて、諏訪湖で毎晩約10分間の花火が打ち上がる夏の風物詩。湖畔の芝生からゆったり鑑賞でき、毎日少しずつ夏祭り気分を味わえます。',
    category: 'seasonal',
    startDate: '2026-07-24', endDate: '2026-08-23',
    venue: '諏訪湖畔', area: 'nagano', city: '諏訪市',
    ageLabel: '全年齢', price: '観覧無料',
    officialUrl: 'https://www.suwakanko.jp/story/hanabi-suwako/',
    tags: ['花火', '夜', '屋外'],
  },
  {
    slug: 'gujo-odori-2026',
    title: '郡上おどり',
    lede: '日本三大盆踊りのひとつ。7月のおどり発祥祭から9月まで30夜にわたり繰り広げられ、町の夜に下駄の音が響きます。誰でも輪に入って踊れるので家族で参加できます。',
    category: 'matsuri',
    startDate: '2026-07-11', endDate: '2026-09-05',
    venue: '郡上八幡市街地（各会場）', area: 'gifu', city: '郡上市',
    ageLabel: '全年齢', price: '観覧・参加無料',
    officialUrl: 'https://www.gujohachiman.com/kanko/odori_schedule.html',
    tags: ['祭り', '盆踊り', '屋外'],
  },

  // 関西
  {
    slug: 'toba-minato-matsuri-2026',
    title: '第71回 鳥羽みなとまつり',
    lede: '鳥羽湾の空と海を花火が彩る夏の風物詩。20時から打ち上がる海上花火が水面に映り込み、遊覧船の光と相まって幻想的。屋台もならび、潮風を感じながら家族で夕涼みできる無料イベントです。',
    category: 'matsuri',
    startDate: '2026-07-24', endDate: '2026-07-24',
    venue: '鳥羽マリンターミナル周辺', area: 'mie', city: '鳥羽市',
    ageLabel: '全年齢', price: '無料（有料席あり）',
    officialUrl: 'https://www.kankomie.or.jp/event/41325',
    tags: ['花火', '祭り', '屋外'],
  },
  {
    slug: 'shigaraki-himatsuri-2026',
    title: 'しがらき火まつり',
    lede: '焼き物の里・信楽で「火」への感謝を込めて行う勇壮な祭り。松明の火を陶器神社へ奉納し、終盤には約700発の花火が夜空を染めます。陶芸クラフト体験もあり、小さな子から大人まで楽しめます。',
    category: 'matsuri',
    startDate: '2026-07-18', endDate: '2026-07-18',
    venue: '信楽地域市民センター周辺', area: 'shiga', city: '甲賀市',
    ageLabel: '全年齢', price: '無料',
    officialUrl: 'https://www.e-shigaraki.org/himatsuri.html',
    tags: ['祭り', '花火', '屋外'],
  },
  {
    slug: 'gion-matsuri-2026',
    title: '祇園祭（前祭・後祭）',
    lede: '千年以上続く八坂神社の祭礼で日本三大祭のひとつ。7月14〜16日の宵山では駒形提灯が灯り祇園囃子が響きます。17日の前祭・24日の後祭の山鉾巡行は圧巻で、街全体がお祭り一色に染まります。',
    category: 'matsuri',
    startDate: '2026-07-01', endDate: '2026-07-31',
    venue: '八坂神社・四条烏丸周辺一帯', area: 'kyoto', city: '京都市',
    ageLabel: '全年齢', price: '無料（観覧席は有料）',
    officialUrl: 'https://kyoto-design.jp/special/gionmatsuri',
    tags: ['祭り', '伝統', '屋外'],
  },
  {
    slug: 'aizen-matsuri-2027',
    title: '愛染まつり',
    lede: '大阪三大夏祭りの先陣を切る、勝鬘院・愛染堂のお祭り（2027年の開催日は公式で未確認。例年6月30日〜7月2日）。色とりどりの浴衣をまとった愛染娘を乗せた宝恵駕籠パレードが街を練り歩き、夏の到来を告げます。露店もにぎわい家族で初夏の風情を楽しめます。',
    category: 'matsuri',
    startDate: '2027-06-30', endDate: '2027-07-02',
    venue: '勝鬘院 愛染堂', area: 'osaka', city: '大阪市天王寺区',
    ageLabel: '全年齢', price: '無料',
    officialUrl: 'https://www.aizendo.com/festival.htm',
    tags: ['祭り', '屋台', '屋外'],
    recurring: 'annual',
    note: '毎年6/30〜7/2の固定日開催（大阪三大夏祭りの先陣）。2026-09-26 に公式 festival.htm を確認したところ、掲載は2026年開催分（愛染娘2026・6月30日〜7月2日）までで、2027年の開催日は公式に記載を確認できませんでした。この日付は例年の開催日の目安です。開催が近づいたら公式 festival.htm で最終確認。',
    datesUnverified: true,
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '日程', text: '2026年の愛染まつりは、6月30日(火)、7月1日(水)、7月2日(木)の3日間と案内されました。', sourceUrl: 'https://www.aizendo.com/festival.htm', sourceLabel: '勝鬘院 愛染堂', checkedAt: '2026-12-13' },
          { label: '宝恵かごパレード', text: '2026年の宝恵かごパレードは、初日の6月30日の正午から行う予定と案内されました。', sourceUrl: 'https://www.aizendo.com/festival.htm', sourceLabel: '勝鬘院 愛染堂', checkedAt: '2026-12-13' },
          { label: 'ご開帳', text: '2026年は、愛染明王の特別御開帳が6月30日から7月2日の3日間と案内されました。', sourceUrl: 'https://www.aizendo.com/festival.htm', sourceLabel: '勝鬘院 愛染堂', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'tenjin-matsuri-2026',
    title: '天神祭',
    lede: '日本三大祭のひとつで大阪天満宮の例大祭。24日の宵宮に続き、25日の本宮では船渡御と約3,000発の奉納花火が大川を彩ります。船と花火が川面に映る光景は圧巻で、夏の大阪を代表する祭典です。',
    category: 'matsuri',
    startDate: '2026-07-24', endDate: '2026-07-25',
    venue: '大阪天満宮・大川一帯', area: 'osaka', city: '大阪市北区',
    ageLabel: '全年齢', price: '無料（有料観覧席あり）',
    officialUrl: 'https://osakatemmangu.or.jp/',
    tags: ['祭り', '花火', '屋外'],
  },
  {
    slug: 'himeji-yukata-matsuri-2026',
    title: '令和8年度 姫路ゆかたまつり',
    lede: '初夏の訪れを告げる姫路の風物詩。長壁神社・城南公園周辺に約200軒の屋台がならび、姫路おでんなどのご当地グルメも充実。灯籠を手にした子どもたちによる「子どもゆかたパレード」も見どころです。',
    category: 'matsuri',
    startDate: '2026-06-20', endDate: '2026-06-21',
    venue: '長壁神社・城南公園周辺', area: 'hyogo', city: '姫路市',
    ageLabel: '全年齢', price: '無料',
    officialUrl: 'https://www.himeji-kanko.jp/event/1926/',
    tags: ['祭り', '屋台', '屋外'],
    note: '【令和9年度（2027年）の日程は公式未発表。発表され次第、日付とタイトルの和暦を繰り上げ予定】',
  },

  // 中国・四国
  {
    slug: 'tottori-uradome-festival-2026',
    title: '第39回 浦富海岸元気フェスティバル',
    lede: '日本有数の美しさを誇る浦富海岸の砂浜から、目の前で打ち上がる花火を満喫できる夏の風物詩。海水浴とあわせて家族で楽しめ、間近で見上げる大輪に子どもも大はしゃぎする岩美町の夏祭りです。',
    category: 'matsuri',
    startDate: '2026-07-26', endDate: '2026-07-26',
    venue: '浦富海水浴場', area: 'tottori', city: '岩美町',
    ageLabel: '全年齢', price: '観覧無料',
    officialUrl: 'https://www.iwami.gr.jp/',
    tags: ['花火', '海', '屋外'],
  },
  {
    slug: 'tottori-hato-fireworks-2026',
    title: '波止のまつり納涼花火大会',
    lede: '琴浦町赤碕の菊港周辺を舞台に、約3000発の花火が夜空を彩る地域密着の夏祭り。海辺に立ち並ぶ屋台のにぎわいの中、家族みんなで間近に打ち上がる花火を楽しめる、夏の思い出づくりにぴったりです。',
    category: 'matsuri',
    startDate: '2026-07-27', endDate: '2026-07-27',
    venue: '赤碕菊港周辺', area: 'tottori', city: '琴浦町',
    ageLabel: '全年齢', price: '観覧無料',
    officialUrl: 'https://www.town.kotoura.tottori.jp/',
    tags: ['花火', '屋台', '屋外'],
  },
  {
    slug: 'shimane-kisuki-summer-2026',
    title: 'きすき夏まつり',
    lede: '雲南市木次町の斐伊川河川敷で開かれる夏まつり。打ち上げ場所からわずか120メートルという至近距離で花火を体感でき、頭上に広がる迫力の光と音に子どもも大人も圧倒される、地元自慢の夜のお祭りです。',
    category: 'matsuri',
    startDate: '2026-07-20', endDate: '2026-07-20',
    venue: '斐伊川河川敷', area: 'shimane', city: '雲南市',
    ageLabel: '全年齢', price: '観覧無料',
    officialUrl: 'https://www.unnan-kankou.jp/',
    tags: ['花火', '祭り', '屋外'],
  },
  {
    slug: 'shimane-matsue-tenjin-2026',
    title: '松江天神さん夏祭り',
    lede: '白潟天満宮で江戸時代から約400年続く伝統の夏祭り。学問の神様をまつる境内に屋台が並び、浴衣姿の親子でにぎわいます。歴史ある城下町・松江の夏の始まりを感じられる二日間です。',
    category: 'matsuri',
    startDate: '2026-07-24', endDate: '2026-07-25',
    venue: '白潟天満宮', area: 'shimane', city: '松江市',
    ageLabel: '全年齢', price: '入場無料',
    officialUrl: 'https://www.kankou-matsue.jp/',
    tags: ['祭り', '屋台', '屋外'],
  },
  {
    slug: 'hiroshima-onomichi-night-stalls-2026',
    title: '尾道本通り商店街 土曜夜店',
    lede: '尾道の古い商店街が毎週土曜の夜だけ縁日に変わる、昭和情緒たっぷりのイベント。射的や金魚すくい、屋台グルメが並び、夕涼みがてら家族でそぞろ歩きを楽しめます。坂の町・尾道らしい夏の夜です。',
    category: 'matsuri',
    startDate: '2026-06-06', endDate: '2026-07-18',
    venue: '尾道本通り商店街', area: 'hiroshima', city: '尾道市',
    ageLabel: '全年齢', price: '入場無料',
    officialUrl: 'https://www.ononavi.jp/',
    tags: ['縁日', '屋台', '屋外'],
  },
  {
    slug: 'hiroshima-fukuyama-night-stalls-2026',
    title: '福山毎土夜店2026',
    lede: '福山駅前商店街一帯が毎週土曜に夜店でにぎわう恒例イベント。たくさんの屋台や縁日遊びが並び、浴衣を着てお出かけする家族連れでいっぱいに。夏の間ずっと楽しめる福山の街なかの風物詩です。',
    category: 'matsuri',
    startDate: '2026-06-06', endDate: '2026-08-29',
    venue: '福山駅前商店街一帯', area: 'hiroshima', city: '福山市',
    ageLabel: '全年齢', price: '入場無料',
    officialUrl: 'https://www.fukuyama-kanko.com/',
    tags: ['縁日', '屋台', '屋外'],
  },
  {
    slug: 'yamaguchi-nagato-fireworks-2026',
    title: 'ながと花火大会',
    lede: '長門市の湊魚市場を会場に、尺玉をはじめとする大輪の花火が日本海の夜空に広がる夏の一大イベント。海辺で潮風を感じながら、頭上いっぱいに開く花火を家族で見上げられる長門の夏を代表する花火大会です。',
    category: 'seasonal',
    startDate: '2026-07-18', endDate: '2026-07-18',
    venue: '湊魚市場', area: 'yamaguchi', city: '長門市',
    ageLabel: '全年齢', price: '観覧無料',
    officialUrl: 'https://nanavi.jp/',
    tags: ['花火', '海', '屋外'],
  },
  {
    slug: 'tokushima-komatsushima-port-2026',
    title: '小松島港まつり納涼花火大会',
    lede: '小松島市の新港地区を舞台に約2500発が打ち上がる人気の花火大会。海辺で潮風を感じながら、空いっぱいに開く花火を家族で楽しめる、小松島の夏を代表するお祭りです。',
    category: 'matsuri',
    startDate: '2026-07-19', endDate: '2026-07-19',
    venue: '小松島町新港地区一帯', area: 'tokushima', city: '小松島市',
    ageLabel: '全年齢', price: '観覧無料（有料席あり）',
    officialUrl: 'https://komatsushima-minatomatsuri.com/',
    tags: ['花火', '祭り', '屋外'],
  },
  {
    slug: 'tokushima-suito-festival-2026',
    title: 'Retra！水都祭2026',
    lede: '徳島市の藍場浜公園で開かれる、水の都・徳島らしい夏祭り。約2000発の花火が新町川の川面を彩り、屋台や催しでにぎわいます。市街地中心で開かれるアクセスのよさも魅力で、家族で気軽に夏の夜を満喫できます。',
    category: 'matsuri',
    startDate: '2026-07-17', endDate: '2026-07-19',
    venue: '藍場浜公園', area: 'tokushima', city: '徳島市',
    ageLabel: '全年齢', price: '観覧無料',
    officialUrl: 'https://www.awanavi.jp/',
    tags: ['花火', '祭り', '屋外'],
  },
  {
    slug: 'kagawa-zenigata-festival-2026',
    title: '第61回 かんおんじ銭形まつり',
    lede: '砂絵「銭形」で知られる観音寺市最大の夏祭り。財田川河口で音楽に合わせた花火が打ち上がり、よさこいや学生音楽祭など多彩な催しが街を盛り上げます。屋台も充実し家族で一日中にぎわいを楽しめます。',
    category: 'matsuri',
    startDate: '2026-07-18', endDate: '2026-07-19',
    venue: '財田川河口', area: 'kagawa', city: '観音寺市',
    ageLabel: '全年齢', price: '観覧無料',
    officialUrl: 'http://www.kan-cci.or.jp/zenigata/index.html',
    tags: ['花火', '祭り', '屋外'],
  },
  {
    slug: 'ehime-uwajima-ushioni-2026',
    title: '和霊大祭・うわじま牛鬼まつり',
    lede: '宇和島の夏を代表する伝統の祭り。初日の海上花火に始まり、巨大な「牛鬼」が練り歩くパレードや踊り大会で街が熱気に包まれます。迫力満点の牛鬼に子どもは驚き、初夏の宇和島ならではの体験ができます。',
    category: 'matsuri',
    startDate: '2026-07-22', endDate: '2026-07-24',
    venue: '宇和島市内一円', area: 'ehime', city: '宇和島市',
    ageLabel: '全年齢', price: '観覧無料',
    officialUrl: 'https://ushioni.gaina.ne.jp/',
    tags: ['祭り', '花火', '屋外'],
  },
  {
    slug: 'kochi-minakoi-port-2026',
    title: '第20回 香南市みなこい港まつり',
    lede: '香南市の吉川漁港を会場に、次々と打ち上がる花火が港の夜を彩る夏祭り。海辺で潮の香りを感じながら、間近に開く花火を家族で見上げられます。屋台のにぎわいもあり地元に親しまれる夏の楽しみです。',
    category: 'matsuri',
    startDate: '2026-07-26', endDate: '2026-07-26',
    venue: '吉川漁港堤防', area: 'kochi', city: '香南市',
    ageLabel: '全年齢', price: '観覧無料',
    officialUrl: 'https://www.city.kochi-konan.lg.jp/',
    tags: ['花火', '海', '屋外'],
  },

  // 九州・沖縄
  {
    slug: 'hakata-gion-yamakasa-2026',
    title: '博多祇園山笠',
    lede: '770年以上続く博多の夏の風物詩。市内各所に華やかな飾り山笠が並び、クライマックスの追い山笠では舁き手たちが山笠を担いで疾走します。ユネスコ無形文化遺産にも登録された迫力の祭りを家族で。',
    category: 'matsuri',
    startDate: '2026-07-01', endDate: '2026-07-15',
    venue: '櫛田神社および福岡市内各所', area: 'fukuoka', city: '福岡市博多区',
    ageLabel: '全年齢', price: '観覧無料',
    officialUrl: 'https://www.hakatayamakasa.com/',
    tags: ['祭り', '伝統', '屋外'],
  },
  {
    slug: 'yoshinogari-natsu-fureai-2026',
    title: '吉野ヶ里町「夏」ふれあい祭り',
    lede: '吉野ヶ里歴史公園を舞台にした夏祭り。体験コーナーやステージイベント、伝統芸能の演奏で盛り上がり、盆踊りのあとには夜空を彩る花火が打ち上がります。歴史公園で過ごす特別な一日を。',
    category: 'matsuri',
    startDate: '2026-07-25', endDate: '2026-07-25',
    venue: '吉野ヶ里歴史公園 北口エリア', area: 'saga', city: '吉野ヶ里町',
    ageLabel: '全年齢', price: '一部有料',
    officialUrl: 'https://www.asobo-saga.jp/',
    tags: ['祭り', '花火', '屋外'],
  },
  {
    slug: 'nagasaki-peron-2026',
    title: '長崎ペーロン選手権大会',
    lede: '長崎港を舞台に繰り広げられる勇壮な手漕ぎ舟レース。太鼓と銅鑼の音に合わせ、色とりどりのペーロン舟が波しぶきを上げて競い合います。お昼休みには体験ペーロンもあり、夏の港町を体感できます。',
    category: 'matsuri',
    startDate: '2026-07-26', endDate: '2026-07-26',
    venue: '長崎港内 松が枝国際観光ふ頭', area: 'nagasaki', city: '長崎市',
    ageLabel: '全年齢', price: '観覧無料（特別観覧席は有料）',
    officialUrl: 'https://www.at-nagasaki.jp/event/51801',
    tags: ['祭り', '海', '屋外'],
  },
  {
    slug: 'hinokuni-matsuri-2026',
    title: '火の国まつり',
    lede: '熊本の夏を彩る郷土色豊かなお祭り。メインの「おてもやん総おどり」では約5,000人の踊り手が中心市街地を踊り歩きます。アーケードでのステージや飲食ブース、子ども向け企画もあり家族で楽しめます。',
    category: 'matsuri',
    startDate: '2026-07-31', endDate: '2026-08-02',
    venue: '熊本市中心市街地', area: 'kumamoto', city: '熊本市中央区',
    ageLabel: '全年齢', price: '観覧無料',
    officialUrl: 'https://kumamoto-guide.jp/hinokunimatsuri/',
    tags: ['祭り', '踊り', '屋外'],
  },
  {
    slug: 'harmonyland-summer-party-2026',
    title: 'ハーモニーランド「はちゃめちゃサマーパーリー！」',
    lede: 'サンリオキャラクターパークの夏イベント。水やバブルを浴びるずぶ濡れ夏ショーが登場します。ハローキティたち人気キャラクターと一緒に、はちゃめちゃな夏を過ごせます。',
    category: 'other',
    startDate: '2026-07-03', endDate: '2026-09-15',
    venue: 'サンリオキャラクターパーク ハーモニーランド', area: 'oita', city: '日出町',
    ageLabel: '全年齢', price: 'パスポート制（大人3,600円〜）',
    officialUrl: 'https://www.harmonyland.jp/',
    tags: ['テーマパーク', 'キャラクター', '水遊び'],
    note: '2026-09-26 に公式の特設ページ（https://www.harmonyland.jp/sp/summerparty/）を確認。日別スケジュール表は7/3から9/15まで。あわせて公式お知らせ（2026年8月25日掲載）で、令和8年熊本地震の被災地支援として夏イベントを延長した「まだまだアツい!はちゃめちゃサマーパーリー!」を2026年9月18日(金)〜9月27日(日)に開催すると発表されています（https://www.harmonyland.jp/sp/summerparty/extend.html）。',
    recurring: 'annual',
  },
  {
    slug: 'aburatsu-minato-matsuri-2026',
    title: '油津港まつり花火大会',
    lede: '日南市の油津港を舞台にした県内最大級の花火大会。海面に映える花火が夏の夜空を染め上げます。港町ならではの開放的なロケーションで、家族そろって夏の夜を満喫できます。',
    category: 'matsuri',
    startDate: '2026-07-18', endDate: '2026-07-18',
    venue: '油津港内（日南市西町）', area: 'miyazaki', city: '日南市',
    ageLabel: '全年齢', price: '観覧無料（一部有料席）',
    officialUrl: 'https://www.kanko-miyazaki.jp/feature/hanabi',
    tags: ['花火', '海', '屋外'],
  },
  {
    slug: 'ogionsaa-2026',
    title: '鹿児島祇園祭 おぎおんさぁ',
    lede: '鹿児島の夏を告げる祇園祭。天文館電車通り一帯を舞台に、神輿や山車が練り歩き、子どもみこしも登場します。前日にはウォーターフロントパークで宵祭も。街全体が熱気に包まれる伝統行事です。',
    category: 'matsuri',
    startDate: '2026-07-05', endDate: '2026-07-05',
    venue: '天文館電車通り一帯', area: 'kagoshima', city: '鹿児島市',
    ageLabel: '全年齢', price: '観覧無料',
    officialUrl: 'https://ogionsaa.jp/',
    tags: ['祭り', '神輿', '屋外'],
  },
  {
    slug: 'kaiyohaku-churaumi-hanabi-2026',
    title: '海洋博公園サマーフェスティバル 美ら海花火大会',
    lede: '海洋博公園エメラルドビーチで開かれる県内最大級の花火大会。花火と音楽、特殊効果を組み合わせた芸術性の高い花火が夜空を彩ります。美ら海水族館とあわせて沖縄の夏を満喫できます。',
    category: 'seasonal',
    startDate: '2026-07-04', endDate: '2026-07-04',
    venue: '海洋博公園 エメラルドビーチ', area: 'okinawa', city: '本部町',
    ageLabel: '全年齢', price: '有料席あり',
    officialUrl: 'https://oki-park.jp/hanabi2026/',
    tags: ['花火', '海', '屋外'],
    note: '【2027年の開催日程は公式未発表（例年7月上旬の土曜だが日付は固定でない）。発表され次第、翌年日付へ繰り上げ予定】',
  },

  // 愛知・北海道・岩手（カバレッジ補完）
  {
    slug: 'owari-tsushima-tennousai-2026',
    title: '尾張津島天王祭',
    lede: '約600年続く津島神社の祭礼で、日本三大川祭の一つ。宵祭は600個超の提灯を灯したまきわら船が天王川を彩り、翌朝の朝祭は能人形を飾った車楽舟が進みます。水辺の幻想風景に子どもも目を奪われる夏の名物行事です。',
    category: 'matsuri',
    startDate: '2026-07-25', endDate: '2026-07-26',
    venue: '津島神社・天王川公園', area: 'aichi', city: '津島市',
    ageLabel: '全年齢', price: '観覧無料（桟敷席は有料）',
    officialUrl: 'https://www.city.tsushima.lg.jp/shokai/matsurikyoudo/tennnoumaturi/tennoumatsuri.html',
    tags: ['祭り', '川', '屋外'],
  },
  {
    slug: 'toyota-oiden-hanabi-2026',
    title: '第58回 豊田おいでんまつり 花火大会',
    lede: '豊田市最大の夏祭りを締めくくる花火大会。白浜公園一帯を舞台に、全国の花火師によるメロディ花火や手筒花火、ナイアガラ大瀑布が夜空を染めます。前日の総踊りとあわせて家族で楽しめる二日間です。',
    category: 'seasonal',
    startDate: '2026-07-26', endDate: '2026-07-26',
    venue: '白浜公園一帯（矢作川河畔）', area: 'aichi', city: '豊田市',
    ageLabel: '全年齢', price: '観覧無料（有料席あり）',
    officialUrl: 'https://www.oidenmaturi.com/',
    tags: ['花火', '祭り', '屋外'],
  },
  {
    slug: 'legoland-bishonure-natsu-2026',
    title: 'レゴランドでびしょぬれの夏！',
    lede: 'レゴランド・ジャパンの夏イベント。人気アトラクション「ウォーター・メイズ」を中心に、全力でびしょ濡れになれる水遊びが満載。小さな子ども連れにぴったりの夏限定プログラムです。',
    category: 'other',
    startDate: '2026-07-10', endDate: '2026-08-31',
    venue: 'レゴランド・ジャパン', area: 'aichi', city: '名古屋市',
    ageLabel: '幼児〜小学生', price: '入園料別途（1DAYパスポート）',
    officialUrl: 'https://www.legoland.jp/operation/events-timeline/',
    tags: ['テーマパーク', '水遊び', '夏'],
    note: '2026-09-26 に公式の2026年特設ページ（https://www.legoland.jp/operation/seasonal-events/summer/2026/）を確認。公式は「コンテンツによって開催期間が異なります」としており、シャクササイズは7/10(金)〜9/13(日)（9/6以降は土・日のみ）、スプラッシュ・パッドのオープン期間は5/30(土)〜9/27(日)、ウォーター・メイズⅡは「開催期間を終了いたしました」と表示。あわせて「まだまだびしょぬれかくご！」として2026/9/1(火)〜9/27(日)の期間も案内されています。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: 'ショー', text: '「シャクササイズ」は7月10日から9月13日まで開催され、9月6日以降は土・日のみの開催でした。', sourceUrl: 'https://www.legoland.jp/operation/seasonal-events/summer/2026/', sourceLabel: 'レゴランド・ジャパン・リゾート公式', checkedAt: '2026-12-13' },
          { label: '水あそび', text: '水あそびエリア「スプラッシュ・パッド」は水深10cmで、小さな子どもでも安心と案内されていました。', sourceUrl: 'https://www.legoland.jp/operation/seasonal-events/summer/2026/', sourceLabel: 'レゴランド・ジャパン・リゾート公式', checkedAt: '2026-12-13' },
          { label: '予約', text: '「スプラッシュ・パッド」は当日事前予約制で、30分ごとの入れ替え制でした。', sourceUrl: 'https://www.legoland.jp/operation/seasonal-events/summer/2026/', sourceLabel: 'レゴランド・ジャパン・リゾート公式', checkedAt: '2026-12-13' },
          { label: '予約', text: '「スプラッシュ・パッド」の予約は、当日8時からウェブサイトで受け付けていました。', sourceUrl: 'https://www.legoland.jp/operation/seasonal-events/summer/2026/', sourceLabel: 'レゴランド・ジャパン・リゾート公式', checkedAt: '2026-12-13' },
          { label: '持ち物・年齢', text: '「スプラッシュ・パッド」は水着の着用が必須で、スライダーは102cm以上が対象でした。', sourceUrl: 'https://www.legoland.jp/operation/seasonal-events/summer/2026/', sourceLabel: 'レゴランド・ジャパン・リゾート公式', checkedAt: '2026-12-13' },
          { label: '料金', text: '予約が埋まっていても、対象商品とあわせて入場確約権（1人500円）を買えば入場できる仕組みでした。', sourceUrl: 'https://www.legoland.jp/operation/seasonal-events/summer/2026/', sourceLabel: 'レゴランド・ジャパン・リゾート公式', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'otaru-ushio-matsuri-2026',
    title: '第60回 おたる潮まつり',
    lede: '小樽港を舞台に繰り広げられる小樽最大級の夏祭り。市民が踊り歩く「潮ねりこみ」や屋台、夜空を彩る大花火大会など見どころが満載。1967年の第1回から数えて60回目の節目で、家族で楽しめる三日間です。',
    category: 'matsuri',
    startDate: '2026-07-24', endDate: '2026-07-26',
    venue: '小樽港第3埠頭基部 周辺', area: 'hokkaido', city: '小樽市',
    ageLabel: '全年齢', price: '観覧無料（花火有料席あり）',
    officialUrl: 'https://otaru.gr.jp/event/ushiomaturi2026',
    tags: ['祭り', '花火', '屋外'],
  },
  {
    slug: 'sapporo-natsu-matsuri-2026',
    title: '2026さっぽろ夏まつり（第73回）',
    lede: '大通公園に約1か月間、日本最大級のビアガーデンが出現する札幌の夏の風物詩。緑あふれる公園で食事や生演奏を楽しめ、開放的な雰囲気のなか家族でのんびり過ごせます。盆踊りなど関連行事も多彩です。',
    category: 'matsuri',
    startDate: '2026-07-23', endDate: '2026-08-18',
    venue: '大通公園 ほか', area: 'hokkaido', city: '札幌市',
    ageLabel: '全年齢', price: '入場無料（飲食は有料）',
    officialUrl: 'https://www.sapporo.travel/summerfes/',
    tags: ['祭り', '屋台', '屋外'],
  },
  {
    slug: 'kuzumaki-lavender-matsuri-2026',
    title: 'くずまき高原牧場ラベンダーまつり',
    lede: '標高の高い葛巻町の高原牧場が、濃い紫色のイングリッシュラベンダーで染まる初夏のまつり。摘み取り体験や牧場製品の特売を楽しめ、予約不要で気軽に立ち寄れます。動物とのふれあいも楽しめる家族向けスポットです。',
    category: 'seasonal',
    startDate: '2026-06-27', endDate: '2026-07-20',
    venue: 'くずまき高原牧場', area: 'iwate', city: '葛巻町',
    ageLabel: '全年齢', price: '入場無料',
    officialUrl: 'https://iwatetabi.jp/events/9075/',
    tags: ['花', '牧場', '屋外'],
  },

  // ===== 2026-07 週次メンテ追加（山形・兵庫・沖縄のカバレッジ補完） =====
  // 山形県
  {
    slug: 'yamagata-hanagasa-matsuri-2026',
    title: '山形花笠まつり',
    lede: '「ヤッショ、マカショ」の掛け声とともに、花笠を手にした踊り手が山形市の目抜き通りを埋め尽くす東北四大祭りのひとつ。華やかな衣装と軽快なお囃子は小さな子どもも思わず手拍子。沿道から気軽に観覧できる夏の風物詩です。',
    category: 'matsuri',
    startDate: '2026-08-05', endDate: '2026-08-07',
    venue: '山形市中心市街地（十日町・本町・七日町通り〜文翔館前）', area: 'yamagata', city: '山形市',
    ageLabel: '0〜小学生', price: '沿道観覧無料（有料観覧席あり）',
    officialUrl: 'https://www.hanagasa.jp/about/',
    tags: ['祭り', '踊り', '屋外'],
    recurring: 'annual',
    note: '毎年8月5・6・7日の固定開催。沿道は無料で観覧可、混雑するので抱っこ紐や水分補給の準備を。',
  },
  {
    slug: 'akagawa-hanabi-2026',
    title: '第33回 赤川花火大会',
    lede: '全国の花火師が技を競う競技花火大会として知られる、鶴岡・赤川河川敷の大規模花火。音楽と完全にシンクロしたスターマインは圧巻で、夜空いっぱいに大輪が広がります。全席チケット制なので事前購入で家族の席を確保して。',
    category: 'matsuri',
    startDate: '2026-08-15', endDate: '2026-08-15',
    venue: '赤川河川敷（三川橋〜羽黒橋）', area: 'yamagata', city: '鶴岡市',
    ageLabel: '0〜小学生', price: '全席チケット制（有料・事前購入制）',
    officialUrl: 'https://akagawahanabi.com/about/',
    tags: ['花火', '有料', '屋外'],
    note: '19時15分打ち揚げ開始（荒天順延なし）。全席有料のためチケット非所持では入場不可、事前購入が必須。',
  },
  // 兵庫県
  {
    slug: 'kobe-weekend-hanabi-2026',
    title: '神戸港ウィークエンド花火',
    lede: 'メリケンパーク沖から夜に約5分間だけ打ち上がる、観覧無料の小さな花火。短時間なので小さな子連れでも待ち疲れせず、港の夜景とあわせて楽しめます。毎月第1・第3土曜を基本に年間を通じて開かれ、散歩がてら気軽に立ち寄れます。',
    category: 'seasonal',
    startDate: '2026-04-18', endDate: '2027-03-20',
    venue: 'メリケンパーク沖', area: 'hyogo', city: '神戸市中央区',
    ageLabel: '0〜小学生', price: '観覧無料',
    officialUrl: 'https://www.kobe-meriken.or.jp/event/weekend-hanabi/',
    tags: ['花火', '無料', '屋外'],
    note: '公式に「2026年4月18日（土）～ 2027年3月20日（土）」と明記（2026-11-02確認）。これからの開催は11/7・11/21・12/2・12/5・12/19・12/25・12/26、2027年は2/13・2/20・3/6・3/20で、毎日ではありません。風の影響で直前に中止になる場合があります。',
  },
  {
    slug: 'takeno-kaijo-hanabi-2026',
    title: '第54回 たけの海上花火大会',
    lede: '澄んだ海が自慢の竹野浜で開かれる、観覧無料の海上花火大会。海面に映る光と夜空の花火が同時に楽しめ、開放的なビーチでのんびり過ごせます。日本海側ならではのゆったりした空気の中で夏の夜を過ごせます。',
    category: 'matsuri',
    startDate: '2026-07-30', endDate: '2026-07-30',
    venue: '竹野浜海水浴場', area: 'hyogo', city: '豊岡市',
    ageLabel: '0〜小学生', price: '無料（有料観覧席あり）',
    officialUrl: 'https://toyooka-tourism.com/event/takeno_hanabi/',
    tags: ['花火', '海', '無料', '屋外'],
    note: '20:00〜20:50（予定）打ち上げ。ビーチ開催なので足元と夜の冷え対策を。',
  },
  // 沖縄県
  {
    slug: 'churaumi-night-aquarium-2026',
    title: '美ら海ナイトアクアリウム',
    lede: '沖縄美ら海水族館が夜間限定でおくる幻想的なプログラム。照明を落とした「黒潮の海」大水槽の前で、昼とは違う魚たちの姿を観察できます。入館料だけで参加でき、涼しい夜にゆっくり回れるのも子連れにうれしいところ。',
    category: 'show',
    startDate: '2026-08-01', endDate: '2026-08-31',
    venue: '沖縄美ら海水族館', area: 'okinawa', city: '本部町',
    ageLabel: '0〜小学生', price: '入館料のみ',
    officialUrl: 'https://churaumi.okinawa/nightaquarium/',
    tags: ['水族館', '夜', '室内', '雨の日OK'],
    note: '18:00〜21:00（入館締切20:00）。昼より空いていて涼しく、ベビーカーでもゆっくり回れる。',
  },
  {
    slug: 'nago-natsu-matsuri-2026',
    title: '第45回 名護夏まつり〜青空市とビールまつり〜',
    lede: 'やんばるの玄関口・名護漁港で開かれる、青空市とビールまつりでにぎわう夏の恒例祭。2日間ともフィナーレには花火が打ち上がり、こども広場もあって家族で一日楽しめます。地元グルメの屋台めぐりも見どころです。',
    category: 'matsuri',
    startDate: '2026-07-25', endDate: '2026-07-26',
    venue: '名護漁港構内', area: 'okinawa', city: '名護市',
    ageLabel: '0〜小学生', price: '公式サイトでご確認ください',
    officialUrl: 'https://www.nago.or.jp/www2/2238.html',
    tags: ['祭り', '花火', '屋台', '屋外'],
    note: '両日13:00〜20:30、フィナーレに花火。こども広場あり。料金は公式で最新情報を確認して。',
  },
  {
    slug: 'yonabaru-otsunahiki-2026',
    title: '第44回 与那原大綱曳まつり',
    lede: '沖縄を代表する伝統行事のひとつ、与那原の大綱曳まつり。東西に分かれて大きな綱を曳き合う勇壮なまつりで、2日目の大綱曳がクライマックス。郷土芸能の披露もあり、子どもと一緒に沖縄の夏の熱気を間近で体感できます。',
    category: 'matsuri',
    startDate: '2026-08-15', endDate: '2026-08-16',
    venue: '与那古浜公園・御殿山青少年広場', area: 'okinawa', city: '与那原町',
    ageLabel: '0〜小学生', price: '公式サイトでご確認ください',
    officialUrl: 'https://www.town.yonabaru.okinawa.jp/soshiki/6/8321.html',
    tags: ['祭り', '伝統', '屋外'],
    note: '大綱曳は2日目（8/16）。花火の実施・日程は公式で準備中のため、あわせて最新情報を確認して。',
  },

  // ── 2026-2027 秋冬（2026-08-27 に公式一次情報で確認して追加）──────────────
  // イルミネーションは全156件中0件だった。冬の在庫の起点として、公式が
  // すでに会期を発表しているものだけを入れている。未発表の会場は
  // lib/event-announce-watch.ts のウォッチリストで発表待ちにしてある。
  {
    slug: 'yomiuriland-jewellumination-2026',
    title: 'よみうりランド ジュエルミネーション2026 Growing Light',
    lede: '照明デザイナー石井幹子プロデュースの宝石色イルミネーション。2026-2027シーズンは10月29日から138日間で、春休みまで続くので寒さの底を避けて選べます。',
    category: 'illumination',
    startDate: '2026-10-29', endDate: '2027-04-04',
    venue: '遊園地よみうりランド', area: 'tokyo', city: '稲城市',
    ageLabel: '0歳〜小学生', price: '公式サイトをご確認ください',
    officialUrl: 'https://www.yomiuriland.com/jewellumination/',
    tags: ['イルミネーション', '遊園地', '屋外', '冬'],
    note: '公式ニュースリリース（2026年8月25日）で会期は2026年10月29日(木)〜2027年4月4日(日)の138日間と発表されています。点灯時間・料金・休園日は公式の「料金・チケット」「営業時間・カレンダー」で確認してください。',
    recurring: 'annual',
  },
  {
    slug: 'yomiuriland-halloween-2026',
    title: 'よみラン ハロウィン！〜 Jump in Party 2026 〜',
    lede: '仮装して行くとワンデーパスが最大1,000円引きになるよみうりランドのハロウィン企画。9月下旬から11月頭までと期間が長いので、混雑を外して選びやすいのが子連れ向きです。',
    category: 'seasonal',
    startDate: '2026-09-26', endDate: '2026-11-01',
    venue: '遊園地よみうりランド', area: 'tokyo', city: '稲城市',
    ageLabel: '0歳〜小学生', price: '公式サイトをご確認ください（仮装でワンデーパス最大1,000円引き）',
    officialUrl: 'https://www.yomiuriland.com/',
    tags: ['ハロウィン', '遊園地', '仮装', '屋外'],
    note: '公式ニュースリリース（2026年8月26日）で会期は9月26日(土)〜11月1日(日)と発表されています。割引の適用条件（仮装の範囲・対象券種）は公式で確認してください。',
    recurring: 'annual',
  },
  {
    slug: 'sagamiko-illumillion-2026',
    title: 'さがみ湖イルミリオン 2026-2027',
    lede: '相模湖の斜面をまるごと使う関東最大級のイルミネーション。11月中旬から翌年5月まで開催で、リフトで上がって見下ろせるのでベビーカー移動の負担を減らせます。',
    category: 'illumination',
    startDate: '2026-11-14', endDate: '2027-05-09',
    venue: '相模湖リゾート プレジャーフォレスト', area: 'kanagawa', city: '相模原市緑区',
    ageLabel: '0歳〜小学生', price: '公式サイトをご確認ください',
    officialUrl: 'https://www.sagamiko-resort.jp/illumillion/',
    tags: ['イルミネーション', '屋外', '冬', 'リフト'],
    note: '公式の「2026-2027シーズン営業のお知らせ」で会期は2026年11月14日(土)〜2027年5月9日(日)、4月5日以降は土日祝のみの営業と案内されています（2026年8月27日に公式で確認）。点灯時間・料金は公式の「営業時間・料金」で確認してください。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025-2026',
        facts: [
          { label: '営業期間', text: '2025-2026は2025年11月15日(土)から2026年5月10日(日)までと案内されました。', sourceUrl: 'https://web.archive.org/web/20251102141718/https://www.sagamiko-resort.jp/illumillion/', sourceLabel: 'さがみ湖リゾート 公式（保存ページ）', checkedAt: '2026-12-13' },
          { label: '4月以降', text: '4月6日(月)以降は土日祝日のみ営業と案内されました。', sourceUrl: 'https://web.archive.org/web/20251102141718/https://www.sagamiko-resort.jp/illumillion/', sourceLabel: 'さがみ湖リゾート 公式（保存ページ）', checkedAt: '2026-12-13' },
          { label: '点灯式', text: '2025年11月15日17時から点灯式を開催すると案内されました。', sourceUrl: 'https://web.archive.org/web/20251102141718/https://www.sagamiko-resort.jp/illumillion/', sourceLabel: 'さがみ湖リゾート 公式（保存ページ）', checkedAt: '2026-12-13' },
          { label: '規模', text: '関東最大級となる600万球のイルミネーションと案内されました。', sourceUrl: 'https://web.archive.org/web/20251102141718/https://www.sagamiko-resort.jp/illumillion/', sourceLabel: 'さがみ湖リゾート 公式（保存ページ）', checkedAt: '2026-12-13' },
          { label: 'オトイルミ', text: '音楽と映像のショー「オトイルミ」は、点灯後15分に1回開催と案内されました。', sourceUrl: 'https://web.archive.org/web/20251102141718/https://www.sagamiko-resort.jp/illumillion/', sourceLabel: 'さがみ湖リゾート 公式（保存ページ）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'sapporo-autumn-fest-2026',
    title: '2026 さっぽろオータムフェスト',
    lede: '大通公園を丸ごと使う北海道の食の祭典。会場が丁目ごとに分かれているので、屋台の行列に並ぶ間も子どもを芝生側で待たせやすいのが子連れ向きです。',
    category: 'market',
    startDate: '2026-09-11', endDate: '2026-10-03',
    venue: '大通公園', area: 'hokkaido', city: '札幌市中央区',
    ageLabel: '全年齢', price: '入場無料（飲食は各ブースで購入）',
    officialUrl: 'https://www.sapporo.travel/autumnfest/',
    tags: ['グルメ', '屋外', '無料', '秋'],
    note: '会期は2026年9月11日(金)〜10月3日(土)、10:00〜20:30（ラストオーダー20:00）。会場は大通公園4〜8丁目・10丁目・11丁目（北海道公式観光サイトで2026年8月31日に確認）。ベビーカーは夕方以降かなり混み合うので、日中の時間帯が動きやすいです。',
    recurring: 'annual',
  },
  {
    slug: 'sendai-uminomori-art-night-2026',
    title: '仙台うみの杜水族館 アートナイト水族館',
    lede: '閉館後の館内で生きものを見ながら自由に絵を描ける1日限りの夜イベント。画材や椅子の持ち込みができて座って過ごせるので、小さい子でも参加しやすい構成です。',
    category: 'workshop',
    startDate: '2026-09-12', endDate: '2026-09-12',
    venue: '仙台うみの杜水族館', area: 'miyagi', city: '仙台市宮城野区',
    ageLabel: '4歳〜', price: '大人2,200円・小中高生1,000円・幼児（4歳以上）500円',
    officialUrl: 'https://www.uminomori.jp/',
    tags: ['水族館', '夜', '室内', '雨の日OK', 'お絵かき'],
    note: '2026年9月12日(土)18:00〜21:00（最終入館20:00）。運営元（横浜八景島）のプレスリリースで確認（2026年8月31日）。色鉛筆・ペン・タブレットや椅子、イーゼルの持ち込みが可能と案内されています。チケットは事前購入制なので公式で最新の販売状況を確認してください。',
  },
  {
    slug: 'nihondaira-zoo-night-2026',
    title: '日本平動物園 夜の動物園 2026',
    lede: '昼とは違う動物の動きが見られる年に数日の夜間開園。16:30にいったん閉園する完全入れ替え制なので、園内が昼ほど混まず0〜3歳連れでも回りやすい回です。',
    category: 'show',
    startDate: '2026-10-10', endDate: '2026-10-11',
    venue: '静岡市立日本平動物園', area: 'shizuoka', city: '静岡市駿河区',
    ageLabel: '0歳〜小学生', price: '公式サイトをご確認ください',
    officialUrl: 'https://www.nhdzoo.jp/event/naka.php?id=621',
    tags: ['動物園', '夜', '屋外', '秋'],
    note: '2026年10月10日(土)・11日(日)の17:30〜20:30（最終入園19:30）。昼夜完全入れ替え制で16:30に一度閉園します（公式イベントページで2026年8月31日に確認、2026-09-26再確認）。駐車場は整理券の事前申込制、前売券はコンビニ販売と案内されています。',
    recurring: 'annual',
  },
  {
    slug: 'jidai-matsuri-2026',
    title: '時代祭 2026',
    lede: '平安神宮の大祭で、各時代の装束をまとった行列が京都御所から平安神宮まで進みます。行列は歩道から無料で見られるので、子どもは「昔の人の服」を眺めるだけで十分楽しめます。',
    category: 'matsuri',
    startDate: '2026-10-22', endDate: '2026-10-22',
    venue: '京都御所〜平安神宮（御池通・河原町通ほか）', area: 'kyoto', city: '京都市',
    ageLabel: '全年齢', price: '沿道からの観覧は無料（有料観覧席は別途）',
    officialUrl: 'https://ja.kyoto.travel/event/single.php?event_id=7049',
    tags: ['祭り', '屋外', '無料', '秋'],
    note: '2026年10月22日(木)、京都御所を12:00出発〜平安神宮14:30着（雨天の場合は翌23日に順延）。京都市公式観光サイトで2026年8月31日に確認。有料観覧席は京都御苑・御池通・神宮道に設けられます。行列は約2時間かかるので、通過する時間帯だけを狙うのが子連れ向きです。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '日程・雨天', text: '2026年は10月22日（木）に行われ、雨天の場合は翌23日に順延と案内されていました。', sourceUrl: 'https://ja.kyoto.travel/event/single.php?event_id=7049', sourceLabel: '京都市観光協会 公式サイト（京都観光Navi）', checkedAt: '2026-12-13' },
          { label: '巡行時刻', text: '行列は京都御所を12時に出発し、烏丸御池に12時50分、平安神宮に14時30分に着く予定と案内されていました。', sourceUrl: 'https://ja.kyoto.travel/event/single.php?event_id=7049', sourceLabel: '京都市観光協会 公式サイト（京都観光Navi）', checkedAt: '2026-12-13' },
          { label: '規模', text: '行列は総勢2,000名で、馬70頭、牛2頭、馬車、牛車なども含むと案内されていました。', sourceUrl: 'https://ja.kyoto.travel/event/single.php?event_id=7049', sourceLabel: '京都市観光協会 公式サイト（京都観光Navi）', checkedAt: '2026-12-13' },
          { label: '観覧席', text: '有料観覧席が京都御苑、御池通、神宮道に設けられると案内されていました。', sourceUrl: 'https://ja.kyoto.travel/event/single.php?event_id=7049', sourceLabel: '京都市観光協会 公式サイト（京都観光Navi）', checkedAt: '2026-12-13' },
          { label: '観覧席の販売', text: '有料観覧席の通常販売は2026年9月8日（火）10時からと案内されていました。', sourceUrl: 'https://ja.kyoto.travel/event/single.php?event_id=7049', sourceLabel: '京都市観光協会 公式サイト（京都観光Navi）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'miemu-tetsudo-daishugo-2026',
    title: '三重県総合博物館 MieMu「みんなののりもの 三重の鉄道大集合」',
    lede: '三重を走る鉄道の車両シートや運転台、ジオラマが並ぶ企画展。ミニ鉄道の乗車やプラスチックレールの運転会など、未就学児が保護者と参加できる催しの日もあります。',
    category: 'other',
    startDate: '2026-10-24', endDate: '2027-02-28',
    venue: '三重県総合博物館 MieMu', area: 'mie', city: '津市',
    ageLabel: '全年齢', price: '一般1,000円・学生600円・高校生以下無料',
    officialUrl: 'https://www.bunka.pref.mie.lg.jp/MieMu/p0031300137.htm',
    tags: ['企画展', '鉄道', '屋内', '雨でもOK'],
    note: '公式の案内では、会期は2026年10月24日（土）〜2027年2月28日（日）、9時〜17時（最終入場16時30分）、休館日は毎週月曜日（祝日の場合は翌平日）と12月28日〜1月4日です（2026年12月25日に確認）。催しの日程の例：プラスチックレール鉄道おもちゃの運転会は2027年1月9日〜11日の10時〜17時（2階交流展示室）、ミニ鉄道の乗車は1月24日、2月11日・13日・14日の10時〜12時と13時〜16時（企画展の観覧券が必要・天候で変更や中止あり）。未就学児は保護者同伴です。',
  },
  {
    slug: 'miemu-hitsuji-tachi-2027',
    title: '三重県総合博物館 MieMu 新春展示「三重のヒツジたち」',
    lede: '未年にちなみ、ヒツジのなかまの骨格標本や江戸時代の百科事典などを無料で見られる新春展示。館内でヒツジを探す「MieMuでヒツジをさがそう」や、絵本のおはなし会もあります。',
    category: 'seasonal',
    startDate: '2026-12-19', endDate: '2027-01-17',
    venue: '三重県総合博物館 MieMu', area: 'mie', city: '津市',
    ageLabel: '全年齢', price: '無料',
    officialUrl: 'https://www.bunka.pref.mie.lg.jp/MieMu/p0031300140.htm',
    tags: ['展示', '絵本', '屋内', '雨でもOK', '無料'],
    note: '公式の案内では、期間は2026年12月19日（土）〜2027年1月17日（日）、休館日は毎週月曜日（祝日の場合は翌平日）と12月28日〜1月4日です（2026年12月25日に確認）。「MieMuでヒツジをさがそう」は無料で、3階の基本展示室受付で随時申し込めます。「ヒツジの絵本おはなし会」は2027年1月11日（月・祝）15時〜15時30分、2階の交流活動室で、定員20名・無料・事前の申し込みは不要です。',
  },
  {
    slug: 'nabana-no-sato-illumination-2026',
    title: 'なばなの里 イルミネーション 2026-2027',
    lede: '国内最大級のイルミネーション。順路が舗装された園路でベビーカーを押したまま回れるうえ、会期が10月から翌5月までと長いので寒さの手前の時期を選べます。',
    category: 'illumination',
    startDate: '2026-10-17', endDate: '2027-05-31',
    venue: 'なばなの里', area: 'mie', city: '桑名市',
    ageLabel: '0歳〜小学生', price: '公式サイトをご確認ください（入村料が必要）',
    officialUrl: 'https://www.nagashima-onsen.co.jp/nabana/illumination/index.html',
    tags: ['イルミネーション', '屋外', '冬', 'ベビーカーOK'],
    note: '公式イルミネーションページで会期は2026年10月17日〜2027年5月31日と案内されています（2026年8月31日に確認）。点灯時間・入村料・休村日は公式の「営業時間・料金」で確認してください。',
    recurring: 'annual',
  },
  {
    slug: 'hakozakigu-hojoya-2026',
    title: '筥崎宮 放生会 2026',
    lede: '博多三大祭りのひとつで、参道に約1週間ずらりと露店が並びます。神事を見なくても屋台歩きだけで成立するので、就学前の子と短時間だけ立ち寄る使い方ができます。',
    category: 'matsuri',
    startDate: '2026-09-12', endDate: '2026-09-18',
    venue: '筥崎宮', area: 'fukuoka', city: '福岡市東区',
    ageLabel: '全年齢', price: '参拝無料（露店は各店で購入）',
    officialUrl: 'https://hakozakigu.or.jp/',
    tags: ['祭り', '屋台', '屋外', '無料', '秋'],
    note: '公式「仲秋大祭『放生会』斎行のご案内」で会期は2026年9月12日〜18日と案内されています（2026年8月31日に確認）。放生会大祭（例祭）は9月15日10:00、稚児行列は9月18日14:00。神事・イベントの全スケジュールは追って公式で案内されるとのことなので、行く前に最新情報を確認してください。',
    recurring: 'annual',
  },
  {
    slug: 'nagasaki-kunchi-2026',
    title: '長崎くんち 2026',
    lede: '諏訪神社の秋季大祭。龍踊やコッコデショなど踊町の演し物が市内数か所で奉納されます。庭先回りなら街なかで短時間だけ見られるので、子連れは無理に桟敷を取らなくても楽しめます。',
    category: 'matsuri',
    startDate: '2026-10-07', endDate: '2026-10-09',
    venue: '諏訪神社・中央公園・お旅所・八坂神社', area: 'nagasaki', city: '長崎市',
    ageLabel: '全年齢', price: '観覧無料（桟敷席は有料）',
    officialUrl: 'https://www.osuwasan.jp/kunchi/',
    tags: ['祭り', '屋外', '無料', '秋'],
    note: '毎年10月7日〜9日の同日開催で、2026年は10月7日(水)〜9日(金)。長崎県観光連盟の公式イベント情報および諏訪神社公式で2026年8月31日に確認。太鼓や爆竹の音が大きいので、乳児連れは耳の保護があると安心です。',
    recurring: 'annual',
  },
  {
    slug: 'tokyo-disney-halloween-2026',
    title: 'ディズニー・ハロウィーン 2026（東京ディズニーランド／東京ディズニーシー）',
    lede: '両パークで同時開催されるハロウィーンイベント。全身仮装ができる期間が前半と後半に分かれているので、仮装したい子連れは日程を選んで行く必要があります。',
    category: 'seasonal',
    startDate: '2026-09-16', endDate: '2026-10-31',
    venue: '東京ディズニーランド／東京ディズニーシー', area: 'chiba', city: '浦安市',
    ageLabel: '0歳〜小学生', price: 'パークチケットが必要（公式サイトをご確認ください）',
    officialUrl: 'https://www.tokyodisneyresort.jp/treasure/halloween2026/tdl/',
    tags: ['ハロウィン', 'テーマパーク', '仮装', '屋外'],
    note: '会期は2026年9月16日(水)〜10月31日(土)で、東京ディズニーランド・東京ディズニーシーの両方で開催されます。全身仮装ができるのは9月15日(火)〜9月30日(水)と10月16日(金)〜10月31日(土)の2期間で、10月1日〜15日は全身仮装できません。仮装のルール（露出・小道具・付き添いの範囲など）は公式の「ディズニー・ハロウィーンでの仮装」で必ず確認してください。',
    recurring: 'annual',
  },
  {
    slug: 'shonan-no-hoseki-2026',
    title: '湘南の宝石 2026-2027 〜江の島を彩る光と色の祭典〜',
    lede: '江の島シーキャンドルとサムエル・コッキング苑を中心に島全体が光る冬の恒例イルミネーション。12月から2月末までと会期が長く、平日の早い時間を選べば混雑を避けて小さな子とも回れます。',
    category: 'illumination',
    startDate: '2026-12-01', endDate: '2027-02-28',
    venue: '江の島サムエル・コッキング苑／江の島シーキャンドル', area: 'kanagawa', city: '藤沢市',
    ageLabel: '0歳〜', price: '公式サイトをご確認ください（会場ごとに入場料あり）',
    officialUrl: 'https://enoshima-seacandle.com/event/shonannohoseki/',
    tags: ['イルミネーション', '冬', '江の島', '夜'],
    note: '公式ページに「2026年12月1日（火）〜2027年2月28日（日）」と会期が掲載されています（2026-09-07確認）。点灯時間・料金は「詳細は随時更新します」の状態で2026-2027シーズン分は未掲載のため、公式で確認してください。島内は坂と階段が多く、エスカー（有料）の利用可否をあらかじめ確認しておくと安心です。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025-2026シーズン',
        facts: [
          { label: '受賞', text: '2025年11月に国際イルミネーションアワードの部門賞を受け、「日本三大イルミネーション」に初めて認定されたと運営が発表しました。', sourceUrl: 'https://enoshima-seacandle.com/information/post-3503/', sourceLabel: '江の島シーキャンドル（江ノ島電鉄）', checkedAt: '2026-12-13' },
          { label: '会期の終わり', text: '前回は2026年2月28日までの開催でした。', sourceUrl: 'https://enoshima-seacandle.com/information/post-3503/', sourceLabel: '江の島シーキャンドル（江ノ島電鉄）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'showa-kinen-cosmos-2026',
    title: '国営昭和記念公園 コスモスまつり2026',
    lede: '花の丘のキバナコスモス400万本を中心に、9月中旬から10月末まで約6週間つづく秋の花イベント。中学生以下は入園無料で、広い園路はベビーカーでもそのまま回れます。',
    category: 'seasonal',
    startDate: '2026-09-12', endDate: '2026-10-25',
    venue: '国営昭和記念公園', area: 'tokyo', city: '立川市',
    ageLabel: '0歳〜', price: 'イベント参加無料（入園料 大人450円・65歳以上210円・中学生以下無料）',
    officialUrl: 'https://www.showakinen-koen.jp/event/56303/',
    tags: ['コスモス', '公園', '秋', '花'],
    note: '公式イベントページに「9月12日（土）～10月25日（日）」と会期が明記されています（2026-09-07確認）。無料入園日は10月24日(土)・25日(日)、9月21日(月祝)は65歳以上限定。会場は花の丘・原っぱ南花畑ほか。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '開花時期', text: '秋のブーケガーデン（原っぱ南花畑）は20品種20万本、開花は8月下旬から10月下旬と紹介されています。', sourceUrl: 'https://www.showakinen-koen.jp/cosmos-festival/', sourceLabel: '国営昭和記念公園 公式サイト', checkedAt: '2026-12-13' },
          { label: 'シャボン玉', text: 'シャボン玉のフォトジェニックタイムは各日10時30分から30分間と12時から30分間の2回と告知されました。', sourceUrl: 'https://www.showakinen-koen.jp/cosmos-festival/', sourceLabel: '国営昭和記念公園 公式サイト', checkedAt: '2026-12-13' },
          { label: '参加料金', text: 'シャボン玉のフォトジェニックタイムの参加は無料で、入園料と駐車料は別と案内されています。', sourceUrl: 'https://www.showakinen-koen.jp/cosmos-festival/', sourceLabel: '国営昭和記念公園 公式サイト', checkedAt: '2026-12-13' },
          { label: '注意', text: '花の見頃は変化するため、最新の開花状況は公式で確認するよう案内されています。', sourceUrl: 'https://www.showakinen-koen.jp/cosmos-festival/', sourceLabel: '国営昭和記念公園 公式サイト', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'wb-studio-tour-dark-arts-2026',
    title: 'ワーナー ブラザース スタジオツアー東京 闇の魔術のハロウィーン',
    lede: 'スタジオツアー東京の開業以来はじめてのハロウィーン企画。ホグワーツ城の模型が不気味な空間に変わる演出なので、暗い雰囲気が苦手な子は事前に話しておくと安心です。',
    category: 'seasonal',
    startDate: '2026-09-10', endDate: '2026-11-08',
    venue: 'ワーナー ブラザース スタジオツアー東京 - メイキング・オブ・ハリー・ポッター', area: 'tokyo', city: '練馬区',
    ageLabel: '小学生〜（暗い演出あり）', price: '公式サイトをご確認ください',
    officialUrl: 'https://www.wbstudiotour.jp/dark-arts/',
    tags: ['ハロウィン', '屋内', '雨でもOK'],
    note: '公式ページに「開催期間: 2026年9月10日(木)～11月8日(日)」と明記（2026-09-07確認）。公式の説明どおり「死喰い人に占拠され、闇の魔術が渦巻く」演出で、通常より暗く不気味な方向の装飾になります。未就学児には刺激が強い場面がある前提で計画してください。10月27・28・29日限定のホグワーツディナーもあります。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '会期', text: '2026年9月10日（木）から11月8日（日）の開催と掲載されています。', sourceUrl: 'https://www.wbstudiotour.jp/dark-arts/', sourceLabel: 'ワーナー ブラザース スタジオツアー東京 公式サイト', checkedAt: '2026-12-13' },
          { label: '夜の特別プログラム', text: 'ハロウィーン期間限定のナイトツアーが初開催と告知されました。', sourceUrl: 'https://www.wbstudiotour.jp/dark-arts/', sourceLabel: 'ワーナー ブラザース スタジオツアー東京 公式サイト', checkedAt: '2026-12-13' },
          { label: '子ども向け', text: 'ワンドコンバットレッスンを修了した参加者に、限定デザインの缶バッジが贈られると告知されました。', sourceUrl: 'https://www.wbstudiotour.jp/dark-arts/', sourceLabel: 'ワーナー ブラザース スタジオツアー東京 公式サイト', checkedAt: '2026-12-13' },
          { label: '貸切レッスン', text: 'ワンドコンバットレッスンは、参加者限定の貸切レッスンを体験する内容と紹介されています。', sourceUrl: 'https://www.wbstudiotour.jp/dark-arts/', sourceLabel: 'ワーナー ブラザース スタジオツアー東京 公式サイト', checkedAt: '2026-12-13' },
          { label: 'ディナー', text: 'ホグワーツディナーは3日間限定のディナーイベントと告知されました。', sourceUrl: 'https://www.wbstudiotour.jp/dark-arts/', sourceLabel: 'ワーナー ブラザース スタジオツアー東京 公式サイト', checkedAt: '2026-12-13' },
          { label: '注意', text: '死喰い人の出現時間は目安で、運営状況により予告なく変更となる場合があると案内されています。', sourceUrl: 'https://www.wbstudiotour.jp/dark-arts/', sourceLabel: 'ワーナー ブラザース スタジオツアー東京 公式サイト', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'aquapark-shinagawa-momiji-2026',
    title: 'マクセル アクアパーク品川 MOMIJI AQUARIUM by NAKED',
    lede: '館内が紅葉の演出に染まる秋限定プログラム。品川駅高輪口から徒歩約2分と近く、水族館入場料だけで見られるので、0〜2歳連れでも移動の負担を小さくできます。',
    category: 'seasonal',
    startDate: '2026-09-12', endDate: '2026-11-08',
    venue: 'マクセル アクアパーク品川', area: 'tokyo', city: '港区',
    ageLabel: '0歳〜', price: '水族館入場料のみ（おとな2,800円・小中学生1,300円・幼児4才以上800円）',
    officialUrl: 'https://www.aqua-park.jp/aqua/momijiaquarium2026/',
    tags: ['水族館', '紅葉', '屋内', '駅近'],
    note: '公式特設ページに「開催期間 2026年9月12日(土)～11月8日(日)」と明記（2026-09-07確認）。追加料金なしで水族館入場料に含まれます。デイ版のドルフィンパフォーマンス「Autumn Dolphin Festa」は幼児でも楽しめますが、夜のプログラムは暗所演出が強めです。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '会期', text: '2026年9月12日（土）から11月8日（日）の開催と発表されました。', sourceUrl: 'https://www.aqua-park.jp/20260903_release_momiji.pdf', sourceLabel: 'マクセル アクアパーク品川（報道資料）', checkedAt: '2026-12-13' },
          { label: '営業時間', text: '9月12日から18日と9月24日以降は10時から20時（最終入場19時）、9月19日から23日は9時開館と発表されました。', sourceUrl: 'https://www.aqua-park.jp/20260903_release_momiji.pdf', sourceLabel: 'マクセル アクアパーク品川（報道資料）', checkedAt: '2026-12-13' },
          { label: '入場料', text: '入場券は、おとな2,800円、小・中学生1,300円、幼児（4才以上）800円と発表されました。', sourceUrl: 'https://www.aqua-park.jp/20260903_release_momiji.pdf', sourceLabel: 'マクセル アクアパーク品川（報道資料）', checkedAt: '2026-12-13' },
          { label: 'ドルフィンパフォーマンス', text: '夜のパフォーマンス「月華紅葉」は、10月1日以降17時30分と19時の2回と発表されました。', sourceUrl: 'https://www.aqua-park.jp/20260903_release_momiji.pdf', sourceLabel: 'マクセル アクアパーク品川（報道資料）', checkedAt: '2026-12-13' },
          { label: '混雑日の予約席', text: '混雑日でも待たずに見られる予約席付きのリザーブプランが、9月19日から22日を対象に販売されると発表されました。', sourceUrl: 'https://www.aqua-park.jp/20260903_release_momiji.pdf', sourceLabel: 'マクセル アクアパーク品川（報道資料）', checkedAt: '2026-12-13' },
          { label: '乳幼児', text: '3才以下のお子さまは無料で、同伴者のお膝の上での鑑賞をお願いしていると案内されています。', sourceUrl: 'https://www.aqua-park.jp/20260903_release_momiji.pdf', sourceLabel: 'マクセル アクアパーク品川（報道資料）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'tama-zoo-naku-mushi-2026',
    title: '多摩動物公園 秋の鳴く虫展',
    lede: '昆虫園本館で昼夜を逆転させ、秋の虫の声を昼間に聞ける屋内展示。小学生以下と都内在住・在学の中学生は入園無料で、残暑や雨の日でも成立します。',
    category: 'other',
    startDate: '2026-09-10', endDate: '2026-09-23',
    venue: '多摩動物公園 昆虫園本館', area: 'tokyo', city: '日野市',
    ageLabel: '0歳〜', price: '入園料のみ（一般600円・中学生200円・小学生以下無料）',
    officialUrl: 'https://www.tokyo-zoo.net/tama/news/12747/index.html',
    tags: ['動物園', '昆虫', '屋内', '雨でもOK'],
    note: '公式に「期間 2026年9月10日（木）～23日（水・祝） ※9月16日（水）は休園」「時間 9時30分～16時30分」「場所 昆虫園本館1階」と明記（2026-09-07確認）。公式の注意として、この会期中は「虫とふれあいコーナー」が休止になります。ベビーカーは1台1日500円で貸出がありますが、昆虫生態園・コアラ館などベビーカーを持ち込めない施設があります。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '会期', text: '2026年9月10日（木）から23日（水・祝）の開催と告知されました。', sourceUrl: 'https://www.tokyo-zoo.net/tama/news/12747/index.html', sourceLabel: '東京ズーネット（多摩動物公園）', checkedAt: '2026-12-13' },
          { label: '休園日', text: '期間中の9月16日（水）は休園と告知されました。', sourceUrl: 'https://www.tokyo-zoo.net/tama/news/12747/index.html', sourceLabel: '東京ズーネット（多摩動物公園）', checkedAt: '2026-12-13' },
          { label: '時間', text: '時間は9時30分から16時30分と告知されました。', sourceUrl: 'https://www.tokyo-zoo.net/tama/news/12747/index.html', sourceLabel: '東京ズーネット（多摩動物公園）', checkedAt: '2026-12-13' },
          { label: '場所', text: '会場は昆虫園本館1階と告知されました。', sourceUrl: 'https://www.tokyo-zoo.net/tama/news/12747/index.html', sourceLabel: '東京ズーネット（多摩動物公園）', checkedAt: '2026-12-13' },
          { label: '注意', text: '開催期間中は「虫とふれあいコーナー」がお休みと案内されています。', sourceUrl: 'https://www.tokyo-zoo.net/tama/news/12747/index.html', sourceLabel: '東京ズーネット（多摩動物公園）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'kodomonokuni-aki-wakuwaku-2026',
    title: 'こどもの国 秋のちびっこわくわくイベント',
    lede: '9月から11月の土日祝に中央広場で開く小さな子向けの遊び場。縁日は年齢制限なし、ふわふわ遊具は4〜12歳と対象がはっきりしているので、行く前に遊べるものを選べます。',
    category: 'seasonal',
    startDate: '2026-09-05', endDate: '2026-11-23',
    venue: 'こどもの国 中央広場', area: 'kanagawa', city: '横浜市青葉区',
    ageLabel: '0歳〜小学生（遊具ごとに年齢制限あり）', price: '入園料（おとな800円・小中学生300円・幼児3歳以上200円・0〜2歳無料）＋遊具ごとに500〜1,500円',
    officialUrl: 'https://www.kodomonokuni.org/event_topics/detail.html?id=267',
    tags: ['公園', '縁日', '屋外', '週末'],
    note: '公式に「9月5日（土）～11月23日（日）一部土日祝」とあり、実施日は9月5・6・12・13・19〜23日、10月3・4・17・18・24・25日、11月21〜23日（2026-09-07確認）。10時〜16時（最終受付）。遊具の対象はウォーターバルーン3歳以上（5歳以下は保護者同伴）、ふわふわ遊具4〜12歳、パドラーボート5歳以上（体重40kgまで）、縁日は対象制限なし。悪天候・強風時は中止です。',
    recurring: 'annual',
  },
  {
    slug: 'kodomonokuni-field-game-aki-2026',
    title: 'こどもの国 フィールドゲーム＜秋バージョン＞',
    lede: '園内をめぐるウォークラリー。公式が「のんびりあるこうコースはベビーカーなどでも回りやすい」と明記しているので、歩き始めの子を連れた回遊に向きます。',
    category: 'sport',
    startDate: '2026-09-05', endDate: '2026-11-29',
    venue: 'こどもの国', area: 'kanagawa', city: '横浜市青葉区',
    ageLabel: '2歳〜小学生', price: '参加費1枚100円＋入園料',
    officialUrl: 'https://www.kodomonokuni.org/event_topics/detail.html?id=61',
    tags: ['公園', 'ウォークラリー', 'ベビーカーOK', '屋外'],
    note: '公式に「販売期間：9月5日(土)～11月29日(日)」「受付時間：開園～14時（ゴールは16時まで）」と明記（2026-09-07確認）。受付は正面入口案内所、ゴール時に景品あり。10月14日(木)〜11月1日(月)は樹木伐採で外周道路が一部通行止めになり、一部ポイントが使えません。',
    recurring: 'annual',
  },
  {
    slug: 'zoorasia-fes-2026',
    title: 'よこはま動物園ズーラシア ズーラシアフェス！〜アジアの動物たち〜',
    lede: 'アジアの動物をテーマに雑貨販売やワークショップ、パネル展を10月いっぱい開催。毎週土曜は高校生以下の入園が無料なので、週末の予定に入れやすい企画です。',
    category: 'market',
    startDate: '2026-10-01', endDate: '2026-10-31',
    venue: 'よこはま動物園ズーラシア', area: 'kanagawa', city: '横浜市旭区',
    ageLabel: '0歳〜', price: '入園料 大人800円・中人高校生300円・小中学生200円・小学生未満無料（毎週土曜は高校生以下無料）',
    officialUrl: 'https://www.hama-midorinokyokai.or.jp/zoo/zoorasia/details/2026/post-558906.php',
    tags: ['動物園', 'マルシェ', 'ワークショップ', '屋外'],
    note: '公式に「2026年10月1日(木)～2026年10月31日(土)」と明記（2026-09-07確認）。会場はころころ広場・ころこロッジ。ハンドメイド雑貨の出店、ワークショップ、講演会、パネル展などを実施します。講演会は参加費無料（入園料は別途）。',
    recurring: 'annual',
  },
  {
    slug: 'nogeyama-kanazawa-halloween-2026',
    title: '野毛山動物園・金沢動物園 ハロウィン装飾',
    lede: '横浜市立の2園が同時期にハロウィン装飾。野毛山動物園は入園無料で、2027年1月からのリニューアル休園前に行ける最後の秋になります。',
    category: 'seasonal',
    startDate: '2026-09-29', endDate: '2026-11-01',
    venue: '横浜市立野毛山動物園', area: 'kanagawa', city: '横浜市西区',
    ageLabel: '0歳〜', price: '野毛山動物園は入園無料（金沢動物園は大人500円・小中学生200円・小学生未満無料）',
    officialUrl: 'https://www.hama-midorinokyokai.or.jp/zoo/nogeyama/',
    tags: ['動物園', 'ハロウィン', '無料', '屋外'],
    note: '横浜市緑の協会の記者発表資料（2026年8月20日）に「【野毛山動物園・金沢動物園共通】ハロウィン装飾 9月29日（火）～11月1日（日）」と明記（2026-09-07確認）。開園は両園とも9:30〜16:30（入園は16:00まで）。金沢動物園は10月無休、毎週土曜は高校生以下無料。野毛山動物園は2027年1月7日からリニューアル工事で休園予定と発表されています。',
    recurring: 'annual',
  },
  {
    slug: 'tokyo-german-village-lantern-2026',
    title: '東京ランタンフェスティバル（東京ドイツ村）',
    lede: 'ウインターイルミネーション2026-2027と同時開催の、国内最大級のランタンイベント。10月末から翌4月までと会期が長く、駐車場から会場まで車で入れるので乳児連れの負担が小さい会場です。',
    category: 'illumination',
    startDate: '2026-10-31', endDate: '2027-04-04',
    venue: '東京ドイツ村', area: 'chiba', city: '袖ケ浦市',
    ageLabel: '0歳〜', price: 'イルミネーション期間（10/31〜12/31）は入園 大人1,500円・小人4歳〜小学生800円・駐車1,500円',
    officialUrl: 'https://t-doitsumura.co.jp/event/irodori2026/',
    tags: ['イルミネーション', 'ランタン', '夜', '車で行ける'],
    note: '公式に「開催期間:2026年10月31日(土)～2027年4月4日(日) 点灯時間：日没～20:00」と明記（2026-09-07確認）。約50,000㎡のエリアを使う国内最大級のランタンイベントとして告知されています。ベビールーム（救護室・マルクトプラッツ内）でおむつ交換・授乳ができ、お湯の用意あり（看護師の常駐はなし）。ベビーカーは救護室で無料貸出。公式が「8月25日時点のものになります。今後の製作状況によって変更になる場合がございます」と注記しているので、行く前に最新情報を確認してください。',
    recurring: 'annual',
  },
  {
    slug: 'funabashi-andersen-cosmos-2026',
    title: 'ふなばしアンデルセン公園 コスモスまつり',
    lede: '約10万株のコスモスに加えて、メルヘンの丘ゾーンに広さ約600㎡のコスモスめいろが登場。同じ10月は園内がハロウィン装飾になるので写真の動線がまとめて取れます。',
    category: 'seasonal',
    startDate: '2026-10-01', endDate: '2026-10-31',
    venue: 'ふなばしアンデルセン公園', area: 'chiba', city: '船橋市',
    ageLabel: '2歳〜小学生', price: '一般900円・高校生600円・小中学生200円・幼児4歳以上100円（3歳以下無料）',
    officialUrl: 'https://www.park-funabashi.or.jp/and/aevents/event_cosmosmaturi.html',
    tags: ['コスモス', '公園', '迷路', '屋外'],
    note: '公式に「日程：10月1日(木) ～10月31日(土)」と明記（2026-09-07確認）。同期間に園内のハロウィン装飾も実施されます。10月第4日曜は船橋市民の無料開放デー。園内はポニー乗馬100円などアクティビティの単価が安く、コスモスめいろは歩ける幼児から楽しめます。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '会期', text: '2026年のコスモスまつりは10月1日から10月31日に園内で開かれました。', sourceUrl: 'https://www.park-funabashi.or.jp/and/aevents/event_cosmosmaturi.html', sourceLabel: '船橋市公園協会（ふなばしアンデルセン公園公式）', checkedAt: '2026-12-13' },
          { label: 'コスモスの規模', text: '園内が約10万株のコスモスで彩られると案内されました。', sourceUrl: 'https://www.park-funabashi.or.jp/and/aevents/event_cosmosmaturi.html', sourceLabel: '船橋市公園協会（ふなばしアンデルセン公園公式）', checkedAt: '2026-12-13' },
          { label: 'コスモスめいろ', text: 'メルヘンの丘ゾーンに、広さ約600平方メートルのコスモスめいろがオープンすると案内されました。', sourceUrl: 'https://www.park-funabashi.or.jp/and/aevents/event_cosmosmaturi.html', sourceLabel: '船橋市公園協会（ふなばしアンデルセン公園公式）', checkedAt: '2026-12-13' },
          { label: '開園時間', text: '開園時間は9時30分から16時で、時期によっては17時までと案内されました。', sourceUrl: 'https://www.park-funabashi.or.jp/and/aevents/event_cosmosmaturi.html', sourceLabel: '船橋市公園協会（ふなばしアンデルセン公園公式）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'motherfarm-shasei-2026',
    title: 'マザー牧場 第25回 秋のこども写生大会',
    lede: '9月から11月末まで3か月開いている写生大会。参加する小学生は入場無料、同伴者も割引になるので「今週末どこへ行くか」を決めるときの選択肢に残しやすい企画です。',
    category: 'workshop',
    startDate: '2026-09-01', endDate: '2026-11-30',
    venue: 'マザー牧場', area: 'chiba', city: '富津市',
    ageLabel: '小学生', price: '参加料無料（参加する小学生は入場無料・同伴者5名まで割引）',
    officialUrl: 'https://www.motherfarm.co.jp/information/news/detail.php?CN=432094',
    tags: ['牧場', 'お絵かき', '屋外', '長期開催'],
    note: '公式に「2026年9月1日（火）～11月30日（月）※9月20日（日）～22日（火・祝）はお休みします。」と明記（2026-09-07確認）。低学年の部（1〜3年生）と高学年の部（4〜6年生）。申込用紙を家で印刷して入場券売場に提出するのが条件で、入場後の申込は特典の対象外になります。画用紙と画板は現地貸出、油絵の具は不可。作品を提出すると全員にオリジナルグッズがもらえます。',
    recurring: 'annual',
  },
  {
    slug: 'narita-yumebokujo-dream-dungeon-2026',
    title: '成田ゆめ牧場 ドリームダンジョン〜ハロウィンともぐらとゆめこ〜',
    lede: '牧場がダンジョンに変わるミッション形式のウォークラリー。ワークシートを受け取って回る参加型で、参加自体は無料なので短時間だけ遊ぶ使い方もできます。',
    category: 'seasonal',
    startDate: '2026-10-10', endDate: '2026-11-01',
    venue: '成田ゆめ牧場', area: 'chiba', city: '成田市',
    ageLabel: '3歳〜小学生', price: '参加無料（入場料・駐車場代別途、有料ミッションあり）',
    officialUrl: 'https://www.yumebokujo.com/?p=59951',
    tags: ['牧場', 'ハロウィン', 'ウォークラリー', '屋外'],
    note: '公式に「2026年10月10日(土) 〜 11月1日(日)」と明記（2026-09-07確認）。開催時間は公式で「未定」表記なので、行く前に確認してください。同じ時期にさつまいも掘り（2株1,000円）や落花生掘りなどの味覚狩りも動いていますが、こちらは公式が「頃」「予定」表記のため日程が動きます。',
    recurring: 'annual',
  },
  {
    slug: 'chiba-zoo-festa-2026',
    title: '千葉市動物公園 ちばZOOフェスタ・2026',
    lede: '11月7日・8日はステージパフォーマンスやアート作品の展示販売がある家族向けの2日間。9時30分から16時30分までの日中開催なので、昼寝の時間を挟んでも組み立てやすい構成です。',
    category: 'market',
    startDate: '2026-11-07', endDate: '2026-11-08',
    venue: '千葉市動物公園', area: 'chiba', city: '千葉市若葉区',
    ageLabel: '0歳〜', price: '入園料は公式サイトをご確認ください',
    officialUrl: 'https://www.city.chiba.jp/zoo/event/2026chiazoofesta.html',
    tags: ['動物園', 'フェス', '屋外', '週末'],
    note: '千葉市公式に「11月7日(土)・8日(日) ～フェスティバル Day(仮称)～」「9時30分～16時30分（入園は16時まで）」と明記（2026-09-07確認）。11月3日(火祝)には別枠で「アカデミア・アニマリウム Day(仮称)」として講演会・研究発表が組まれています（こちらは大人向け）。公式表記が「(仮称)」のままなので、内容は今後更新される見込みです。',
    recurring: 'annual',
  },
  {
    slug: 'hitachi-kochia-lightup-2026',
    title: '国営ひたち海浜公園 コキアライトアップ2026',
    lede: 'みはらしの丘のコキアを17時30分から夜間ライトアップ。夜間開園は西口ゲートからみはらしの丘までに区切られていて動線が短く、小さい子でも回りきれます。',
    category: 'illumination',
    startDate: '2026-09-18', endDate: '2026-09-27',
    venue: '国営ひたち海浜公園 みはらしの丘', area: 'ibaraki', city: 'ひたちなか市',
    ageLabel: '0歳〜', price: '入園料（大人450円・中学生以下無料）＋観覧料（大人1,000円・小中学生500円・幼児以下無料）',
    officialUrl: 'https://www.hitachikaihin.jp/event/kochialightup/kochialightup2026.html',
    tags: ['コキア', 'ライトアップ', '夜', '公園'],
    note: '公式に「開催期間は、2026年9月18日金曜日から27日日曜日までです。時間は17時から21時30分まで。点灯時間は17時30分から21時15分までです。」と明記（2026-09-07確認）。最終入園は20時30分、西駐車場への入庫は20時20分まで。9月26日(土)・27日(日)は全員入園料無料（観覧料は必要）。荒天中止で払い戻しなしと公式に明記されています。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '規模', text: 'メイン会場のみはらしの丘では、約4万本のコキアを音と光で演出すると案内されました。', sourceUrl: 'https://web.archive.org/web/20260924133239/https://www.hitachikaihin.jp/event/kochialightup/kochialightup2026.html', sourceLabel: '国営ひたち海浜公園 公式ページ（保存ページ）', checkedAt: '2026-12-13' },
          { label: '演出', text: 'みはらしの丘では約270台のライトを使い、音と光を合わせた演出が行われました。', sourceUrl: 'https://web.archive.org/web/20260924133239/https://www.hitachikaihin.jp/event/kochialightup/kochialightup2026.html', sourceLabel: '国営ひたち海浜公園 公式ページ（保存ページ）', checkedAt: '2026-12-13' },
          { label: '期間', text: 'この時期だけの10日間の特別なライトアップと案内されました。', sourceUrl: 'https://web.archive.org/web/20260924133239/https://www.hitachikaihin.jp/event/kochialightup/kochialightup2026.html', sourceLabel: '国営ひたち海浜公園 公式ページ（保存ページ）', checkedAt: '2026-12-13' },
          { label: '所要時間', text: '音と光の演出は1セット約50分と案内されました。', sourceUrl: 'https://web.archive.org/web/20260924133239/https://www.hitachikaihin.jp/event/kochialightup/kochialightup2026.html', sourceLabel: '国営ひたち海浜公園 公式ページ（保存ページ）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'hitachi-umihana-sotoasobi-2026',
    title: '国営ひたち海浜公園 海・花 そとあそび 2026',
    lede: '大草原とバーベキュー広場を使って、食と体験をテーマにしたアクティビティやワークショップを開く11月の2日間。広いオープンスペースなので走り回れる年齢に向きます。',
    category: 'market',
    startDate: '2026-11-07', endDate: '2026-11-08',
    venue: '国営ひたち海浜公園 大草原・バーベキュー広場', area: 'ibaraki', city: 'ひたちなか市',
    ageLabel: '0歳〜', price: '入園料 大人450円・中学生以下無料（イベント料金は公式をご確認ください）',
    officialUrl: 'https://www.hitachikaihin.jp/event/recommend-event/kaihanasotoasobi-2026.html',
    tags: ['公園', '体験', '屋外', '週末'],
    note: '公式に「日時 11月7日（土曜日）・11月8日（日曜日）10時00分から15時30分 ※雨天中止」と明記（2026-09-07確認）。公式が「子どもから大人まで」と対象を書いています。雨天中止の2日間限定なので、前日に開催可否を確認してください。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '会期', text: '2025年の「海・花そとあそび」は、11月8日・9日の2日間、「食」と「体験」をテーマに開催すると告知されました。', sourceUrl: 'https://www.hitachikaihin.jp/data/doc_library/1762333133_doc_0.pdf', sourceLabel: '国営ひたち海浜公園（2025年11月5日付プレスリリース）', checkedAt: '2026-12-13' },
          { label: '規模', text: '県内の事業者や団体などが出展する6つのエリアに分かれ、計49プログラムが出展すると告知されました。', sourceUrl: 'https://www.hitachikaihin.jp/data/doc_library/1762333133_doc_0.pdf', sourceLabel: '国営ひたち海浜公園（2025年11月5日付プレスリリース）', checkedAt: '2026-12-13' },
          { label: '食べもの', text: '大草原周辺の「はらっぱキッチン」にキッチンカー約20台が集結すると告知されました。', sourceUrl: 'https://www.hitachikaihin.jp/data/doc_library/1762333133_doc_0.pdf', sourceLabel: '国営ひたち海浜公園（2025年11月5日付プレスリリース）', checkedAt: '2026-12-13' },
          { label: '体験内容', text: '大草原周辺では「秋の乗馬体験」や、高所作業車で公園を上空から眺める「空中散歩」が登場すると告知されました。', sourceUrl: 'https://www.hitachikaihin.jp/data/doc_library/1762333133_doc_0.pdf', sourceLabel: '国営ひたち海浜公園（2025年11月5日付プレスリリース）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'aquaworld-oarai-halloween-2026',
    title: 'アクアワールド茨城県大洗水族館 ハロウィンアクアワールド2026',
    lede: '10月いっぱい通常入場料だけで楽しめるハロウィン企画。ベビーカー無料貸出と完全個室のベビーケアルーム2か所があり、0〜2歳連れの装備が整っている水族館です。',
    category: 'seasonal',
    startDate: '2026-10-01', endDate: '2026-10-31',
    venue: 'アクアワールド茨城県大洗水族館', area: 'ibaraki', city: '東茨城郡大洗町',
    ageLabel: '0歳〜', price: '通常入場料のみ（大人2,300円・小中学生1,100円・幼児3歳以上400円・3歳未満無料）',
    officialUrl: 'https://www.aquaworld-oarai.com/2026/08/31/halloweenaqua2026/',
    tags: ['水族館', 'ハロウィン', '屋内', '雨でもOK'],
    note: '公式に「開催期間 2026年10月1日(木)～10月31日(土)」と明記（2026-09-07確認）。10月31日(土)のみ無料のハロウィンクラフト体験（9:30〜11:00／14:00〜15:30、材料がなくなり次第終了）。土曜夜の「NIGHT AQUAWORLD ハロウィンバージョン」は完全入替制の別チケットで、日中からの滞在はできません。公式が「9月〜10月の平日は遠足団体により混雑が予想されます」と案内しています。ベビーカー無料貸出（3階総合案内）、個室ベビーケアルーム2か所あり。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '会期', text: 'ハロウィンアクアワールド2026は2026年10月1日から31日までの開催でした。', sourceUrl: 'https://web.archive.org/web/20261009144152/https://www.aquaworld-oarai.com/2026/08/31/halloweenaqua2026/', sourceLabel: 'アクアワールド茨城県大洗水族館 公式ページ（保存ページ）', checkedAt: '2026-12-13' },
          { label: 'ナイト', text: '10月の土曜日5日間に、ハロウィン版の「NIGHT AQUAWORLD」が開かれました。', sourceUrl: 'https://web.archive.org/web/20261009144152/https://www.aquaworld-oarai.com/2026/08/31/halloweenaqua2026/', sourceLabel: 'アクアワールド茨城県大洗水族館 公式ページ（保存ページ）', checkedAt: '2026-12-13' },
          { label: 'ナイトの時間', text: '「NIGHT AQUAWORLD」は17時45分から20時まで（最終入場19時）でした。', sourceUrl: 'https://web.archive.org/web/20261009144152/https://www.aquaworld-oarai.com/2026/08/31/halloweenaqua2026/', sourceLabel: 'アクアワールド茨城県大洗水族館 公式ページ（保存ページ）', checkedAt: '2026-12-13' },
          { label: 'チケット', text: 'ナイトのチケットはWEBチケットのみの販売でした。', sourceUrl: 'https://web.archive.org/web/20261009144152/https://www.aquaworld-oarai.com/2026/08/31/halloweenaqua2026/', sourceLabel: 'アクアワールド茨城県大洗水族館 公式ページ（保存ページ）', checkedAt: '2026-12-13' },
          { label: '完売', text: '10月10日分のナイトのチケットは完売しました。', sourceUrl: 'https://web.archive.org/web/20261009144152/https://www.aquaworld-oarai.com/2026/08/31/halloweenaqua2026/', sourceLabel: 'アクアワールド茨城県大洗水族館 公式ページ（保存ページ）', checkedAt: '2026-12-13' },
          { label: 'クラフト', text: '10月31日にボランティアクラブによるハロウィンクラフト体験があり、体験は無料でした。', sourceUrl: 'https://web.archive.org/web/20261009144152/https://www.aquaworld-oarai.com/2026/08/31/halloweenaqua2026/', sourceLabel: 'アクアワールド茨城県大洗水族館 公式ページ（保存ページ）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'saitama-kodomo-zoo-nightzoo-2026',
    title: '埼玉県こども動物自然公園 ナイトズー2026',
    lede: '9月の土日祝8日間だけ20時30分まで開く夜の動物園。未就学児は入園無料で、開園エリアがコアラ舎やペンギンヒルズなどに絞られるため回る距離が短くて済みます。',
    category: 'show',
    startDate: '2026-09-12', endDate: '2026-09-27',
    venue: '埼玉県こども動物自然公園', area: 'saitama', city: '東松山市',
    ageLabel: '2歳〜小学生', price: '大人900円・小中学生200円・未就学児無料（入園時間による割引なし）',
    officialUrl: 'https://www.parks.or.jp/sczoo/event/009/009070.html',
    tags: ['動物園', '夜', 'イルミネーション', '週末'],
    note: '公式に「2026年9月12日（土曜）～2026年9月13日（日曜）／2026年9月20日（日曜）～2026年9月23日（水曜）／2026年9月26日（土曜）～2026年9月27日（日曜）」「今年は土日祝日の8日間開催いたします。」と明記（2026-09-07確認）。閉園は20時30分、入園は19時30分まで。開園エリアはキリン・ポニー舎・噴水広場周辺、コアラ舎・カピバラ・乳牛コーナー、レッサーパンダ舎周辺、ペンギンヒルズ・どんぐりのもりに限定され、それ以外は16時〜17時に順次閉鎖されます。公式に「託児 なし」と明記。',
    recurring: 'annual',
  },
  {
    slug: 'musashinomura-halloween-2026',
    title: 'むさしの村deハロウィン',
    lede: '未就学児から遊べる小さめの遊園地で開くハロウィン企画。同じ時期にさつまいも掘りや土日祝の縁日広場も動いているので、1日の組み立てがしやすい会場です。',
    category: 'seasonal',
    startDate: '2026-10-01', endDate: '2026-11-03',
    venue: '緑の中のファミリーランド むさしの村', area: 'saitama', city: '加須市',
    ageLabel: '2歳〜小学生', price: '公式サイトをご確認ください',
    officialUrl: 'https://www.musashinomura.co.jp/news/2026autumnevent/',
    tags: ['遊園地', 'ハロウィン', '屋外', '芋掘り'],
    note: '公式のお知らせに「むさしの村deハロウィン(10/1(木)～11/3(火祝))」と明記（2026-09-07確認）。同じお知らせに、さつまいも掘り（9/19(土)〜）、縁日広場（9/19(土)〜11/21(日)の土日祝）、はたらく車大集合！（10/24(土)・25(日)）、わくわくファーム大収穫祭イベント（11/14(土)・15(日)）も掲載されています。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '会期', text: 'むさしの村deハロウィンは、10月1日から11月3日の開催と2026年8月29日に告知されました。', sourceUrl: 'https://www.musashinomura.co.jp/news/2026autumnevent/', sourceLabel: 'むさしの村（公式）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'tobuzoo-musashinomura-rally-2026',
    title: '東武動物公園×むさしの村 コラボスタンプラリー',
    lede: '埼玉の2園をまたぐスタンプラリーで、10月から翌3月末までと会期がとても長い企画。参加は3歳からで、コラボカードは両園あわせて1万枚限定です。',
    category: 'other',
    startDate: '2026-10-01', endDate: '2027-03-31',
    venue: '東武動物公園／むさしの村', area: 'saitama', city: '南埼玉郡宮代町',
    ageLabel: '3歳〜小学生', price: '各園の入園料と各アトラクションの利用料金が必要',
    officialUrl: 'https://www.tobuzoo.com/newsrelease/',
    tags: ['動物園', 'スタンプラリー', '長期開催'],
    note: '東武動物公園の公式ニュースリリース（2026年9月1日付）に「開催期間：2026年10月1日（木）～2027年3月31日（水）」「【参加条件】3歳以上の方からご参加いただけます。スマートフォンアプリ「furari」のダウンロード、使用が必須となります。」と明記（2026-09-07確認）。対象アトラクションは東武動物公園のエマさんのチーズ風車とカード迷路ぐるり森大冒険。景品は両園あわせて10,000枚限定で、期間中でもなくなり次第終了、参加はひとり1回のみです。',
  },
  {
    slug: 'tonami-yumenotaira-cosmos-2026',
    title: 'となみ夢の平コスモスウォッチング',
    lede: 'スキー場の斜面を5品種100万本のコスモスが埋める10日間。未就学児は入場無料で、コスモスでできた大迷路と山頂のカフェが子連れの目的になります。',
    category: 'seasonal',
    startDate: '2026-10-09', endDate: '2026-10-18',
    venue: 'となみ夢の平スキー場', area: 'toyama', city: '砺波市',
    ageLabel: '2歳〜小学生', price: '大人（高校生以上）500円・小中学生100円（未就学児無料）',
    officialUrl: 'https://www.city.tonami.lg.jp/kanko/event/564p/',
    tags: ['コスモス', '迷路', '屋外', '秋'],
    note: '砺波市公式に「2026年10月09日（金曜日）〜 2026年10月18日（日曜日）」「09時00分〜17時00分」「最終入場は16時30分まで」と明記（2026-09-07確認）。リフトは土日祝のみ9:00〜16:00の運行で往復 大人600円・子ども300円。会場はスキー場のため傾斜があります。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '会期・時間', text: '2026年10月9日から18日の9時から17時で、最終入場は16時30分までと案内されていました。', sourceUrl: 'https://www.city.tonami.lg.jp/kanko/event/564p/', sourceLabel: '砺波市 公式サイト', checkedAt: '2026-12-13' },
          { label: '時間', text: '開催時間は09時00分から17時00分と案内されていました。', sourceUrl: 'https://www.city.tonami.lg.jp/kanko/event/564p/', sourceLabel: '砺波市 公式サイト', checkedAt: '2026-12-13' },
          { label: '料金', text: '入場料は大人（高校生以上）500円、小中学生100円と案内されていました。', sourceUrl: 'https://www.city.tonami.lg.jp/kanko/event/564p/', sourceLabel: '砺波市 公式サイト', checkedAt: '2026-12-13' },
          { label: 'リフト', text: 'リフトは往復で大人（高校生以上）600円、子ども（小・中学生）300円で、土日祝日のみ運行と案内されていました。', sourceUrl: 'https://www.city.tonami.lg.jp/kanko/event/564p/', sourceLabel: '砺波市 公式サイト', checkedAt: '2026-12-13' },
          { label: '雨天', text: 'リフトは天候などにより中止となる場合があると案内されていました。', sourceUrl: 'https://www.city.tonami.lg.jp/kanko/event/564p/', sourceLabel: '砺波市 公式サイト', checkedAt: '2026-12-13' },
          { label: '子ども向け', text: 'コスモスでできた大迷路が用意されると案内されていました。', sourceUrl: 'https://www.city.tonami.lg.jp/kanko/event/564p/', sourceLabel: '砺波市 公式サイト', checkedAt: '2026-12-13' },
          { label: '交通', text: '市道の通行止めのため、三谷交差点（雄神大橋方面）からの来場が呼びかけられていました。', sourceUrl: 'https://www.city.tonami.lg.jp/kanko/event/564p/', sourceLabel: '砺波市 公式サイト', checkedAt: '2026-12-13' },
          { label: 'アクセス', text: 'カーナビは夢の平コスモス荘（0763-37-2323）を目的地に設定するよう案内されていました。', sourceUrl: 'https://www.city.tonami.lg.jp/kanko/event/564p/', sourceLabel: '砺波市 公式サイト', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'yokokan-teien-autumn-lightup-2026',
    title: '名勝 養浩館庭園 秋のライトアップ',
    lede: '福井市の大名庭園を11月の金土日祝だけ夜間公開。中学生以下は入園無料で、20時30分終了と夜イベントの中では早めなので幼児連れでも組み込みやすい会です。',
    category: 'illumination',
    startDate: '2026-11-01', endDate: '2026-11-29',
    venue: '名勝 養浩館庭園', area: 'fukui', city: '福井市',
    ageLabel: '2歳〜', price: '220円（中学生以下・70歳以上は無料）',
    officialUrl: 'https://www.city.fukui.lg.jp/kankou/kankou/sisetu/p026228.html',
    tags: ['ライトアップ', '庭園', '夜', '紅葉'],
    note: '福井市公式に「令和8年11月1日日曜日～11月29日日曜日の金・土・日曜日、祝日 17時00分～20時30分（入園は20時までです。）」と明記（2026-09-07確認）。金・土・日・祝のみの開催です。福井市観光サイト側の同じイベントページは令和7年（2025年）の日程のままなので、日程は福井市役所サイトを見てください。',
    recurring: 'annual',
  },
  {
    slug: 'suzaka-zoo-aki-matsuri-2026',
    title: '須坂市動物園 秋の動物園まつり',
    lede: '臥竜公園のなかにあるコンパクトな動物園の秋のまつり。未就学児は入園無料、大人も400円と負担が軽く、園が小さいぶん歩き疲れずに一周できます。',
    category: 'seasonal',
    startDate: '2026-10-31', endDate: '2026-11-01',
    venue: '須坂市動物園', area: 'nagano', city: '須坂市',
    ageLabel: '0歳〜', price: '一般400円・小中学生100円・未就学児無料',
    officialUrl: 'https://www.city.suzaka.nagano.jp/suzaka_zoo/info/699.html',
    tags: ['動物園', 'まつり', '屋外', '週末'],
    note: '須坂市公式の年間スケジュール（2026年度）に「秋の動物園まつり 10月31日（土曜日）、11月1日（日曜日）」と明記（2026-09-07確認）。開園は9:00〜16:45（券売は16:00まで）、休園日は月曜（祝日の場合は翌日）。同じスケジュールに「カピバラ温泉 11月1日（日曜日）～2月28日（日曜日）」「秋の企画展 9月1日（火曜日）から」も掲載されています。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '開催日', text: '秋の動物園まつりは2026年10月31日（土）と11月1日（日）に開催される予定と、年間スケジュールで告知されました。', sourceUrl: 'https://www.city.suzaka.nagano.jp/suzaka_zoo/info/699.html', sourceLabel: '須坂市動物園（須坂市公式）', checkedAt: '2026-12-13' },
          { label: '入園料', text: '仮装して来園した人は入園料が無料になると告知されました。', sourceUrl: 'https://www.city.suzaka.nagano.jp/suzaka_zoo/info/699.html', sourceLabel: '須坂市動物園（須坂市公式）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'rokko-meets-art-2026',
    title: '神戸六甲ミーツ・アート2026 beyond',
    lede: '六甲山上の10か所を使う屋外アート展。パスポートは会場ごとに1回ずつ入れて日を分けて使えるので、子どものペースに合わせて何回かに割って回れます。',
    category: 'other',
    startDate: '2026-08-29', endDate: '2026-11-29',
    venue: '六甲山上（ROKKO森の音ミュージアム・六甲高山植物園ほか）', area: 'hyogo', city: '神戸市灘区',
    ageLabel: '4歳〜小学生', price: '昼パス 大人3,300円・小人1,300円ほか（大人＝中学生以上、小人＝4歳〜小学生、3歳以下無料）',
    officialUrl: 'https://rokkomeetsart.jp/about/',
    tags: ['アート', '屋外', '山', '長期開催'],
    note: '公式に「2026年8月29日（土）〜11月29日（日）」「会期中無休。ただし六甲山サイレンスリゾートは毎週月曜休業」と明記（2026-09-07確認）。夜間企画「ひかりの森〜夜の芸術散歩〜」は2026年9月19日(土)〜11月29日(日)の土日祝限定17:00〜20:00。パスポートは会場ごとに入場処理をするため複数日に分けて使えます。公式FAQに「六甲山上は坂道や階段が多く、会場や場所によって困難な場合があります」との記載があるので、ベビーカーより抱っこ紐向きです。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '会期', text: '会期は2026年8月29日から11月29日までで、開場時間は10時から17時です（会場により一部異なります）。', sourceUrl: 'https://rokkomeetsart.jp/about/', sourceLabel: '神戸六甲ミーツ・アート 公式', checkedAt: '2026-12-13' },
          { label: '休業', text: '会期中は無休ですが、六甲山サイレンスリゾートは毎週月曜が休業でした。', sourceUrl: 'https://rokkomeetsart.jp/about/', sourceLabel: '神戸六甲ミーツ・アート 公式', checkedAt: '2026-12-13' },
          { label: '子ども向け', text: '自然の中で子どもたちが現代アートに親しめるワークショップ等を行う方針と案内されていました。', sourceUrl: 'https://rokkomeetsart.jp/about/', sourceLabel: '神戸六甲ミーツ・アート 公式', checkedAt: '2026-12-13' },
          { label: '交通', text: '六甲ケーブル下駅から六甲ケーブルに乗ると、約10分で山上に着くと案内されていました。', sourceUrl: 'https://rokkomeetsart.jp/about/', sourceLabel: '神戸六甲ミーツ・アート 公式', checkedAt: '2026-12-13' },
          { label: '規模', text: '国内外で活躍する約60組のアーティストが作品を紹介すると案内されていました。', sourceUrl: 'https://rokkomeetsart.jp/about/', sourceLabel: '神戸六甲ミーツ・アート 公式', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'port-island-science-festival-2026',
    title: '第8回ポートアイランドサイエンスフェスティバル',
    lede: '大学や企業など約20団体の科学体験ブースが集まる2日間で、入場は無料。屋内開催の10時から17時なので、天気に左右されずに予定を立てられます。',
    category: 'workshop',
    startDate: '2026-10-31', endDate: '2026-11-01',
    venue: 'バンドー神戸青少年科学館 北館4階 特別展示室ほか', area: 'hyogo', city: '神戸市中央区',
    ageLabel: '3歳〜小学生', price: '無料（ドームシアター・プラネタリウムは有料）',
    officialUrl: 'https://www.kobe-kagakukan.jp/topics/archives/522',
    tags: ['科学館', '体験', '無料', '屋内'],
    note: '公式トピックス（2026年9月4日掲載）に「10月31日(土)・11月1日(日)」「10:00～17:00」「無料　※ドームシアター(プラネタリウム)は有料です」と明記（2026-09-07確認）。大学・企業・公的機関 約20団体の科学体験ブースが出ます。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年（第8回）',
        facts: [
          { label: '日時', text: '第8回は2026年10月31日（土）と11月1日（日）の10時から17時に開催されました。', sourceUrl: 'https://www.kobe-kagakukan.jp/topics/archives/522', sourceLabel: 'バンドー神戸青少年科学館（公式）', checkedAt: '2026-12-13' },
          { label: '会場', text: '会場はバンドー神戸青少年科学館の北館4階特別展示室などでした。', sourceUrl: 'https://www.kobe-kagakukan.jp/topics/archives/522', sourceLabel: 'バンドー神戸青少年科学館（公式）', checkedAt: '2026-12-13' },
          { label: '料金', text: '入場・参加は無料で、ドームシアター（プラネタリウム）は有料とされていました。', sourceUrl: 'https://www.kobe-kagakukan.jp/topics/archives/522', sourceLabel: 'バンドー神戸青少年科学館（公式）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'adventure-world-pingu-2026',
    title: 'PINGU meets アドベンチャーワールド 〜10種類のペンギンに会える！〜',
    lede: 'センタードームが氷の世界の装飾になり、ピングーのグリーティングやオウサマペンギンパレードが楽しめる期間企画。10月から翌2月末までと長く開いています。',
    category: 'show',
    startDate: '2026-10-01', endDate: '2027-02-28',
    venue: 'アドベンチャーワールド センタードームほか', area: 'wakayama', city: '西牟婁郡白浜町',
    ageLabel: '1〜6歳', price: '1日入園券 大人5,300円・中高生4,300円・幼児小学生4〜11歳3,300円',
    officialUrl: 'https://www.aws-s.com/topics/detail?id=top4717',
    tags: ['動物園', 'ペンギン', 'キャラクター', '長期開催'],
    note: '公式トピックス（2026年8月21日掲載）に「２０２６年１０月１日（木）～２０２７年２月２８日（日）」と明記（2026-09-07確認）。会場はセンタードームほか。巨大ピングーバルーンでの記念撮影、ピングーのグリーティング、期間中のオウサマペンギンパレード、限定コラボメニューがあります。12月以降はクリスマス装飾に切り替わると公式が案内しています。',
  },
  {
    slug: 'festa-luce-wakayama-2026',
    title: 'フェスタ・ルーチェ in 和歌山マリーナシティ 2026-2027',
    lede: 'ポルトヨーロッパを舞台にした冬のイルミネーション。2歳以下は無料、17時開場で最終入場20時30分と、夜のイベントの中では子連れが動きやすい時間帯です。',
    category: 'illumination',
    startDate: '2026-10-31', endDate: '2027-02-14',
    venue: '和歌山マリーナシティ ポルトヨーロッパ', area: 'wakayama', city: '和歌山市',
    ageLabel: '0歳〜', price: '大人（高校生以上）当日1,800円・小人（3歳以上）当日1,000円（2歳以下無料）',
    officialUrl: 'https://festaluce.jp/wakayama/',
    tags: ['イルミネーション', '夜', '冬', '長期開催'],
    note: '公式に「2026年10月31日(土)〜2027年2月14日(日)」「17:00～21:00(最終入場20:30)」と明記（2026-09-07確認）。公式FAQに授乳室の記載があり、場所は「遊園地エリア『黒沢牧場の飲食店』の正面左側のトイレ」です。ベビーカー貸出と雨天時の対応はFAQに記載がないので、事前に確認してください。',
    recurring: 'annual',
  },
  {
    slug: 'shikoku-aquarium-tasokare-2026',
    title: '四国水族館 秋の延長営業「誰そ彼時（たそかれどき）」',
    lede: '通常18時閉館のところ、日の入り10分後まで開館時間が延びる秋の企画。最終入館17時30分なので、昼寝が明けてからでも間に合う数少ない夕方の水族館です。',
    category: 'show',
    startDate: '2026-08-31', endDate: '2026-09-30',
    venue: '四国水族館', area: 'kagawa', city: '綾歌郡宇多津町',
    ageLabel: '0歳〜', price: '通常入館料（延長営業に伴う追加料金の記載はなし）',
    officialUrl: 'https://shikoku-aquarium.jp/news/archive/1519/',
    tags: ['水族館', '夕方', '屋内', '秋'],
    note: '公式ニュースに「期間：2026年8月31日（月）～9月30日（水）」「9：00〜日没10分後まで（最終入館は17：30）」と明記（2026-09-07確認）。公式に「イルカサンセットプログラムの実施はなし」との注記があります。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '会期', text: '延長営業は2026年8月31日から9月30日までの期間で実施されました。', sourceUrl: 'https://shikoku-aquarium.jp/news/archive/1519/', sourceLabel: '四国水族館 公式', checkedAt: '2026-12-13' },
          { label: '時間', text: '延長営業の営業時間は9時から日没10分後までで、最終入館は17時30分でした。', sourceUrl: 'https://shikoku-aquarium.jp/news/archive/1519/', sourceLabel: '四国水族館 公式', checkedAt: '2026-12-13' },
          { label: '通常営業', text: '通常の営業時間は9時から18時まで（最終入館17時30分）です。', sourceUrl: 'https://shikoku-aquarium.jp/news/archive/1519/', sourceLabel: '四国水族館 公式', checkedAt: '2026-12-13' },
          { label: '注意', text: '期間中、イルカサンセットプログラムは実施されませんでした。', sourceUrl: 'https://shikoku-aquarium.jp/news/archive/1519/', sourceLabel: '四国水族館 公式', checkedAt: '2026-12-13' },
          { label: '回数', text: '2021年から続く延長営業で、2026年で6年目でした。', sourceUrl: 'https://shikoku-aquarium.jp/news/archive/1519/', sourceLabel: '四国水族館 公式', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'hiroshima-castle-otsukimi-night-2026',
    title: 'お月見ナイト in 広島城',
    lede: '広島城の二の丸で開く入場無料の夜イベント。17時から20時までと夜行事の中では早く終わり、投扇興やスタンプラリーなど体験が多いので未就学児でも間が持ちます。',
    category: 'seasonal',
    startDate: '2026-09-25', endDate: '2026-09-26',
    venue: '広島城 二の丸・二の丸復元建物', area: 'hiroshima', city: '広島市中区',
    ageLabel: '3歳〜小学生', price: '無料',
    officialUrl: 'https://hiroshimacastle.jp/2910',
    tags: ['お月見', '夜', '無料', '体験'],
    note: '公式に「２０２６年９月２５日（金）・２６日（土）」「両日とも １７：００～２０：００（１９：３０入館受付終了）」「無料」と明記（2026-09-07確認）。投扇興遊び、スタンプラリー、衣装体験、天体望遠鏡での月の観察（25日のみ）、飲食ブースがあります。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '時間', text: '2026年9月25日・26日の両日、17時から20時まで開館を延長しました（19時30分入館受付終了）。', sourceUrl: 'https://hiroshimacastle.jp/2910', sourceLabel: '広島城 公式', checkedAt: '2026-12-13' },
          { label: '対象', text: 'どなたでも参加でき、小学生以下は保護者同伴でした。', sourceUrl: 'https://hiroshimacastle.jp/2910', sourceLabel: '広島城 公式', checkedAt: '2026-12-13' },
          { label: '月の観察', text: '天体望遠鏡による月の観察は18時30分からで、25日のみでした。', sourceUrl: 'https://hiroshimacastle.jp/2910', sourceLabel: '広島城 公式', checkedAt: '2026-12-13' },
          { label: '雨天', text: '25日が雨の場合は26日に順延し、26日も雨の場合は中止でした。', sourceUrl: 'https://hiroshimacastle.jp/2910', sourceLabel: '広島城 公式', checkedAt: '2026-12-13' },
          { label: '持ち物', text: '足元が暗いため、なるべく懐中電灯の持参が呼びかけられました。', sourceUrl: 'https://hiroshimacastle.jp/2910', sourceLabel: '広島城 公式', checkedAt: '2026-12-13' },
          { label: '体験', text: 'かぶと・陣羽織の着付け体験があり、雨の場合は屋内で実施でした。', sourceUrl: 'https://hiroshimacastle.jp/2910', sourceLabel: '広島城 公式', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'matsue-suitouro-2026',
    title: '松江水燈路2026',
    lede: '国宝松江城の周りを行灯が照らす、土日祝だけの夜のライトアップ。18時から21時までなので、夕食の前後に1時間だけ切り取る回り方が現実的です。',
    category: 'illumination',
    startDate: '2026-09-26', endDate: '2026-10-18',
    venue: '国宝松江城周辺', area: 'shimane', city: '松江市',
    ageLabel: '2歳〜', price: '公式サイトをご確認ください',
    officialUrl: 'https://www.suitouro.jp/',
    tags: ['ライトアップ', '夜', '城', '週末'],
    note: '公式に「2026年9月26日(土)～10月18日(日)の土・日・祝日に開催(9/26, 27, 10/3, 4, 10, 11, 12, 17, 18の9日間)」「18時から21時まで」と明記（2026-09-07確認）。土日祝限定の9日間です。城周辺の暗い園路を歩いて回るので、ベビーカーより抱っこ紐が向きます。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '会期', text: '2026年9月26日から10月18日までの土・日・祝日に開催されると案内されました。', sourceUrl: 'https://www.suitouro.jp/', sourceLabel: '松江水燈路（松江ライトアップキャラバン） 公式', checkedAt: '2026-12-13' },
          { label: '時間', text: '点灯の時間は18時から21時までと案内されました。', sourceUrl: 'https://www.suitouro.jp/', sourceLabel: '松江水燈路（松江ライトアップキャラバン） 公式', checkedAt: '2026-12-13' },
          { label: '交通規制', text: '土・日・祝日は駐車場・無料シャトルバスの交通規制があり、17時50分から21時20分と案内されました。', sourceUrl: 'https://www.suitouro.jp/', sourceLabel: '松江水燈路（松江ライトアップキャラバン） 公式', checkedAt: '2026-12-13' },
          { label: '点灯式', text: '点灯式は9月26日18時から18時10分と案内されました。', sourceUrl: 'https://www.suitouro.jp/event', sourceLabel: '松江水燈路（松江ライトアップキャラバン） 公式', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'tosa-hojosai-kochi-2026',
    title: '土佐の豊穣祭2026 高知市会場',
    lede: '帯屋町の公園で開く入場無料の食フェス。10時開始でカツオのたたきや田舎寿司など取り分けやすい料理が中心、商店街の中なのでトイレの逃げ場も近い会場です。',
    category: 'market',
    startDate: '2026-11-07', endDate: '2026-11-08',
    venue: '東洋電化中央公園', area: 'kochi', city: '高知市',
    ageLabel: '0歳〜', price: '入場無料（事前申込不要）',
    officialUrl: 'https://yosakoi-kochi-bunkasai2026.pref.kochi.lg.jp/event.html?id=169',
    tags: ['グルメ', 'フェス', '無料', '屋外'],
    note: '高知県公式（よさこい高知文化祭2026）に「2026年11月07日(土)〜11月08日(日)」「11月7日（土）10：00～21：00、11月8日（日）10：00～18：00」「入場料：無料（事前申込不要）」と明記（2026-09-07確認）。よさこいや和太鼓・神楽のステージもあります。',
  },
  {
    slug: 'saga-balloon-fiesta-2026',
    title: '2026佐賀インターナショナルバルーンフェスタ',
    lede: '嘉瀬川河川敷を舞台にした熱気球の大会。9時のバルーンファンタジアはキャラクター気球の展示なので、早朝の競技より子連れ向きの枠です。',
    category: 'matsuri',
    startDate: '2026-10-30', endDate: '2026-11-03',
    venue: '嘉瀬川河川敷', area: 'saga', city: '佐賀市',
    ageLabel: '1歳〜', price: '公式サイトをご確認ください',
    officialUrl: 'https://www.sibf.jp/2026/outline/',
    tags: ['気球', 'まつり', '屋外', '秋'],
    note: '公式の大会概要に「2026年10月30日（金）～11月3日（火・祝）の5日間」と明記（2026-09-07確認）。スケジュールに「バルーンファンタジア（キャラクターバルーン）10月30日（金）～11月3日（火・祝）9:00」「10月31日（土）～11月3日（火・祝）18:00 夜間係留」とあります。7:00の競技フライトは早朝すぎるので、子連れなら9:00枠か15:00枠が現実的です。河川敷なのでベビーカーより抱っこ紐が無難。10月28日・29日の公式練習日は河川敷駐車場とJRバルーンさが駅が利用できません。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '会期', text: 'バルーン競技は2026年10月30日（金）から11月3日（火・祝）の5日間でした。', sourceUrl: 'https://www.sibf.jp/2026/outline/', sourceLabel: '佐賀バルーンフェスタ組織委員会（公式）', checkedAt: '2026-12-13' },
          { label: '参加機数', text: '参加機数は合計123機とされていました。', sourceUrl: 'https://www.sibf.jp/2026/outline/', sourceLabel: '佐賀バルーンフェスタ組織委員会（公式）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'fujisaki-hachimangu-reitaisai-2026',
    title: '藤崎八旛宮秋季例大祭',
    lede: '熊本の秋を代表する例大祭。見どころの随兵行列は9月20日の日中で、朝6時の御発輦より、8時半の御旅所到着や午後の還幸に合わせると子連れでも動きやすくなります。',
    category: 'matsuri',
    startDate: '2026-09-13', endDate: '2026-09-21',
    venue: '藤崎八旛宮および御道筋', area: 'kumamoto', city: '熊本市中央区',
    ageLabel: '3歳〜', price: '公式サイトをご確認ください',
    officialUrl: 'https://fujisakigu.or.jp/reitaisai/info/',
    tags: ['まつり', '神社', '屋外', '秋'],
    note: '公式に「9月13日（日）午前9時30分 総代清祓、午前10時 第一日祭」「9月20日（日）神幸式ー随兵行列」「午前6時 本宮 御発輦」「午前8時半 御旅所 御着輦」「午後4時 本宮 御還幸」「9月21日（月・敬老の日）午前零時 宮遷式、午前11時 奉賽祭」と明記（2026-09-07確認）。飾馬と大人数の勢子が至近を通るので、幼児を沿道の前列に立たせるのは避けてください。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '令和8年（2026年）',
        facts: [
          { label: '日程', text: '令和8年の例大祭の行事日程は予定として公表されていました。', sourceUrl: 'https://fujisakigu.or.jp/reitaisai/info/', sourceLabel: '藤崎八旛宮 公式', checkedAt: '2026-12-13' },
          { label: '神幸式', text: '神幸式（随兵行列）は9月20日に行われる予定と案内されていました。', sourceUrl: 'https://fujisakigu.or.jp/reitaisai/info/', sourceLabel: '藤崎八旛宮 公式', checkedAt: '2026-12-13' },
          { label: '変更', text: '日程や時間は変更になる場合があると案内されていました。', sourceUrl: 'https://fujisakigu.or.jp/reitaisai/info/', sourceLabel: '藤崎八旛宮 公式', checkedAt: '2026-12-13' },
          { label: '開門時間', text: '楼門の開門時間は、4月1日から10月15日が5時30分から18時と案内されています。', sourceUrl: 'https://fujisakigu.or.jp/reitaisai/info/', sourceLabel: '藤崎八旛宮 公式', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'kagoshima-ohara-matsuri-2026',
    title: 'おはら祭',
    lede: '鹿児島の市電通り約1,480mを踊り手が埋める秋の祭り。11月3日の本まつりは10時20分から15時25分の日中開催なので、子連れならこちらの日が確実です。',
    category: 'matsuri',
    startDate: '2026-11-02', endDate: '2026-11-03',
    venue: '高見馬場〜いづろ〜桟橋通りの電車通り', area: 'kagoshima', city: '鹿児島市',
    ageLabel: '0歳〜（夜まつりは3歳〜）', price: '沿道観覧は無料',
    officialUrl: 'https://www.kagoshima-yokanavi.jp/event/10001',
    tags: ['まつり', '踊り', '屋外', '秋'],
    note: '鹿児島市公式観光サイトに「2026年11月2日（月）～2026年11月３日（火・祝）」「11月2日（月）【夜まつり】 18：50～20：30」「11月3日（火・祝）【本まつり】10：20～15：25」と明記（2026-09-07確認）。11月2日の夜まつりは20時30分終了で乳幼児には遅めです。会場が市電通り沿いなので、市電での出入りがしやすいのが利点。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年（第75回）',
        facts: [
          { label: '日程', text: 'おはら祭は毎年11月2日・3日に天文館周辺で行われ、2026年は11月2日（月）と3日（火・祝）でした。', sourceUrl: 'https://www.kagoshima-yokanavi.jp/event/10001', sourceLabel: 'かごしま市観光ナビ（鹿児島市公式観光サイト）', checkedAt: '2026-12-13' },
          { label: '規模', text: '約1万8千人の踊り手による南九州最大の祭りと紹介されています。', sourceUrl: 'https://www.kagoshima-yokanavi.jp/event/10001', sourceLabel: 'かごしま市観光ナビ（鹿児島市公式観光サイト）', checkedAt: '2026-12-13' },
          { label: '花電車', text: 'おはら祭の前日まで、ライトアップした花電車が運行されました。', sourceUrl: 'https://www.kagoshima-yokanavi.jp/event/10001', sourceLabel: 'かごしま市観光ナビ（鹿児島市公式観光サイト）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'naha-otsunahiki-2026',
    title: '第56回那覇大綱挽まつり',
    lede: '3日間ひらかれる那覇の秋の大祭。綱挽本体は人出が非常に多いので、子連れなら奥武山総合運動公園で3日間つづく市民フェスティバルのほうが動きやすい会場です。',
    category: 'matsuri',
    startDate: '2026-10-10', endDate: '2026-10-12',
    venue: '国際通り・国道58号線・奥武山総合運動公園', area: 'okinawa', city: '那覇市',
    ageLabel: '3歳〜', price: '公式サイトをご確認ください',
    officialUrl: 'https://www.naha-navi.or.jp/magazine/2026/07/49306/',
    tags: ['まつり', '屋外', '秋', '沖縄'],
    note: '那覇市観光協会の公式サイトに「令和8年10月10日(土) ～ 12日(月)」と明記（2026-09-07確認）。10月10日は伝統芸能ナイトパレードと市民オンステージ（パレットくもじ前広場・国際通り）、10月11日は旗頭行列（国際通り）ののち那覇大綱挽（国道58号線）、市民フェスティバル（奥武山総合運動公園）は3日間開催です。綱挽本体は人出が非常に多いため、乳幼児連れには広い公園会場のほうが現実的です。',
    recurring: 'annual',
  },
  // ── 2026-09-14 週次: 発表待ちウォッチから投入 ──────────────────────────
  {
    slug: 'ashikaga-hikari-no-hana-no-niwa-2026',
    title: 'あしかがフラワーパーク 光の花の庭 2026-2027',
    lede: '花の名所として知られる園内を光で彩る、冬の長期イルミネーション。10月中旬から2月中旬まで約4か月つづき、点灯は16時半ごろからなので、夕方に入れば小さな子とも早めに帰れます。',
    category: 'illumination',
    startDate: '2026-10-17', endDate: '2027-02-14',
    venue: 'あしかがフラワーパーク', area: 'tochigi', city: '足利市',
    ageLabel: '0歳〜', price: '大人1,500円・子ども（4歳〜小学生）800円',
    officialUrl: 'https://www.ashikaga.co.jp/fee.html',
    tags: ['イルミネーション', '冬', '夜', '花'],
    note: '公式の入園料ページに「2026年10月17日～2月14日予定 【光の花の庭】」と掲載（2026-09-14確認・会期は「予定」表記）。営業は平日15:30〜20:30、土日祝15:30〜21:00で、点灯は16:30〜17:00頃。11月中旬〜1月上旬は30分延長予定。2月第3水・木と12月31日は休園です。料金は夜の部の表記で、時期により変わる場合があります。',
    recurring: 'annual',
  },
  {
    slug: 'huis-ten-bosch-starlight-million-2026',
    title: 'ハウステンボス ザ・スターライト・ミリオン 2026-2027',
    lede: '長年「光の王国」として続いてきたハウステンボスの冬イルミが、今季は新しい名前で生まれ変わります。11月上旬から2月下旬までの長い会期で、園内に泊まれば子どもの就寝時間を気にせず見られます。',
    category: 'illumination',
    startDate: '2026-11-06', endDate: '2027-02-25',
    venue: 'ハウステンボス', area: 'nagasaki', city: '佐世保市',
    ageLabel: '0歳〜', price: '公式サイトをご確認ください（入場券が必要）',
    officialUrl: 'https://www.huistenbosch.co.jp/event/illumination/',
    tags: ['イルミネーション', '冬', '夜', 'テーマパーク'],
    note: '公式イルミネーションページに「2026. 11/6 Fri.― 2027. 2/25 Thu.」と掲載（2026-09-14確認）。点灯時間と料金はこの時点で未掲載です。同時期に「ヨーロピアン・ホーリー・クリスマス」（2026年11月6日〜12月25日）も開催されます。',
    recurring: 'annual',
  },
  {
    slug: 'musashi-kyuryo-halloween-night-2026',
    title: '国営武蔵丘陵森林公園 森のハロウィンナイト（光と森のStory 第1章）',
    lede: '10月の土日祝だけ、森の公園が夕方からハロウィン仕様の光で彩られます。中学生以下は入園無料で、17時点灯なので日没後すぐに見て帰れるのが小さな子連れにはありがたい点です。',
    category: 'seasonal',
    startDate: '2026-10-11', endDate: '2026-10-31',
    venue: '国営武蔵丘陵森林公園', area: 'saitama', city: '比企郡滑川町',
    ageLabel: '0歳〜', price: '入園料 大人450円・シルバー210円・中学生以下無料',
    officialUrl: 'https://www.shinrinkoen.jp/?p=we-page-event-entry&event=591768&cat=26085&type=event',
    tags: ['ハロウィン', '秋', '夜', 'ライトアップ'],
    note: '公式イベントページに「2026年10月11日(日)～10月31日(土)の土日祝のみ」と掲載（2026-09-14確認）。開催日は10/11・12・17・18・24・25・31の7日間、点灯17:00〜20:30、雨天中止。仮装に関する注意事項があるので事前に公式で確認を。',
  },
  {
    slug: 'musashi-kyuryo-momijimi-night-2026',
    title: '国営武蔵丘陵森林公園 紅葉見ナイト（光と森のStory 第2章）',
    lede: '11月後半の約2週間、紅葉した木々をイルミネーションとライトアップで照らす夜の森歩き。点灯は16時半からで、中学生以下は入園無料。ベビーカーより抱っこ紐のほうが夜道は歩きやすいです。',
    category: 'illumination',
    startDate: '2026-11-14', endDate: '2026-11-29',
    venue: '国営武蔵丘陵森林公園', area: 'saitama', city: '比企郡滑川町',
    ageLabel: '0歳〜', price: '入園料 大人450円・シルバー210円・中学生以下無料',
    officialUrl: 'https://www.shinrinkoen.jp/?p=we-page-event-entry&event=591778&cat=26085&type=event',
    tags: ['紅葉', 'ライトアップ', '秋', '夜'],
    note: '公式イベントページに「2026年11月14日(土)～29日(日)まで」と掲載（2026-09-14確認）。点灯16:30〜20:30、雨天中止。モーリーキャッスルショーは16:30〜20:15、カエデ園ライトアップの演出は16:40〜20:10（公式イベントページ・2026-11-06確認）。料金はイベントページに記載がないため、公式の利用料金ページの入園料を記載しています。',
    recurring: 'annual',
  },
  {
    slug: 'suma-seaworld-night-aqualive-2026',
    title: '神戸須磨シーワールド ナイトアクアライブ＆ドルフィンナイトパフォーマンス',
    lede: 'シルバーウィークの4日間だけ、夜の館内を楽しめる特別企画。イルカの夜のパフォーマンスは18時半からで、15時以降に入れるトワイライトチケットを使えば昼寝のあとに出かけられます。',
    category: 'show',
    startDate: '2026-09-20', endDate: '2026-09-23',
    venue: '須磨シーワールド', area: 'hyogo', city: '神戸市須磨区',
    ageLabel: '0歳〜', price: '企画は無料（入館券が必要）。トワイライトチケット 大人2,500円・小人/幼児1,500円',
    officialUrl: 'https://www.kobesuma-seaworld.jp/guide/event/10225/',
    tags: ['水族館', 'イルカ', '夜', 'シルバーウィーク'],
    note: '公式イベントページに「2026年9月20日（日）～9月23日（水・祝）」と掲載（2026-09-14確認）。ナイトアクアライブは17:00〜閉館、ドルフィンナイトパフォーマンスは18:30〜。ハロウィン・冬の企画はこの時点で未発表です。',
  },
  // ── 2026-09-14 週次: 未カバー県の施設×季節企画 ────────────────────────
  {
    slug: 'misawa-halloween-night-museum-2026',
    title: '三沢航空科学館 ハロウィンナイトミュージアム',
    lede: '航空科学館が1日だけ夜に開く、ハロウィンの特別営業。仮装した子にはお菓子のプレゼントがあり、ライトアップされた展示機や星空観察会、発光実験のサイエンスショーも楽しめます。',
    category: 'seasonal',
    startDate: '2026-10-24', endDate: '2026-10-24',
    venue: '青森県立三沢航空科学館', area: 'aomori', city: '三沢市',
    ageLabel: '0歳〜', price: '入館券が必要（ワークショップは500円〜）',
    officialUrl: 'https://kokukagaku.jp/event/11148/',
    tags: ['ハロウィン', '夜', '室内', '科学館'],
    note: '公式イベントページに「2026ハロウィンナイトミュージアム」10/24(土) 17:00～20:00と掲載（2026-09-14確認）。昼の部（9:00〜16:30）の入館券で夜の部にも入れます。仮装した子へのお菓子は数量限定。ワークショップは「おばけランタン」500円・「ライトセーバー」700円。',
  },
  {
    slug: 'misawa-sora-no-hi-2026',
    title: '三沢空港 空の日まつり（三沢航空科学館）',
    lede: '空の日にあわせて航空科学館でひらかれる2日間の無料イベント。小学生以上はキャビンアテンダントのお仕事体験に参加でき、小さな子はマグロの一本釣りみくじやエネルギーの体験コーナーで遊べます。',
    category: 'other',
    startDate: '2026-09-26', endDate: '2026-09-27',
    venue: '青森県立三沢航空科学館', area: 'aomori', city: '三沢市',
    ageLabel: '0歳〜（CA体験は小学生以上）', price: '無料',
    officialUrl: 'https://kokukagaku.jp/event/11182/',
    tags: ['飛行機', '無料', '室内', '体験'],
    note: '公式イベントページに「令和8年9月26日(土)・27日(日)」と掲載（2026-09-14確認）。なりきりキャビンアテンダント体験は26日14:00〜・27日13:00〜で事前申込制。エネルギーのひろばは27日のみ10:00〜15:00。',
  },
  {
    slug: 'iwayama-hello-festival-2026',
    title: 'IWAYAMA HELLO FESTIVAL in ZOOMO',
    lede: '盛岡の動物公園を会場に、人と動物と自然の共存をテーマにした2日間の野外フェス。ワークショップやマーケット、飲食エリアが並び、動物園の散策とあわせて一日遊べます。',
    category: 'other',
    startDate: '2026-10-17', endDate: '2026-10-18',
    venue: '盛岡市動物公園 ZOOMO', area: 'iwate', city: '盛岡市',
    ageLabel: '0歳〜', price: '大人1,000円・小人500円',
    officialUrl: 'https://iwayama-hello-fes.com/',
    tags: ['動物園', 'フェス', '屋外', '秋'],
    note: '公式サイトに「【2026年】今年も開催！IWAYAMA HELLO FESTIVAL !!【10/17（土）〜18（日）】」と掲載（2026-09-14確認）。時間は公式に未掲載。キャンプ（1組5,000円）・ナイトツアー（5,000円）は別料金。個別の出展内容は前年分と区別しにくいため、公式で最新を確認してください。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '日程', text: '2026年は10月17日（土）・18日（日）の開催と告知されました。', sourceUrl: 'https://iwayama-hello-fes.com/', sourceLabel: 'IWAYAMA HELLO FESTIVAL 公式サイト', checkedAt: '2026-12-13' },
          { label: '子ども向け', text: 'どうぶつ運動会と獣医さんのお仕事体験は17日9：30から16：30で、参加申込は不要と告知されました。', sourceUrl: 'https://iwayama-hello-fes.com/', sourceLabel: 'IWAYAMA HELLO FESTIVAL 公式サイト', checkedAt: '2026-12-13' },
          { label: '申込', text: 'どうぶつ運動会と獣医さんのお仕事体験は参加申込不要と告知されました。', sourceUrl: 'https://iwayama-hello-fes.com/', sourceLabel: 'IWAYAMA HELLO FESTIVAL 公式サイト', checkedAt: '2026-12-13' },
          { label: '観察会', text: '昆虫博士と生き物観察会は17日・18日の13：30から14：30、トンボ池周辺で、申込不要と告知されました。', sourceUrl: 'https://iwayama-hello-fes.com/', sourceLabel: 'IWAYAMA HELLO FESTIVAL 公式サイト', checkedAt: '2026-12-13' },
          { label: '料金・年齢', text: '温度計付きコンパス作りは参加費1,100円で、対象は3歳以上と告知されました。', sourceUrl: 'https://iwayama-hello-fes.com/', sourceLabel: 'IWAYAMA HELLO FESTIVAL 公式サイト', checkedAt: '2026-12-13' },
          { label: '年齢', text: '温度計付きコンパス作りは、未就学児は保護者の同伴が必要と告知されました。', sourceUrl: 'https://iwayama-hello-fes.com/', sourceLabel: 'IWAYAMA HELLO FESTIVAL 公式サイト', checkedAt: '2026-12-13' },
          { label: '予約', text: 'ZOOMO NATURE RUNは18日限定で、予約受付数に限りがあると告知されました。', sourceUrl: 'https://iwayama-hello-fes.com/', sourceLabel: 'IWAYAMA HELLO FESTIVAL 公式サイト', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'sendai-science-museum-kinoko-2026',
    title: '仙台市科学館 第56回きのこ展',
    lede: '仙台近郊で採れたキノコ約250種類が並ぶ、半世紀以上続く秋の恒例展示。見るだけでなく写真撮影コーナーや鑑定コーナーもあり、無料で入れるので科学館のついでに立ち寄れます。',
    category: 'other',
    startDate: '2026-10-03', endDate: '2026-10-04',
    venue: '仙台市科学館', area: 'miyagi', city: '仙台市青葉区',
    ageLabel: '0歳〜', price: '無料（展示室は有料）',
    officialUrl: 'https://www.kagakukan.sendai-c.ed.jp/event_/5289/',
    tags: ['科学館', '秋', '室内', '無料'],
    note: '公式イベントページに「2026年10月3日(土)・10月4日(日)」と掲載（2026-09-14確認）。9:00〜16:00（4日は15:30まで）。',
    recurring: 'annual',
  },
  {
    slug: 'omoriyama-zoo-autumn-fureai-2026',
    title: '秋田市大森山動物園 秋の動物ふれあいフェスティバル',
    lede: 'ポニーやトナカイ、ラマが園内を行進するどうぶつパレードが目玉の秋の恒例イベント。午後には動物が園内の植物を食べる様子の観察もあり、1日で動物園の見どころをまとめて楽しめます。',
    category: 'seasonal',
    startDate: '2026-10-04', endDate: '2026-10-04',
    venue: '秋田市大森山動物園', area: 'akita', city: '秋田市',
    ageLabel: '0歳〜', price: '入園料が必要',
    officialUrl: 'https://www.city.akita.lg.jp/zoo/news/1008854/1053026.html',
    tags: ['動物園', 'パレード', '屋外', '秋'],
    note: '秋田市公式の動物園ページ（更新日 令和8年9月9日）と令和8年の年間スケジュールに10月4日開催と掲載（2026-09-14確認）。どうぶつパレード・記念撮影会は11:00〜11:40。午後の観察プログラムは各15組先着で13:15から整理券配布。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '日程', text: '2026年10月4日（日曜日）に開催すると告知されました。', sourceUrl: 'https://www.city.akita.lg.jp/zoo/news/1008854/1053026.html', sourceLabel: '秋田市（大森山動物園）公式サイト', checkedAt: '2026-12-13' },
          { label: '時間', text: 'どうぶつパレードと記念撮影会は11時から11時40分までと告知されました。', sourceUrl: 'https://www.city.akita.lg.jp/zoo/news/1008854/1053026.html', sourceLabel: '秋田市（大森山動物園）公式サイト', checkedAt: '2026-12-13' },
          { label: '雨天', text: '雨天時は大屋根広場で記念撮影会のみ実施と告知されました。', sourceUrl: 'https://www.city.akita.lg.jp/zoo/news/1008854/1053026.html', sourceLabel: '秋田市（大森山動物園）公式サイト', checkedAt: '2026-12-13' },
          { label: '整理券', text: '食欲の秋の体験は13時30分から14時までで、13時15分から各展示場で整理券を配布すると告知されました。', sourceUrl: 'https://www.city.akita.lg.jp/zoo/news/1008854/1053026.html', sourceLabel: '秋田市（大森山動物園）公式サイト', checkedAt: '2026-12-13' },
          { label: '定員', text: '食欲の秋の体験の定員は各15組（先着）と告知されました。', sourceUrl: 'https://www.city.akita.lg.jp/zoo/news/1008854/1053026.html', sourceLabel: '秋田市（大森山動物園）公式サイト', checkedAt: '2026-12-13' },
          { label: '注意', text: '動物の体調などにより、内容を変更または中止する場合があると告知されました。', sourceUrl: 'https://www.city.akita.lg.jp/zoo/news/1008854/1053026.html', sourceLabel: '秋田市（大森山動物園）公式サイト', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'yamagata-imonikai-festival-2026',
    title: '日本一の芋煮会フェスティバル',
    lede: '馬見ヶ崎川の河川敷で、山形県産の食材を使った大鍋の芋煮を振る舞う秋の名物行事。毎年、敬老の日の前日にひらかれ、朝8時半から整理券を配るので、午前中のうちに食べて帰れます。',
    category: 'matsuri',
    startDate: '2026-09-20', endDate: '2026-09-20',
    venue: '馬見ヶ崎川河川敷（双月橋付近）', area: 'yamagata', city: '山形市',
    ageLabel: '0歳〜', price: '公式サイトをご確認ください',
    officialUrl: 'https://www.city.yamagata-yamagata.lg.jp/jigyosya/miryoku/kankojoho/1017716.html',
    tags: ['まつり', 'グルメ', '屋外', '秋'],
    note: '山形市公式サイトに「令和8年9月20日（日曜日）」と掲載（2026-09-14確認）。整理券配布は8:30〜、配食は9:20頃〜。河川敷会場のため、ベビーカーより抱っこ紐が動きやすいです。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年（第38回）',
        facts: [
          { label: '日時・雨天', text: '2026年9月20日に開催され、雨天決行（荒天の場合は中止の場合あり）でした。', sourceUrl: 'https://imoni-fes.jp/event_guide/', sourceLabel: '日本一の芋煮会フェスティバル協議会 公式', checkedAt: '2026-12-13' },
          { label: '整理券', text: '整理券の配布は8時30分から始まり、なくなり次第終了でした。', sourceUrl: 'https://imoni-fes.jp/event_guide/', sourceLabel: '日本一の芋煮会フェスティバル協議会 公式', checkedAt: '2026-12-13' },
          { label: '配食数', text: '配食数量は約30,000食（予定）と案内されていました。', sourceUrl: 'https://imoni-fes.jp/event_guide/', sourceLabel: '日本一の芋煮会フェスティバル協議会 公式', checkedAt: '2026-12-13' },
          { label: '協賛', text: '整理券は、当日は700円以上の協賛または協賛チケット1枚で1枚と交換でした。', sourceUrl: 'https://imoni-fes.jp/event_guide/', sourceLabel: '日本一の芋煮会フェスティバル協議会 公式', checkedAt: '2026-12-13' },
          { label: '駐車場', text: '会場付近に駐車場はなく、指定駐車場からシャトルバスを使う案内でした。', sourceUrl: 'https://imoni-fes.jp/event_guide/place_access/', sourceLabel: '日本一の芋煮会フェスティバル協議会 公式', checkedAt: '2026-12-13' },
          { label: 'シャトルバス', text: '有料シャトルバスは片道、高校生以上300円・小中学生100円・未就学児は無料でした。', sourceUrl: 'https://imoni-fes.jp/event_guide/place_access/', sourceLabel: '日本一の芋煮会フェスティバル協議会 公式', checkedAt: '2026-12-13' },
          { label: '子ども向け', text: '会場では、かわとぴあの降雨体験ができるなどの同時開催イベントがありました。', sourceUrl: 'https://imoni-fes.jp/2026/09/30/3846/', sourceLabel: '日本一の芋煮会フェスティバル協議会 公式', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'aquamarine-halloween-2026',
    title: 'アクアマリンふくしま アクアマリンハロウィーン',
    lede: '水族館の生きもの風の衣装で参加する「ギョスプレ」のハロウィン。オリジナルのボディペイントシールや衣装の貸し出しがあり、手作り衣装で来ればキャラクターとの撮影とお菓子のプレゼントがあります。',
    category: 'seasonal',
    startDate: '2026-10-31', endDate: '2026-10-31',
    venue: 'アクアマリンふくしま', area: 'fukushima', city: 'いわき市',
    ageLabel: '0歳〜', price: '無料（入館料が必要）',
    officialUrl: 'https://www.aquamarine.or.jp/events/halloween2026/',
    tags: ['ハロウィン', '水族館', '仮装', '室内'],
    note: '公式イベントページに「2026年10月31日（土）」と掲載（2026-09-14確認）。ボディペイントシールと衣装撮影は13:00〜14:20（なくなり次第終了）、キャラクター「ごんべえ」との撮影会は15:00〜。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '日程', text: 'アクアマリンハロウィーンは2026年10月31日（土）の1日のみの開催でした。', sourceUrl: 'https://www.aquamarine.or.jp/events/halloween2026/', sourceLabel: 'アクアマリンふくしま（公式）', checkedAt: '2026-12-13' },
          { label: 'ボディペイントシール', text: 'ボディペイントシールは13時から14時20分で、無料、なくなり次第終了とされていました。', sourceUrl: 'https://www.aquamarine.or.jp/events/halloween2026/', sourceLabel: 'アクアマリンふくしま（公式）', checkedAt: '2026-12-13' },
          { label: 'シールの条件', text: 'シールは1人1枚で、その場でつける人が対象でした。', sourceUrl: 'https://www.aquamarine.or.jp/events/halloween2026/', sourceLabel: 'アクアマリンふくしま（公式）', checkedAt: '2026-12-13' },
          { label: '衣装・小物', text: '衣装や小物の貸し出しは数に限りがあるとされていました。', sourceUrl: 'https://www.aquamarine.or.jp/events/halloween2026/', sourceLabel: 'アクアマリンふくしま（公式）', checkedAt: '2026-12-13' },
          { label: 'ごんべえと撮影会', text: 'ごんべえとの撮影会は14時50分集合、15時から約15分間でした。', sourceUrl: 'https://www.aquamarine.or.jp/events/halloween2026/', sourceLabel: 'アクアマリンふくしま（公式）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'aquamarine-sanma-school-festival-2026',
    title: 'アクアマリンふくしま サンマの学校 学園祭',
    lede: '世界でも珍しいサンマ展示を持つ水族館の秋の企画。無料の「ふくしまのお魚タッチ」や試食会があり、小学5年生以上ならバックヤードでサンマのエサやりも体験できます。日程は飛び飛びなので要確認。',
    category: 'seasonal',
    startDate: '2026-09-21', endDate: '2026-10-18',
    venue: 'アクアマリンふくしま', area: 'fukushima', city: 'いわき市',
    ageLabel: '0歳〜（バックヤードツアーは小学5年生以上）', price: '入館料が必要（プログラムにより無料〜500円）',
    officialUrl: 'https://www.aquamarine.or.jp/events/sanma-schoolfestival/',
    tags: ['水族館', '体験', '室内', '秋'],
    note: '公式イベントページに「2026年9月21日（月・祝）～10月18日（日）」と掲載（2026-09-14確認）。バックヤードツアーは9/21・22、お魚タッチは10/10〜12、試食会は10/10・11の12:00〜（先着100名）、サンマ美食道場は10/18。毎日開催ではありません。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '会期', text: '「学園祭」は2026年9月21日から10月18日までの開催でした。', sourceUrl: 'https://www.aquamarine.or.jp/events/sanma-schoolfestival/', sourceLabel: 'アクアマリンふくしま 公式', checkedAt: '2026-12-13' },
          { label: 'アンコウ汁', text: '10月10日・11日の12時から、先着100名にアンコウ汁がふるまわれました。', sourceUrl: 'https://www.aquamarine.or.jp/events/sanma-schoolfestival/', sourceLabel: 'アクアマリンふくしま 公式', checkedAt: '2026-12-13' },
          { label: '整理券', text: 'アンコウ汁の整理券は9時から11時30分まで配布し、無料でした。', sourceUrl: 'https://www.aquamarine.or.jp/events/sanma-schoolfestival/', sourceLabel: 'アクアマリンふくしま 公式', checkedAt: '2026-12-13' },
          { label: '美食道場', text: '10月18日の「サンマ美食道場」は各回6名で、参加費は1名500円（現金のみ）でした。', sourceUrl: 'https://www.aquamarine.or.jp/events/sanma-schoolfestival/', sourceLabel: 'アクアマリンふくしま 公式', checkedAt: '2026-12-13' },
          { label: '炭火焼き', text: 'サンマの炭火焼は10月18日の11時30分から数量限定で、1尾500円（現金のみ）でした。', sourceUrl: 'https://www.aquamarine.or.jp/events/sanma-schoolfestival/', sourceLabel: 'アクアマリンふくしま 公式', checkedAt: '2026-12-13' },
          { label: 'お魚タッチ', text: '「ふくしまのお魚タッチ」は10月10日〜12日の10時30分と13時30分から、参加費は無料でした。', sourceUrl: 'https://www.aquamarine.or.jp/events/sanma-schoolfestival/', sourceLabel: 'アクアマリンふくしま 公式', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'fujiq-thomasland-halloween-2026',
    title: '富士急ハイランド トーマスランド HALLOWEEN PARTY！',
    lede: 'トーマスランドが秋のあいだハロウィン仕様になり、ミッションを集めるビンゴで缶バッチがもらえます。10月31日は小学生以下が主役の仮装パレードがあり、トーマスたちとのトリック・オア・トリートも楽しめます。',
    category: 'seasonal',
    startDate: '2026-09-12', endDate: '2026-11-01',
    venue: '富士急ハイランド', area: 'yamanashi', city: '富士吉田市',
    ageLabel: '0歳〜（ビンゴ・パレードは小学生以下）', price: 'ビンゴは無料（入園料等が必要）',
    officialUrl: 'https://www.fujiq.jp/event/thomasland_halloween2026.html',
    tags: ['ハロウィン', 'トーマス', 'テーマパーク', '仮装'],
    note: '公式イベントページに「2026年9月12日(土)～11月1日(日)」と掲載（2026-09-14確認）。ハロウィン版ダンスショーは9/19〜23・10/10〜12・10/31・11/1、仮装パレードは10/31の11:00〜、トリック・オア・トリートは10/31・11/1。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '会期', text: '開催期間は2026年9月12日から11月1日までと告知されました。', sourceUrl: 'https://web.archive.org/web/20260904132423/https://www.fujiq.jp/event/thomasland_halloween2026.html', sourceLabel: '富士急ハイランド 公式ページ（保存ページ）', checkedAt: '2026-12-13' },
          { label: 'ショー', text: 'ダンスショー「トーマスランド PLAY ON!」のハロウィン版が、トーマスモニュメント前で行われると告知されました。', sourceUrl: 'https://web.archive.org/web/20260904132423/https://www.fujiq.jp/event/thomasland_halloween2026.html', sourceLabel: '富士急ハイランド 公式ページ（保存ページ）', checkedAt: '2026-12-13' },
          { label: '仮装パレード', text: '10月31日11時から、小学生以下のお子様が主役の仮装パレードを開催すると告知されました。', sourceUrl: 'https://web.archive.org/web/20260904132423/https://www.fujiq.jp/event/thomasland_halloween2026.html', sourceLabel: '富士急ハイランド 公式ページ（保存ページ）', checkedAt: '2026-12-13' },
          { label: '対象', text: '仮装パレードの対象は小学生以下のお子様と告知されました。', sourceUrl: 'https://web.archive.org/web/20260904132423/https://www.fujiq.jp/event/thomasland_halloween2026.html', sourceLabel: '富士急ハイランド 公式ページ（保存ページ）', checkedAt: '2026-12-13' },
          { label: 'ビンゴ', text: 'ビンゴの景品の缶バッジは無料で、なくなり次第イベント終了と告知されました。', sourceUrl: 'https://web.archive.org/web/20260904132423/https://www.fujiq.jp/event/thomasland_halloween2026.html', sourceLabel: '富士急ハイランド 公式ページ（保存ページ）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'fuefukigawa-budou-fes-2026',
    title: 'ぶどうフェス in 笛吹川フルーツ公園',
    lede: '山梨のぶどうの季節にあわせた、体験中心の5日間。ぶどう狩りやぶどうパフェ作りに加え、入口広場にふわふわ遊具や縁日が並ぶので、果物を食べるだけでなく小さな子が体を動かして遊べます。',
    category: 'market',
    startDate: '2026-09-19', endDate: '2026-09-23',
    venue: '山梨県笛吹川フルーツ公園', area: 'yamanashi', city: '山梨市',
    ageLabel: '0歳〜（ふわふわ遊具は3歳〜小学生）', price: '入園無料・体験は有料（ぶどう収穫1組2,000円など）',
    officialUrl: 'https://fuefukigawafp.co.jp/event/%e3%81%b6%e3%81%a9%e3%81%86%e3%83%95%e3%82%a7%e3%82%b9in%e7%ac%9b%e5%90%b9%e5%b7%9d%e3%83%95%e3%83%ab%e3%83%bc%e3%83%84%e5%85%ac%e5%9c%922026/',
    tags: ['ぶどう', '味覚狩り', '屋外', '秋'],
    note: '公式イベントページ「ぶどうフェスin笛吹川フルーツ公園2026」に「9月19日（土）～23日（水・祝）」と掲載（2026-09-14確認）。10:00〜16:00。ぶどうパフェ作り1組1,000円、ふわふわ遊具15分500円、魚のつかみ取り1組2,500円。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '会期・時間', text: 'ぶどうフェスは9月19日から23日までの開催で、開催時間は10時から16時でした。', sourceUrl: 'https://fuefukigawafp.co.jp/event/%e3%81%b6%e3%81%a9%e3%81%86%e3%83%95%e3%82%a7%e3%82%b9in%e7%ac%9b%e5%90%b9%e5%b7%9d%e3%83%95%e3%83%ab%e3%83%bc%e3%83%84%e5%85%ac%e5%9c%922026/', sourceLabel: '山梨県笛吹川フルーツ公園 公式', checkedAt: '2026-12-13' },
          { label: '訳ありぶどう', text: '訳ありシャインマスカットは650g前後で1,000円、なくなり次第終了でした。', sourceUrl: 'https://fuefukigawafp.co.jp/event/%e3%81%b6%e3%81%a9%e3%81%86%e3%83%95%e3%82%a7%e3%82%b9in%e7%ac%9b%e5%90%b9%e5%b7%9d%e3%83%95%e3%83%ab%e3%83%bc%e3%83%84%e5%85%ac%e5%9c%922026/', sourceLabel: '山梨県笛吹川フルーツ公園 公式', checkedAt: '2026-12-13' },
          { label: '収穫体験の料金', text: 'ぶどうの収穫体験は1組2,000円で、シャインマスカット2房を収穫できました。', sourceUrl: 'https://fuefukigawafp.co.jp/event/%e3%81%b6%e3%81%a9%e3%81%86%e3%83%95%e3%82%a7%e3%82%b9in%e7%ac%9b%e5%90%b9%e5%b7%9d%e3%83%95%e3%83%ab%e3%83%bc%e3%83%84%e5%85%ac%e5%9c%922026/', sourceLabel: '山梨県笛吹川フルーツ公園 公式', checkedAt: '2026-12-13' },
          { label: '収穫体験の申込', text: '収穫体験は事前Web申込制でした。', sourceUrl: 'https://fuefukigawafp.co.jp/event/%e3%81%b6%e3%81%a9%e3%81%86%e3%83%95%e3%82%a7%e3%82%b9in%e7%ac%9b%e5%90%b9%e5%b7%9d%e3%83%95%e3%83%ab%e3%83%bc%e3%83%84%e5%85%ac%e5%9c%922026/', sourceLabel: '山梨県笛吹川フルーツ公園 公式', checkedAt: '2026-12-13' },
          { label: '収穫体験の雨天', text: '収穫体験は雨天でも開催され、雨具の持参をお願いしていました。', sourceUrl: 'https://fuefukigawafp.co.jp/event/%e3%81%b6%e3%81%a9%e3%81%86%e3%83%95%e3%82%a7%e3%82%b9in%e7%ac%9b%e5%90%b9%e5%b7%9d%e3%83%95%e3%83%ab%e3%83%bc%e3%83%84%e5%85%ac%e5%9c%922026/', sourceLabel: '山梨県笛吹川フルーツ公園 公式', checkedAt: '2026-12-13' },
          { label: '満員', text: '収穫体験は追加分も満員になったと案内されました。', sourceUrl: 'https://fuefukigawafp.co.jp/event/%e3%81%b6%e3%81%a9%e3%81%86%e3%83%95%e3%82%a7%e3%82%b9in%e7%ac%9b%e5%90%b9%e5%b7%9d%e3%83%95%e3%83%ab%e3%83%bc%e3%83%84%e5%85%ac%e5%9c%922026/', sourceLabel: '山梨県笛吹川フルーツ公園 公式', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'oasispark-autumn-festival-2026',
    title: '河川環境楽園 オアシスパーク 秋の楽園祭',
    lede: '9月中旬から11月初めまで、園内がハロウィン仕様のフォトスポットになる秋の企画。10月には幼児向けのハロウィンちびっこレースやスタンプラリーがあり、週末ごとに違う催しが入ります。',
    category: 'seasonal',
    startDate: '2026-09-19', endDate: '2026-11-03',
    venue: '河川環境楽園 オアシスパーク', area: 'gifu', city: '各務原市',
    ageLabel: '0歳〜', price: '入園無料・企画により一部有料',
    officialUrl: 'https://www.oasispark.co.jp/event/2026/09/12351/',
    tags: ['ハロウィン', '公園', '屋外', '秋'],
    note: '公式イベントページ「秋の楽園祭2026」に「2026.9/19(土)～11/3(火)」と掲載（2026-09-14確認）。親子ハッピーデー＆ハロウィンちびっこレースは10/17・18、ハロウィンスタンプラリーは10/24・25・31、11/1（先着800名/日）。企画ごとに日程が異なります。',
    recurring: 'annual',
  },
  {
    slug: 'legoland-halloween-party-2026',
    title: 'レゴランドでハロウィンパーティー',
    lede: 'デュプロブロック約6.2万個でつくる巨大パンプキンなど、フォトスポットが増えるレゴランドの秋。お菓子をもらえるキャンディ・ハントや未就学児向けステージがあり、仮装した小さな子が主役になれます。',
    category: 'seasonal',
    startDate: '2026-10-02', endDate: '2026-11-03',
    venue: 'レゴランド・ジャパン', area: 'aichi', city: '名古屋市港区',
    ageLabel: '0歳〜', price: '入場チケットが必要（公式サイトをご確認ください）',
    officialUrl: 'https://www.legoland.jp/operation/seasonal-events/halloween/2026/',
    tags: ['ハロウィン', 'テーマパーク', '仮装', '秋'],
    note: '公式ページ「レゴランドでハロウィンパーティー2026」に開催期間「10月2日(金)～11月3日(火・祝)」と掲載（2026-09-14確認・曜日は2026年と一致）。キャンディ・ハントは前半10/2〜10/17、後半10/18〜11/3。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '装飾', text: 'デュプロ ブロック約6.2万個で作られたジャイアントパンプキンが飾られました。', sourceUrl: 'https://www.legoland.jp/operation/seasonal-events/halloween/2026/', sourceLabel: 'レゴランド・ジャパン・リゾート公式', checkedAt: '2026-12-13' },
          { label: 'ミニフィギュア', text: 'ミニフィギュア・トレードは前半が10月2日から17日、後半が10月18日から11月3日でした。', sourceUrl: 'https://www.legoland.jp/operation/seasonal-events/halloween/2026/', sourceLabel: 'レゴランド・ジャパン・リゾート公式', checkedAt: '2026-12-13' },
          { label: 'ミニフィギュア', text: 'ミニフィギュアは各日数量限定で、なくなり次第終了でした。', sourceUrl: 'https://www.legoland.jp/operation/seasonal-events/halloween/2026/', sourceLabel: 'レゴランド・ジャパン・リゾート公式', checkedAt: '2026-12-13' },
          { label: 'キャンディ・ハント', text: 'キャンディ・ハントへの参加には、入場時に渡される参加用紙が必要でした。', sourceUrl: 'https://www.legoland.jp/operation/seasonal-events/halloween/2026/', sourceLabel: 'レゴランド・ジャパン・リゾート公式', checkedAt: '2026-12-13' },
          { label: '保護者同伴', text: 'キャンディ・ハントは、小学生以下のお子様はアレルゲンを確認できる保護者の同伴が必要でした。', sourceUrl: 'https://www.legoland.jp/operation/seasonal-events/halloween/2026/', sourceLabel: 'レゴランド・ジャパン・リゾート公式', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'tottori-sand-museum-spain-2026',
    title: '砂の美術館 第17期展示「砂で世界旅行・スペイン」',
    lede: '鳥取砂丘のそばで、世界の彫刻家がつくる巨大な砂像を見られる屋内美術館。今期はガウディ没後100年にちなんだスペインがテーマで、未就学児は無料。砂丘とセットで回りやすい立地です。',
    category: 'other',
    startDate: '2026-04-24', endDate: '2027-01-03',
    venue: '鳥取砂丘 砂の美術館', area: 'tottori', city: '鳥取市',
    ageLabel: '0歳〜', price: '一般800円・小中高生400円・未就学児無料',
    officialUrl: 'https://www.sand-museum.jp/news/17ki_k_spa/',
    tags: ['美術館', '砂像', '室内', '雨の日OK'],
    note: '公式ニュースに「2026年4月24日（金）～2027年1月3日（日）」と掲載（2026-09-14確認）。期間中無休、9:00〜18:00（最終入館17:30）。',
  },
  {
    slug: 'tokushima-zoo-night-autumn-2026',
    title: 'とくしま動物園 夜の動物園2026（秋開催）',
    lede: '秋の3日間だけ20時まで開園し、夜の動物の様子とライトアップを楽しめる企画。中学生以下は入園無料で、10月4日と12日は昼から大型の宝さがしもあるので、明るいうちから一日過ごせます。',
    category: 'seasonal',
    startDate: '2026-10-04', endDate: '2026-10-18',
    venue: 'とくしま動物園', area: 'tokushima', city: '徳島市',
    ageLabel: '0歳〜', price: '大人600円・中学生以下無料',
    officialUrl: 'https://tokushimazoo.jp/info/item.cgi?Id=55',
    tags: ['動物園', '夜', '屋外', '秋'],
    note: '公式お知らせ「夜の動物園2026を開催します」に「秋開催 令和8年10月4日（日）・12日（月：祝）・18日（日）」と掲載（2026-09-14確認）。開催は上記3日のみ。9:30〜20:00（入園19:00まで）。駐車場は普通車310円、乗り入れは18:00まで。',
    recurring: 'annual',
  },
  {
    slug: 'asutamuland-ai-mirai-lab-2026',
    title: 'あすたむらんど子ども科学館「AIと話そう！未来のくらしラボ」',
    lede: '大きく映し出されるAIエージェントと会話しながら、未来のくらしを支える科学技術にふれる期間限定の展示。子ども科学館の常設展示場にあり、公園の外遊びと組み合わせて雨の日の逃げ場にもなります。',
    category: 'other',
    startDate: '2026-09-19', endDate: '2027-03-28',
    venue: '徳島県立あすたむらんど', area: 'tokushima', city: '板野郡板野町',
    ageLabel: '0歳〜', price: '常設展示の観覧券が必要',
    officialUrl: 'https://asutamuland.jp/events/event/18572/',
    tags: ['科学館', 'AI', '室内', '雨の日OK'],
    note: '公式イベントページに「展示期間：2026/9/19～2027/3/28」と掲載（2026-09-14確認）。9:30〜16:30（12月のみ〜20:30）。',
  },
  {
    slug: 'miyazaki-science-festival-2026',
    title: '青少年のための科学の祭典2026 宮崎大会',
    lede: '宮崎科学技術館に実験や工作の体験ブースが並ぶ2日間。各ブースの体験は無料で、3歳以下は入館料もかからないため、幼児から小学生まできょうだいそろって楽しめます。',
    category: 'workshop',
    startDate: '2026-09-19', endDate: '2026-09-20',
    venue: '宮崎科学技術館', area: 'miyazaki', city: '宮崎市',
    ageLabel: '幼児〜', price: '入館料（大人550円・子ども210円・3歳以下無料）のみ',
    officialUrl: 'https://cosmoland.miyabunkyo.com/event-info/science_festival2026',
    tags: ['科学館', '実験', '室内', '雨の日OK'],
    note: '公式イベントページに「令和8年9月19日（土）、20日（日）9：30～16：00」と掲載（2026-09-14確認）。整理券は午前と午後の2回配布。2026-09-26 時点では開催後のため公式イベントページは404（削除済み）で、2027年の開催情報は公式で未確認です。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '令和8年（2026年）',
        facts: [
          { label: '日時', text: '令和8年9月19日・20日の9時30分から16時と発表されました。', sourceUrl: 'https://web.archive.org/web/20260807105503/https://cosmoland.miyabunkyo.com/event-info/science_festival2026/', sourceLabel: '宮崎科学技術館 公式ページ（保存ページ）', checkedAt: '2026-12-13' },
          { label: '参加費', text: '参加は宮崎科学技術館の入館料のみで、大人550円・子ども210円（3歳以下は無料）と発表されました。', sourceUrl: 'https://web.archive.org/web/20260807105503/https://cosmoland.miyabunkyo.com/event-info/science_festival2026/', sourceLabel: '宮崎科学技術館 公式ページ（保存ページ）', checkedAt: '2026-12-13' },
          { label: '体験', text: '各ブースの体験はすべて無料と発表されました。', sourceUrl: 'https://web.archive.org/web/20260807105503/https://cosmoland.miyabunkyo.com/event-info/science_festival2026/', sourceLabel: '宮崎科学技術館 公式ページ（保存ページ）', checkedAt: '2026-12-13' },
          { label: 'プラネタリウム', text: 'プラネタリウムの利用には別途料金が必要と発表されました。', sourceUrl: 'https://web.archive.org/web/20260807105503/https://cosmoland.miyabunkyo.com/event-info/science_festival2026/', sourceLabel: '宮崎科学技術館 公式ページ（保存ページ）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  // ── 2026-09-21 週次 ───────────────────────────────────────────────────
  {
    slug: 'sunshine-city-halloween-2026',
    title: 'サンシャインシティ FUN! FUN! HALLOWEEN 2026',
    lede: '池袋の館内をまるごと使う10月まるまる1か月のハロウィン。手作りのキャンディボックスを持っていくとお菓子がもらえる企画や、おばけのカードを集めて歩くラリーなど、小学生以下向けの参加コンテンツがそろいます。',
    category: 'seasonal',
    startDate: '2026-10-01', endDate: '2026-10-31',
    venue: 'サンシャインシティ', area: 'tokyo', city: '豊島区',
    ageLabel: '小学生以下（参加企画の対象）', price: '無料の企画が中心。キャンディBOXワークショップ100円、ハロウィン縁日 1回300円・セット券500円（いずれも現金のみ）',
    officialUrl: 'https://sunshinecity.jp/file/official/halloween/',
    tags: ['ハロウィン', '池袋', '屋内', '雨でもOK'],
    note: '公式特設ページと運営の株式会社サンシャインシティのリリース（2026年9月17日配信）に「10月1日（木）〜10月31日（土）」と掲載（2026-09-21確認）。トリックオアトリート大作戦とハロウィン縁日はアルパ1F南入口前広場で11:00〜16:00。おばけのカード図鑑は館内各所をめぐるラリーで、サンシャイン水族館・てんぼうパーク・古代オリエント博物館の当日入場券またはアクアリウムクラブ会員証を見せるとキャンディBOX用のリボンがもらえます。水族館・展望台・博物館に入る場合はそれぞれの入場料が必要です。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '会期', text: '2026年10月1日（木）から10月31日（土）の開催と発表されました。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000001158.000020364.html', sourceLabel: '株式会社サンシャインシティ（PR TIMES）', checkedAt: '2026-12-13' },
          { label: 'お菓子配布日', text: 'お菓子の詰め合わせの配布日は10月17日、18日、24日、25日、30日、31日と発表されました。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000001158.000020364.html', sourceLabel: '株式会社サンシャインシティ（PR TIMES）', checkedAt: '2026-12-13' },
          { label: '配布時間', text: '配布は各日11時から16時で、期間中お一人様1回までと発表されました。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000001158.000020364.html', sourceLabel: '株式会社サンシャインシティ（PR TIMES）', checkedAt: '2026-12-13' },
          { label: '予約', text: '事前予約や準備は不要で、来館するだけで参加できると案内されています。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000001158.000020364.html', sourceLabel: '株式会社サンシャインシティ（PR TIMES）', checkedAt: '2026-12-13' },
          { label: '入場料', text: '古代オリエント博物館などはカード図鑑ラリーの対象でも別途入場料が必要と案内されています。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000001158.000020364.html', sourceLabel: '株式会社サンシャインシティ（PR TIMES）', checkedAt: '2026-12-13' },
          { label: 'コンサート', text: '10月31日には仮装したアーティストによるコンサートが開かれると発表されました。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000001158.000020364.html', sourceLabel: '株式会社サンシャインシティ（PR TIMES）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'hitachi-kaihin-kochia-carnival-2026',
    title: '国営ひたち海浜公園 きて みて さわって コキアカーニバル',
    lede: 'みはらしの丘のコキアが色づく秋の大型イベント期間。中学生以下は入園無料で、期間中の週末には工作や陶芸体験、外遊びの催しが日付を決めて開かれます。広い園内はレンタサイクルで回れます。',
    category: 'seasonal',
    startDate: '2026-09-18', endDate: '2026-11-03',
    venue: '国営ひたち海浜公園', area: 'ibaraki', city: 'ひたちなか市',
    ageLabel: '0歳〜', price: '入園料 中学生以下無料・大人450円（10/9〜11/3の季節料金期間は大人800円）。駐車場 普通車600円',
    officialUrl: 'https://www.hitachikaihin.jp/event/kochiacarnival2026/kochia.html',
    tags: ['コキア', '公園', '秋', '屋外'],
    note: '公式イベントページに「2026年9月18日金曜日から11月3日火曜日まで」と掲載（2026-09-21確認）。運営の一般財団法人公園財団も9月16日に同じ会期を発表。期間中の主な催しは健康スポーツフェスティバル9/27、いばらき都市緑化フェスティバル10/11、海浜陶芸まつり10/17〜18、ボランティアまつり10/24、吹奏楽カーニバル10/25、海・花そとあそび11/7〜8。紅葉は公式予想で10月15日頃が見頃です。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: 'テーマ', text: 'コキア植栽20年目の秋のイベントとして「20年目のもっと特別な秋。」と案内されました。', sourceUrl: 'https://web.archive.org/web/20261007112554/https://www.hitachikaihin.jp/event/kochiacarnival2026/kochia.html', sourceLabel: '国営ひたち海浜公園 公式ページ（保存ページ）', checkedAt: '2026-12-13' },
          { label: '9/27', text: '9月27日（日）10時から15時、水のステージ周辺で健康体験イベントが開催されると案内されました。', sourceUrl: 'https://web.archive.org/web/20261007112554/https://www.hitachikaihin.jp/event/kochiacarnival2026/kochia.html', sourceLabel: '国営ひたち海浜公園 公式ページ（保存ページ）', checkedAt: '2026-12-13' },
          { label: '10/17-18', text: '10月17日・18日の10時から16時、みはらしの里周辺で陶芸にまつわるイベントが開催されると案内されました。', sourceUrl: 'https://web.archive.org/web/20261007112554/https://www.hitachikaihin.jp/event/kochiacarnival2026/kochia.html', sourceLabel: '国営ひたち海浜公園 公式ページ（保存ページ）', checkedAt: '2026-12-13' },
          { label: '10/25', text: '10月25日の10時から15時40分、水のステージで吹奏楽の演奏会とパレードが開催されると案内されました。', sourceUrl: 'https://web.archive.org/web/20261007112554/https://www.hitachikaihin.jp/event/kochiacarnival2026/kochia.html', sourceLabel: '国営ひたち海浜公園 公式ページ（保存ページ）', checkedAt: '2026-12-13' },
          { label: '11/7-8', text: '11月7日・8日の10時から15時30分、大草原・バーベキュー広場でアウトドアイベントが開催されると案内されました。', sourceUrl: 'https://web.archive.org/web/20261007112554/https://www.hitachikaihin.jp/event/kochiacarnival2026/kochia.html', sourceLabel: '国営ひたち海浜公園 公式ページ（保存ページ）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'nara-shika-tsunokiri-2026',
    title: '古式「鹿の角きり」',
    lede: '江戸時代から続く奈良公園の秋の行事。勢子が鹿を追い込み、神官が角を切り落とすまでを間近で見られます。30分おきの入れ替え制なので、子どもの集中が続く1回ぶんだけ見て切り上げることもできます。',
    category: 'seasonal',
    startDate: '2026-11-07', endDate: '2026-11-08',
    venue: '春日大社 鹿苑 角きり場', area: 'nara', city: '奈良市',
    ageLabel: '小学生〜（未就学児の扱いは公式記載なし）', price: '当日券のみ。大人（中学生以上）1,000円・こども（小学生）500円',
    officialUrl: 'https://naradeer.com/event/tsunokiri.html',
    tags: ['鹿', '奈良公園', '伝統行事', '屋外'],
    note: '奈良の鹿愛護会の公式ページに「2026年概要 11月7日(土)・8日(日)」と掲載（2026-09-21確認）。11:45〜15:00（開場11:15・最終入場14:30）、12:30から30分おきに5回の完全入れ替え制です。公式が「全席立見」「バリアフリーではありません」と明記しているので、ベビーカーや歩き始めの子連れは事前に想定を。三脚不可・ペット同伴不可、小雨決行で荒天中止。駐車場はなく、JR・近鉄奈良駅からバス「春日大社表参道」下車徒歩約7分。例年10月開催でしたが2025年から11月に変わっています。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '会期', text: '2025年の古式「鹿の角きり」は、例年の10月ではなく11月8日（土）・9日（日）に行うと案内されました。', sourceUrl: 'https://web.archive.org/web/20251219230948/https://naradeer.com/event/tsunokiri.html', sourceLabel: '奈良の鹿愛護会 公式サイト（保存ページ）', checkedAt: '2026-12-13' },
          { label: '時間', text: '開催時間は11時45分から15時（開場11時15分、最終入場14時30分）と案内されました。', sourceUrl: 'https://web.archive.org/web/20251219230948/https://naradeer.com/event/tsunokiri.html', sourceLabel: '奈良の鹿愛護会 公式サイト（保存ページ）', checkedAt: '2026-12-13' },
          { label: '料金', text: '観覧料は当日券のみで、大人（中学生以上）1,000円、こども（小学生）500円と案内されました。', sourceUrl: 'https://web.archive.org/web/20251219230948/https://naradeer.com/event/tsunokiri.html', sourceLabel: '奈良の鹿愛護会 公式サイト（保存ページ）', checkedAt: '2026-12-13' },
          { label: '雨天・観覧のきまり', text: '小雨決行・荒天中止で、完全入れ替え制・全て立見席と案内されました。', sourceUrl: 'https://web.archive.org/web/20251219230948/https://naradeer.com/event/tsunokiri.html', sourceLabel: '奈良の鹿愛護会 公式サイト（保存ページ）', checkedAt: '2026-12-13' },
          { label: '駐車場・アクセス', text: '駐車場はなく、近隣の有料駐車場を利用するよう案内されました。', sourceUrl: 'https://web.archive.org/web/20251219230948/https://naradeer.com/event/tsunokiri.html', sourceLabel: '奈良の鹿愛護会 公式サイト（保存ページ）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'suma-seaworld-halloween-2026',
    title: '神戸須磨シーワールド 水族館で楽しむハロウィン',
    lede: '10月のひと月、館内のレストランとショップがハロウィン仕様に。土日祝は仮装したキャストに声をかけるとステッカーがもらえます。シャチを見ながら食べられるブッフェに子ども向けメニューが出ます。',
    category: 'seasonal',
    startDate: '2026-10-01', endDate: '2026-10-31',
    venue: '須磨シーワールド', area: 'hyogo', city: '神戸市須磨区',
    ageLabel: '0歳〜', price: '入館券が必要。限定メニューは別料金（イルカのハロウィンサンデー1,000円ほか）',
    officialUrl: 'https://www.kobesuma-seaworld.jp/news/10273/',
    tags: ['水族館', 'ハロウィン', '屋内', '雨でもOK'],
    note: '公式お知らせ（2026年9月16日付）に「2026年10月1日(木)〜10月31日(土)」と掲載（2026-09-21確認）。子ども向けにはジャック・オー・ランタンに見立てたオムライス「kidsトリックオアトリート」がブルーオーシャンのブッフェ内に登場。10月の土日祝は対象4店舗の仮装キャストに「トリック・オア・トリート」と声をかけると限定ステッカーがもらえます。ブルーオーシャンは横幅21mのアクリル越しにシャチを見られる1階290席のブッフェ（11:00〜17:00）。レストランはいずれも入館した人のみ利用できます。クリスマス・冬の企画はこの時点で未発表です。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '期間', text: '2026年10月1日から31日まで、各レストランにハロウィン限定メニューが登場すると発表されました。', sourceUrl: 'https://www.kobesuma-seaworld.jp/news/10273/', sourceLabel: '神戸須磨シーワールド 公式', checkedAt: '2026-12-13' },
          { label: 'ステッカー', text: '10月の土・日・祝日限定で、仮装したキャストに「トリック・オア・トリート」と声をかけるとステッカーがもらえると発表されました。', sourceUrl: 'https://www.kobesuma-seaworld.jp/news/10273/', sourceLabel: '神戸須磨シーワールド 公式', checkedAt: '2026-12-13' },
          { label: '子ども向けメニュー', text: 'ブッフェに、ジャック・オー・ランタンに見立てたオムライス「kidsトリックオアトリート」が登場すると発表されました。', sourceUrl: 'https://www.kobesuma-seaworld.jp/news/10273/', sourceLabel: '神戸須磨シーワールド 公式', checkedAt: '2026-12-13' },
          { label: '席数', text: 'ブッフェレストラン「ブルーオーシャン オルカスタディアム」は290席と発表されました。', sourceUrl: 'https://www.kobesuma-seaworld.jp/news/10273/', sourceLabel: '神戸須磨シーワールド 公式', checkedAt: '2026-12-13' },
          { label: '利用条件', text: 'レストランは水族館に入館した客のみ利用できると発表されました。', sourceUrl: 'https://www.kobesuma-seaworld.jp/news/10273/', sourceLabel: '神戸須磨シーワールド 公式', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },

  {
    slug: 'seaparadise-akipara-2026',
    title: '横浜・八景島シーパラダイス 秋パラ！',
    lede: '芸術・スポーツ・学習・食欲の4テーマで組まれた秋の企画期間。5万尾のマイワシが舞うイワシイリュージョンとイルカのパフォーマンスはパス内で見られ、給餌体験は予約制で別料金です。',
    category: 'seasonal',
    startDate: '2026-10-01', endDate: '2026-11-13',
    venue: '横浜・八景島シーパラダイス', area: 'kanagawa', city: '横浜市金沢区',
    ageLabel: '0歳〜（個別プログラムに年齢制限あり）', price: 'イベント専用料金なし。アクアリゾーツパスは幼児4歳以上1,200円・小中学生2,200円・大人3,500円',
    officialUrl: 'https://www.seaparadise.co.jp/event/akipara2026autumn/index.html',
    tags: ['水族館', '秋', '体験', '横浜'],
    note: '運営の株式会社横浜八景島のリリース（2026年9月18日配信）に「2026年10月1日〜11月13日」と掲載（2026-09-21確認）。公式イベントページ側は開始日の曜日表記が2026年の暦と合わないため、日付のみを採用しています。パス内で見られるのはリニューアルした「スーパーイワシイリュージョン」とイルカのパフォーマンス「Animal Life Live！」。土日はパフォーマンス後に飼育員のレクチャータイムがあります。カピバラ・マーラのごはんタイム500円、イルカとあくしゅ＆ごはん1,000円などの給餌体験はWEB事前予約制で別料金。花火シンフォニアは10月10日・11日の20:00から。',
    recurring: 'annual',
  },
  {
    slug: 'tobu-zoo-autumn-night-zoo-2026',
    title: '東武動物公園 オータムナイトZOO 2026',
    lede: '秋の特定日だけ20時まで開園し、昼とは違う動物の姿を見られる夜の動物園。昼寝のあとにゆっくり出かけられるので、朝が弱い小さい子連れでも回しやすい日程です。',
    category: 'seasonal',
    startDate: '2026-10-10', endDate: '2026-10-12',
    venue: '東武動物公園', area: 'saitama', city: '南埼玉郡宮代町',
    ageLabel: '0歳〜', price: '通常の入園料（夜間の追加料金なし）',
    officialUrl: 'https://www.tobuzoo.com/event/13713.html',
    tags: ['動物園', '夜', '秋', '屋外'],
    note: '公式イベントページに開催日として9月19日〜23日と10月10日〜12日、時間9:30〜20:00（最終入園19:00）と掲載（2026-09-21確認）。ここでは今後の分にあたる10月10日〜12日を会期として登録しています。9月分は台風の影響で9月20日・21日の夜間営業が中止になった旨が公式に追記されました。10月10日〜12日は18:00〜20:00にホラー企画「ホラー・ザ・レジーナⅡ」を実施。ハロウィンナイトZOOとウインターイルミネーションはこの時点で未発表です。',
    recurring: 'annual',
  },
  // ── 2026-09-21 週次: 未カバー県（福岡・大分）─────────────────────────
  {
    slug: 'harmonyland-halloween-2026',
    title: 'ハーモニーランド HARMONYLAND HALLOWEEN',
    lede: 'サンリオの屋外パークが9月半ばから11月までハロウィン仕様に。仮装したキャラクターのショーと、一緒に歩けるパレードが主役です。ベビーカーで見られるエリアが公式に決まっているのが子連れには心強いところ。',
    category: 'seasonal',
    startDate: '2026-09-18', endDate: '2026-11-10',
    venue: 'ハーモニーランド', area: 'oita', city: '速見郡日出町',
    ageLabel: '0歳〜', price: 'デイパスポート3,600円・4,200円（税込／公式は2区分を併記）・4歳未満無料。ショーの最前列有料券1,000円ほか一部有料',
    officialUrl: 'https://www.harmonyland.jp/news/20776',
    tags: ['サンリオ', 'ハロウィン', 'パレード', '屋外'],
    note: '公式トピックス（掲載日2026年7月23日）に「開催期間:2026年9月18日(金)〜11月10日(火)」と明記（2026-09-21確認）。昼のライブショーは平日11:00〜ハーモニービレッジで定員約90名の当日先着。ショー会場は緑の線より後ろがベビーカー可エリアと公式にルール化されています。10:00〜10:30にスタッフへ「Trick or Treat!」と声をかけるとカードがもらえます（各日200枚限定）。夜のショーは10月11日・10月31日・11月1日など日が限られます。パスポート料金は公式が2区分を併記するだけで内訳を書いていないため、購入前に公式で確認してください。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: 'ショー参加', text: 'ハロウィーンライブショーの時間は、平日は16時から、土日祝は15時15分からと案内されました。', sourceUrl: 'https://www.harmonyland.jp/sp/halloween2026', sourceLabel: 'サンリオキャラクターパーク ハーモニーランド 公式', checkedAt: '2026-12-13' },
          { label: 'ダイコウシン', text: '新ショーに参加するには当日先着で受付し、定員は約90名と案内されました。', sourceUrl: 'https://www.harmonyland.jp/sp/halloween2026', sourceLabel: 'サンリオキャラクターパーク ハーモニーランド 公式', checkedAt: '2026-12-13' },
          { label: '仮装', text: 'ハーモニーランドでは毎日仮装で楽しめると案内されました。', sourceUrl: 'https://www.harmonyland.jp/sp/halloween2026', sourceLabel: 'サンリオキャラクターパーク ハーモニーランド 公式', checkedAt: '2026-12-13' },
          { label: '最前列', text: 'プラザステージの最前列有料券は、ショー開始30分前から数量限定で販売すると案内されました。', sourceUrl: 'https://www.harmonyland.jp/sp/halloween2026', sourceLabel: 'サンリオキャラクターパーク ハーモニーランド 公式', checkedAt: '2026-12-13' },
          { label: 'グリーティング', text: 'ファンスタジオのキャラクターグリーティングは有料・事前予約制と案内されました。', sourceUrl: 'https://www.harmonyland.jp/sp/halloween2026', sourceLabel: 'サンリオキャラクターパーク ハーモニーランド 公式', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'uminaka-halloween-photo-2026',
    title: '海の中道海浜公園 ハロウィンフォトスポット',
    lede: '広い園内5か所にハロウィンの撮影スポットが立ちます。予約も時間指定もなく入園していればいつでも撮れるので、同時期のデジタルスタンプラリーと合わせて園内を歩く口実になります。',
    category: 'seasonal',
    startDate: '2026-10-03', endDate: '2026-11-15',
    venue: '海の中道海浜公園', area: 'fukuoka', city: '福岡市東区',
    ageLabel: '0歳〜', price: '入園料のみ。15歳以上450円・中学生以下無料・65歳以上210円',
    officialUrl: 'https://uminaka-park.jp/event/art/post_535.html',
    tags: ['ハロウィン', '公園', '写真', '屋外'],
    note: '公式イベントページに「10月3日(土)〜11月15日(日)」と掲載（2026-09-21確認）。設置場所は西口園内マップ看板前・カナール・フラワーミュージアム・動物の森・Play Cafeの5か所で、Play Cafeのみ10月31日まで。同じ期間にデジタルスタンプラリー「ハロウィンフォトハント」も動いています。10月4日と10月25日は秋の都市緑化月間の無料入園日。11月1日から閉園が17:00に早まります。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '会期', text: '園内のフラワーミュージアムでは、10月3日から11月15日までハロウィン装飾が登場すると案内されていました。', sourceUrl: 'https://uminaka-park.jp/flower-festival2026/', sourceLabel: '海の中道海浜公園（国営公園）公式サイト', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'uminaka-animal-nakayoshi-2026',
    title: '海の中道海浜公園 動物なかよし広場',
    lede: '秋の土日祝だけ、動物の森のふれあい広場が開きます。リクガメやミニブタなど動きのゆっくりな動物に無料で触れられて、11時から16時と時間が長いので午前でも午後でも寄れます。',
    category: 'seasonal',
    startDate: '2026-10-03', endDate: '2026-11-08',
    venue: '海の中道海浜公園', area: 'fukuoka', city: '福岡市東区',
    ageLabel: '1歳〜小学生', price: '無料（入園料は別途。中学生以下無料・大人450円）',
    officialUrl: 'https://uminaka-park.jp/event/animal/post_401.html',
    tags: ['動物', 'ふれあい', '公園', '屋外'],
    note: '公式イベントページに「10月3日（土）〜11月8日（日）※期間中の土日祝」「11時00分〜16時00分」「動物の森（ふれあい広場）」「無料」と掲載（2026-09-21確認）。開くのは期間中の土日祝だけです。動物の体調によって時間や展示動物が変わること、混雑時は入場制限をすること、雨天中止であることも公式に明記されています。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '会期', text: '10月3日（土）から11月8日（日）の土日祝に実施されると案内されていました。', sourceUrl: 'https://uminaka-park.jp/event/animal/post_401.html', sourceLabel: '海の中道海浜公園（国営公園）公式サイト', checkedAt: '2026-12-13' },
          { label: '時間', text: '時間は11時から16時まで、場所は動物の森（ふれあい広場）と案内されていました。', sourceUrl: 'https://uminaka-park.jp/event/animal/post_401.html', sourceLabel: '海の中道海浜公園（国営公園）公式サイト', checkedAt: '2026-12-13' },
          { label: '混雑', text: '混雑時は入場制限を行う場合があると案内されていました。', sourceUrl: 'https://uminaka-park.jp/event/animal/post_401.html', sourceLabel: '海の中道海浜公園（国営公園）公式サイト', checkedAt: '2026-12-13' },
          { label: '内容', text: 'リクガメやミニブタなどの動物と自由に触れ合える広場と案内されていました。', sourceUrl: 'https://uminaka-park.jp/event/animal/post_401.html', sourceLabel: '海の中道海浜公園（国営公園）公式サイト', checkedAt: '2026-12-13' },
          { label: '注意', text: '動物の体調により、時間や展示する動物が変更になる場合があると案内されていました。', sourceUrl: 'https://uminaka-park.jp/event/animal/post_401.html', sourceLabel: '海の中道海浜公園（国営公園）公式サイト', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'uminaka-takoage-festival-2026',
    title: '海の中道海浜公園 うみなか凧揚げフェスティバル',
    lede: '大芝生広場に巨大なクジラ型のバルーンカイトが上がる2日間。観覧は無料で、500円の凧づくりワークショップは各日先着80名。レジャーシートを広げて1日過ごせます。',
    category: 'matsuri',
    startDate: '2026-10-10', endDate: '2026-10-11',
    venue: '海の中道海浜公園', area: 'fukuoka', city: '福岡市東区',
    ageLabel: '2歳〜小学生', price: '観覧無料・凧づくり500円（各日先着80名）。入園料は別途（中学生以下無料・大人450円）',
    officialUrl: 'https://uminaka-park.jp/event/sports/post_522.html',
    tags: ['凧', '広場', '屋外', '秋'],
    note: '公式イベント一覧に「10月10日（土）・11日（日）」と掲載（2026-09-21確認。2026-09-26に公式の個別ページでも同じ日程を確認）。クジラのバルーンカイトは①10:30〜12:30、②13:30〜16:00。凧づくりは10:00〜16:00で各日先着80名。会場は大芝生広場。雨天中止で、公式は風の影響でバルーンカイトが飛ばない可能性にも触れています。',
    recurring: 'annual',
  },
  {
    slug: 'hibikinada-toy-railway-2026',
    title: '響灘グリーンパーク おもちゃと模型の鉄道まつり',
    lede: '鉄道模型を自分で動かせる運転体験と、おもちゃ列車の展示が並ぶ2日間。屋内ホール開催なので天気に左右されず、参加無料。飽きたらすぐ外の広場に出られる立地です。',
    category: 'workshop',
    startDate: '2026-10-03', endDate: '2026-10-04',
    venue: '北九州市立響灘緑地／グリーンパーク', area: 'fukuoka', city: '北九州市若松区',
    ageLabel: '1歳〜小学生', price: '無料（駐車場・入園料は別途必要）',
    officialUrl: 'https://hibikinadagp.org/events/event/tetudou/',
    tags: ['鉄道', '模型', '室内', '雨でもOK'],
    note: '公式イベントページに「2026年10月3日（土）・4日（日）10:00〜16:00」「場所：都市緑化センター内イベントホール」「料金：無料（駐車場・入園料は別途必要）」と掲載（2026-09-21確認）。協力は九州大学鉄道研究同好会。雨天決行・荒天中止。',
  },
  {
    slug: 'kamogawa-seaworld-night-adventure-2026',
    title: '鴨川シーワールド 秋のナイトアドベンチャー',
    lede: '閉館後の館内を懐中電灯で回る秋だけの夜のツアー。20時スタートで所要1時間20分と遅めなので、園内ホテルに泊まる日か翌日が休みの日に向いています。4歳から参加できます。',
    category: 'other',
    startDate: '2026-10-03', endDate: '2026-10-25',
    venue: '鴨川シーワールド', area: 'chiba', city: '鴨川市',
    ageLabel: '4歳〜（3歳以下は無料）', price: '大人（高校生以上）1,800円・小人（小中学生）1,100円・幼児（4歳以上）700円・3歳以下無料',
    officialUrl: 'https://www.kamogawa-seaworld.jp/event/event_info/16014/',
    tags: ['水族館', 'ナイト', '夜', '屋内'],
    note: '公式イベントページに「2026年10月3日（土）・4日（日）・10日（土）・11日（日）・12日（月祝）・17日（土）・18日（日）・24日（土）・25日（日）合計9日間」と明記（2026-09-22確認）。連続開催ではなく、この9日だけです。20:00〜21:20の各班1時間コース（最大3班／①20:00〜②20:10〜③20:20〜）。2026年は「シャチの特別レクチャー」が新しく加わると公式に記載があります。なお公式ページに「毎年開催」の記載は無いため、開催の有無は毎年確認が必要です。',
  },
  {
    slug: 'kamogawa-seaworld-beluga-50th-2026',
    title: '鴨川シーワールド「ベルーガ50th Anniversary」記念営業',
    lede: '日本でベルーガの飼育が始まって50年の記念イヤー。2027年6月末までの長期開催で、記念映像の上映や限定メニューが期間中に入れ替わります。冬に行っても何かしらやっているのが利点です。',
    category: 'other',
    startDate: '2026-09-01', endDate: '2027-06-30',
    venue: '鴨川シーワールド', area: 'chiba', city: '鴨川市',
    ageLabel: '0歳〜', price: '記念営業そのものの追加料金は公式に記載なし（入館料が必要）。ベルーガくじ1回1,300円・2026プレミアムプレート2,800円',
    officialUrl: 'https://www.kamogawa-seaworld.jp/event/event_info/15821/',
    tags: ['水族館', '記念', '屋内', '雨でもOK'],
    note: '公式イベントページに「2026年9月1日（火）～2027年6月30日（水）まで」と明記（2026-09-22確認）。1976年の日本初のベルーガ飼育開始から50年の単発記念営業で、毎年の行事ではありません。期間中の内訳は、特別上映「おしゃべりベルーガがやってきた」が2026年9月1日〜11月30日、ベルーガくじが2026年9月18日開始。グッズ・メニューは期間を通じて追加予定と記載があります。',
  },
  {
    slug: 'enosui-eco-matsuri-2026',
    title: '新江ノ島水族館 秋だ！祭りだ！ecoまつり！',
    lede: '10月の3連休に年1回だけ開く体験型のお祭り。工作や実験が無料〜150円程度で、未就学児は保護者同伴なら参加できます。雨でも濡れない館内の体験学習館が会場です。',
    category: 'matsuri',
    startDate: '2026-10-10', endDate: '2026-10-12',
    venue: '新江ノ島水族館 なぎさの体験学習館', area: 'kanagawa', city: '藤沢市',
    ageLabel: 'どなたでも（小学生未満は保護者同伴）', price: '無料〜150円程度（現金のみ）',
    officialUrl: 'https://www.enosui.com/experienceentry.php?eid=01272',
    tags: ['水族館', 'まつり', '体験', '室内', '雨でもOK'],
    note: '公式ページに「10月10日（土）～ 10月12日（祝・月）」と記載（2026-09-22確認）。えのすいの公式イベントページは西暦を書かない形式ですが、10/10＝土・10/12＝月（祝）は2026年の暦と一致します。同ページに「今年も10月の３連休は」「年に一度！」とあり、毎年開催の行事であることが公式に確認できます。会場はなぎさの体験学習館1F発見創造ラボ。',
    recurring: 'annual',
  },
  {
    slug: 'hamura-zoo-night-tour-2026',
    title: '羽村市動物公園 夜の動物園をまわろう！ナイトツアー',
    lede: '閉園後の園内を歩いて夜の動物を見るツアー。18時20分からで小さな子でも遅くなりすぎず、入園料とは別に1人1,000円。各日とも事前申込が必要なので、思い立って当日行くことはできません。',
    category: 'other',
    startDate: '2026-10-10', endDate: '2026-10-31',
    venue: '羽村市動物公園（ヒノトントンZOO）', area: 'tokyo', city: '羽村市',
    ageLabel: '公式に年齢制限の記載なし', price: '1,000円（入園料別）',
    officialUrl: 'https://hamurazoo.jp/event/detail.html?CN=432973',
    tags: ['動物園', 'ナイト', '夜', '要予約'],
    note: '公式イベントページに「期間限定｜2026/10/10、11、17、18、24、25、31」と明記（2026-09-22確認）。通し会期ではなくこの7日だけです。時間は18:20〜20:30。「※各日ともに事前申込が必要となります。」とあり当日参加はできません。お知らせの告知タイトルが「夜の動物園をまわろう！2026ナイトツアー開催のお知らせ」と年号付きで、毎年開催の行事です。ハロウィン・クリスマスは2026年分の告知がまだありません。',
  },
  {
    slug: 'saitama-kodomo-zoo-art-festa-2026',
    title: '埼玉県こども動物自然公園 アートフェスタ2026「watch! Animal sign」',
    lede: '園内の道沿いに作品を並べる恒例のアートフェスタ。10月から年末まで約3か月と長く、紅葉の時期にも年末の帰省ついでにも寄れます。歩く道そのものが会場なので、ベビーカーでも見て回れます。',
    category: 'other',
    startDate: '2026-10-01', endDate: '2026-12-29',
    venue: '埼玉県こども動物自然公園', area: 'saitama', city: '東松山市',
    ageLabel: '0歳〜', price: 'イベント単体の料金は公式に記載なし（入園料が必要）',
    officialUrl: 'https://www.parks.or.jp/sczoo/event/009/009309.html',
    tags: ['動物園', 'アート', '秋', '冬'],
    note: '公式イベントページの開催日欄に「2026年10月1日（木曜）～2026年12月29日（火曜）」と明記（2026-09-22確認）。同ページに「今年で第14回となるアートフェスタ」とあり、毎年開催の行事であることが公式に確認できます。会場は「こどもの城からキツネザル舎への道」。この園の10〜12月のイルミネーション・クリスマス・ハロウィンは2026年分が未発表で、ナイトズー2026は9月で終了済みです。',
    recurring: 'annual',
  },
  {
    slug: 'saitama-kodomo-zoo-australia-fair-2026',
    title: '埼玉県こども動物自然公園 オーストラリアフェア2026',
    lede: 'コアラやカンガルーで知られるこの園が、オーストラリアの動物をテーマに開く週末2日間のフェア。内容の詳細は公式が「決まり次第」としているので、行く前に一度公式を見てください。',
    category: 'other',
    startDate: '2026-10-24', endDate: '2026-10-25',
    venue: '埼玉県こども動物自然公園', area: 'saitama', city: '東松山市',
    ageLabel: '0歳〜', price: 'イベント単体の料金は公式に記載なし（入園料が必要）',
    officialUrl: 'https://www.parks.or.jp/sczoo/event/009/009315.html',
    tags: ['動物園', 'コアラ', '週末'],
    note: '公式イベントページの開催日欄に「2026年10月24日（土曜）～2026年10月25日（日曜）」と明記（2026-09-22確認）。ただし本文は「詳細は決まり次第お知らせいたします。」の状態で、プログラム内容・料金は未掲載です。イベント名に年号が入る年次フェアです。',
    recurring: 'annual',
  },
  {
    slug: 'marunouchi-illumination-2026',
    title: '丸の内イルミネーション 2026',
    lede: '丸の内仲通りの街路樹が光る冬の恒例イルミネーション。11月中旬から2月半ばまでと会期が長く、東京駅から地上に出てすぐなので、ベビーカーでも段差を気にせず歩けます。',
    category: 'illumination',
    startDate: '2026-11-12', endDate: '2027-02-14',
    venue: '丸の内仲通り', area: 'tokyo', city: '千代田区',
    ageLabel: '0歳〜', price: '公式リリースに料金の記載なし（屋外のイルミネーション）',
    officialUrl: 'https://www.marunouchi.com/pickup/event/10727/',
    tags: ['イルミネーション', '冬', '東京駅', '夜'],
    note: '公式（丸の内ドットコム／三菱地所2026年9月17日付リリース）に「2026年11月12日（木）～2027年2月14日（日）」「開催場所 丸の内仲通り」と明記（2026-09-22確認）。同リリースに「今年で25回目を迎える」とあり毎年開催の行事です。点灯時間は16:00〜23:00（11/12は点灯式のため開始時刻が異なり、12月中は24:00まで点灯。11/27〜12/25は行幸通りのイルミネーションも点灯）と公式LPに掲載（2026-11-06確認）。主催は丸の内イルミネーション実行委員会。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '点灯時間', text: '12月は16時から24時まで点灯と発表されました。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000000002.000163832.html', sourceLabel: '三菱地所株式会社（PR TIMES）', checkedAt: '2026-12-13' },
          { label: '規模', text: '取付樹木は約250本の予定と発表されました。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000000002.000163832.html', sourceLabel: '三菱地所株式会社（PR TIMES）', checkedAt: '2026-12-13' },
          { label: '電球数', text: '電球は約77.5万球のシャンパンゴールド色LEDの予定と発表されました。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000000002.000163832.html', sourceLabel: '三菱地所株式会社（PR TIMES）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'kasai-aquarium-kaien-kinenbi-2026',
    title: '葛西臨海水族園 開園記念日イベント「All About MAGURO」',
    lede: '開園記念日の10月10日は入園無料。3日間まるごとマグロ尽くしで、ビンゴやクイズ、裏側探検ツアーまであります。無料の日は混むので、開園直後を狙うのが無難です。',
    category: 'other',
    startDate: '2026-10-10', endDate: '2026-10-12',
    venue: '葛西臨海水族園', area: 'tokyo', city: '江戸川区',
    ageLabel: '0歳〜（裏側探検ツアーは小学生以上・抽選）', price: '10月10日（土）は無料開園日。11日・12日は通常入園料 一般700円・中学生250円・65歳以上350円',
    officialUrl: 'https://www.tokyo-zoo.net/kasai/news/12632/index.html',
    tags: ['水族館', '無料', '記念日', '室内'],
    note: '公式ニュース（2026年9月10日付）に「10月10日（土）から12日（月・祝）の3日間行います」「開園記念日の10月10日（土）は例年どおり無料開園日です！」と明記（2026-09-22確認）。開園記念日（10月10日＝マグロの日）にちなむ毎年の行事ですが、「All About MAGURO」というテーマ名は2026年固有です。期間中の個別プログラムは、マグロでBINGO（10/10〜12）、ミニ企画展示「マグロのぞき」（10/1〜10/31・ただし10/10は閉鎖）、マグロラボ（10/11〜12）、スペシャルガイドツアー「マグロ裏側探検」（10/11〜12・抽選各回10名・小学生以上）、マグロウルトラクイズ（10/11〜12）、ミュージカル「ホヌ・バイ・ザ・シー」（10/10〜12）。公式URLは2026年3月のリニューアルで /zoo/kasai/ から /kasai/ に変わっています（旧URLは301）。休園日は水曜。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '会期', text: '2026年10月10日（土）から12日（月・祝）の開催と告知されました。', sourceUrl: 'https://www.tokyo-zoo.net/kasai/news/12632/index.html', sourceLabel: '東京ズーネット（葛西臨海水族園）', checkedAt: '2026-12-13' },
          { label: '配布数', text: '「マグロでBINGO」は各日先着3,000名と告知されました。', sourceUrl: 'https://www.tokyo-zoo.net/kasai/news/12632/index.html', sourceLabel: '東京ズーネット（葛西臨海水族園）', checkedAt: '2026-12-13' },
          { label: '配布時間', text: '「マグロでBINGO」は9時30分から17時で、配布は16時までと告知されました。', sourceUrl: 'https://www.tokyo-zoo.net/kasai/news/12632/index.html', sourceLabel: '東京ズーネット（葛西臨海水族園）', checkedAt: '2026-12-13' },
          { label: '抽選', text: 'マグロ裏側探検は小学生以上、各回10名の抽選制と告知されました。', sourceUrl: 'https://www.tokyo-zoo.net/kasai/news/12632/index.html', sourceLabel: '東京ズーネット（葛西臨海水族園）', checkedAt: '2026-12-13' },
          { label: '混雑', text: '10月10日は混雑が予想されるため、一部の展示コーナーが閉鎖されると告知されました。', sourceUrl: 'https://www.tokyo-zoo.net/kasai/news/12632/index.html', sourceLabel: '東京ズーネット（葛西臨海水族園）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'inokashira-zoo-aki-no-yonaga-2026',
    title: '井の頭自然文化園 ちょっとおでかけ 秋の夜長の自然文化園',
    lede: '2日間だけ20時まで開園を延長する夜の自然文化園。夜ならではの動物ガイドや彫刻館のナイトツアー、屋外コンサートがあります。入園は19時までなので、夕食前に寄る組み立てにすると回りやすいです。',
    category: 'other',
    startDate: '2026-11-07', endDate: '2026-11-08',
    venue: '井の頭自然文化園', area: 'tokyo', city: '武蔵野市',
    ageLabel: '0歳〜', price: '特別料金の記載なし（通常入園料 一般400円・中学生150円・65歳以上200円。小学生以下と都内在住/在学の中学生は無料）',
    officialUrl: 'https://www.tokyo-zoo.net/inokashira/news/12657/index.html',
    tags: ['動物園', '夜', '秋', 'ライトアップ'],
    note: '公式ニュース（2026年9月17日付）に「実施日　2026年11月7日（土）、8日（日）　各日20時まで開園時間を延長（入園は19時まで）」と明記（2026-09-22確認）。同ページに「今年も、夜ならではの動物ガイドのほか…」とあり毎年の行事です。動物園（本園）と水生物園の両園が対象。個別プログラムは彫刻ガイド「ちょっとナイト・ミュージアム」（11/7 18:45〜）、こもれび前コンサート「ちょっと秋風そよぐ演奏会」（11/8）、飼育係のいきものガイド・夜編（両日・時間未発表）。休園日は月曜。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '日程', text: '2026年11月7日（土）と8日（日）の開催と告知されました。', sourceUrl: 'https://www.tokyo-zoo.net/inokashira/news/12657/index.html', sourceLabel: '東京ズーネット（井の頭自然文化園）', checkedAt: '2026-12-13' },
          { label: '開園延長', text: '各日20時まで開園時間を延長し、入園は19時までと告知されました。', sourceUrl: 'https://www.tokyo-zoo.net/inokashira/news/12657/index.html', sourceLabel: '東京ズーネット（井の頭自然文化園）', checkedAt: '2026-12-13' },
          { label: '園内の移動', text: '動物園と水生物園を行き来できるのは19時までと案内されています。', sourceUrl: 'https://www.tokyo-zoo.net/inokashira/news/12657/index.html', sourceLabel: '東京ズーネット（井の頭自然文化園）', checkedAt: '2026-12-13' },
          { label: '駐車場', text: '駐車場はなく、近隣の駐車場か公共交通機関の利用が案内されています。', sourceUrl: 'https://www.tokyo-zoo.net/inokashira/news/12657/index.html', sourceLabel: '東京ズーネット（井の頭自然文化園）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'inokashira-zoo-shima-no-ikimono-haku-2026',
    title: '井の頭自然文化園 島のいきもの博―ツシマヤマネコがつなぐ島とわたしたち',
    lede: '対馬・小笠原・奄美の野生動物を守る団体が集まる2日間。スタンプラリーやぬりえ教室、変身体験など子ども向けのプログラムが並びます。芝生広場が会場なので、敷物を持っていくと過ごしやすいです。',
    category: 'other',
    startDate: '2026-10-17', endDate: '2026-10-18',
    venue: '井の頭自然文化園', area: 'tokyo', city: '武蔵野市',
    ageLabel: '0歳〜', price: '各プログラムの参加費は公式に記載なし（通常入園料 一般400円・中学生150円。小学生以下は無料）',
    officialUrl: 'https://www.tokyo-zoo.net/inokashira/news/12951/index.html',
    tags: ['動物園', '学べる', '体験', '週末'],
    note: '公式ニュース（2026年9月14日付）に「日時　2026年10月17日（土） 10時～16時／10月18日（日） 10時～15時」「場所　メイン会場　動物園（本園）芝生広場」と明記（2026-09-22確認）。同ページに「例年、「ヤマネコ祭」として対馬、小笠原諸島、奄美大島の野生動物の保全に関わる団体が一堂に会し」とあり、従来のヤマネコ祭を改称した毎年の行事です。プログラムは島のいきものスタンプラリー（両日・先着1000名）、島トーク（対馬・西表島＝10/17、小笠原・奄美＝10/18）、ヤマネコのぬりえ教室（10/17 13:30〜14:30・先着100名）、ヤマネコにだいへんしん！（両日・各日300名）、ヤマネコおはなし会（10/18 11時〜）、保全団体の展示ブース。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '時間', text: '10月17日は10時から16時、18日は10時から15時と告知されました。', sourceUrl: 'https://www.tokyo-zoo.net/inokashira/news/12951/index.html', sourceLabel: '東京ズーネット（井の頭自然文化園）', checkedAt: '2026-12-13' },
          { label: 'スタンプラリー', text: 'スタンプラリーは先着1000名と告知されました。', sourceUrl: 'https://www.tokyo-zoo.net/inokashira/news/12951/index.html', sourceLabel: '東京ズーネット（井の頭自然文化園）', checkedAt: '2026-12-13' },
          { label: 'ぬりえ教室', text: 'ヤマネコのぬりえ教室は10月17日13時30分から、先着100名と告知されました。', sourceUrl: 'https://www.tokyo-zoo.net/inokashira/news/12951/index.html', sourceLabel: '東京ズーネット（井の頭自然文化園）', checkedAt: '2026-12-13' },
          { label: '事前募集', text: 'お絵描きのワークショップは事前募集制で、応募者多数の場合は抽選と告知されました。', sourceUrl: 'https://www.tokyo-zoo.net/inokashira/news/12951/index.html', sourceLabel: '東京ズーネット（井の頭自然文化園）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'inokashira-zoo-seibow-ijinden-2026',
    title: '井の頭自然文化園 企画展「西望偉人伝」',
    lede: '彫刻家・北村西望が手がけた偉人像をたどる企画展。2027年4月まで続く長期開催で、彫刻館B館の屋内展示なので雨の日や寒い日の逃げ場になります。',
    category: 'other',
    startDate: '2026-05-29', endDate: '2027-04-04',
    venue: '井の頭自然文化園', area: 'tokyo', city: '武蔵野市',
    ageLabel: '0歳〜', price: '企画展単体の料金は公式に記載なし（通常入園料が必要）',
    officialUrl: 'https://www.tokyo-zoo.net/inokashira/events/11549/index.html',
    tags: ['動物園', '企画展', '室内', '雨でもOK'],
    note: '公式イベントページに「開催期間　2026年5月29日（金）～2027年4月4日（日）」「展示時間　9時30分〜16時30分」と明記（2026-09-22確認）。会場は動物園（本園）彫刻館B館 中央展示コーナー。単発の企画展で毎年の行事ではありません。なお公式トップに出る「9/9-4/5 Art and the Zoo vol.9 アヤ井アキコ 絵本《こうもり》原画展」は会期が2025年9月9日〜2026年4月5日で終了済みです（見出しが年を省いており誤読しやすいので注意）。',
  },
  {
    slug: 'itabashi-kodomo-zoo-park-festa-2026',
    title: '板橋こども動物園 ZOOパークフェスタ',
    lede: '年に一度の園のビッグイベント。入園無料の動物園でひらかれるので、費用をかけずに1日遊べます。荒天なら12月6日に延期されるため、前日に公式を見てから出かけてください。',
    category: 'other',
    startDate: '2026-11-15', endDate: '2026-11-15',
    venue: '板橋区立こども動物園（東板橋公園）', area: 'tokyo', city: '板橋区',
    ageLabel: '0歳〜', price: '入園無料（個別プログラムの料金は公式に記載なし）',
    officialUrl: 'https://itabashi-park-zoo.com/cat_main/%EF%BC%92%EF%BC%90%EF%BC%92%EF%BC%96%E5%B9%B4%E3%80%80ZOO%E3%83%91%E3%83%BC%E3%82%AF%E3%83%95%E3%82%A7%E3%82%B9%E3%82%BF%E3%81%AE%E3%81%8A%E7%9F%A5%E3%82%89%E3%81%9B/',
    tags: ['動物園', '無料', 'イベント', '秋'],
    note: '運営（公益財団法人ハーモニィセンター）の公式お知らせに「開催日は１１月１５日（日）です。※悪天候の場合は１２月６日（日）に延期となります」と明記（2026-09-22確認）。同ページに「年に一度の動物園のビッグイベント」とあり毎年の行事です。プログラムの詳細は後日発表とされています。園は入園無料で、休園日は月曜（祝日の場合は翌日）・12月29日〜1月3日・2月の第3火曜。開園時間は3〜11月が10:00〜16:30、12〜2月は10:00〜16:00。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '日程', text: '開催日は11月15日（日）と告知されました。', sourceUrl: 'https://itabashi-park-zoo.com/cat_main/%EF%BC%92%EF%BC%90%EF%BC%92%EF%BC%96%E5%B9%B4%E3%80%80ZOO%E3%83%91%E3%83%BC%E3%82%AF%E3%83%95%E3%82%A7%E3%82%B9%E3%82%BF%E3%81%AE%E3%81%8A%E7%9F%A5%E3%82%89%E3%81%9B/', sourceLabel: '板橋区立こども動物園', checkedAt: '2026-12-13' },
          { label: '悪天候', text: '悪天候の場合は12月6日（日）に延期と告知されました。', sourceUrl: 'https://itabashi-park-zoo.com/cat_main/%EF%BC%92%EF%BC%90%EF%BC%92%EF%BC%96%E5%B9%B4%E3%80%80ZOO%E3%83%91%E3%83%BC%E3%82%AF%E3%83%95%E3%82%A7%E3%82%B9%E3%82%BF%E3%81%AE%E3%81%8A%E7%9F%A5%E3%82%89%E3%81%9B/', sourceLabel: '板橋区立こども動物園', checkedAt: '2026-12-13' },
          { label: '乗馬', text: 'ポニー乗馬は2歳から小学6年生が対象と告知されました。', sourceUrl: 'https://itabashi-park-zoo.com/cat_main/%EF%BC%92%EF%BC%90%EF%BC%92%EF%BC%96%E5%B9%B4%E3%80%80ZOO%E3%83%91%E3%83%BC%E3%82%AF%E3%83%95%E3%82%A7%E3%82%B9%E3%82%BF%E3%81%AE%E3%81%8A%E7%9F%A5%E3%82%89%E3%81%9B/', sourceLabel: '板橋区立こども動物園', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'edogawa-shizen-zoo-aigo-shukan-2026',
    title: '江戸川区自然動物園 動物愛護週間イベント',
    lede: '動物愛護週間に合わせた1時間のおはなし会。オオアリクイとチャボについて専門学校生が話します。入園無料の動物園なので、散歩のついでに立ち寄れます。',
    category: 'other',
    startDate: '2026-09-26', endDate: '2026-09-26',
    venue: '江戸川区自然動物園（行船公園）', area: 'tokyo', city: '江戸川区',
    ageLabel: '0歳〜', price: '入園無料（イベントの参加費は公式に記載なし）',
    officialUrl: 'https://www.edogawa-kankyozaidan.jp/zoo/event/242/',
    tags: ['動物園', '無料', '学べる'],
    note: '公式イベントページに「【日　時】9月26日（土）14：00～15：00」「【場所】オオアリクイ展示場前、ふれあいコーナー」「【内容】『オオアリクイ』、『チャボ』のおはなし」と明記（2026-09-22確認）。TCA東京ECO動物海洋専門学校の学生による解説です。動物愛護週間（毎年9月20〜26日）に合わせた毎年の行事。園は入園無料、休園日は月曜（祝休日の場合は翌日）と12月29日〜1月1日。開園は10:00〜16:30（土日祝は9:30から、11〜2月は16:00まで）。なお国際レッサーパンダデーイベントは2026年9月19日付で中止が発表されています。',
    recurring: 'annual',
  },
  {
    slug: 'kumamoto-castle-oshiro-matsuri-2026',
    title: '秋のくまもとお城まつり ～いざ、前へ～（城あかり）',
    lede: '熊本城の特別公開エリアを21時まで開けて、天守前をライトアップする1か月間。令和8年熊本地震からの復興事業として行われます。夜の城は子どもにも分かりやすい見どころです。',
    category: 'illumination',
    startDate: '2026-10-02', endDate: '2026-11-01',
    venue: '熊本城 特別公開エリア', area: 'kumamoto', city: '熊本市中央区',
    ageLabel: '0歳〜', price: '有料エリア入園料が必要。高校生以上800円・小中学生300円（熊本市内在学の小中学生は免除）',
    officialUrl: 'https://castle.kumamoto-guide.jp/news/detail/1475',
    tags: ['ライトアップ', '夜', '城', '秋'],
    note: '熊本城公式お知らせ（2026年9月9日付）に「10月2日（金）から11月1日（日）まで、熊本城特別公開エリアの開園時間を延長し、特別なライトアップを実施します。」「城あかり　10月2日（金）～11月1日（日）」と明記（2026-09-22確認）。正式名称は「令和８年熊本地震復興事業　秋のくまもとお城まつり～いざ、前へ～」。期間中の単日イベントとして「熊本城　太鼓・箏・茶の和み」（10月3日・城彩苑）と「熊本城流鏑馬」（11月3日・二の丸芝生広場）があります。入園券は事前購入が推奨されています。なお旧細川刑部邸の紅葉ライトアップと「名月観賞の夕べ」は、公式イベント一覧で「復旧工事のため休止中」と表示されています。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '会期・時間', text: '2026年10月2日(金)から11月1日(日)の18:00～21:00（最終入園20:00）と案内されていました。', sourceUrl: 'https://kumamoto-guide.jp/events/detail/1236', sourceLabel: '熊本市（観光政策課）の観光サイト「熊本市観光ガイド」', checkedAt: '2026-12-13' },
          { label: '会期・時間', text: '夜間公開の利用可能時間は18:00から21:00で、最終入園は20:00と案内されていました。', sourceUrl: 'https://kumamoto-guide.jp/events/detail/1236', sourceLabel: '熊本市（観光政策課）の観光サイト「熊本市観光ガイド」', checkedAt: '2026-12-13' },
          { label: '料金', text: '熊本城特別公開エリアの入園料が必要で、高校生以上800円、小中学生300円と案内されていました。', sourceUrl: 'https://kumamoto-guide.jp/events/detail/1236', sourceLabel: '熊本市（観光政策課）の観光サイト「熊本市観光ガイド」', checkedAt: '2026-12-13' },
          { label: '料金', text: '熊本市内の小中学生と65歳以上の方は無料と案内されていました。', sourceUrl: 'https://kumamoto-guide.jp/events/detail/1236', sourceLabel: '熊本市（観光政策課）の観光サイト「熊本市観光ガイド」', checkedAt: '2026-12-13' },
          { label: '混雑', text: '混雑時は安全確保のため入園に一部制限がかかると案内されていました。', sourceUrl: 'https://kumamoto-guide.jp/events/detail/1236', sourceLabel: '熊本市（観光政策課）の観光サイト「熊本市観光ガイド」', checkedAt: '2026-12-13' },
          { label: '混雑・交通', text: '入園券の事前購入と公共交通機関の利用が呼びかけられていました。', sourceUrl: 'https://kumamoto-guide.jp/events/detail/1236', sourceLabel: '熊本市（観光政策課）の観光サイト「熊本市観光ガイド」', checkedAt: '2026-12-13' },
          { label: '内容', text: '天守閣前広場などで、プロジェクションマッピングやレーザー、サーチライト、竹あかりによる光の演出を実施すると告知されました。', sourceUrl: 'https://kumamoto-guide.jp/events/detail/1236', sourceLabel: '熊本市（観光政策課）の観光サイト「熊本市観光ガイド」', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'greenland-halloween-2026',
    title: 'グリーンランド グリーンランドハロウィン',
    lede: '九州最大級の遊園地が1か月かけてハロウィン一色になります。仮装で来ても浮かない期間で、フォトスポットや限定メニューが出ます。11月3日までと長いので週末を選びやすいです。',
    category: 'seasonal',
    startDate: '2026-10-01', endDate: '2026-11-03',
    venue: 'グリーンランド', area: 'kumamoto', city: '荒尾市',
    ageLabel: '0歳〜', price: 'イベント単体の料金は公式に記載なし（入園料・フリーパスが別途必要）',
    officialUrl: 'https://www.greenland.co.jp/park/halloween2026/',
    tags: ['遊園地', 'ハロウィン', '秋', '仮装'],
    note: '公式の2026年ハロウィン特設ページに「開催期間 : 2026/10/1  ~11/3」と明記（2026-09-22確認）。毎年開催の行事です。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '会期', text: 'グリーンランドハロウィンの開催期間は2026年10月1日から11月3日でした。', sourceUrl: 'https://web.archive.org/web/20261003190646/https://www.greenland.co.jp/park/halloween2026/', sourceLabel: 'グリーンランド 公式ページ（保存ページ）', checkedAt: '2026-12-13' },
          { label: '仮装', text: 'アトラクションは仮装のまま利用できました。', sourceUrl: 'https://web.archive.org/web/20261003190646/https://www.greenland.co.jp/park/halloween2026/', sourceLabel: 'グリーンランド 公式ページ（保存ページ）', checkedAt: '2026-12-13' },
          { label: '飲食', text: '仮装のまま園内の飲食店を利用できました。', sourceUrl: 'https://web.archive.org/web/20261003190646/https://www.greenland.co.jp/park/halloween2026/', sourceLabel: 'グリーンランド 公式ページ（保存ページ）', checkedAt: '2026-12-13' },
          { label: '持込禁止', text: '自転車やローラーブレードなど、乗ることができるものは持ち込み禁止でした。', sourceUrl: 'https://web.archive.org/web/20261003190646/https://www.greenland.co.jp/park/halloween2026/', sourceLabel: 'グリーンランド 公式ページ（保存ページ）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'motherfarm-halloween-2026',
    title: 'マザー牧場 ハロウィーン フォトラリー',
    lede: '場内4か所のハロウィンスポットを探して写真を撮るフォトラリー。台紙200円で、全部そろえるとオリジナルマグネットがもらえます。目安は約1時間なので、動物とのふれあいの合間に回せます。',
    category: 'seasonal',
    startDate: '2026-10-03', endDate: '2026-10-31',
    venue: 'マザー牧場', area: 'chiba', city: '富津市',
    ageLabel: '全年齢', price: '台紙1つ 200円（税込）※入場料別',
    officialUrl: 'https://www.motherfarm.co.jp/information/news/detail.php?CN=434779',
    tags: ['ハロウィン', '牧場', 'スタンプラリー', '屋外'],
    note: '公式に「開催期間 2026年10月3日(土)～10月31日(土)」「台紙1つ　200円（税込）」「所要時間 約1時間（フォトラリーのみを行った場合の目安時間）」と明記（2026-09-28確認）。受付は「まきば案内所」または「山の上案内所」で、受付時間は平日9:30～16:30・土日祝9:00～17:00。4か所の写真と台紙を案内所に出すとオリジナルマグネットがもらえます（台紙1枚につき1個）。対象年齢は公式に記載がありません。',
    recurring: 'annual',
  },
  {
    slug: 'echigo-park-autumn-rose-halloween-2026',
    title: '国営越後丘陵公園 秋バラとハロウィン・ハーベスト',
    lede: 'ばら園にジャック・オー・ランタンやおばけの木のフォトスポットが並ぶ秋企画。中学生以下は入園無料で、10月10日からの土日祝は20時まで開園を延ばしてライトアップするので、夕方から入る回り方もできます。',
    category: 'seasonal',
    startDate: '2026-10-03', endDate: '2026-11-03',
    venue: '国営越後丘陵公園', area: 'niigata', city: '長岡市',
    ageLabel: '全年齢', price: '入園料 大人450円・中学生以下無料（駐車場 普通車320円）',
    officialUrl: 'https://echigo-park.jp/events/schedule/rose_fes_autumn/',
    tags: ['ハロウィン', 'バラ', 'ライトアップ', '公園', '屋外'],
    note: '公式プレスリリース（令和８年９月２４日付 https://echigo-park.jp/wp-content/uploads/2026/09/260924.pdf）に「10 月 3 日（土）～11 月 3 日（火祝）の期間「秋バラとハロウィン・ハーベスト」を開催」「10 月 10 日（土）～11 月 3 日（火祝）の土日祝は、20 時まで開園時間を延長して「ハロウィン・マジック」を開催」と明記（2026-09-28確認）。会場は園内のながおか香りのばら園。10月24日（土）の夜は長岡花火ハロウィンファンタジーのチケットを持つ人が対象です。ハロウィンカラーのアンブレラスカイも登場。企画そのものの追加料金は公式に記載がありません。',
    recurring: 'annual',
  },
  {
    slug: 'nagaoka-hanabi-halloween-fantasy-2026',
    title: '長岡花火ハロウィンファンタジー',
    lede: '長岡花火財団が越後丘陵公園で打ち上げる秋の花火。18時からの打上げで、ライトアップしたハロウィン会場と合わせて楽しめます。前売りのみで未就学児は無料、小中学生500円です。',
    category: 'matsuri',
    startDate: '2026-10-24', endDate: '2026-10-24',
    venue: '国営越後丘陵公園', area: 'niigata', city: '長岡市',
    ageLabel: '全年齢', price: '大人2,500円・小中学生500円・未就学児無料（前売りのみ）',
    officialUrl: 'https://echigo-park.jp/イベント/19974/',
    tags: ['花火', 'ハロウィン', '夜', '屋外'],
    note: '公式に「2026年10月24日（土）16：30～20：00 ◇花火打上げ 18：00～」「大人2,500円 小中学生500円 未就学児無料」と明記（2026-09-28確認）。雨天決行、強風や豪雨の場合は10月25日（日）に延期または中止。主催は長岡花火財団・越後公園管理センター。チケットはコンビニ等での前売りのみです。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '会期・時間', text: '2026年10月24日（土）の16時30分から20時までの開催でした。', sourceUrl: 'https://echigo-park.jp/イベント/19974/', sourceLabel: '国営越後丘陵公園（公式）', checkedAt: '2026-12-13' },
          { label: '花火', text: '花火の打ち上げは18時から約30分の予定とされていました。', sourceUrl: 'https://echigo-park.jp/イベント/19974/', sourceLabel: '国営越後丘陵公園（公式）', checkedAt: '2026-12-13' },
          { label: '料金', text: '料金は大人2,500円、小中学生500円、未就学児は無料でした。', sourceUrl: 'https://echigo-park.jp/イベント/19974/', sourceLabel: '国営越後丘陵公園（公式）', checkedAt: '2026-12-13' },
          { label: '先着', text: 'チケットは予定枚数に達し次第終了とされていました。', sourceUrl: 'https://echigo-park.jp/イベント/19974/', sourceLabel: '国営越後丘陵公園（公式）', checkedAt: '2026-12-13' },
          { label: '雨天', text: '雨天決行で、強風や豪雨の場合は10月25日（日）に延期または中止とされていました。', sourceUrl: 'https://echigo-park.jp/イベント/19974/', sourceLabel: '国営越後丘陵公園（公式）', checkedAt: '2026-12-13' },
          { label: '駐車場', text: '駐車料金は無料ですが入場券の提示が必要で、開演直前は混雑が予想されると案内されていました。', sourceUrl: 'https://echigo-park.jp/イベント/19974/', sourceLabel: '国営越後丘陵公園（公式）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'echigo-park-doboku-festival-2026',
    title: '国営越後丘陵公園 土木フェスティバル',
    lede: '建設現場で働く車に乗ったり機械を操作したりできる1日限りの体験イベント。当日は入園無料日なので、はたらく車が好きな子の週末の行き先として気軽に選べます。',
    category: 'workshop',
    startDate: '2026-10-04', endDate: '2026-10-04',
    venue: '国営越後丘陵公園', area: 'niigata', city: '長岡市',
    ageLabel: '全年齢', price: '入園無料（駐車料は有料）',
    officialUrl: 'https://echigo-park.jp/イベント/7535/',
    tags: ['はたらく車', '体験', '無料', '屋外'],
    note: '公式に「2026年10月4日（日） 9：30～16：30」「雨天時 決行」「10月4日（日）は入園無料日（駐車料は有料）です」と明記（2026-09-28確認）。会場は緑の千畳敷と花と緑の館。「建設現場で働く車」の試乗や機械の操作体験、屋内で土木のパネル展示があります。体験ごとの料金は公式に記載がありません。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '日時・場所', text: '2026年10月4日（日）の9：30から16：30、緑の千畳敷と花と緑の館で開催と案内されていました。', sourceUrl: 'https://echigo-park.jp/%E3%82%A4%E3%83%99%E3%83%B3%E3%83%88/7535/', sourceLabel: '国営越後丘陵公園 公式サイト', checkedAt: '2026-12-13' },
          { label: '回', text: '2026年は第36回の土木フェスティバルでした。', sourceUrl: 'https://echigo-park.jp/%E3%82%A4%E3%83%99%E3%83%B3%E3%83%88/7535/', sourceLabel: '国営越後丘陵公園 公式サイト', checkedAt: '2026-12-13' },
          { label: '内容', text: '建設現場で働く車の試乗や機械の操作体験ができると案内されていました。', sourceUrl: 'https://echigo-park.jp/%E3%82%A4%E3%83%99%E3%83%B3%E3%83%88/7535/', sourceLabel: '国営越後丘陵公園 公式サイト', checkedAt: '2026-12-13' },
          { label: '料金', text: '10月4日は入園無料日で、駐車料は有料と案内されていました。', sourceUrl: 'https://echigo-park.jp/%E3%82%A4%E3%83%99%E3%83%B3%E3%83%88/7535/', sourceLabel: '国営越後丘陵公園 公式サイト', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'marinepia-ikimono-miwakeru-2026',
    title: 'マリンピア日本海 企画展示「生き物を見分ける」',
    lede: 'ヤドカリや貝、チョウチョウウオなどを見比べて違いを探す企画展示。魚のかたちパズルなど手を動かす仕掛けがあり、2月まで続くので雨の日の行き先として使えます。',
    category: 'other',
    startDate: '2026-07-18', endDate: '2027-02-23',
    venue: 'マリンピア日本海', area: 'niigata', city: '新潟市中央区',
    ageLabel: '全年齢', price: '入館料が必要（大人1,500円・小中学生600円・幼児（4歳から）200円・3歳まで無料）',
    officialUrl: 'https://www.marinepia.or.jp/event/entry-12358.html',
    tags: ['水族館', '企画展', '室内', '雨でもOK'],
    note: '公式に「開催日時： 2026年7月18日（土）～2027年2月23日（火祝） 各日9：00～17:00」「（要入館）」と明記（2026-09-28確認）。会場は本館1階 企画展示室。8〜2月の第1土曜日12:00～12:20にスタッフのガイドツアー（参加無料・要入館・各日10名先着）があります。単発の企画展です。',
  },
  {
    slug: 'sci-pia-starry-halloween-2026',
    title: '人と科学の未来館サイピア プラネタリウム「スターリーハロウィン」',
    lede: '星空とハロウィンの演出を合わせたプラネタリウム番組。10月の土日祝を中心に6日だけの投影で、3歳以上は魔女からお菓子がもらえ、小学生以下にはぬりえも配られます。',
    category: 'show',
    startDate: '2026-10-11', endDate: '2026-10-31',
    venue: '人と科学の未来館サイピア', area: 'okayama', city: '岡山市北区',
    ageLabel: '3歳〜', price: '高校生〜大人500円・3歳〜中学生300円（3歳未満は膝上観覧のみ無料）',
    officialUrl: 'https://www.sci-pia.pref.okayama.jp/planetarium/detail.aspx?servno=19373',
    tags: ['ハロウィン', 'プラネタリウム', '室内', '雨でもOK'],
    note: '公式に「開催期間 2026年10月11日(日)から2026年10月31日(土)まで」と明記（2026-09-28確認）。投影は10月11日・12日・17日・24日が15:30～、25日・31日が13:00～と15:30～。各回定員132名、対象は「どなたでも」。3歳以上に魔女からお菓子詰め合わせ、小学生以下にまちがいさがしぬりえ、仮装した人にシールの配布があります。',
    recurring: 'annual',
  },
  {
    slug: 'ikeda-zoo-halloween-2026',
    title: '池田動物園 ハロウィンフォトスポット',
    lede: '園内4か所にハロウィンの飾りつけをしたフォトスポットが出る秋の企画。10月末まで続き、期間限定のハイエナ仮装ソフトクリームも販売されます。',
    category: 'seasonal',
    startDate: '2026-09-01', endDate: '2026-10-31',
    venue: '池田動物園', area: 'okayama', city: '岡山市北区',
    ageLabel: '全年齢', price: '入園料 大人（高校生以上）1,500円・小中学生800円・3歳以上の幼児400円',
    officialUrl: 'https://ikedazoo.jp/event/2026harowinikedazoo/',
    tags: ['ハロウィン', '動物園', 'フォトスポット', '屋外'],
    note: '公式の「池田動物園のハロウィンイベント2026」ページに「ハロウィンフォトスポット（9/1～10/31）」「9月6日から10月31日までの限定販売」と明記（2026-09-28確認）。ページ掲載の写真は昨年の飾りつけで、ほかの催しは「続報をお待ちください」の段階です。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '限定メニュー', text: '9月6日から10月31日まで、ハイエナに仮装したハロウィン限定のソフトクリームが販売されました。', sourceUrl: 'https://ikedazoo.jp/news/kasou/', sourceLabel: '池田動物園 公式', checkedAt: '2026-12-13' },
          { label: '味', text: 'ハロウィン限定ソフトクリームの味は、好きな味を自由に選べました。', sourceUrl: 'https://ikedazoo.jp/news/kasou/', sourceLabel: '池田動物園 公式', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'okayama-korakuen-gensou-teien-autumn-2026',
    title: '岡山後楽園 秋の幻想庭園',
    lede: '日本三名園の岡山後楽園を夜にライトアップする秋の催し。17時から20時半までと夕食の前後に回れる時間帯で、紅葉の時期の週末をはさむ10日間の開催です。',
    category: 'illumination',
    startDate: '2026-11-20', endDate: '2026-11-29',
    venue: '岡山後楽園', area: 'okayama', city: '岡山市北区',
    ageLabel: '全年齢', price: '公式の告知ページに記載なし（入園料は公式で確認）',
    officialUrl: 'https://okayama-korakuen.jp/ibento/1303.html',
    tags: ['ライトアップ', '紅葉', '夜', '庭園'],
    note: '公式に「令和8年11月20日（金曜日）～11月29日（日曜日）」「17:00～20:30（入園は20:00まで）」と明記（2026-09-28確認）。',
    recurring: 'annual',
  },
  {
    slug: 'bihoku-park-dinosaur-nazotoki-2026',
    title: '備北丘陵公園 恐竜なぞときアドベンチャー！',
    lede: '広い公園を歩きながらキットの謎を解き、伝説の恐竜の謎を追う参加型イベント。土日祝に1月上旬まで続き、3コースあるので季節を変えて何度か通う使い方もできます。',
    category: 'workshop',
    startDate: '2026-09-12', endDate: '2027-01-11',
    venue: '備北丘陵公園', area: 'hiroshima', city: '庄原市',
    ageLabel: '全年齢', price: '1キット600円（参加者1人につき1キット・3コース同時購入1,500円）＋入園料 大人450円（小人・幼児無料）',
    officialUrl: 'https://www.bihokupark.jp/special/act/play/3048',
    tags: ['恐竜', '謎解き', '公園', '屋外', '長期開催'],
    note: '公式に「2026年9月12日（土）〜2027年1月11日（月・祝）の土日祝日、12月28日（月）～30日（水）※雨天・荒天時中止」「600円／キット ※参加者1人につき1キット購入必要 ※3コースあり」と明記（2026-09-28確認）。受付は大芝生広場の特設テントで、9・10月は10:00〜17:00（受付16:00まで。10月11日は15:00まで）、11〜1月は10:00〜16:30。公式に「小さなお子様から楽しめる謎解きイベント」とあります。入園料は公式の料金ページで確認。',
  },
  {
    slug: 'shobara-kodomo-matsuri-2026',
    title: '第23回 庄原市こどもまつり',
    lede: '地元の子育て団体が集まって開く、遊びと体験のお祭り。観覧は無料で、4時間だけの開催なので午前中に着いてお昼をはさんで回るくらいの規模感です。',
    category: 'matsuri',
    startDate: '2026-10-04', endDate: '2026-10-04',
    venue: '備北丘陵公園', area: 'hiroshima', city: '庄原市',
    ageLabel: '全年齢', price: '観覧無料（飲食・体験は有料）',
    officialUrl: 'https://www.bihokupark.jp/special/act/event/other-event/3226',
    tags: ['こどもまつり', '体験', '無料', '屋外'],
    note: '公式に「10月4日（日） 10：00〜14：00」「観覧無料／飲食・体験有料」と明記（2026-09-28確認）。会場は園内の「里山の駅 庄原 ふらり」（最寄は第5駐車場）、主催は庄原市こどもまつり実行委員会。会場での入園料の扱いは公式に記載がありません。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年（第23回）',
        facts: [
          { label: '日時', text: '10月4日（日）の10：00から14：00と案内されていました。', sourceUrl: 'https://www.bihokupark.jp/special/act/event/other-event/3226', sourceLabel: '国営備北丘陵公園 公式サイト', checkedAt: '2026-12-13' },
          { label: '場所', text: '会場は里山の駅 庄原 ふらりで、最寄りの駐車場は第5駐車場と案内されていました。', sourceUrl: 'https://www.bihokupark.jp/special/act/event/other-event/3226', sourceLabel: '国営備北丘陵公園 公式サイト', checkedAt: '2026-12-13' },
          { label: '料金', text: '観覧は無料、飲食と体験は有料と案内されていました。', sourceUrl: 'https://www.bihokupark.jp/special/act/event/other-event/3226', sourceLabel: '国営備北丘陵公園 公式サイト', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'phoenix-zoo-twilight-watcher-2026',
    title: '宮崎市フェニックス自然動物園 トワイライトZOOウォッチャー',
    lede: '閉園後の動物園を案内付きで歩く90分の夜のツアー。夜のゾウやトラの食事の時間を見られます。10月は土日の5日間で、予約制・入園料と駐車場代込みの料金です。',
    category: 'show',
    startDate: '2026-10-03', endDate: '2026-10-17',
    venue: '宮崎市フェニックス自然動物園', area: 'miyazaki', city: '宮崎市',
    ageLabel: '全年齢', price: '大人（高校生以上）2,000円・小中学生600円・未就学児無料（入園料・駐車場料金込み・要予約）',
    officialUrl: 'https://www.miyazaki-city-zoo.jp/news_t/twilightinfo/',
    tags: ['ナイトズー', '動物園', '夜', '予約制'],
    note: '公式（2026/09/23掲載「【10月分予約受付中】」）に「10月3日（土）・4日（日）」「10月10日（土）・10月11日（日）」「10月17日（土）」、時間「18:00～19:30（90分。予定）」と明記（2026-09-28確認）。1日100名（未就学児は定員外）、申し込み1件につき5名まで。未就学児は料金を払う家族の同伴が条件です。空き状況は未確認。',
    recurring: 'annual',
  },
  {
    slug: 'miyazaki-jingu-taisai-2026',
    title: '宮﨑神宮大祭（神武さま）',
    lede: '宮崎市の秋の大祭。宮﨑神宮から大淀御旅所まで、獅子舞や古代船「おきよ丸」、神武こども太鼓が市街地を練り歩く行列を沿道で見られます。',
    category: 'matsuri',
    startDate: '2026-10-31', endDate: '2026-11-01',
    venue: '宮﨑神宮〜橘通り', area: 'miyazaki', city: '宮崎市',
    ageLabel: '全年齢', price: '公式に記載なし（沿道での観覧）',
    officialUrl: 'https://www.miyazaki-cci.or.jp/miyazaki/2026/09/15/r8jimmu-festival/',
    tags: ['祭り', '行列', '秋祭り', '屋外'],
    note: '宮崎商工会議所の告知に「御神幸行列 令和８年１０月３１日（土）１３：００～１６：３０頃」「令和８年１１月　１日（日）１３：００～１６：００頃」と明記（2026-09-28確認）。順路は宮﨑神宮～江平～橘通り～中村通り～大淀御旅所。10月31日17:45～21:00は高千穂通りで「神武さま広場」（内容は調整中）。交通規制図は準備中です。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年（令和8年度）',
        facts: [
          { label: '御神幸行列', text: '御神幸行列は2026年10月31日（土）の13時から16時30分ごろと告知されました。', sourceUrl: 'https://www.miyazaki-cci.or.jp/miyazaki/2026/09/15/r8jimmu-festival/', sourceLabel: '宮崎商工会議所（公式）', checkedAt: '2026-12-13' },
          { label: '経路', text: '行列は宮﨑神宮から江平、橘通り、中村通りを通り、大淀御旅所へ向かうと告知されました。', sourceUrl: 'https://www.miyazaki-cci.or.jp/miyazaki/2026/09/15/r8jimmu-festival/', sourceLabel: '宮崎商工会議所（公式）', checkedAt: '2026-12-13' },
          { label: '神武さま広場', text: '神武さま広場は10月31日（土）の17時45分から21時、高千穂通りで開催と告知されました。', sourceUrl: 'https://www.miyazaki-cci.or.jp/miyazaki/2026/09/15/r8jimmu-festival/', sourceLabel: '宮崎商工会議所（公式）', checkedAt: '2026-12-13' },
          { label: '交通規制', text: '行列と神武さま広場の開催に伴い、交通規制が行われると告知されました。', sourceUrl: 'https://www.miyazaki-cci.or.jp/miyazaki/2026/09/15/r8jimmu-festival/', sourceLabel: '宮崎商工会議所（公式）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  // ── 2026-10-05 週次メンテ: ウォッチ会場の発表分（公式で会期を確認） ──────────
  {
    slug: 'showa-kinen-aki-no-yosanpo-2026',
    title: '国営昭和記念公園 秋の夜散歩2026',
    lede: 'かたらいのイチョウ並木・カナール・日本庭園の3か所を夜にライトアップ。イチョウ並木とカナールは公園の入園料だけで見られ、日本庭園は別に観賞券が必要です。中学生以下は入園無料。',
    category: 'seasonal',
    startDate: '2026-10-29', endDate: '2026-11-29',
    venue: '国営昭和記念公園', area: 'tokyo', city: '立川市',
    ageLabel: '全年齢', price: '公園入園料 大人450円・シルバー210円・中学生以下無料。日本庭園ライトアップ観賞券は事前販売 大人1,200円・小中学生600円、窓口券（当日）大人1,300円・小中学生700円',
    officialUrl: 'https://www.showakinen-koen.jp/autumn-night-walk/',
    tags: ['紅葉', 'ライトアップ', '夜', '屋外'],
    note: '公式「秋の夜散歩2026」に「2026年10月29日(木) - 11月29日(日)」「点灯時間 16：30〜20：30（最終入園20：30・閉園21：00）」と明記（2026-10-05確認）。会場はかたらいのイチョウ並木・日本庭園・カナール。日本庭園の観賞券に公園入園料は含まれません。同じページに前年以前の文が一部残っているので、夜間のバスや催しの時刻は来園前に公式で確認を。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '会期', text: '2026年10月29日（木）から11月29日（日）の開催と掲載されています。', sourceUrl: 'https://www.showakinen-koen.jp/autumn-night-walk/', sourceLabel: '国営昭和記念公園 公式サイト', checkedAt: '2026-12-13' },
          { label: '点灯時間', text: '点灯は16時30分から20時30分で、最終入園20時30分、閉園21時と掲載されています。', sourceUrl: 'https://www.showakinen-koen.jp/autumn-night-walk/', sourceLabel: '国営昭和記念公園 公式サイト', checkedAt: '2026-12-13' },
          { label: '未就学児', text: '未就学児は無料で、観賞券は不要と掲載されています。', sourceUrl: 'https://www.showakinen-koen.jp/autumn-night-walk/', sourceLabel: '国営昭和記念公園 公式サイト', checkedAt: '2026-12-13' },
          { label: '雨天', text: '雨天時もライトアップは実施され、雨天による払い戻しはないと案内されています。', sourceUrl: 'https://www.showakinen-koen.jp/autumn-night-walk/', sourceLabel: '国営昭和記念公園 公式サイト', checkedAt: '2026-12-13' },
          { label: '混雑', text: '繁忙期は周辺道路が大変混雑するため、公共交通機関での来園が案内されています。', sourceUrl: 'https://www.showakinen-koen.jp/autumn-night-walk/', sourceLabel: '国営昭和記念公園 公式サイト', checkedAt: '2026-12-13' },
          { label: '夜間の自転車', text: '夜間は自転車を利用できないと案内されています。', sourceUrl: 'https://www.showakinen-koen.jp/autumn-night-walk/', sourceLabel: '国営昭和記念公園 公式サイト', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'rikugien-niwamomiji-night-2026',
    title: '六義園 庭紅葉の六義園 夜間特別観賞',
    lede: '夜の六義園を18時から特別に開け、紅葉をライトアップする12日間。入園は夜間特別観賞券だけで、小学生以下は無料です。17時にいったん閉園し、最終入園は19時30分。',
    category: 'seasonal',
    startDate: '2026-11-25', endDate: '2026-12-06',
    venue: '六義園', area: 'tokyo', city: '文京区',
    ageLabel: '全年齢', price: '前売券1,000円（オンラインのみ）・当日券1,200円（オンライン・窓口）・小学生以下無料',
    officialUrl: 'https://www.tokyo-park.or.jp/park/rikugien/news/2026/rikugiengardens.html',
    tags: ['紅葉', 'ライトアップ', '夜', '庭園'],
    note: '公式に「令和 8 年 11 月 25 日(水)～12 月 6 日(日) 18時～20時30分（最終入園は19時30分まで）」「17時に一度閉園し、18時から夜間特別観賞のため再開園します」と明記（2026-10-05確認）。1日あたりの販売数に限りがあります。チケットの発売日は未発表で、決まり次第公式に載ります。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '時間', text: '夜間特別観賞は18時から20時30分で、最終入園は19時30分でした（2026年11月25日から12月6日）。', sourceUrl: 'https://www.tokyo-park.or.jp/park/rikugien/news/2026/rikugiengardens.html', sourceLabel: '東京都公園協会（六義園公式）', checkedAt: '2026-12-13' },
          { label: '閉園と再開園', text: '17時にいったん閉園し、18時から夜間特別観賞のために再開園する案内でした。', sourceUrl: 'https://www.tokyo-park.or.jp/park/rikugien/news/2026/rikugiengardens.html', sourceLabel: '東京都公園協会（六義園公式）', checkedAt: '2026-12-13' },
          { label: '料金', text: '前売券は1,000円（オンラインのみ）、当日券は1,200円（オンラインと正門窓口）、小学生以下は無料と案内されました。', sourceUrl: 'https://www.tokyo-park.or.jp/park/rikugien/news/2026/rikugiengardens.html', sourceLabel: '東京都公園協会（六義園公式）', checkedAt: '2026-12-13' },
          { label: '優先レーン', text: 'オンラインで購入すると優先レーンから入場できると案内されました。', sourceUrl: 'https://www.tokyo-park.or.jp/park/rikugien/news/2026/rikugiengardens.html', sourceLabel: '東京都公園協会（六義園公式）', checkedAt: '2026-12-13' },
          { label: '販売枚数の上限', text: '混雑防止のため、チケットの販売枚数には1日あたりの上限がありました。', sourceUrl: 'https://www.tokyo-park.or.jp/park/rikugien/news/2026/rikugiengardens.html', sourceLabel: '東京都公園協会（六義園公式）', checkedAt: '2026-12-13' },
          { label: '当日券の販売', text: '窓口の当日券は、夜間入園時間の18時から19時30分に正門窓口で現金のみの販売と案内されました。', sourceUrl: 'https://www.tokyo-park.or.jp/park/rikugien/news/2026/rikugiengardens.html', sourceLabel: '東京都公園協会（六義園公式）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'tokyo-christmas-market-shintoyosu-2026',
    title: '東京クリスマスマーケット2026 in 新豊洲',
    lede: 'ドイツのクリスマスマーケットを模した屋外イベント。2026年のメイン会場は新豊洲で、ゆりかもめ新豊洲駅から徒歩2分です。入場は有料で、小学生500円、未就学児は無料。12月24・25日は料金が上がります。',
    category: 'market',
    startDate: '2026-11-20', endDate: '2026-12-25',
    venue: '新豊洲（東京クリスマスマーケット会場）', area: 'tokyo', city: '江東区',
    ageLabel: '全年齢', price: '11/20〜12/23は大人（中学生以上）平日1,000円・土日祝1,500円、子供（小学生）500円、未就学児無料。12/24・12/25は大人2,000円、子供（小学生）1,000円、未就学児無料',
    officialUrl: 'https://tokyochristmas.net/shintoyosu/',
    tags: ['クリスマス', 'マーケット', '屋外', '夜'],
    note: '公式に「in 新豊洲 2026年11月20日(金)〜12月25日(金) 初日 16：00～21：30」「ゆりかもめ「新豊洲駅」徒歩2分」と明記（2026-10-05確認）。初日以外は11：00～21：30。2025年までの明治神宮外苑ではなく新豊洲が会場です。会場に駐車場・駐輪場はありません。事前予約チケットは10月1日に発売されています。',
    recurring: 'annual',
  },
  {
    slug: 'tokyo-christmas-market-shiba-2026',
    title: '東京クリスマスマーケット2026 in 芝公園',
    lede: '東京クリスマスマーケットの2会場目は芝公園の御成門駅前広場。都営三田線の御成門駅A6出口から徒歩1分で、夜は22時まで開いています。入場は有料で、小学生500円、未就学児は無料です。',
    category: 'market',
    startDate: '2026-12-04', endDate: '2026-12-25',
    venue: '芝公園（御成門駅前広場）', area: 'tokyo', city: '港区',
    ageLabel: '全年齢', price: '12/4〜12/23は大人（中学生以上）平日1,000円・土日1,500円、子供（小学生）500円、未就学児無料。12/24・12/25は大人2,000円、子供（小学生）1,000円、未就学児無料',
    officialUrl: 'https://tokyochristmas.net/shiba/',
    tags: ['クリスマス', 'マーケット', '屋外', '夜'],
    note: '公式に「2026年12月4日(金)〜12月25日(金) 初日 16：00～22：00」「都営三田線「御成門駅」A6出口より徒歩1分」と明記（2026-10-05確認）。初日以外は11：00～22：00。会場に駐車場・駐輪場はありません。',
    recurring: 'annual',
  },
  {
    slug: 'motherfarm-agrodome-30th-2026',
    title: 'マザー牧場 アグロドーム30周年特別イベント',
    lede: 'アグロドームの30周年を記念した特別版のシープショー。ショーは無料（入場料は別途）で、終わったあとには羊飼いの衣装で撮る記念撮影（1組1,000円）もあります。1月11日まで。',
    category: 'show',
    startDate: '2026-10-03', endDate: '2027-01-11',
    venue: 'マザー牧場', area: 'chiba', city: '富津市',
    ageLabel: '全年齢', price: 'ショーは無料（マザー牧場入場料別途）。記念撮影は1組1,000円（税込・現金のみ）',
    officialUrl: 'https://www.motherfarm.co.jp/information/news/detail.php?CN=434766',
    tags: ['牧場', '動物ショー', '羊', '周年'],
    note: '公式に「2026年10月3日（土）～2027年1月11日（月・祝）」「料金 無料 ※マザー牧場入場料別途」と明記（2026-10-05確認）。会場はアグロドーム（山の上エリア）。回数は10・11月が1日3回、12・1月が1日2回で、平日は回数が減る日があります。当日の時刻は公式で確認を。',
  },
  {
    slug: 'motherfarm-farmtour-20th-2026',
    title: 'マザー牧場 マザーファームツアー20周年 特別ロングコース',
    lede: 'マザーファームツアーの20周年を記念した約60分の特別コース。当日予約の先着制で、大人2,800円・小人1,400円（入場料は別途）。ベビーカーは持ち込めず、小人だけでは参加できません。',
    category: 'other',
    startDate: '2026-10-03', endDate: '2027-01-11',
    venue: 'マザー牧場', area: 'chiba', city: '富津市',
    ageLabel: '4歳〜', price: '大人（中学生以上）2,800円・小人1,400円（税込・マザー牧場入場料別途）',
    officialUrl: 'https://www.motherfarm.co.jp/information/news/detail.php?CN=434767',
    tags: ['牧場', '動物', 'ツアー', '周年'],
    note: '公式に「2026年10月3日（土）～2027年1月11日（月・祝）」「小人（4歳〜小学生以上）：1,400円」と明記（2026-10-05確認）。当日予約制・受付先着順、所要約60分、荒天中止。小人だけでの参加はできず、中学生以上の同伴が必要です。3歳以下の扱いは公式に記載がありません。',
  },
  {
    slug: 'tobu-zoo-winter-illumination-2026',
    title: '東武動物公園 ウインターイルミネーション2026-2027',
    lede: '10月24日から翌年2月28日まで、遊園地と動物園の一部を17時から点灯します。開催日の15時以降に買える入園券は小人（3歳〜小学生）800円。10・11月と2月は土日祝だけの開催です。',
    category: 'illumination',
    startDate: '2026-10-24', endDate: '2027-02-28',
    venue: '東武動物公園', area: 'saitama', city: '南埼玉郡宮代町',
    ageLabel: '全年齢', price: 'イルミネーション入園券（開催日の15:00から販売）大人（18歳以上）1,700円・中人（中・高校生）1,400円・小人（3歳～小学生）800円・シニア（60歳以上）1,300円',
    officialUrl: 'https://www.tobuzoo.com/event/13759.html',
    tags: ['イルミネーション', '夜', '動物園', '遊園地'],
    note: '公式に「2026年10月24日（土）～2027年2月28日（日）」「10月・11月：毎週土・日・祝日」「12月：5日(土)～31日(木) の毎日」「開催時間 17：00～20：00」と明記（2026-10-05確認）。毎日ではないので、1月・2月の開催日と休園日は公式の一覧で確認を。料金は2026年10月1日付のニュースリリースによります。',
    recurring: 'annual',
  },
  {
    slug: 'tobu-zoo-halloween-yuenchi-2026',
    title: '東武動物公園 ハロウィンゆうえんち2026',
    lede: '10月の1か月間、遊園地の乗り物がハロウィン仕様に変わります。子ども向けコースター2機種は時間限定で周回数が増え、音楽が限定版になる乗り物も。乗り物の利用は有料です。',
    category: 'seasonal',
    startDate: '2026-10-01', endDate: '2026-10-31',
    venue: '東武動物公園', area: 'saitama', city: '南埼玉郡宮代町',
    ageLabel: '全年齢', price: '公式に記載なし（アトラクションは有料・利用条件あり）',
    officialUrl: 'https://www.tobuzoo.com/event/13752.html',
    tags: ['ハロウィン', '遊園地', 'のりもの', '屋外'],
    note: '公式『ハロウィンゆうえんち2026』に「2026年10月1日（木）～10月31日（土）」と明記（2026-10-05確認）。周回数が増える時間帯や夜間運転の日は乗り物ごとに決まっています。荒天時・点検時は運休する乗り物があります。',
    recurring: 'annual',
  },
  {
    slug: 'roppongi-keyakizaka-illumination-2026',
    title: '六本木ヒルズ けやき坂イルミネーション 2026',
    lede: '六本木けやき坂通りの並木を光で飾る冬の点灯。11月5日に始まり、11月13日からは66プラザと毛利庭園の点灯、ウェストウォークのクリスマスツリーも加わります。',
    category: 'illumination',
    startDate: '2026-11-05', endDate: '2026-12-25',
    venue: '六本木けやき坂通り（六本木ヒルズ）', area: 'tokyo', city: '港区',
    ageLabel: '全年齢', price: '公式に記載なし',
    officialUrl: 'https://www.mori.co.jp/press/release/260930_2/',
    tags: ['イルミネーション', 'クリスマス', '冬', '夜'],
    note: '森ビルの2026年9月30日付リリース「CHRISTMAS HILLS 2026」に「日程：11月5日（木）～12月25日（金）時間：17:00～22:00」と明記（2026-10-05確認）。初日は点灯開始時間が異なる場合があり、混雑状況によっても変わります。特設サイトの詳細は10月22日公開予定です。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '日程と時間', text: '2025年11月4日（火）から12月25日（木）の17時から23時と発表されました。', sourceUrl: 'https://www.mori.co.jp/press/release/20250930_1/', sourceLabel: '森ビル株式会社（ニュースリリース）', checkedAt: '2026-12-13' },
          { label: '場所', text: '場所は六本木けやき坂通りなど六本木ヒルズ施設内と発表されました。', sourceUrl: 'https://www.mori.co.jp/press/release/20250930_1/', sourceLabel: '森ビル株式会社（ニュースリリース）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'roppongi-hills-christmas-market-2026',
    title: '六本木ヒルズ クリスマスマーケット 2026',
    lede: '六本木ヒルズの大屋根プラザに、ドイツのクリスマスマーケットを模した10店が並ぶ催し。クリスマス雑貨やドイツ料理の店が出て、けやき坂のイルミネーションと続けて歩けます。',
    category: 'market',
    startDate: '2026-11-21', endDate: '2026-12-25',
    venue: '六本木ヒルズ 大屋根プラザ', area: 'tokyo', city: '港区',
    ageLabel: '全年齢', price: '公式に記載なし',
    officialUrl: 'https://www.mori.co.jp/press/release/260930_2/',
    tags: ['クリスマス', 'マーケット', '冬'],
    note: '森ビルの2026年9月30日付リリースに「10店舗が並び」「日程：11月21日（土）～12月25日（金）時間：11:00～21:00場所：大屋根プラザ」と明記（2026-10-05確認）。出店の内訳は特設サイトで10月22日に公開予定です。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '会期', text: '六本木ヒルズのクリスマス企画全体（けやき坂イルミネーションなどを含む）は、2025年11月4日から12月25日の17時から23時と告知されました。クリスマスマーケット単体の時間ではありません。', sourceUrl: 'https://www.mori.co.jp/press/release/20250930_1/', sourceLabel: '森ビル（六本木ヒルズ運営）プレスリリース', checkedAt: '2026-12-13' },
          { label: '内容', text: '大屋根プラザでは本場ドイツのクリスマスを再現した毎年恒例のクリスマスマーケットを開催すると告知されました。', sourceUrl: 'https://www.mori.co.jp/press/release/20250930_1/', sourceLabel: '森ビル（六本木ヒルズ運営）プレスリリース', checkedAt: '2026-12-13' },
          { label: 'イルミネーション', text: 'けやき坂のイルミネーションは約400mの並木道をLED約93万灯が彩ると告知されました。', sourceUrl: 'https://www.mori.co.jp/press/release/20250930_1/', sourceLabel: '森ビル（六本木ヒルズ運営）プレスリリース', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'skytree-town-halloween-2026',
    title: '東京スカイツリータウン ハロウィンイベント 2026',
    lede: '東京スカイツリータウン全体で10月いっぱい続くハロウィン企画。31日には仮装して歩くファミリーパレード（無料）と、小学生以下がお菓子をもらえるTRICK or TREAT フェアがあります。',
    category: 'seasonal',
    startDate: '2026-10-01', endDate: '2026-10-31',
    venue: '東京ソラマチ', area: 'tokyo', city: '墨田区',
    ageLabel: '全年齢', price: 'ハロウィンファミリーパレードは無料（10月31日）',
    officialUrl: 'https://www.tokyo-solamachi.jp/event/2819/',
    tags: ['ハロウィン', '仮装', 'パレード', '秋'],
    note: '公式に「2026年10月1日 ～ 2026年10月31日」と明記（2026-10-05確認）。2026年9月29日付のリリースによると、ハロウィンファミリーパレードは10月31日（土）の10：30と14：30開始で、仮装して1階ソラマチひろばに集合。雨天・荒天時は内容の変更または中止、参加人数を制限する場合があります。お菓子の配布は同日10：00からで、なくなり次第終了です。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '日程', text: 'ハロウィンファミリーパレードとスタンプラリーは2026年10月31日の開催と告知されました。', sourceUrl: 'https://www.tokyo-solamachi.jp/event_campaign/20261027.pdf?v=20261027', sourceLabel: '東京ソラマチ（東京スカイツリータウン）', checkedAt: '2026-12-13' },
          { label: 'パレード', text: 'パレードは1階のソラマチひろばを出発し、ソラマチ商店街を通ると告知されました。', sourceUrl: 'https://www.tokyo-solamachi.jp/event_campaign/20261027.pdf?v=20261027', sourceLabel: '東京ソラマチ（東京スカイツリータウン）', checkedAt: '2026-12-13' },
          { label: '受付時間', text: 'スタンプラリーの受付と引換は11時から16時と告知されました。', sourceUrl: 'https://www.tokyo-solamachi.jp/event_campaign/20261027.pdf?v=20261027', sourceLabel: '東京ソラマチ（東京スカイツリータウン）', checkedAt: '2026-12-13' },
          { label: 'ペット', text: 'ハロウィンスタンプラリーはペットの参加もできると告知されました。', sourceUrl: 'https://www.tokyo-solamachi.jp/event_campaign/20261027.pdf?v=20261027', sourceLabel: '東京ソラマチ（東京スカイツリータウン）', checkedAt: '2026-12-13' },
          { label: '対象', text: 'TRICK or TREAT フェアは小学生以下限定と告知されました。', sourceUrl: 'https://www.tokyo-solamachi.jp/event_campaign/20261027.pdf?v=20261027', sourceLabel: '東京ソラマチ（東京スカイツリータウン）', checkedAt: '2026-12-13' },
          { label: '注意', text: 'TRICK or TREAT フェアのお菓子は各店舗お1人様1回限りと案内されています。', sourceUrl: 'https://www.tokyo-solamachi.jp/event_campaign/20261027.pdf?v=20261027', sourceLabel: '東京ソラマチ（東京スカイツリータウン）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'seibuen-haikara-halloween-2026',
    title: '西武園ゆうえんち ハイカラ・ハロウィン 2026',
    lede: '昭和の街並みを再現した夕日の丘商店街がハロウィンの飾りつけに変わり、パレードもハロウィン版になります。期間中は仮装のまま入園できます（顔を覆うお面などは不可）。',
    category: 'seasonal',
    startDate: '2026-10-03', endDate: '2026-10-31',
    venue: '西武園ゆうえんち', area: 'saitama', city: '所沢市',
    ageLabel: '全年齢', price: '公式に記載なし（イベントページに料金の記載なし）',
    officialUrl: 'https://www.seibuen-amusement-park.jp/event/halloween_2026/index.html',
    tags: ['ハロウィン', '仮装', 'パレード', '遊園地'],
    note: '公式に「2026年10月3日（土） ～ 31日（土）」「本イベント期間中は仮装ＯＫ！」と明記（2026-10-05確認）。パレードの時間はこのページに書かれておらず、当日のショースケジュールで確認します。顔を覆い隠す仮装やメイク、裸足などは禁止です。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '会期', text: '2025年は9月16日(火)から11月3日(月)までの開催でした。', sourceUrl: 'https://www.seibuen-amusement-park.jp/guide/halloween/index.html', sourceLabel: '西武園ゆうえんち 公式', checkedAt: '2026-12-13' },
          { label: '内容', text: 'ゲスト参加型のパレード「ハイカラ・ハロウィンパレード」を、夕日の丘商店街で開催しました。', sourceUrl: 'https://www.seibuen-amusement-park.jp/guide/halloween/index.html', sourceLabel: '西武園ゆうえんち 公式', checkedAt: '2026-12-13' },
          { label: '更衣室', text: '富士見ルーム(「富士見天望塔」入口前)が更衣室として開放されました。', sourceUrl: 'https://www.seibuen-amusement-park.jp/guide/halloween/index.html', sourceLabel: '西武園ゆうえんち 公式', checkedAt: '2026-12-13' },
          { label: '更衣室の時間', text: '更衣室の利用は、開園時間から閉園時間までと案内されました。', sourceUrl: 'https://www.seibuen-amusement-park.jp/guide/halloween/index.html', sourceLabel: '西武園ゆうえんち 公式', checkedAt: '2026-12-13' },
          { label: 'グッズ', text: 'ハロウィン限定グッズは「駄菓子 夢見堂」で販売されました。', sourceUrl: 'https://www.seibuen-amusement-park.jp/guide/halloween/index.html', sourceLabel: '西武園ゆうえんち 公式', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'seibuen-autumn-rose-festa-2026',
    title: '西武園ゆうえんち 秋のバラフェスタ 2026',
    lede: '園内のバラ園で秋のバラを見る催し。花言葉を集めるラリーのほか、日曜のガイドツアーがあり、バラ摘み体験は11月21〜23日の3日間だけ行われます。',
    category: 'seasonal',
    startDate: '2026-10-26', endDate: '2026-11-23',
    venue: '西武園ゆうえんち', area: 'saitama', city: '所沢市',
    ageLabel: '全年齢', price: '公式に記載なし（催し自体の料金の記載なし）',
    officialUrl: 'https://www.seibuen-amusement-park.jp/page.jsp?id=48353',
    tags: ['バラ', '花', '秋', '遊園地'],
    note: '公式に「2026年10月26日(月)～11月23日(月･祝)」と明記（2026-10-05確認）。バラ摘み体験は11月21日(土)・22日(日)・23日(月･祝)で定員5名、ガイドツアーは期間中の日曜11：35～（約30分間）で定員10名。演奏会・撮影会の時間は後日発表です。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '会期', text: '2025年は10月17日(金)から11月16日(日)までの開催でした。', sourceUrl: 'https://www.seibuen-amusement-park.jp/event/rosefesta2025autumn/index.html', sourceLabel: '西武園ゆうえんち 公式', checkedAt: '2026-12-13' },
          { label: '推しバラ総選挙', text: '約150品種のバラから推しのバラを選んで投票するイベントがありました。', sourceUrl: 'https://www.seibuen-amusement-park.jp/event/rosefesta2025autumn/index.html', sourceLabel: '西武園ゆうえんち 公式', checkedAt: '2026-12-13' },
          { label: 'ガイドツアー', text: 'バラエン専属ガーデナーによるガイドツアーは、11時30分から約30分、無料で参加できました。', sourceUrl: 'https://www.seibuen-amusement-park.jp/event/rosefesta2025autumn/index.html', sourceLabel: '西武園ゆうえんち 公式', checkedAt: '2026-12-13' },
          { label: 'ガイドツアーの時間', text: 'ガイドツアーは11時30分からの約30分で、ウェルカムローズタワー前に集合でした。', sourceUrl: 'https://www.seibuen-amusement-park.jp/event/rosefesta2025autumn/index.html', sourceLabel: '西武園ゆうえんち 公式', checkedAt: '2026-12-13' },
          { label: 'チケット', text: '60歳以上向けの「大人のローズチケット」は2,900円でした。', sourceUrl: 'https://www.seibuen-amusement-park.jp/event/rosefesta2025autumn/index.html', sourceLabel: '西武園ゆうえんち 公式', checkedAt: '2026-12-13' },
          { label: '開花', text: 'バラエン全体は2025年11月14日時点で5分咲きと案内されました。', sourceUrl: 'https://www.seibuen-amusement-park.jp/event/rosefesta2025autumn/index.html', sourceLabel: '西武園ゆうえんち 公式', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },

  // ── 2026-10-05 週次メンテ: 未カバーだった北海道・石川・香川 ──────────────
  {
    slug: 'maruyama-zoo-doubutsuga-exhibition-2026',
    title: '札幌市円山動物園 全道幼児・児童動物画コンクール入賞作品展示',
    lede: '子どもたちが円山動物園の動物を描いた絵のうち、入賞した8点を園内の動物園センターで見られる展示。動物を見たあとに、同じ年ごろの子の絵と見比べられます。',
    category: 'other',
    startDate: '2026-10-24', endDate: '2026-11-23',
    venue: '札幌市円山動物園', area: 'hokkaido', city: '札幌市',
    ageLabel: '全年齢', price: '公式に記載なし（展示ページに料金の記載なし）',
    officialUrl: 'https://www.city.sapporo.jp/zoo/04event/r8/081025doubutugatennji.html',
    tags: ['動物園', '作品展', '絵画', '室内'],
    note: '公式（更新日：2026年8月26日）に「10月24日（土曜日）～11月23日（月曜日）」、会場は動物園センター内情報ホール、「入賞作品8点」と明記（2026-10-05確認）。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年（第53回）',
        facts: [
          { label: '展示期間・会場', text: '入賞作品は2026年10月24日（土）から11月23日（月）まで、動物園センター内の情報ホールで展示されると発表されました。', sourceUrl: 'https://www.city.sapporo.jp/zoo/04event/r8/081025doubutugatennji.html', sourceLabel: '札幌市円山動物園（札幌市公式）', checkedAt: '2026-12-13' },
          { label: '応募・入賞数', text: '応募作品305点の中から入賞作品8点が選ばれたと発表されました。', sourceUrl: 'https://www.city.sapporo.jp/zoo/04event/r8/081025doubutugatennji.html', sourceLabel: '札幌市円山動物園（札幌市公式）', checkedAt: '2026-12-13' },
          { label: '表彰式', text: '表彰式は10月25日（日）11時から11時30分に情報ホールで行われると発表されました。', sourceUrl: 'https://www.city.sapporo.jp/zoo/04event/r8/081025doubutugatennji.html', sourceLabel: '札幌市円山動物園（札幌市公式）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'takino-kouyou-matsuri-2026',
    title: '国営滝野すずらん丘陵公園 たきの紅葉まつり2026',
    lede: 'コキアと紅葉の時期に合わせた秋の催し。色さがしビンゴや大きなホオノキの葉っぱ探しなど、歩きながら参加できる企画が期間中つづき、週末にはマルシェもあります。',
    category: 'seasonal',
    startDate: '2026-10-03', endDate: '2026-11-10',
    venue: '国営滝野すずらん丘陵公園', area: 'hokkaido', city: '札幌市',
    ageLabel: '全年齢', price: '参加無料（入園料・駐車料金は別途必要）',
    officialUrl: 'https://takinopark.com/event/kouyoumatsuri/',
    tags: ['紅葉', 'コキア', '公園', '屋外'],
    note: '公式「たきの紅葉まつり2026」に「10月3日(土)～11月10日(火)」、時間9：00～17：00、場所は園内全域、料金無料、事前申込不要と明記（2026-10-05確認）。オータムマルシェは10/17（土）・10/18（日）の10：30～15：00です。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '会期', text: '2026年は10月3日(土)から11月10日(火)の開催と案内されていました。', sourceUrl: 'https://takinopark.com/event/kouyoumatsuri/', sourceLabel: '国営滝野すずらん丘陵公園 公式サイト', checkedAt: '2026-12-13' },
          { label: '時間', text: '時間は9：00から17：00と案内されていました。', sourceUrl: 'https://takinopark.com/event/kouyoumatsuri/', sourceLabel: '国営滝野すずらん丘陵公園 公式サイト', checkedAt: '2026-12-13' },
          { label: 'コキア', text: 'コキアは3品種計4,300株が植えられ、紅葉の見頃は10月中旬から下旬と案内されていました。', sourceUrl: 'https://takinopark.com/event/kouyoumatsuri/', sourceLabel: '国営滝野すずらん丘陵公園 公式サイト', checkedAt: '2026-12-13' },
          { label: 'ハロウィン', text: '園内のハロウィン展示は、強風などで休止する場合があると案内されていました。', sourceUrl: 'https://takinopark.com/event/kouyoumatsuri/', sourceLabel: '国営滝野すずらん丘陵公園 公式サイト', checkedAt: '2026-12-13' },
          { label: '虹', text: 'アシリベツの滝の虹は10月の晴天日の朝に限られ、必ず見られるとは限らないと案内されていました。', sourceUrl: 'https://takinopark.com/event/kouyoumatsuri/', sourceLabel: '国営滝野すずらん丘陵公園 公式サイト', checkedAt: '2026-12-13' },
          { label: 'アクセス', text: 'アシリベツの滝へは渓流口駐車場から片道徒歩30分と案内されていました。', sourceUrl: 'https://takinopark.com/event/kouyoumatsuri/', sourceLabel: '国営滝野すずらん丘陵公園 公式サイト', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'munich-christmas-market-sapporo-2026',
    title: '2026 ミュンヘン・クリスマス市 in Sapporo',
    lede: '札幌の姉妹都市ミュンヘンにちなんだクリスマスマーケット。大通公園に雑貨や料理の店が並び、同じ時期のホワイトイルミネーションと続けて歩けます。',
    category: 'market',
    startDate: '2026-11-20', endDate: '2026-12-25',
    venue: '大通公園1丁目・2丁目', area: 'hokkaido', city: '札幌市',
    ageLabel: '全年齢', price: '公式に記載なし',
    officialUrl: 'https://www.sapporo.travel/white-illumination/event/munich/',
    tags: ['クリスマス', 'マーケット', '冬', '屋外'],
    note: '公式に「2026年11月20日（金）～12月25日（金）」、営業時間11:00～21:00、会場は大通公園1丁目・2丁目と明記（2026-10-05確認）。出店一覧は前年の内容が残っているため、店舗や定休日は直前に公式で確認を。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '会期', text: '2025年のミュンヘン・クリスマス市は11月21日から12月25日までと案内されました。', sourceUrl: 'https://web.archive.org/web/20251223204428/https://www.sapporo.travel/white-illumination/event/munich/', sourceLabel: 'さっぽろホワイトイルミネーション実行委員会・札幌観光協会（保存ページ）', checkedAt: '2026-12-13' },
          { label: '営業時間', text: '営業時間は11時から21時で、ラストオーダーは20時45分と案内されました。', sourceUrl: 'https://web.archive.org/web/20251223204428/https://www.sapporo.travel/white-illumination/event/munich/', sourceLabel: 'さっぽろホワイトイルミネーション実行委員会・札幌観光協会（保存ページ）', checkedAt: '2026-12-13' },
          { label: '会場', text: '会場は大通公園2丁目と案内されました。', sourceUrl: 'https://web.archive.org/web/20251223204428/https://www.sapporo.travel/white-illumination/event/munich/', sourceLabel: 'さっぽろホワイトイルミネーション実行委員会・札幌観光協会（保存ページ）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'sapporo-white-illumination-2026',
    title: '第46回さっぽろホワイトイルミネーション（大通会場）',
    lede: '大通公園に光のオブジェが並ぶ札幌の冬の恒例行事。大通会場は12月25日までで、駅前通などほかの会場は年明け以降も点灯が続きます。点灯は16時30分から。',
    category: 'illumination',
    startDate: '2026-11-20', endDate: '2026-12-25',
    venue: '大通公園', area: 'hokkaido', city: '札幌市',
    ageLabel: '全年齢', price: '公式に記載なし',
    officialUrl: 'https://www.sapporo.travel/white-illumination/event/illumination/odori/',
    tags: ['イルミネーション', '冬', '夜', '屋外'],
    note: '公式の大通会場ページに「2026年11月20日（金）～12月25日（金）」「※12月23日～25日の期間のみ24：00まで点灯いたします。」と明記（2026-10-05確認）。駅前通会場は2027年2月11日（木）までと別ページにあります。中島公園会場は未発表です。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '第45回（2025年）',
        facts: [
          { label: '会期', text: '第45回の大通会場は2025年11月21日から12月25日までと案内されました。', sourceUrl: 'https://web.archive.org/web/20260207053540/https://www.sapporo.travel/white-illumination/event/illumination/odori/', sourceLabel: 'さっぽろホワイトイルミネーション実行委員会・札幌観光協会（保存ページ）', checkedAt: '2026-12-13' },
          { label: '時間', text: '開催時間は16時30分から22時で、12月23日から25日のみ24時まで点灯と案内されました。', sourceUrl: 'https://web.archive.org/web/20260207053540/https://www.sapporo.travel/white-illumination/event/illumination/odori/', sourceLabel: 'さっぽろホワイトイルミネーション実行委員会・札幌観光協会（保存ページ）', checkedAt: '2026-12-13' },
          { label: '開催回', text: '2025年は今回で45回目を迎えると案内されました。', sourceUrl: 'https://web.archive.org/web/20260207053540/https://www.sapporo.travel/white-illumination/event/illumination/odori/', sourceLabel: 'さっぽろホワイトイルミネーション実行委員会・札幌観光協会（保存ページ）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'ishikawa-zoo-night-zoo-october-2026',
    title: 'いしかわ動物園 ナイトZOO 2026（10月開催）',
    lede: '開園時間を夜9時まで延ばすナイトズー。2026年は10月10日・11日の2日間が最終回です。入園は夜8時までで、料金はふだんと同じ大人840円・中学生以下410円。',
    category: 'show',
    startDate: '2026-10-10', endDate: '2026-10-11',
    venue: 'いしかわ動物園', area: 'ishikawa', city: '能美市',
    ageLabel: '全年齢', price: '大人840円・中学生以下410円・3歳未満無料',
    officialUrl: 'https://www.ishikawazoo.jp/box/ichiran/nightzoo2/index.html',
    tags: ['ナイトズー', '動物園', '夜', 'ライトアップ'],
    note: '公式「ナイトＺＯＯ ２０２６」に「１０月の開催予定日（２日間） １０日（土）・１１日（日）」「大人：８４０円／中学生以下：４１０円／３歳未満無料」と明記（2026-10-05確認）。開催日は開園時間を21：00まで延長し、入園は20：00までです。',
    recurring: 'annual',
  },
  {
    slug: 'kanazawajo-kenrokuen-aki-no-dan-2026',
    title: '金沢城・兼六園四季物語 秋の段（ライトアップ）',
    lede: '紅葉の時期の兼六園と金沢城公園を夜に歩けるライトアップ。11月は土日を中心にした7日間だけの開催で、点灯している時間は入園料がかかりません。',
    category: 'illumination',
    startDate: '2026-11-07', endDate: '2026-11-29',
    venue: '金沢城公園・兼六園', area: 'ishikawa', city: '金沢市',
    ageLabel: '全年齢', price: 'ライトアップ時間中は無料',
    officialUrl: 'https://www.hot-ishikawa.jp/event/detail_22163.html',
    tags: ['ライトアップ', '紅葉', '夜', '庭園'],
    note: '石川県観光連盟のページに「11月7日(土)、14日(土)、15日(日)、21日(土)、22日(日)、28日(土)、29日(日)」「ライトアップ時間中は無料」と明記（2026-10-05確認）。毎日ではなく、この7日間だけです。11月は18:00～21:00（最終入園20:45）。荒天等で中止・変更になる場合があります。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '会期', text: '2025年は10月18日・25日、11月1日・2日・8日・15日・22日・23日・29日の計9日間に開催すると案内されました。', sourceUrl: 'https://web.archive.org/web/20251009040919/https://www.hot-ishikawa.jp/event/detail_22163.html', sourceLabel: '石川県観光公式サイト ほっと石川旅ねっと（保存ページ）', checkedAt: '2026-12-13' },
          { label: '時間', text: '開催時間は18時から20時45分で、閉園は21時と案内されました。', sourceUrl: 'https://web.archive.org/web/20251009040919/https://www.hot-ishikawa.jp/event/detail_22163.html', sourceLabel: '石川県観光公式サイト ほっと石川旅ねっと（保存ページ）', checkedAt: '2026-12-13' },
          { label: '料金', text: 'ライトアップの実施時間中は入園無料と案内されました。', sourceUrl: 'https://web.archive.org/web/20251009040919/https://www.hot-ishikawa.jp/event/detail_22163.html', sourceLabel: '石川県観光公式サイト ほっと石川旅ねっと（保存ページ）', checkedAt: '2026-12-13' },
          { label: '演奏会', text: '兼六園の内橋亭で、各回約15分の演奏会を18時15分と19時からの2回実施すると案内されました。', sourceUrl: 'https://web.archive.org/web/20251009040919/https://www.hot-ishikawa.jp/event/detail_22163.html', sourceLabel: '石川県観光公式サイト ほっと石川旅ねっと（保存ページ）', checkedAt: '2026-12-13' },
          { label: '混雑への配慮', text: '混雑緩和のため、園内や橋の上で三脚を使った撮影は控えるよう案内されました。', sourceUrl: 'https://web.archive.org/web/20251009040919/https://www.hot-ishikawa.jp/event/detail_22163.html', sourceLabel: '石川県観光公式サイト ほっと石川旅ねっと（保存ページ）', checkedAt: '2026-12-13' },
          { label: '駐車場', text: '専用駐車場はなく、近隣の有料駐車場の利用が案内されました。', sourceUrl: 'https://web.archive.org/web/20251009040919/https://www.hot-ishikawa.jp/event/detail_22163.html', sourceLabel: '石川県観光公式サイト ほっと石川旅ねっと（保存ページ）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'reoma-winter-illumination-2026',
    title: 'NEWレオマワールド レオマウィンターイルミネーション2026',
    lede: '園内をイルミネーションで飾る冬の夜の営業。休園日を除いて毎日点灯式とプロジェクションマッピングがあり、土曜を中心に花火もあがります。2027年2月28日まで。',
    category: 'illumination',
    startDate: '2026-11-03', endDate: '2027-02-28',
    venue: 'NEWレオマワールド', area: 'kagawa', city: '丸亀市',
    ageLabel: '全年齢', price: '公式に記載なし（イベントページに料金の記載なし）',
    officialUrl: 'https://www.newreomaworld.com/event/2026-3/',
    tags: ['イルミネーション', 'テーマパーク', '夜', '花火'],
    note: '公式に「開催日：２０２６.１１／３～２０２７.２／２８（１／１３休園日）」と明記（2026-10-05確認）。花火やパレードは開催日が決まっているので、行く日の予定は公式で確認を。',
    recurring: 'annual',
  },
  {
    slug: 'reoma-happy-halloween-2026',
    title: 'NEWレオマワールド レオマでハッピーハロウィン2026',
    lede: '園内を仮装で歩けるハロウィン期間。キャストに合言葉を言う企画や、ハロウィン版のパレードがあり、最後の2日間はキャラクターからキャンディーがもらえます。',
    category: 'seasonal',
    startDate: '2026-10-01', endDate: '2026-11-01',
    venue: 'NEWレオマワールド', area: 'kagawa', city: '丸亀市',
    ageLabel: '全年齢', price: '公式に記載なし（イベントページに料金の記載なし）',
    officialUrl: 'https://www.newreomaworld.com/event/2026-4/',
    tags: ['ハロウィン', 'テーマパーク', '仮装', 'パレード'],
    note: '公式トップのイベント一覧に「レオマでハッピーハロウィン2026 開催日 2026年10月1日（木） 〜 2026年11月1日（日）」と明記（2026-10-05確認）。詳細ページでは、合言葉の企画が10/3～10/31、キャンディーのプレゼントが10月31日（土）と11月1日（日）の2日間です。仮装にはルールがあります。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '仮装', text: '園内は仮装もOKと案内されました。', sourceUrl: 'https://web.archive.org/web/20261002012104/https://www.newreomaworld.com/event/2026-4/', sourceLabel: 'NEWレオマワールド 公式ページ（保存ページ）', checkedAt: '2026-12-13' },
          { label: 'お菓子', text: '10月31日・11月1日の2日間限定で、キャラクターに「トリック・オア・トリート！」と声をかけるとプレゼントがあると案内されました。', sourceUrl: 'https://web.archive.org/web/20261002012104/https://www.newreomaworld.com/event/2026-4/', sourceLabel: 'NEWレオマワールド 公式ページ（保存ページ）', checkedAt: '2026-12-13' },
          { label: '手作り体験', text: 'マジカルストリート内の「手作り工房」で、有料の手作り体験ができると案内されました。', sourceUrl: 'https://web.archive.org/web/20261002012104/https://www.newreomaworld.com/event/2026-4/', sourceLabel: 'NEWレオマワールド 公式ページ（保存ページ）', checkedAt: '2026-12-13' },
          { label: 'パレード', text: 'いつものパレードがハロウィンバージョンになると案内されました。', sourceUrl: 'https://web.archive.org/web/20261002012104/https://www.newreomaworld.com/event/2026-4/', sourceLabel: 'NEWレオマワールド 公式ページ（保存ページ）', checkedAt: '2026-12-13' },
          { label: 'カフェ', text: 'ホラーハウス横の「マジカルカフェ」は土日祝のみの営業と案内されました。', sourceUrl: 'https://web.archive.org/web/20261002012104/https://www.newreomaworld.com/event/2026-4/', sourceLabel: 'NEWレオマワールド 公式ページ（保存ページ）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'shikoku-aquarium-life-in-blue-2026',
    title: '四国水族館 石井竜也氏作品展「LIFE IN BLUE」',
    lede: '海の生きものをテーマにした絵画やオブジェを館内で見られる作品展。神戸・広島の水族館との3館合同の企画で、2027年3月1日まで続きます。観覧は無料（入館料は別途）。',
    category: 'other',
    startDate: '2026-11-05', endDate: '2027-03-01',
    venue: '四国水族館', area: 'kagawa', city: '宇多津町',
    ageLabel: '全年齢', price: '観覧料無料（入館料は別途必要）',
    officialUrl: 'https://shikoku-aquarium.jp/news/archive/1522/',
    tags: ['水族館', '作品展', 'アート', '室内'],
    note: '公式（2026.09.25掲載）に「期間： 2026 年 11 月 5 日（木）～ 2027 年 3 月 1 日（月） 場所：本館棟 1 階 綿津見ホール」「観覧料：無料 ※別途入館料が必要」と明記（2026-10-05確認）。',
  },
  {
    slug: 'sanuki-mannou-winter-fantasy-2026',
    title: '国営讃岐まんのう公園 ウィンターファンタジー',
    lede: '園内をイルミネーションで飾る冬の恒例イベント。2026年度は期間中の土日祝と繁忙期の駐車料金が普通車2,000円になります。点灯時間や内容はまだ発表されていません。',
    category: 'illumination',
    startDate: '2026-11-21', endDate: '2027-01-11',
    venue: '国営讃岐まんのう公園', area: 'kagawa', city: 'まんのう町',
    ageLabel: '全年齢', price: '期間中の土日祝・繁忙期の駐車料金は普通車2,000円・二輪車500円（入園料は別途。金額は告知に記載なし）',
    officialUrl: 'https://sanukimannopark.jp/archives/39301',
    tags: ['イルミネーション', '冬', '夜', '公園'],
    note: '公式のお知らせ（2026年9月8日付）に「イベント期間中（令和8年11月21日（土）～令和9年1月11日（月祝））の土日祝日、および繁忙期」「普通車2,000円、大型車2,000円、二輪車500円」と明記（2026-10-05確認）。これは駐車料金の変更の告知で、点灯時間・休園日・内容は未掲載です。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025-2026年',
        facts: [
          { label: '会期', text: '2025年11月29日から2026年1月12日までの37日間開催されました。', sourceUrl: 'https://sanukimannopark.jp/wp-content/uploads/2026/03/8edbf94131597df4f8c0a4fdee9f2bc0.pdf', sourceLabel: '国営讃岐まんのう公園（2026年1月16日付プレスリリース）', checkedAt: '2026-12-13' },
          { label: '来園者数', text: 'イベント期間中の来園者数は208,268人で、過去最多でした。', sourceUrl: 'https://sanukimannopark.jp/wp-content/uploads/2026/03/8edbf94131597df4f8c0a4fdee9f2bc0.pdf', sourceLabel: '国営讃岐まんのう公園（2026年1月16日付プレスリリース）', checkedAt: '2026-12-13' },
          { label: '渋滞・混雑', text: '公園周辺道路で渋滞や混雑が発生したと公式に報告されています。', sourceUrl: 'https://sanukimannopark.jp/wp-content/uploads/2026/03/8edbf94131597df4f8c0a4fdee9f2bc0.pdf', sourceLabel: '国営讃岐まんのう公園（2026年1月16日付プレスリリース）', checkedAt: '2026-12-13' },
          { label: '電球数', text: 'LED電球65万球やスポット照明などで、約3万2千平方メートルの園内を装飾しました。', sourceUrl: 'https://sanukimannopark.jp/wp-content/uploads/2026/03/8edbf94131597df4f8c0a4fdee9f2bc0.pdf', sourceLabel: '国営讃岐まんのう公園（2026年1月16日付プレスリリース）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'ritsurin-garden-autumn-lightup-2026',
    title: '栗林公園 秋のライトアップ',
    lede: '紅葉の時期に栗林公園を夜9時まで開ける10日間のライトアップ。期間中は夜間の和船もあり、乗船は予約制です。料金などの詳細は10月下旬に発表されます。',
    category: 'illumination',
    startDate: '2026-11-20', endDate: '2026-11-29',
    venue: '栗林公園', area: 'kagawa', city: '高松市',
    ageLabel: '全年齢', price: '公式に記載なし（詳細は10月下旬発表）',
    officialUrl: 'https://www.my-kagawa.jp/ritsuringarden/news/2417',
    tags: ['ライトアップ', '紅葉', '夜', '庭園'],
    note: '栗林公園公式（2026.09.28掲載）に「令和８年１１月２０日(金曜日)～１１月２９日(日曜日) 17時～21時」と明記（2026-10-05確認）。夜間和船の予約は11月1日13時に受付開始。詳細は10月下旬ごろに公式で発表されます。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '会期', text: '2025年の秋のライトアップは25回目で、令和7年11月21日から11月30日まで開催すると発表されました。', sourceUrl: 'https://www.pref.kagawa.lg.jp/ritsurin/event/250715autumnlightup.html', sourceLabel: '香川県（栗林公園観光事務所）', checkedAt: '2026-12-13' },
          { label: '入園者数', text: '令和7年の昼夜入園者数は66,800人で、秋の最高と香川県の資料に記載されています。', sourceUrl: 'https://www.pref.kagawa.lg.jp/ritsurin/r8a_kekka.html', sourceLabel: '香川県（栗林公園観光事務所）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'oga-aquarium-gao-night-halloween-2026',
    title: '男鹿水族館GAO 夜の水族館（ハロウィン）',
    lede: '10月24日と31日の土曜2日だけ、18時から21時まで開く夜の水族館。大水槽にハロウィンダイバーが現れ、缶バッジ作り（300円）もあります。昼の入館券があれば追加料金なしで見られます。',
    category: 'show',
    startDate: '2026-10-24', endDate: '2026-10-31',
    venue: '男鹿水族館 GAO', area: 'akita', city: '男鹿市',
    ageLabel: '全年齢', price: '日中の入館券があれば追加料金なし（入館料の金額はこのページに記載なし）。缶バッジ作り体験は300円（税込）',
    officialUrl: 'https://www.gao-aqua.jp/event/52490.html',
    tags: ['夜の水族館', '水族館', 'ハロウィン', '室内'],
    note: '公式（2026/09/24掲載）に「開催日 2026年10月24日(土)、31日(土)」「夜の水族館 営業時間 18：00～21：00（最終入館20：00）」と明記（2026-10-05確認）。開催はこの2日だけです。17：00～18：00は切替時間で館内に入れません。天候のほか、実施24時間前以降に周辺でクマの目撃情報があった場合も中止になり、可否は前日正午時点で公式の「お知らせ」に出ます。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '開催日・時間', text: '夜の水族館は2026年10月24日（土）と31日（土）に、18時から21時（最終入館20時）で開催されました。', sourceUrl: 'https://www.gao-aqua.jp/event/52490.html', sourceLabel: '男鹿水族館GAO（公式）', checkedAt: '2026-12-13' },
          { label: '料金', text: '日中から入館券を持っている人は、追加料金なしで夜の水族館を観覧できるとされていました。', sourceUrl: 'https://www.gao-aqua.jp/event/52490.html', sourceLabel: '男鹿水族館GAO（公式）', checkedAt: '2026-12-13' },
          { label: '缶バッジ作り体験', text: '缶バッジ作り体験は参加料金300円（税込）で、2階GAOっこひろばで17時30分から受付と案内されていました。', sourceUrl: 'https://www.gao-aqua.jp/event/52490.html', sourceLabel: '男鹿水族館GAO（公式）', checkedAt: '2026-12-13' },
          { label: '中止の判断', text: '天候による開催の可否は、当日正午時点で判断してホームページで案内するとされていました。', sourceUrl: 'https://www.gao-aqua.jp/event/52490.html', sourceLabel: '男鹿水族館GAO（公式）', checkedAt: '2026-12-13' },
          { label: 'クマの目撃', text: '実施24時間前以降に戸賀・入道崎・温泉郷地区でクマの目撃情報があった場合は中止とされていました。', sourceUrl: 'https://www.gao-aqua.jp/event/52490.html', sourceLabel: '男鹿水族館GAO（公式）', checkedAt: '2026-12-13' },
          { label: '10月31日の駐車場', text: '10月31日は予定どおり開催され、各駐車場から徒歩で移動するため雨具や防寒対策、懐中電灯の準備が案内されました。', sourceUrl: 'https://www.gao-aqua.jp/event/52490.html', sourceLabel: '男鹿水族館GAO（公式）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'takaosan-momiji-matsuri-2026',
    title: '高尾山もみじまつり 2026',
    lede: 'ケーブルカーの清滝駅前広場を会場に、紅葉の時期の約7週間ひらかれるまつり。見頃は11月中旬から12月上旬で、週末はステージやくじ引きも出ます。ベビーカーは駅前広場までなら問題なく入れます。',
    category: 'seasonal',
    startDate: '2026-10-24', endDate: '2026-12-13',
    venue: '高尾山', area: 'tokyo', city: '八王子市',
    ageLabel: '2歳〜小学生', price: '公式に料金の記載なし（ケーブルカー・リフトの運賃は別途）',
    officialUrl: 'https://hkc.or.jp/takaosan/momiji_fes/',
    tags: ['紅葉', 'ケーブルカー', '屋外', '秋'],
    note: '八王子観光コンベンション協会の公式ページに「日時 2026年10月24日(土)～12月13日(日)」「場所 高尾山」と明記（2026-10-12確認）。同じ会期表記がくじ引き・インスタキャンペーンの欄にも出て計3か所で一致し、曜日も2026年のカレンダーと一致します。会場は高尾山ケーブルカー清滝駅前広場。公式に「例年の紅葉の見頃は、11月中旬から12月上旬です。」とあります。料金・入場料の記載はページ上にありません。紅葉のライトアップについては、高尾登山電鉄の公式サイトに2026年の告知がまだ出ていません。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: 'エコバッグ', text: '先着300名にエコバッグが配られると案内されました。', sourceUrl: 'https://www.hkc.or.jp/takaosan/momiji_fes/img/momiji_guidebook_2025.pdf', sourceLabel: '八王子観光コンベンション協会（もみじまつりガイドブック）', checkedAt: '2026-12-13' },
          { label: '配布日時', text: 'エコバッグは11月の毎週土曜日10時からと案内されました。', sourceUrl: 'https://www.hkc.or.jp/takaosan/momiji_fes/img/momiji_guidebook_2025.pdf', sourceLabel: '八王子観光コンベンション協会（もみじまつりガイドブック）', checkedAt: '2026-12-13' },
          { label: '配布場所', text: '配布場所は清滝駅前広場と案内されました。', sourceUrl: 'https://www.hkc.or.jp/takaosan/momiji_fes/img/momiji_guidebook_2025.pdf', sourceLabel: '八王子観光コンベンション協会（もみじまつりガイドブック）', checkedAt: '2026-12-13' },
          { label: 'インスタ企画', text: '高尾山の写真を投稿すると抽選で30名に賞品が当たる企画が案内されました。', sourceUrl: 'https://www.hkc.or.jp/takaosan/momiji_fes/img/momiji_guidebook_2025.pdf', sourceLabel: '八王子観光コンベンション協会（もみじまつりガイドブック）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'midtown-christmas-2026',
    title: 'MIDTOWN CHRISTMAS 2026',
    lede: '東京ミッドタウンの冬の定番。ミッドタウン・ガーデンのしゃぼん玉イルミと高さ約8.5mの本物のもみの木が並び、どちらも無料で見られます。17時から23時までなので、夕方の早い時間に行けば未就学児でも回れます。',
    category: 'illumination',
    startDate: '2026-11-26', endDate: '2026-12-25',
    venue: '東京ミッドタウン', area: 'tokyo', city: '港区',
    ageLabel: '0歳〜小学生', price: 'MIDWINTER LIGHTS・THE DREAMING TREE・光の散歩道はいずれも無料（MIDWINTER LOUNGEは有料）',
    officialUrl: 'https://www.tokyo-midtown.com/jp/news/8186/',
    tags: ['イルミネーション', 'クリスマス', '屋外', '無料'],
    note: '公式お知らせ（掲載日 2026/10/9）に「2026年11月26日(木)から12月25日(金)の期間、「MIDTOWN CHRISTMAS 2026（ミッドタウン クリスマス）」を開催いたします」と明記（2026-10-12確認。公式プレスリリースPDF pressrelease_261007.pdf でも同じ会期）。メインの「MIDWINTER LIGHTS」は17:00〜23:00・無料でミッドタウン・ガーデン、しゃぼん玉演出は公式に「12月20日（日）までの期間限定」。高さ約8.5mの本物のもみの木「THE DREAMING TREE」も同期間・無料。約34万球の「光の散歩道」は公式に「※光の散歩道は2027年2月23日（火・祝）まで」とあり会期が長めです。昨年より2週間ほど遅い11月26日からの開催です。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '会期', text: 'MIDTOWN CHRISTMAS 2025は2025年11月13日から12月25日の開催と告知されました。', sourceUrl: 'https://www.tokyo-midtown.com/jp/news/7681/', sourceLabel: '東京ミッドタウン（プレスリリース）', checkedAt: '2026-12-13' },
          { label: '館内の企画', text: '館内では約1,600体のサンタが集うサンタツリーなどが予定と告知されました。', sourceUrl: 'https://www.tokyo-midtown.com/jp/news/7681/', sourceLabel: '東京ミッドタウン（プレスリリース）', checkedAt: '2026-12-13' },
          { label: 'ガーデンの演出', text: 'ミッドタウン・ガーデンではしゃぼん玉と雪の演出が楽しめるイルミネーションが登場すると告知されました。', sourceUrl: 'https://www.tokyo-midtown.com/jp/news/7681/', sourceLabel: '東京ミッドタウン（プレスリリース）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'midtown-ice-rink-2026',
    title: 'RALPH LAUREN MIDTOWN ICE RINK',
    lede: '芝生広場にできる20m×42mの屋外スケートリンク。中学生以下1,400円＋貸靴500円で、年末年始をまたいで2月下旬まで開いています。クリスマスのイルミが終わったあとも遊べるのが利点。',
    category: 'sport',
    startDate: '2026-12-05', endDate: '2027-02-23',
    venue: '東京ミッドタウン', area: 'tokyo', city: '港区',
    ageLabel: '4歳〜小学生', price: '大人（高校生以上）2,000円・小人（中学生以下）1,400円。ホリデー期間は大人2,300円・小人1,700円。貸靴料500円',
    officialUrl: 'https://www.tokyo-midtown.com/jp/news/8186/',
    tags: ['スケート', '冬', '屋外', '年末年始'],
    note: '公式プレスリリースPDF（pressrelease_261007.pdf・発行2026年10月7日）に「【期間】2026年12月5日（土）～2027年2月23日（火・祝）」「大人（高校生以上）／2,000円、ホリデー期間※：2,300円」「小人（中学生以下）／1,400円、ホリデー期間※：1,700円」「※ホリデー期間：2026年12月12日(土)～2027年1月3日(日)」「【貸靴料】500円」「リンクサイズ 20m × 42m（840㎡）」と明記（2026-10-12確認）。会場は公式表記で「東京ミッドタウン 芝生広場」。営業は11:00〜21:00（受付20:00まで）、2027年1月1日は休館日のためクローズ。今年で18回目。リンクの公式サイトは「11月12日（木）に公開予定」とされています。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025-2026シーズン',
        facts: [
          { label: '会期', text: '2025年11月21日（金）から2026年2月23日（月・祝）まで、芝生広場で開かれました（2026年1月1日は休館）。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000000075.000061176.html', sourceLabel: '協賛社のプレスリリース（PR TIMES）', checkedAt: '2026-12-13' },
          { label: '営業時間', text: '11:00〜21:00（受付は20:00まで）でした。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000000075.000061176.html', sourceLabel: '協賛社のプレスリリース（PR TIMES）', checkedAt: '2026-12-13' },
          { label: '料金', text: '滑走料は大人（高校生以上）2,000円・小人（中学生以下）1,400円で、ホリデー期間（2025年12月13日〜2026年1月4日）は大人2,300円・小人1,700円でした。貸靴は500円、付き添いの入場は300円でした。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000000075.000061176.html', sourceLabel: '協賛社のプレスリリース（PR TIMES）', checkedAt: '2026-12-13' },
          { label: '子ども向け', text: 'そりの貸出（20分500円）があり、平日11:00〜18:00（最終受付17:40）でした。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000000075.000061176.html', sourceLabel: '協賛社のプレスリリース（PR TIMES）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'seibuen-awaodori-2026',
    title: '阿波おどり in 西武園ゆうえんち 〜2026秋〜',
    lede: '昭和レトロな夕日の丘商店街を5連・のべ約230名の阿波おどりが流し踊りで進みます。14:45からの阿波おどり教室は初心者も参加でき、13時以降に入れるお得なチケットもあります。',
    category: 'matsuri',
    startDate: '2026-11-08', endDate: '2026-11-08',
    venue: '西武園ゆうえんち', area: 'saitama', city: '所沢市',
    ageLabel: '2歳〜小学生', price: '13時以降入園のチケット 大人（中学生以上）2,900円・小学生2,100円・未就学児1,600円',
    officialUrl: 'https://www.seibuen-amusement-park.jp/news/awaodori20261108/index.html',
    tags: ['阿波おどり', '祭り', '遊園地', '秋'],
    note: '公式お知らせ（2026年10月8日）に「開催日時 2026年11月8日(日)」「開催場所 夕日の丘商店街 および レオランドステージ」と明記（2026-10-12確認）。第一部11:00〜11:45、第二部13:30〜15:00で、阿波おどり教室は14:45〜（公式に「初心者の方でもお気軽にご参加いただけます。」）。キャストとお客さまの「にわか連」が流し踊りに参加できます。公式に「雨天時はすべての演目を夕日の丘商店街にて実施します」とあり雨でも中止になりません。開催は1日のみです。',
  },
  {
    slug: 'tokinosumika-illumination-2026',
    title: '時之栖イルミネーション2026-2027「ひかりのすみか」',
    lede: '富士山にいちばん近い大規模イルミ。約300mの「ひかりのトンネル」が無料エリアにあり、未就学児は有料エリアもタダなので、小さい子を連れても費用が読みやすいのが利点です。3月上旬まで開いています。',
    category: 'illumination',
    startDate: '2026-10-09', endDate: '2027-03-07',
    venue: '御殿場高原 時之栖', area: 'shizuoka', city: '御殿場市',
    ageLabel: '0歳〜小学生', price: '無料エリアあり。有料エリアは王宮の丘 大人1,300円・小学生700円／もりのすみか 大人700円・小学生400円／2施設共通 大人1,800円・小学生1,000円。未就学児は無料',
    officialUrl: 'https://www.tokinosumika.com/9964/',
    tags: ['イルミネーション', '冬', '富士山', '未就学児無料'],
    note: '公式に「開催期間 2026年10月9日（金）から 2027年3月7日（日）」と明記（2026-10-12確認）。点灯時間は公式で3期に分かれ「（第1期間）2026年10月9日〜2026年10月31日 17:00〜22:00」「（第2期間）2026年11月1日〜2027年1月11日 16:30〜22:00」「（第3期間）2027年1月12日〜2027年3月7日 17:00〜21:30」。料金は公式表記で「入場料：有料エリア ■王宮の丘 大人：1,300円 小学生：700円 ■もりのすみか 大人：700円 小学生：400円 ■2施設共通 大人：1,800円 小学生：1,000円 ※未就学児 無料 ※無料エリアあり」。今季は25回目で、テーマは公式に「DREAM LIGHTS SYMPHONY ―― いつかの夢で見た光の森」。所在地は公式のアクセスページに「静岡県御殿場市神山719番地」。',
    recurring: 'annual',
  },
  {
    slug: 'izu-granillumi-2026',
    title: '伊豆高原グランイルミ〜12th SEASON〜',
    lede: '伊豆ぐらんぱる公園が夜まるごとイルミになる体験型。幼児は4歳以上500円で、曲に合わせて光が動くショータイムが3か所で10分間隔。昼夜入れ替え制なので、夜だけ行くつもりで時間を決めて向かうのが楽です。',
    category: 'illumination',
    startDate: '2026-11-06', endDate: '2027-08-31',
    venue: '伊豆ぐらんぱる公園', area: 'shizuoka', city: '伊東市',
    ageLabel: '2歳〜小学生', price: '入園料 平日：大人（中学生以上）1,800円・小学生1,000円・幼児（4歳以上）500円／土日祝・シーズン：大人1,900円・小学生1,100円・幼児500円',
    officialUrl: 'https://granillumi.com/',
    tags: ['イルミネーション', '冬', '体験型', '公園'],
    note: '公式トップに「~ 12th SEASON ~ 2026.11.6 Fri ~ 2027.8.31 Tue」と明記（2026-10-12確認）。料金は公式表記で「入園料金 平日 大人（中学生以上）1,800円 小学生1,000円 幼児（4歳以上）500円／土・日・祝日・シーズン 大人（中学生以上）1,900円 小学生1,100円 幼児（4歳以上）500円」。公式に「※小学生以下は保護者の同伴が必要です」「※昼夜入れ替え制」とあります。ショーは公式に「[ミュージックタイム] 開園–20:00」「[サイレントタイム] 20:00–閉園」「＊3ヶ所、10分間隔で開催」。営業時間は公式が「Coming soon」としており未掲載です。3歳以下の料金も公式に記載がありません。所在地は公式に「〒413-0231 静岡県伊東市富戸1090」。',
    recurring: 'annual',
  },
  {
    slug: 'izu-shaboten-capybara-bath-2026',
    title: '伊豆シャボテン動物公園 元祖カピバラの露天風呂',
    lede: '伊豆の冬の定番。湯船でとろけるカピバラを間近で見られる1時間の時間制で、平日は13時30分の1回だけ。土日祝と年末年始は10時30分の回も増えるので、午前に行くなら休日ねらいが確実です。',
    category: 'show',
    startDate: '2026-11-21', endDate: '2027-04-04',
    venue: '伊豆シャボテン動物公園', area: 'shizuoka', city: '伊東市',
    ageLabel: '0歳〜小学生', price: '入園料金 平日：大人（中学生以上）2,800円・小学生1,400円・幼児（4歳以上）700円／休日（土日祝・長期休暇）：大人3,000円・小学生1,500円・幼児800円。露天風呂の追加料金の有無は公式に記載なし',
    officialUrl: 'https://izushaboten.com/news/capybara-outdoor-bath/',
    tags: ['カピバラ', '動物園', '冬', '温泉'],
    note: '公式に「2026年11月21日(土)より2027年4月4日(日)まで、“伊豆の冬の風物詩”としておなじみの「元祖カピバラの露天風呂」を開催いたします。」と明記（2026-10-12確認。お知らせ日付は2026.09.10）。開催回数は公式に「◆平日は1日1回開催 ①13時30分～14時30分 ◆土日祝、2026年12月22日（火）～2027年1月11日（月・祝）、3月23日（火）～4月4日（日）は、1日2回開催 ①10時30分～11時30分 ②13時30分～14時30分」。初日は「お風呂開き！カピバラの草カット」で10時30分から。公式に「冬至時期の恒例となっている「カピバラのゆず湯」が30周年を迎えます」「2026年は当園でカピバラの飼育が始まって60周年」とあります。入園料は公式のインフォメーションページの表記で、露天風呂そのものの追加料金については公式に記載がありません。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025-2026年',
        facts: [
          { label: '会期', text: '2025-2026年は2025年11月22日から2026年4月5日まで開催すると発表されました。', sourceUrl: 'https://izushaboten.com/news/%E4%BC%8A%E8%B1%86%E3%81%AE%E5%86%AC%E3%81%AE%E9%A2%A8%E7%89%A9%E8%A9%A9-%E3%80%8C%E5%85%83%E7%A5%96%E3%82%AB%E3%83%94%E3%83%90%E3%83%A9%E3%81%AE%E9%9C%B2%E5%A4%A9%E9%A2%A8%E5%91%82/', sourceLabel: '伊豆シャボテン動物公園', checkedAt: '2026-12-13' },
          { label: '平日の時間', text: 'イベント期間中の平日は13時30分からの1日1回と発表されました。', sourceUrl: 'https://izushaboten.com/news/%E4%BC%8A%E8%B1%86%E3%81%AE%E5%86%AC%E3%81%AE%E9%A2%A8%E7%89%A9%E8%A9%A9-%E3%80%8C%E5%85%83%E7%A5%96%E3%82%AB%E3%83%94%E3%83%90%E3%83%A9%E3%81%AE%E9%9C%B2%E5%A4%A9%E9%A2%A8%E5%91%82/', sourceLabel: '伊豆シャボテン動物公園', checkedAt: '2026-12-13' },
          { label: '休日の時間', text: '土日祝と冬休み・春休みの期間は、10時30分からと13時30分からの1日2回と発表されました。', sourceUrl: 'https://izushaboten.com/news/%E4%BC%8A%E8%B1%86%E3%81%AE%E5%86%AC%E3%81%AE%E9%A2%A8%E7%89%A9%E8%A9%A9-%E3%80%8C%E5%85%83%E7%A5%96%E3%82%AB%E3%83%94%E3%83%90%E3%83%A9%E3%81%AE%E9%9C%B2%E5%A4%A9%E9%A2%A8%E5%91%82/', sourceLabel: '伊豆シャボテン動物公園', checkedAt: '2026-12-13' },
          { label: '初日', text: '初日の11月22日は10時30分から「お風呂開き！カピバラの草カット」を行うと発表されました。', sourceUrl: 'https://izushaboten.com/news/%E4%BC%8A%E8%B1%86%E3%81%AE%E5%86%AC%E3%81%AE%E9%A2%A8%E7%89%A9%E8%A9%A9-%E3%80%8C%E5%85%83%E7%A5%96%E3%82%AB%E3%83%94%E3%83%90%E3%83%A9%E3%81%AE%E9%9C%B2%E5%A4%A9%E9%A2%A8%E5%91%82/', sourceLabel: '伊豆シャボテン動物公園', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'atami-bairin-momiji-matsuri-2026',
    title: '第40回 熱海梅園もみじまつり',
    lede: '日本で最も遅い紅葉と言われる熱海梅園のまつり。入園無料で、期間中は毎日16:30から21:00までライトアップ。足湯も開くので、冷える夕方でも小さい子を連れて歩けます。',
    category: 'seasonal',
    startDate: '2026-11-14', endDate: '2026-12-06',
    venue: '熱海梅園', area: 'shizuoka', city: '熱海市',
    ageLabel: '0歳〜小学生', price: '入園無料（駐車場は普通車300円・二輪車と自転車100円）',
    officialUrl: 'https://www.ataminews.gr.jp/event/148/',
    tags: ['紅葉', 'ライトアップ', '足湯', '無料'],
    note: '熱海市観光協会の公式サイトのイベント基本情報に「開催期間 2026年11/14～12/6」「開催時間 ライトアップ（期間中毎日）16:30～21:00」「会場名 熱海梅園」と明記（2026-10-12確認）。料金は「入園無料」。公式に「もみじまつり期間中は、毎年恒例の足湯開設、熱海梅園もみじまつりフォトコンテスト、「もみじライトアップ」等を実施予定です」「早咲きの梅は11月中旬あたりから開花が始まるので、紅葉と梅が同時に見られることも。」とあります。駐車場は公式に「梅園前100台」「普通車300円・二輪車＆自転車100円」で、開設は「■11/14～12/6 （平日）9:00～17:00 （土日祝）8:30～17:00」。今季は団体バス用の無料駐車場がない旨の注意書きがあります。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '第39回（2025年）',
        facts: [
          { label: 'ライトアップ', text: '期間中は毎日16時30分から21時まで園内でライトアップを実施すると案内されました。', sourceUrl: 'https://web.archive.org/web/20251207153705/https://www.ataminews.gr.jp/event/148/', sourceLabel: '熱海市観光協会 あたみニュース（保存ページ）', checkedAt: '2026-12-13' },
          { label: '足湯', text: '期間中は毎日10時から16時まで、園内の「韓国庭園」近くで足湯を開設すると案内されました。', sourceUrl: 'https://web.archive.org/web/20251207153705/https://www.ataminews.gr.jp/event/148/', sourceLabel: '熱海市観光協会 あたみニュース（保存ページ）', checkedAt: '2026-12-13' },
          { label: 'ジャズ演奏', text: '期間中の日曜は11時・12時・13時の3回、中央広場でジャズ演奏（各回約30分）を行うと案内されました。', sourceUrl: 'https://web.archive.org/web/20251207153705/https://www.ataminews.gr.jp/event/148/', sourceLabel: '熱海市観光協会 あたみニュース（保存ページ）', checkedAt: '2026-12-13' },
          { label: '甘酒無料サービス', text: '期間中の土日祝は10時から、先着300名分の甘酒無料サービスを行うと案内されました。', sourceUrl: 'https://web.archive.org/web/20251207153705/https://www.ataminews.gr.jp/event/148/', sourceLabel: '熱海市観光協会 あたみニュース（保存ページ）', checkedAt: '2026-12-13' },
          { label: '混雑・駐車場', text: '梅園周辺の混雑が予想されるため公共交通機関の利用が呼びかけられ、団体バス用の無料駐車場はないと案内されました。', sourceUrl: 'https://web.archive.org/web/20251207153705/https://www.ataminews.gr.jp/event/148/', sourceLabel: '熱海市観光協会 あたみニュース（保存ページ）', checkedAt: '2026-12-13' },
          { label: '紅葉の状況', text: '2025年の紅葉は、11月29日に見頃（落葉あり）、12月6日にピーク過ぎと記録されています。', sourceUrl: 'https://web.archive.org/web/20251207153705/https://www.ataminews.gr.jp/event/148/', sourceLabel: '熱海市観光協会 あたみニュース（保存ページ）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'suma-seaworld-penguin-walk-2026',
    title: '神戸須磨シーワールド ペンギンの散歩',
    lede: 'マゼランペンギンが屋上テラスをよちよち歩く15分のプログラム。毎日13:45からで参加費は無料、飼育員の解説つき。3月末まで続くので冬の寒い時期の室内外の行き先としても使えます。',
    category: 'show',
    startDate: '2026-10-16', endDate: '2027-03-31',
    venue: '神戸須磨シーワールド', area: 'hyogo', city: '神戸市須磨区',
    ageLabel: '0歳〜小学生', price: '参加費無料（別途、水族館の入館券が必要）',
    officialUrl: 'https://www.kobesuma-seaworld.jp/news/10470/',
    tags: ['ペンギン', '水族館', '冬', '無料'],
    note: '公式お知らせ（2026/10/07）に「2026年10月16日（金）から2027年3月31日（水）まで、アクアライブ４Fの屋上エリアにて「ペンギンの散歩」を実施いたします。」と明記（2026-10-12確認）。概要欄は「【期間】2026年10月16日（金）～2027年3月31日（水）」「【開催時間】各日 13:45～ (約15分間)」「【場所】アクアライブ４階 ロッキーテラス」「【参加費】無料 ※別途、水族館の入館券の購入が必要です（プログラム参加のみは不可）」。公式に「天候や館内の混雑状況、生きものの状況などにより事前に予告なく内容の変更や中止となる場合がございます」とあります。',
  },
  {
    slug: 'skytree-town-dream-christmas-2026',
    title: '東京スカイツリータウン ドリームクリスマス2026',
    lede: '今年のテーマは「星に願いを」。ゴールドの光でタウン全体が飾られ、4階スカイアリーナには絵本の世界をイメージしたクリスマスマーケットが出ます。屋根のある通路が多く、すみだ水族館とあわせて一日過ごせます。',
    category: 'illumination',
    startDate: '2026-11-05', endDate: '2026-12-25',
    venue: '東京スカイツリータウン', area: 'tokyo', city: '墨田区',
    ageLabel: '0歳〜',
    officialUrl: 'https://www.tokyo-skytree.jp/press/post/721/',
    tags: ['イルミネーション', 'クリスマス', 'クリスマスマーケット', '雨でもOK'],
    note: '公式プレスリリース（2026.10.14）に「２０２６年１１月５日（木）～１２月２５日（金）の期間、「東京スカイツリータウン®ドリームクリスマス２０２６」を開催します。」と明記（2026-10-26確認）。クリスマスマーケットは「絵本の中のクリスマスマーケットｉｎ 東京スカイツリータウン® ２０２６」として4階スカイアリーナで開かれます。点灯時間・マーケットの料金はこのリリースには書かれていないので、行く前に公式の詳細ページで確かめてください。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '期間', text: '2025年11月1日（土）から12月25日（木）の開催と発表されました。', sourceUrl: 'https://www.tokyo-skytree.jp/press/post/681/', sourceLabel: '東京スカイツリー 公式サイト（プレスリリース）', checkedAt: '2026-12-13' },
          { label: 'イルミネーション', text: 'イルミネーションは11月6日から始まり、約53万球が彩ると発表されました。', sourceUrl: 'https://www.tokyo-skytree.jp/press/post/681/', sourceLabel: '東京スカイツリー 公式サイト（プレスリリース）', checkedAt: '2026-12-13' },
          { label: 'プロジェクションマッピング', text: '4階スカイアリーナの壁面でプロジェクションマッピングが上映されると発表されました。', sourceUrl: 'https://www.tokyo-skytree.jp/press/post/681/', sourceLabel: '東京スカイツリー 公式サイト（プレスリリース）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'kyoto-aquarium-suzuki-exhibit-2026',
    title: '京都水族館 企画展「あっちもこっちもスズキさん」',
    lede: 'スズキやマアジ、マハゼなど「スズキの仲間」を集めた企画展。大水槽の2階では双眼鏡で魚を探せて、魚の名前を覚えはじめた子と遊びながら見られます。年末まで続くので冬休み前の水族館にも組み込めます。',
    category: 'other',
    startDate: '2026-10-01', endDate: '2026-12-28',
    venue: '京都水族館', area: 'kyoto', city: '京都市',
    ageLabel: '0歳〜小学生', price: '無料（水族館の入場料は別途）',
    officialUrl: 'https://www.kyoto-aquarium.com/news/wayn6oy5uhm/',
    tags: ['水族館', '企画展', '雨でもOK', '京都駅周辺'],
    note: '公式お知らせに会期「2026年10月1日（木）～12月28日（月）」と明記（2026-10-26確認）。会場は1階休憩スペース（ペンギンエリアのスロープ前）と2階「京の海」大水槽です。',
  },
  {
    slug: 'kyoto-aquarium-chinanago-day-2026',
    title: '京都水族館「チンアナゴの日2026」',
    lede: '11月11日の「チンアナゴの日」にあわせた2週間の企画。階段にぬいぐるみを並べたフォトスポットができ、11日は11時11分から解説つきのごはんタイムがあります。11日限定の配布物は数量限定なので早めの来館が安心です。',
    category: 'seasonal',
    startDate: '2026-11-01', endDate: '2026-11-15',
    venue: '京都水族館', area: 'kyoto', city: '京都市',
    ageLabel: '0歳〜小学生',
    officialUrl: 'https://www.kyoto-aquarium.com/news/k_20261021/',
    tags: ['水族館', 'チンアナゴ', 'フォトスポット', '京都駅周辺'],
    note: '公式お知らせに期間「2026年11月1日（日）～11月15日（日）」と明記（2026-10-26確認）。11月11日は「午前11時11分」からごはんの時間があり、生きものの状況によって中止になる場合があります。企画単体の料金の記載はなく、入館料が必要です。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '特別展の会期', text: '2025年は10月16日（木）から12月1日（月）まで、特別展「極めて!チンアナゴ」が開催されました。', sourceUrl: 'https://www.kyoto-aquarium.com/news/details/7482.html', sourceLabel: '京都水族館（公式）', checkedAt: '2026-12-13' },
          { label: 'ごはんの時間', text: 'チンアナゴの日の11月11日、午前11時11分に「チンアナゴのごはんの時間」が開催されると発表されました。', sourceUrl: 'https://www.kyoto-aquarium.com/news/details/7482.html', sourceLabel: '京都水族館（公式）', checkedAt: '2026-12-13' },
          { label: '神経衰弱大会', text: '神経衰弱大会は2025年11月11日（火）10時20分から11時05分（予定）と発表されました。', sourceUrl: 'https://www.kyoto-aquarium.com/news/details/7482.html', sourceLabel: '京都水族館（公式）', checkedAt: '2026-12-13' },
          { label: '保護者の同伴', text: '「〇〇を極めて!チンアナゴ」は小学生以下は保護者の同伴が必要とされていました。', sourceUrl: 'https://www.kyoto-aquarium.com/news/details/7482.html', sourceLabel: '京都水族館（公式）', checkedAt: '2026-12-13' },
          { label: '抽選', text: '「〇〇を極めて!チンアナゴ」は応募多数の場合は抽選とされていました。', sourceUrl: 'https://www.kyoto-aquarium.com/news/details/7482.html', sourceLabel: '京都水族館（公式）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'sahimel-susuki-meiro-2026',
    title: 'ススキの迷路2026（三瓶山 北の原）',
    lede: '三瓶山北の原のススキ草原に、サヒメルのスタッフが手作りした迷路が出ます。初級・中級・上級の3コースで、初級と中級は小さな子でも歩けます。背の高いススキで子どもの姿が見えなくなりやすいので、手をつないで進むと安心です。',
    category: 'seasonal',
    startDate: '2026-10-10', endDate: '2026-11-03',
    venue: '島根県立三瓶自然館サヒメル（三瓶山 北の原）', area: 'shimane', city: '大田市',
    ageLabel: '未就学児〜小学生', price: '無料',
    officialUrl: 'https://www.nature-sanbe.jp/sahimel/event/7330',
    tags: ['迷路', 'ススキ', '外遊び', '無料'],
    note: '公式に会期「2026年10月10 – 11月3日」、場所は「三瓶山北の原（三瓶自然館裏手）」と明記（2026-10-26確認）。公式に「初級、中級は小さなお子さんから楽しめます」とあります。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '会期・場所', text: '2026年10月10日から11月3日まで、三瓶山北の原（三瓶自然館裏手）で開催され、無料と案内されていました。', sourceUrl: 'https://www.nature-sanbe.jp/sahimel/event/7330', sourceLabel: '島根県立三瓶自然館サヒメル 公式サイト', checkedAt: '2026-12-13' },
          { label: '内容', text: 'サヒメルスタッフ手作りの迷路で、初級・中級・上級の3コースがあると案内されていました。', sourceUrl: 'https://www.nature-sanbe.jp/sahimel/event/7330', sourceLabel: '島根県立三瓶自然館サヒメル 公式サイト', checkedAt: '2026-12-13' },
          { label: '子ども向け', text: '初級と中級は小さなお子さんから楽しめると案内されていました。', sourceUrl: 'https://www.nature-sanbe.jp/sahimel/event/7330', sourceLabel: '島根県立三瓶自然館サヒメル 公式サイト', checkedAt: '2026-12-13' },
          { label: '注意', text: '上級コースは背の高いススキで迷わないよう注意と案内されていました。', sourceUrl: 'https://www.nature-sanbe.jp/sahimel/event/7330', sourceLabel: '島根県立三瓶自然館サヒメル 公式サイト', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'aquas-aquart-exhibition-2026',
    title: 'しまね海洋館アクアス アクアート2026「うみ・いろ・かたち展」',
    lede: '休館日の水族館で障がいのある方などが制作した作品を、ペンギン館などに展示します。水槽と並んだ絵や造形を見て回れるので、いつもと違う水族館の楽しみ方ができます。シロイルカを見るついでに立ち寄れる企画です。',
    category: 'other',
    startDate: '2026-11-25', endDate: '2026-12-14',
    venue: '島根県立しまね海洋館アクアス', area: 'shimane', city: '浜田市',
    ageLabel: '0歳〜小学生',
    officialUrl: 'https://www.pref.shimane.lg.jp/press_release/2026/crjeluiqdeld.html',
    tags: ['水族館', 'アート', 'ペンギン', '雨でもOK'],
    note: '島根県の報道発表に作品展示「11月25日（水）〜12月14日（月）」、会場「ペンギン館ほか」と明記（2026-10-26確認）。展示の料金は発表に書かれていないため、入館料については公式でご確認ください。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '会期', text: '2025年は、アクアートの参加者作品が2025年11月26日(水)から12月15日(月)まで展示されました。', sourceUrl: 'https://aquas.or.jp/newstopics/post-18095/', sourceLabel: '島根県立しまね海洋館アクアス', checkedAt: '2026-12-13' },
          { label: 'アクアートとは', text: 'アクアートは、アクアスの休館日を利用して行われたイベントで、参加者の作品が展示されたと案内されています。', sourceUrl: 'https://aquas.or.jp/newstopics/post-18095/', sourceLabel: '島根県立しまね海洋館アクアス', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'kaikyokan-hahaha-exhibit-2026',
    title: '海響館 開館25周年特別企画展「ニコニコ(2525)歯歯歯(ははは)展」',
    lede: 'サメやフグ、ウツボなど生き物の歯の形と役割をくらべる企画展。触れる歯の標本や巨大ザメ・メガロドンのアゴの模型、トリックアートもあり、歯が生えはじめた子から小学生まで楽しめます。会期は年明けまで続きます。',
    category: 'other',
    startDate: '2026-07-04', endDate: '2027-01-11',
    venue: '下関市立しものせき水族館「海響館」', area: 'yamaguchi', city: '下関市',
    ageLabel: '0歳〜小学生',
    officialUrl: 'https://www.kaikyokan.com/cms/cp_event/260704_hahaha/',
    tags: ['水族館', '企画展', '雨でもOK', '冬休み'],
    note: '公式に会期「令和8年7月4日（土）～令和9年1月11日（月・祝）」と明記（2026-10-26確認）。会場は1階イベントホールです。',
  },
  {
    slug: 'kaikyokan-halloween-2026',
    title: '海響館 de ハロウィン 2026',
    lede: '今年のテーマは「毒をもつ生き物」。初めて展示するヤドクガエルなどを紹介し、水槽を背景にしたフォトスポットでは衣装を借りられます。ダイバートークもハロウィン版になり、10月31日まで楽しめます。',
    category: 'seasonal',
    startDate: '2026-10-01', endDate: '2026-10-31',
    venue: '下関市立しものせき水族館「海響館」', area: 'yamaguchi', city: '下関市',
    ageLabel: '0歳〜小学生',
    officialUrl: 'https://www.kaikyokan.com/cms/cp_event/https-www-kaikyokan-com-cms-cp_event-halloween2026/',
    tags: ['ハロウィン', '水族館', 'フォトスポット', '仮装'],
    note: '公式に期間「令和8年10月1日（木）～10月31日（土）」と明記（2026-10-26確認）。限定クッキー「海響館毒図鑑COOKIES」は1000個限定です。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '令和8年（2026年）',
        facts: [
          { label: '会期', text: '「海響館 de ハロウィン」は令和8年10月1日から31日までと告知されました。', sourceUrl: 'https://www.kaikyokan.com/cms/cp_event/https-www-kaikyokan-com-cms-cp_event-halloween2026/', sourceLabel: '下関市立しものせき水族館「海響館」 公式', checkedAt: '2026-12-13' },
          { label: '場所', text: '開催場所は2階セントラルホール、とれとれタンク、3階関門海峡水槽と告知されました。', sourceUrl: 'https://www.kaikyokan.com/cms/cp_event/https-www-kaikyokan-com-cms-cp_event-halloween2026/', sourceLabel: '下関市立しものせき水族館「海響館」 公式', checkedAt: '2026-12-13' },
          { label: '特別展示', text: '今年の特別展示は「毒」をもつ生き物に注目すると告知されました。', sourceUrl: 'https://www.kaikyokan.com/cms/cp_event/https-www-kaikyokan-com-cms-cp_event-halloween2026/', sourceLabel: '下関市立しものせき水族館「海響館」 公式', checkedAt: '2026-12-13' },
          { label: 'フォトスポット', text: '水槽を背景にしたフォトスポットがあり、衣装の貸し出しもあると告知されました。', sourceUrl: 'https://www.kaikyokan.com/cms/cp_event/https-www-kaikyokan-com-cms-cp_event-halloween2026/', sourceLabel: '下関市立しものせき水族館「海響館」 公式', checkedAt: '2026-12-13' },
          { label: '限定商品', text: '「海響館毒図鑑COOKIES」は10月1日から限定1000個で販売すると告知されました。', sourceUrl: 'https://www.kaikyokan.com/cms/cp_event/https-www-kaikyokan-com-cms-cp_event-halloween2026/', sourceLabel: '下関市立しものせき水族館「海響館」 公式', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'tokiwa-park-chokoku-lightup-2026',
    title: 'ときわ公園「彫刻の丘ライトアップ」',
    lede: '宇部のときわ公園で、彫刻の丘に並ぶ野外彫刻を夜にライトアップします。17時30分から点灯するので、日の短い冬は動物園や遊園地で遊んだ帰りに寄れます。夜の丘は冷えて足元も暗いので、防寒と歩きやすい靴で。',
    category: 'illumination',
    startDate: '2026-10-01', endDate: '2027-01-11',
    venue: 'ときわ公園（彫刻の丘）', area: 'yamaguchi', city: '宇部市',
    ageLabel: '0歳〜小学生',
    officialUrl: 'https://www.tokiwapark.jp/event/post_930.html',
    tags: ['ライトアップ', '夜のおでかけ', '公園', '彫刻'],
    note: '公式に期間「2026年10月01日(木) ～2027年01月11日(月)」、時間「17:30～22:00」と明記（2026-10-26確認）。',
  },
  {
    slug: 'southeast-botanical-illumination-2026',
    title: '沖縄南国イルミネーション2026-2027（東南植物楽園）',
    lede: '植物園の夜を光で彩る、2027年5月23日まで続く長期の沖縄南国イルミネーション。今季は海をイメージした「ひかりの海」が加わり、音楽に合わせたレーザーショーもあります。3歳以下は無料。12月19日（土）～2027年1月3日（日）、1月9日（土）～11日（月）は料金が異なります。',
    category: 'illumination',
    startDate: '2026-10-24', endDate: '2027-05-23',
    venue: '東南植物楽園', area: 'okinawa', city: '沖縄市',
    ageLabel: '0歳〜（3歳以下無料）', price: '夜の部入園券 15歳以上2,500円／4〜14歳900円／3歳以下無料（12/19〜1/3・1/9〜1/11は料金が異なる）',
    officialUrl: 'https://www.southeast-botanical.jp/illumination/',
    tags: ['イルミネーション', '夜のおでかけ', '植物園', '冬休み'],
    note: '公式に期間「2026.10.24 - 2027.5.23」、点灯「17:00~22:00」と明記（2026-10-26確認）。最終受付は21:30です。12/19〜1/3と1/9〜1/11はクリスマス・年末年始のイベント期間で、料金が通常と異なります。',
    recurring: 'annual',
  },
  {
    slug: 'okinawa-kodomonokuni-aki-kanshasai-2026',
    title: '沖縄こどもの国 秋の感謝祭2026',
    lede: '1か月間、日替わりでイベントがある動物園の秋祭り。土日祝の17時以降は大人の入園料が半額になる「NIGHT ZOO」があり、15歳以下はもともと無料です。ヒーローショーもあるので幼児から小学生まで一日遊べます。',
    category: 'matsuri',
    startDate: '2026-11-01', endDate: '2026-11-30',
    venue: '沖縄こどもの国', area: 'okinawa', city: '沖縄市',
    ageLabel: '0歳〜小学生', price: 'NIGHT ZOO（11/1〜11/29の土日祝17:00〜）16歳以上 通常1,000円→500円、15歳以下無料',
    officialUrl: 'https://www.okzm.jp/event/5373/',
    tags: ['動物園', 'ナイトズー', 'ヒーローショー', '秋'],
    note: '公式に期間「2026年11月1日（日）～30日（月）」と明記（2026-10-26確認）。ヒーローショーは11/1と11/8の「①11:00 ②14:00」で観覧無料です。ナイトズーの割引は窓口の当日券だけで、11/29までです。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '会期', text: '2026年11月1日（日）から30日（月）に開催されました。', sourceUrl: 'https://www.okzm.jp/event/5373/', sourceLabel: '沖縄こどもの国（公式）', checkedAt: '2026-12-13' },
          { label: 'NIGHT ZOO入園半額', text: 'NIGHT ZOOは17時以降、16歳以上の入園料が通常1,000円のところ500円と案内されていました。', sourceUrl: 'https://www.okzm.jp/event/5373/', sourceLabel: '沖縄こどもの国（公式）', checkedAt: '2026-12-13' },
          { label: 'NIGHT ZOOの時間', text: 'NIGHT ZOOの入園半額は11月1日から29日の土日祝、17時から21時（最終入園20時）でした。', sourceUrl: 'https://www.okzm.jp/event/5373/', sourceLabel: '沖縄こどもの国（公式）', checkedAt: '2026-12-13' },
          { label: '沖縄市民無料デー', text: '11月23日（月・勤労感謝の日）は、沖縄市在住の人の入園料が無料と案内されていました。', sourceUrl: 'https://www.okzm.jp/event/5373/', sourceLabel: '沖縄こどもの国（公式）', checkedAt: '2026-12-13' },
          { label: '混雑', text: '11月23日は大変混雑が予想されるため、公共機関の利用が案内されていました。', sourceUrl: 'https://www.okzm.jp/event/5373/', sourceLabel: '沖縄こどもの国（公式）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'hakkeijima-hanabi-symphonia-november-2026',
    title: '横浜・八景島シーパラダイス 花火シンフォニア（11月）',
    lede: '音楽と花火を細かく合わせた約10分間の花火ショー。20時開始なので、シーパラで一日遊んだ締めくくりに家族で見られます。ボードウォーク周辺で見るのが中心で、一部は有料の観覧席です。',
    category: 'show',
    startDate: '2026-11-21', endDate: '2026-11-22',
    venue: '横浜・八景島シーパラダイス', area: 'kanagawa', city: '横浜市金沢区',
    ageLabel: '0歳〜',
    officialUrl: 'https://www.seaparadise.co.jp/hanabisymphonia2026/index.html',
    tags: ['花火', 'ショー', '夜', '横浜'],
    note: '公式の日程表に「11月：21(土)、22(日)」、時間は「10月以降：20:00～(約10分間)」と掲載（2026-10-26確認）。悪天候の場合は中止になることがあります。',
    recurring: 'annual',
  },
  {
    slug: 'hirosaki-castle-kiku-momiji-2026',
    title: '弘前城菊と紅葉まつり2026',
    lede: 'カエデと桜の紅葉に囲まれた弘前公園で、菊のフラワーアートや菊花展を楽しめる秋まつり。会期中は無料の「ちびっ子新幹線」が毎日走り、夜は紅葉のライトアップも。日が落ちると冷え込むので防寒をしっかり。',
    category: 'seasonal',
    startDate: '2026-10-30', endDate: '2026-11-08',
    venue: '弘前公園（メイン会場：弘前城植物園）', area: 'aomori', city: '弘前市',
    ageLabel: '0歳〜小学生', price: '弘前城植物園 大人（高校生以上）320円・小人（小・中学生）100円',
    officialUrl: 'https://www.hirosaki-kanko.or.jp/edit.html?id=cat02_autumn_momiji',
    tags: ['紅葉', 'ライトアップ', '菊まつり', 'ちびっ子新幹線'],
    note: '弘前観光コンベンション協会の特設ページに会期「2026年10月30日(金)～11月8日(日)」と明記（2026-10-26確認）。ちびっ子新幹線は期間中毎日9:00〜16:00で無料です。紅葉の特別ライトアップは10月30日から11月中旬の16:00〜21:00で、まつりの閉幕後もしばらく続きます。',
    recurring: 'annual',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '会期', text: '会期は2026年10月30日（金）から11月8日（日）の10日間でした。', sourceUrl: 'https://www.hirosaki-kanko.or.jp/edit.html?id=cat02_autumn_momiji', sourceLabel: '弘前観光コンベンション協会（公式）', checkedAt: '2026-12-13' },
          { label: '弘前城植物園の入園料', text: '弘前城植物園の入園料（個人）は大人320円、小人100円でした。', sourceUrl: 'https://www.hirosaki-kanko.or.jp/edit.html?id=cat02_autumn_momiji', sourceLabel: '弘前観光コンベンション協会（公式）', checkedAt: '2026-12-13' },
          { label: 'ライトアップ', text: '紅葉のライトアップは16時から21時で、11月15日（日）までの延長が決まったと案内されました。', sourceUrl: 'https://www.hirosaki-kanko.or.jp/edit.html?id=cat02_autumn_momiji', sourceLabel: '弘前観光コンベンション協会（公式）', checkedAt: '2026-12-13' },
          { label: 'プロジェクションマッピング', text: '期間中は毎日17時30分からプロジェクションマッピングも行われると案内されていました。', sourceUrl: 'https://www.hirosaki-kanko.or.jp/edit.html?id=cat02_autumn_momiji', sourceLabel: '弘前観光コンベンション協会（公式）', checkedAt: '2026-12-13' },
          { label: '古木・名木鑑賞ツアー', text: '11月3日（火・祝）10時から11時30分の古木・名木鑑賞ツアーは無料で、定員30名の先着順でした。', sourceUrl: 'https://www.hirosaki-kanko.or.jp/edit.html?id=cat02_autumn_momiji', sourceLabel: '弘前観光コンベンション協会（公式）', checkedAt: '2026-12-13' },
          { label: '駐車場', text: '弘南鉄道の沿線9か所に無料駐車場が設定され、利用できると案内されていました。', sourceUrl: 'https://www.hirosaki-kanko.or.jp/edit.html?id=cat02_autumn_momiji', sourceLabel: '弘前観光コンベンション協会（公式）', checkedAt: '2026-12-13' },
          { label: '雨天・悪天候', text: '屋外イベントのため、悪天候の場合は中止になることがあると案内されていました。', sourceUrl: 'https://www.hirosaki-kanko.or.jp/edit.html?id=cat02_autumn_momiji', sourceLabel: '弘前観光コンベンション協会（公式）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'koiwai-winter-lights-2026',
    title: '第13回 KOIWAI Winter Lights 銀河農場の夜',
    lede: '小岩井農場のまきば園を光で飾る冬のイルミネーション。銀河鉄道をイメージした演出の中を歩けて、小学生以下は無料です。大晦日と元日には短い花火も。夜の雫石は冷え込むので、厚手の防寒と雪道への備えを。',
    category: 'illumination',
    startDate: '2026-12-01', endDate: '2027-01-17',
    venue: '小岩井農場 まきば園', area: 'iwate', city: '雫石町',
    ageLabel: '0歳〜小学生', price: '大人（中学生以上）1,000円・小学生以下無料',
    officialUrl: 'https://www.koiwaifarm.com/event/post-4119/',
    tags: ['イルミネーション', '冬', '牧場', '花火'],
    note: '公式に会期「2026年12月1日（火）～2027年1月17日（日）」と明記（2026-10-26確認）。営業は16:00〜20:00（最終入場19:00）、12月31日のみ16:00〜19:00（最終入場18:00）です。12月31日の18:30からと1月1日の19:30から、それぞれ約5分の花火があります。',
    recurring: 'annual',
  },
  {
    slug: 'toyama-science-museum-mijika-tori-2026',
    title: '富山市科学博物館 企画展「みてみて！身近にくらす鳥」',
    lede: '富山で見られる身近な鳥を写真と標本で紹介する冬の企画展。散歩で見かける鳥の名前がわかるようになり、外遊びが楽しくなります。高校生以下は観覧無料。年末年始と2月上旬に休館があるので日付を確かめて。',
    category: 'other',
    startDate: '2026-12-05', endDate: '2027-02-21',
    venue: '富山市科学博物館', area: 'toyama', city: '富山市',
    ageLabel: '0歳〜小学生', price: '観覧料（高校生以下無料）',
    officialUrl: 'https://www.tsm.toyama.toyama.jp/?tid=104379',
    tags: ['科学博物館', '鳥', '企画展', '雨でもOK'],
    note: '公式に会期「2026年12月5日(土)〜2月21日(日)」と明記（2026-10-26確認）。会場は2階特別展示室。期間中は「12月28日から1月4日まで、2月1日～3日まで休館」です。',
  },
  {
    slug: 'tad-toyama-ponpon-stamp-2026',
    title: '富山県美術館 オープンラボ「ぽんぽんスタンプ」',
    lede: '日用品で作ったスタンプをはがきにぽんぽん押して、オリジナルのカードを作る無料のワークショップ。予約不要で、時間内ならいつでも参加できます。美術館が初めての子でも気軽に立ち寄れる企画です。',
    category: 'workshop',
    startDate: '2026-10-08', endDate: '2026-12-28',
    venue: '富山県美術館', area: 'toyama', city: '富山市',
    ageLabel: '子ども〜大人', price: '無料',
    officialUrl: 'https://tad-toyama.jp/exhibition-event/20880',
    tags: ['美術館', '工作', '無料', '予約不要'],
    note: '公式に期間「2026年10月8日（木）～12月28日（月）」と明記（2026-10-26確認）。活動時間は10:00〜12:00／14:00〜16:00（入場は30分前まで）、会場は3階アトリエです。',
  },
  {
    slug: 'aquamarine-sanma-no-gakko-2026',
    title: 'アクアマリンふくしま 企画展「サンマの学校」',
    lede: 'サンマ飼育歴28年の飼育員がプロデュースする企画展。サンマの裏話や生態をとことん掘り下げます。会期は年明けの1月11日までと長く、冬休みの水族館めぐりでも見られます。',
    category: 'seasonal',
    startDate: '2026-07-15', endDate: '2027-01-11',
    venue: 'アクアマリンふくしま', area: 'fukushima', city: 'いわき市',
    price: '入館料 大人1,850円・小〜高校生900円・未就学児無料',
    officialUrl: 'https://www.aquamarine.or.jp/events/exhibition_sanma2026/',
    tags: ['水族館', '企画展', '冬休み'],
    note: '公式に「2026年7月15日（水）～2027年1月11日（月・祝）」と明記（2026-11-02確認）。会場は本館1階マリンホールとエントランスホールです。',
  },
  {
    slug: 'space-park-norman-the-snowman-2026',
    title: 'スペースパーク 冬のドーム映像「ノーマン・ザ・スノーマン ～こどもたちのひとつ星～」',
    lede: '郡山駅前のスペースパークに、雪だるまノーマンの新作が冬のドーム番組として登場。人形アニメとCGを組み合わせた約45分の物語で、前半に星空紹介も入ります。親子の冬のお出かけに。',
    category: 'show',
    startDate: '2026-12-05', endDate: '2027-01-11',
    venue: '高柳電設工業スペースパーク（郡山市ふれあい科学館）', area: 'fukushima', city: '郡山市',
    price: '宇宙劇場 幼児100円・小中学生200円・高校大学生等300円・一般400円',
    officialUrl: 'https://space-park.jp/contents/special/archives/202610/291000.html',
    tags: ['プラネタリウム', '科学館', '冬休み', 'クリスマス'],
    note: '公式に「2026年12月５日(土)～2027年１月11日(月・祝)」と明記（2026-11-02確認）。上映は期間中の土日祝と冬休み期間（12/24〜1/7）です。',
  },
  {
    slug: 'thomasland-christmas-2026',
    title: 'トーマスランドクリスマス 2026',
    lede: '富士急ハイランドのトーマスランドがクリスマス仕様に。土日祝の絵本読み聞かせ会や、ゴールで限定ステッカーがもらえるスタンプラリーがあり、12月19・20日はトップハム・ハット卿のグリーティングも予定されています。',
    category: 'seasonal',
    startDate: '2026-11-02', endDate: '2027-01-11',
    venue: '富士急ハイランド', area: 'yamanashi', city: '富士吉田市',
    officialUrl: 'https://www.fujiq.jp/event/thomasland_chrismas2026.html',
    tags: ['遊園地', 'クリスマス', 'キャラクター', '冬休み'],
    note: '公式に「2026年11月2日(月)～2027年1月11日(月)」と明記（2026-11-02確認）。読み聞かせ会は土日祝で、スタンプラリーのステッカーは無くなり次第終了です。',
  },
  {
    slug: 'yamanashi-kagakukan-kidstime-stellars-2026',
    title: '山梨県立科学館 キッズタイム「宇宙探検隊 ステラーズ 星と森のストーリー」',
    lede: '甲府の県立科学館プラネタリウムの冬春番組。不時着した宇宙探検隊が、地球で森をよみがえらせる手がかりを探す物語です。翌年3月中旬まで上映されるので、初めてのプラネタリウムの候補にも。',
    category: 'show',
    startDate: '2026-11-07', endDate: '2027-03-14',
    venue: '山梨県立科学館', area: 'yamanashi', city: '甲府市',
    ageLabel: 'どなたでも', price: '一般・大学生310円、3歳〜高校生120円（入館料別途）',
    officialUrl: 'https://www.kagakukan.pref.yamanashi.jp/planetarium/info.php?no=209',
    tags: ['プラネタリウム', '科学館', '冬休み'],
    note: '公式に「2026年11月7日～2027年3月14日」と明記（2026-11-02確認）。観覧券は当日、投影開始10分前まで先着順で販売します。',
  },
  {
    slug: 'omoriyama-capybara-yukko-2026',
    title: '大森山動物園「カピバラの湯っこ」',
    lede: '大森山動物園の冬の名物。お湯につかるカピバラの姿を午前中に観察できる企画で、11月は土日祝と26日、12月は日曜、1〜2月は土日祝と時期で開催日が変わります。日程を確かめて出かけたい催しです。',
    category: 'seasonal',
    startDate: '2026-11-01', endDate: '2027-02-28',
    venue: '秋田市大森山動物園', area: 'akita', city: '秋田市',
    officialUrl: 'https://www.city.akita.lg.jp/zoo/news/1008854/1044496.html',
    tags: ['動物園', '冬', 'カピバラ'],
    recurring: 'annual',
    note: '公式に「令和8年11月1日（日曜日）から29日（日曜日）までの土日祝日」などと明記（2026-11-02確認）。午前10時から11時30分頃までで、毎日開催ではありません。天候や動物の体調で変更・中止の場合があります。',
  },
  {
    slug: 'zenkoji-omotesando-illumination-2026',
    title: '善光寺表参道イルミネーション2026-2027',
    lede: '長野駅前から善光寺まで続く表参道が、LEDの光の参道に変わります。街なかを歩くだけで楽しめる冬の散歩道で、長野駅から続く通りなので、電車でのお出かけの帰りにも組み込みやすい企画です。',
    category: 'illumination',
    startDate: '2026-11-14', endDate: '2027-02-14',
    venue: '善光寺表参道（長野駅前交差点〜善光寺交差点）', area: 'nagano', city: '長野市',
    officialUrl: 'https://www.city.nagano.nagano.jp/n150800/kanko/p006155.html',
    tags: ['イルミネーション', '冬', '長野駅'],
    recurring: 'annual',
    note: '長野市公式に「2026年11月14日（土曜日）～2027年2月14日（日曜日）」「17時00分～22時00分」と明記（2026-11-02確認）。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025-2026',
        facts: [
          { label: '期間・時間', text: '表参道のイルミネーションは2025年11月15日から2026年2月23日まで、17時から22時に点灯しました。', sourceUrl: 'https://www.city.nagano.nagano.jp/n150800/kanko/p006154.html', sourceLabel: '長野市公式ホームページ', checkedAt: '2026-12-13' },
          { label: '点灯時間', text: '点灯時間は17時から22時でした。', sourceUrl: 'https://www.city.nagano.nagano.jp/n150800/kanko/p006154.html', sourceLabel: '長野市公式ホームページ', checkedAt: '2026-12-13' },
          { label: '点灯式', text: '点灯式は2025年11月15日16時30分から、ながの東急百貨店前広場で行われました。', sourceUrl: 'https://www.city.nagano.nagano.jp/n150800/kanko/p006154.html', sourceLabel: '長野市公式ホームページ', checkedAt: '2026-12-13' },
          { label: '子ども向け', text: '「こどものモール」は子どもがさまざまな体験を楽しめるマルシェイベントで、事前申し込みは不要でした。', sourceUrl: 'https://www.city.nagano.nagano.jp/n150800/kanko/p006154.html', sourceLabel: '長野市公式ホームページ', checkedAt: '2026-12-13' },
          { label: '長野灯明まつり', text: '第二十三回長野灯明まつりは2026年2月20日から23日の18時から21時に開催されました。', sourceUrl: 'https://www.city.nagano.nagano.jp/n150800/kanko/p006154.html', sourceLabel: '長野市公式ホームページ', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'azumino-winter-illumination-2026',
    title: 'Winter Illumination 2026 AZUMINO BLOOM（国営アルプスあづみの公園）',
    lede: '国営公園の堀金・穂高地区が夜の光の庭に。冬のあいだ長く開催され、期間中はイルミネーションコンサートなどの催しも用意されます。休園日があるので、出かける日は公式の日程表を確認して。',
    category: 'illumination',
    startDate: '2026-11-07', endDate: '2027-01-31',
    venue: '国営アルプスあづみの公園', area: 'nagano', city: '安曇野市',
    officialUrl: 'https://www.azumino-koen.jp/horigane_hotaka/new/topics.php?id=3217',
    tags: ['イルミネーション', '公園', '冬', '国営公園'],
    note: '公式に「2026年11月7日（土）～2027年1月31日（日）」「点灯時間／16：30～21：00」と明記（2026-11-02確認）。堀金・穂高地区で開催し、休園日は公式の案内で確認してください。',
  },
  {
    slug: 'miyakonojo-machinaka-illumination-2026',
    title: '都城まちなかイルミネーション',
    lede: 'まちなか広場を中心に、中央通りやときわ通りが光に包まれる都城の冬の恒例行事。商店街をめぐりながら歩いて楽しめます。初日の11月14日は点灯式に合わせ、昼過ぎから夕方までマルシェも開かれます。',
    category: 'illumination',
    startDate: '2026-11-14', endDate: '2027-01-11',
    venue: 'まちなか広場ほか', area: 'miyazaki', city: '都城市',
    officialUrl: 'https://www.kanko-miyazaki.jp/event/2696',
    tags: ['イルミネーション', '冬', 'マルシェ'],
    recurring: 'annual',
    note: '宮崎県公式観光サイトに「2026年11月14日（土）～2027年1月11日（月・祝）」「17：00～22：00」と明記（2026-11-02確認）。',
  },
  {
    slug: 'saga-light-fantasy-2026',
    title: 'サガ・ライトファンタジー2026',
    lede: '佐賀市の中央大通りを光で彩る、佐賀の冬の定番イルミネーション。今年は翌年2月まで続く長い会期で、夜10時半まで点灯します。街なかの通りなので、夕食の行き帰りに親子で立ち寄りやすいのが魅力です。',
    category: 'illumination',
    startDate: '2026-10-29', endDate: '2027-02-14',
    venue: '佐賀市中央大通り（シンボルロード）', area: 'saga', city: '佐賀市',
    officialUrl: 'https://sagalf.jp/main/1.html',
    tags: ['イルミネーション', '冬'],
    recurring: 'annual',
    note: '公式に「期間：2026年10月29日（木）～2027年2月14日（日）」「時間：17時～22時30分」と明記（2026-11-02確認）。',
  },
  {
    slug: 'amaminosato-night-garden-2026',
    title: '奄美の里ナイトガーデン2026',
    lede: '鹿児島市の庭園施設・奄美の里が、夜だけ光の庭に変わります。ライトアップされた庭園と木々のイルミネーションを親子で歩いてめぐれる冬の夜のお出かけで、最終受付は20時半です。',
    category: 'illumination',
    startDate: '2026-10-31', endDate: '2026-12-28',
    venue: '奄美の里', area: 'kagoshima', city: '鹿児島市',
    price: '大人600円・高校生500円・小中学生400円',
    officialUrl: 'https://www.kagoshima-yokanavi.jp/event/20343',
    tags: ['イルミネーション', '庭園', '夜'],
    note: '鹿児島市公式観光サイトに「2026年10月31日～12月28日」「18：00～21：00（最終受付20：30）」と明記（2026-11-02確認）。',
  },
  {
    slug: 'ibaraki-flowerpark-moonlight-rose-garden-2026',
    title: 'Moonlight Rose Garden2026～月夜にひらく、まほうのとびら～（いばらきフラワーパーク）',
    lede: '石岡市のいばらきフラワーパークが夜の光の庭に。「月夜にひらく、まほうのとびら」を題材に園内を演出します。未就学児は無料で、会期は翌年1月まで。休園日や入れ替え期間があるので、行く日の営業を公式で確かめて。',
    category: 'illumination',
    startDate: '2026-10-10', endDate: '2027-01-24',
    venue: 'いばらきフラワーパーク', area: 'ibaraki', city: '石岡市',
    price: '大人1,200〜1,500円・小中学生400〜500円・未就学児無料',
    officialUrl: 'https://www.flowerpark.or.jp/Illumination/',
    tags: ['イルミネーション', '花', 'バラ'],
    note: '公式に「2026.10.10[土] ▶︎ 2027.1.24[日]」と明記（2026-11-02確認）。2026年11月24〜27日は開催がなく、料金は時期で異なります。',
  },
  {
    slug: 'makino-iwatani-yukiko-2026',
    title: '岩谷雪子作品展「草木と出会う−Encountering Plants」（高知県立牧野植物園）',
    lede: '身近な草花を集めて乾かし、繊細な立体作品に仕立てる造形作家の展覧会。“雑草”と呼ばれる植物に光を当てた作品など約50点が並びます。翌年3月までの長い会期で、園内散策と合わせて親子で植物の不思議にふれられます。',
    category: 'other',
    startDate: '2026-10-03', endDate: '2027-03-22',
    venue: '高知県立牧野植物園', area: 'kochi', city: '高知市',
    officialUrl: 'https://www.makino.or.jp/event/detail.php?id=1120',
    tags: ['植物園', '企画展', '長期開催'],
    note: '公式に「2026年10月3日(土) ～ 2027年3月22日(月・休)」と明記（2026-11-02確認）。会場は牧野富太郎記念館展示館です。',
  },
  {
    slug: 'laguna-precure-festival-2026',
    title: '名探偵プリキュア！ いっしょになぞとき！ はなまるかいけつフェスティバル！ in ラグーナテンボス',
    lede: '放送中の『名探偵プリキュア！』を題材にした体験型イベントが、ラグーナテンボスのセロシアホールで開催。親子でなぞときに挑戦できる内容です。参加料とは別にラグナシアの入園券が必要で、小学生未満は保護者同伴です。',
    category: 'other',
    startDate: '2026-11-01', endDate: '2027-01-31',
    venue: 'ラグーナテンボス', area: 'aichi', city: '蒲郡市',
    price: '1人700円（3歳未満無料・別途ラグナシア入園券が必要）',
    officialUrl: 'https://www.lagunatenbosch.co.jp/event/2026/precure/index.html',
    tags: ['テーマパーク', 'プリキュア', 'なぞとき', '長期開催'],
    note: '公式に「開催期間／2026年11月1日(日)～2027年1月31日(日)」と明記（2026-11-02確認）。',
  },
  {
    slug: 'misawa-phantasia-2026',
    title: 'ミサワパンタシア',
    lede: '三沢市の中心街・なかよし公園に高さ16mのビッグツリーが立ち、周辺を光で彩る冬のイルミネーションです。入場は無料で、「なかよしスタンプラリー」も同時開催。親子で歩きながら楽しめます。',
    category: 'illumination',
    startDate: '2026-11-20', endDate: '2027-01-31',
    venue: 'なかよし公園', area: 'aomori', city: '三沢市',
    price: '無料',
    officialUrl: 'https://aomori-tourism.com/event/detail_8988.html',
    tags: ['イルミネーション', '冬', '無料'],
    note: '青森県公式観光サイトに「2026年11月20日（金）～2027年1月31日(日)」「17:30～24:00」と明記（2026-11-02確認）。',
  },
  {
    slug: 'oita-hikari-no-fantasy-2026',
    title: 'おおいた光のファンタジー2026～明日に架ける星～',
    lede: '大分駅前から中央通り、ふないアクアパーク、若草公園までを約55万球の光が染める、大分の冬の恒例行事です。街なかの複数の場所を歩いてめぐれるので、駅周辺のお出かけと合わせやすい企画です。',
    category: 'illumination',
    startDate: '2026-10-30', endDate: '2027-02-14',
    venue: 'JR大分駅周辺・中央通り・若草公園ほか', area: 'oita', city: '大分市',
    officialUrl: 'https://hikarioita.net/',
    tags: ['イルミネーション', '冬', '大分駅'],
    recurring: 'annual',
    note: '公式に「2026.10.30(金) - 2027.2.14(日)」と明記（2026-11-02確認）。',
  },
  {
    slug: 'sumida-chinanago-xmas-tree-2026',
    title: 'チンアナゴクリスマスツリー（すみだ水族館）',
    lede: '高さ約2メートルのツリーを、チンアナゴの仲間のぬいぐるみ1,111個が埋め尽くす冬の展示。エントランスに置かれるので、入館してすぐ親子で数えたり写真を撮ったりして楽しめます。',
    category: 'seasonal',
    startDate: '2026-11-07', endDate: '2026-12-28',
    venue: 'すみだ水族館', area: 'tokyo', city: '墨田区',
    officialUrl: 'https://www.sumida-aquarium.com/news/20261030/',
    tags: ['クリスマス', '水族館', '屋内'],
    recurring: 'annual',
    note: '公式に「設置期間：2026年11月7日（土）～12月28日（月）」と明記（2026-11-02確認）。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '設置期間', text: '2025年11月18日（火）から2026年1月12日（月）の設置と発表されました。', sourceUrl: 'https://www.sumida-aquarium.com/news/5601/', sourceLabel: 'すみだ水族館 公式サイト', checkedAt: '2026-12-13' },
          { label: '設置場所', text: '設置場所は6階の特設スペースと発表されました。', sourceUrl: 'https://www.sumida-aquarium.com/news/5601/', sourceLabel: 'すみだ水族館 公式サイト', checkedAt: '2026-12-13' },
          { label: 'クリスマスメニュー', text: '5階ペンギンカフェのクリスマス金魚サンデーは、2025年12月1日から25日の販売と発表されました。', sourceUrl: 'https://www.sumida-aquarium.com/news/5601/', sourceLabel: 'すみだ水族館 公式サイト', checkedAt: '2026-12-13' },
          { label: '価格', text: 'クリスマス金魚サンデーの価格は900円（税込み）と発表されました。', sourceUrl: 'https://www.sumida-aquarium.com/news/5601/', sourceLabel: 'すみだ水族館 公式サイト', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'motherfarm-mother-illumi-2026',
    title: 'マザーイルミ 2026-2027',
    lede: '東京湾を見下ろす鹿野山の牧場で、夕景から夜景へ移る空とイルミネーションを楽しむ冬の夜イベント。羊のエサやりや夜のショーもあり、光だけでなく動物とのふれあいも一緒に組めます。',
    category: 'illumination',
    startDate: '2026-10-31', endDate: '2027-02-28',
    venue: 'マザー牧場', area: 'chiba', city: '富津市',
    price: '16:00以降 大人900円・小人450円（日中からの入場は大人1,800円・小人900円）',
    officialUrl: 'https://www.motherfarm.co.jp/information/illumination2026/',
    tags: ['イルミネーション', '動物', '夜'],
    recurring: 'annual',
    note: '公式に「2026/10/31▶2027/2/28の土日祝」と明記（2026-11-02確認）。連日開催ではありません。年末年始の開催日は公式で確認してください。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025-2026',
        facts: [
          { label: '開催日', text: '2025-2026は2025年11月1日から2026年3月1日の土日祝などに開催と案内されました。', sourceUrl: 'https://web.archive.org/web/20251031061055/https://www.motherfarm.co.jp/information/illumination2025/', sourceLabel: 'マザー牧場 公式（保存ページ）', checkedAt: '2026-12-13' },
          { label: '開催時間', text: '開催時間は16時から19時30分と案内されました。', sourceUrl: 'https://web.archive.org/web/20251031061055/https://www.motherfarm.co.jp/information/illumination2025/', sourceLabel: 'マザー牧場 公式（保存ページ）', checkedAt: '2026-12-13' },
          { label: '入場料', text: '16時以降の大人の入場料は900円(日中からの入場は1,800円)と案内されました。', sourceUrl: 'https://web.archive.org/web/20251031061055/https://www.motherfarm.co.jp/information/illumination2025/', sourceLabel: 'マザー牧場 公式（保存ページ）', checkedAt: '2026-12-13' },
          { label: '駐車料', text: '16時以降は駐車料無料(日中からの駐車料は1,000円)と案内されました。', sourceUrl: 'https://web.archive.org/web/20251031061055/https://www.motherfarm.co.jp/information/illumination2025/', sourceLabel: 'マザー牧場 公式（保存ページ）', checkedAt: '2026-12-13' },
          { label: 'ひつじのエサやり', text: 'ひつじのエサやり体験は16時から18時で、エサ代200円、雨天中止と案内されました。', sourceUrl: 'https://web.archive.org/web/20251031061055/https://www.motherfarm.co.jp/information/illumination2025/', sourceLabel: 'マザー牧場 公式（保存ページ）', checkedAt: '2026-12-13' },
          { label: 'ナイト遊園地', text: 'ナイト遊園地の乗り放題は2,100円で、16時から観覧車下チケット売り場で販売と案内されました。', sourceUrl: 'https://web.archive.org/web/20251031061055/https://www.motherfarm.co.jp/information/illumination2025/', sourceLabel: 'マザー牧場 公式（保存ページ）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'kobesuma-sumasea-christmas-2026',
    title: 'スマシークリスマス2026',
    lede: 'クリスマスソングに合わせたオルカのパフォーマンスと、各日最終回限定の夜のイルカの演出が楽しめる1週間。シャチを眺めながら食事ができる特別ディナーの日もあり、家族のクリスマスに向きます。',
    category: 'seasonal',
    startDate: '2026-12-19', endDate: '2026-12-25',
    venue: '神戸須磨シーワールド', area: 'hyogo', city: '神戸市須磨区',
    price: 'パフォーマンス観覧は入館料が必要。ディナーブッフェは別料金',
    officialUrl: 'https://www.kobesuma-seaworld.jp/guide/event/10753/',
    tags: ['クリスマス', '水族館', 'シャチ'],
    recurring: 'annual',
    note: '公式に「2026年12月19日（土）～12月25日（金）の期間中」と明記（2026-11-02確認）。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '会期', text: '2025年のスマシークリスマスのディナーブッフェは、2025年12月20日(土)から25日(木)の6日間と発表されました。', sourceUrl: 'https://www.kobesuma-seaworld.jp/news/7342/', sourceLabel: '神戸須磨シーワールド公式サイト', checkedAt: '2026-12-13' },
          { label: '時間', text: '2025年のディナーブッフェは、18時開始と18時30分開始の2回制(80分制)と発表されました。', sourceUrl: 'https://www.kobesuma-seaworld.jp/news/7342/', sourceLabel: '神戸須磨シーワールド公式サイト', checkedAt: '2026-12-13' },
          { label: '料金', text: '2025年のディナーブッフェのオーシャンエリアは、大人(中学生以上)12,000円(税込)と発表されました。', sourceUrl: 'https://www.kobesuma-seaworld.jp/news/7342/', sourceLabel: '神戸須磨シーワールド公式サイト', checkedAt: '2026-12-13' },
          { label: '予約', text: '2025年のディナーブッフェは、12月1日(月)0時から予約開始と発表されました。', sourceUrl: 'https://www.kobesuma-seaworld.jp/news/7342/', sourceLabel: '神戸須磨シーワールド公式サイト', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'kobesuma-penguin-walk-2026',
    title: 'ペンギンの散歩（神戸須磨シーワールド）',
    lede: 'マゼランペンギンが飼育員に見守られて屋上エリアをよちよち歩くプログラム。約15分の短い時間なので、小さな子でも飽きる前に見終えられ、入館のついでに予定へ組み込みやすい内容です。',
    category: 'show',
    startDate: '2026-10-16', endDate: '2027-03-31',
    venue: '神戸須磨シーワールド', area: 'hyogo', city: '神戸市須磨区',
    price: '無料（水族館の入館券が別途必要）',
    officialUrl: 'https://www.kobesuma-seaworld.jp/news/10470/',
    tags: ['ペンギン', '水族館'],
    note: '公式に「2026年10月16日（金）から2027年3月31日（水）まで」と明記（2026-11-02確認）。会場はアクアライブ4階のロッキーテラスです。',
  },
  {
    slug: 'hakone-glass-crystal-tree-abete-2026',
    title: '箱根ガラスの森美術館 クリスタル・ツリー「アベーテ」',
    lede: '高さ約10m、約15万粒のクリスタル・ガラスで作られたもみの木が冬の庭園に登場。昼は陽の光で七色に、夕暮れからはライトアップされた姿に変わります。土曜とクリスマスは夜まで開く特別営業の日もあります。',
    category: 'illumination',
    startDate: '2026-11-01', endDate: '2027-01-11',
    venue: '箱根ガラスの森美術館', area: 'kanagawa', city: '足柄下郡',
    officialUrl: 'https://www.hakone-garasunomori.jp/garden/christmas/',
    tags: ['イルミネーション', 'クリスマス', '美術館'],
    note: '公式に「展示期間：2026年11月1日(日)から2027年1月11日（月・祝）まで」と明記（2026-11-02確認）。特別ナイト営業は11/7〜12/19の土曜と12/23〜25で、10:00〜19:00です。夕方は気温が急に下がるので防寒を。',
  },
  {
    slug: 'himeji-atarayo-yumekagami-2026',
    title: '姫路城イルミネーション あたら夜の夢鏡',
    lede: '姫路城三の丸広場に大きな水鏡「夢鏡」が現れ、光と映像が水面に揺らめく冬の夜の企画です。石垣のプロジェクションマッピングもあり、参加は無料。第1期（12/6まで）は光の道を歩ける演出もあります。',
    category: 'illumination',
    startDate: '2026-11-20', endDate: '2027-01-11',
    venue: '姫路城三の丸広場', area: 'hyogo', city: '姫路市',
    price: '無料',
    officialUrl: 'https://www.himeji-kanko.jp/event/2002/',
    tags: ['イルミネーション', '無料', 'お城'],
    recurring: 'annual',
    note: '公式に「2026年11月20日(金)～2026年12月6日(日)」「2026年12月7日(月)～2027年1月11日(月)」と明記（2026-11-02確認）。17:00〜22:00で、第2期は演出が一部のみになります。',
  },
  {
    slug: 'skytree-sanrio-hokusai-2026',
    title: '雲の上の浮世絵～サンリオキャラクターズとめぐる北斎展～ in TOKYO SKYTREE',
    lede: '東京スカイツリーの展望台で、サンリオキャラクターたちと北斎の浮世絵をめぐる冬の企画。天望回廊の展示やスタンプラリー、フォトサービスが予定され、会期は3月初めまで続きます。',
    category: 'other',
    startDate: '2026-12-01', endDate: '2027-03-02',
    venue: '東京スカイツリー', area: 'tokyo', city: '墨田区',
    price: '天望デッキ・天望回廊への入場料金が必要',
    officialUrl: 'https://www.tokyo-skytree.jp/event/special/sanrio/hokusai/',
    tags: ['キャラクター', '展望台', '屋内', '雨の日'],
    note: '公式イベント一覧に「2026年12月1日(火) ~ 2027年3月2日(火)」と明記（2026-11-02確認）。内容の詳細は公式で順次公開されます。',
  },
  // ===== 2026-11-09 週次メンテ追加（冬の在庫の前倒し・公式の生HTMLで日付確認） =====
  {
    slug: 'tokyo-mega-illumi-2026',
    title: '東京メガイルミ 2026-2027（大井競馬場）',
    lede: '大井競馬場の広い敷地を使った冬のイルミネーション。長い光のトンネルや大きなツリーに加え、ポニーやミニチュアホースとふれあえる企画もあります。会場の再整備で来季から一時休止となるため、今季が見納めです。',
    category: 'illumination',
    startDate: '2026-10-31', endDate: '2027-01-10',
    venue: '大井競馬場（東京シティ競馬）', area: 'tokyo', city: '品川区',
    price: '大人800円〜・小中高生400円〜（日により変動）・未就学児無料',
    officialUrl: 'https://www.tokyomegaillumi.jp/',
    tags: ['イルミネーション', '冬', '夜', '動物ふれあい', '未就学児無料'],
    note: '公式に「2026年10月31日(土)～2027年1月10日(日) ※大井競馬開催日および12月26日・27日、1月1日を除く」と明記（2026-11-09確認）。原則16:30〜21:00（最終入場20:00）。公式トップでは11/16〜20・11/30〜12/4・12/24〜1/1も休業日と案内しているので、行く日は営業カレンダーで確認を。',
  },
  {
    slug: 'tokyo-dome-city-winter-illumination-2026',
    title: '東京ドームシティ ウィンターイルミネーション「TOKYO SNOW DOME CITY」',
    lede: '100万球を超える白い光で街全体を雪景色のように飾る冬のイルミネーション。高さ約15mのツリーの光のショーや、ベルを鳴らすと光が変わる巨大スノードームなど、子どもが参加できる仕掛けがあります。',
    category: 'illumination',
    startDate: '2026-11-19', endDate: '2027-02-28',
    venue: '東京ドームシティ', area: 'tokyo', city: '文京区',
    officialUrl: 'https://www.tokyo-dome.co.jp/illumination/',
    tags: ['イルミネーション', 'クリスマス', '冬', '夜', 'キャラクター'],
    recurring: 'annual',
    note: '公式ニュースリリース（2026年10月8日）に「2026年11月19日(木)～2027年2月28日(日)開催決定」と明記（2026-11-09確認）。点灯17:00〜24:00、スノードームの体験は17:00〜21:00。シナモロールとのコラボ装飾があり、Gallery AaMoの「ふわふわんだーシナモロールパーク」（2026年11月20日〜2027年1月17日）は別料金の催しです。',
  },
  {
    slug: 'ebisu-garden-place-illumination-2026',
    title: '恵比寿ガーデンプレイス イルミネーション＆クリスマスマルシェ',
    lede: 'シャンパンゴールドの約10万球が広場一帯を照らし、時計広場には高さ約10mのクリスマスツリーとフードトラックのマルシェが並びます。ツリーとマルシェはクリスマスまで、イルミネーションは2月末まで続きます。',
    category: 'illumination',
    startDate: '2026-11-14', endDate: '2027-02-28',
    venue: '恵比寿ガーデンプレイス', area: 'tokyo', city: '渋谷区',
    officialUrl: 'https://event.gardenplace.jp/special/2026christmas/',
    tags: ['イルミネーション', 'クリスマス', 'マルシェ', '冬', '夜'],
    recurring: 'annual',
    note: '公式特設ページに、イルミネーション「2026年11月14日(土)～2027年2月28日(日)」、クリスマスツリーと時計広場のマルシェ「2026年11月14日(土)～12月25日(金)」と明記（2026-11-09確認）。点灯16:00〜23:00（11/14のみ17:00から）、マルシェは平日17:00〜20:00・土日祝12:00〜20:00。雨天・強風時はマルシェ中止あり。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '期間', text: 'イルミネーションは2025年11月8日（土）から2026年3月1日（日）と発表されました。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000000154.000016744.html', sourceLabel: '恵比寿ガーデンプレイス（PR TIMES）', checkedAt: '2026-12-13' },
          { label: '点灯時間', text: '点灯は16時から23時で、11月8日のみ17時点灯予定と発表されました。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000000154.000016744.html', sourceLabel: '恵比寿ガーデンプレイス（PR TIMES）', checkedAt: '2026-12-13' },
          { label: 'マルシェの時間', text: 'クリスマスマルシェは平日17時から20時、土日祝12時から20時と発表されました。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000000154.000016744.html', sourceLabel: '恵比寿ガーデンプレイス（PR TIMES）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'hibiya-magic-time-illumination-2026',
    title: 'HIBIYA Magic Time Illumination 2026（東京ミッドタウン日比谷）',
    lede: '日比谷ステップ広場に高さ約8mのツリーが立ち、音楽と光の演出が広場を包む冬のイルミネーション。日比谷仲通りや6階の庭園も光で飾られ、映画館の多い街らしい華やかな夜の散歩が楽しめます。',
    category: 'illumination',
    startDate: '2026-11-12', endDate: '2027-02-28',
    venue: '東京ミッドタウン日比谷', area: 'tokyo', city: '千代田区',
    officialUrl: 'https://www.hibiya.tokyo-midtown.com/jp/event/7587/',
    tags: ['イルミネーション', 'クリスマス', '冬', '夜', '駅近'],
    recurring: 'annual',
    note: '公式イベントページに「2026/11/12(木)～2027/2/28(日)」「点灯時間 16:00～23:00」と明記（2026-11-09確認）。ステップ広場のメインツリーは12月25日まで、日比谷仲通り・大階段上・6Fパークビューガーデンは2月28日まで。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '全体期間', text: '2025年11月13日（木）から2026年2月28日（土）の実施と掲載されています。', sourceUrl: 'https://www.hibiya.tokyo-midtown.com/jp/event/7174/', sourceLabel: '東京ミッドタウン日比谷 公式サイト', checkedAt: '2026-12-13' },
          { label: '点灯時間', text: '点灯時間は16時から23時と掲載されています。', sourceUrl: 'https://www.hibiya.tokyo-midtown.com/jp/event/7174/', sourceLabel: '東京ミッドタウン日比谷 公式サイト', checkedAt: '2026-12-13' },
          { label: 'メインツリー', text: '日比谷ステップ広場に高さ8メートルのメインツリーが登場すると掲載されています。', sourceUrl: 'https://www.hibiya.tokyo-midtown.com/jp/event/7174/', sourceLabel: '東京ミッドタウン日比谷 公式サイト', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'ariake-garden-winter-illuminations-2026',
    title: '有明ガーデン ウィンターイルミネーション',
    lede: '有明ガーデンの屋上「水のテラス」に、蝶が舞う光の庭と中に入れるドーム型のフォトスポットが登場。周りの木々のライトアップは2月末まで続き、12月下旬にはサンタと写真を撮れる催しも予定されています。',
    category: 'illumination',
    startDate: '2026-10-31', endDate: '2027-02-28',
    venue: '有明ガーデン', area: 'tokyo', city: '江東区',
    officialUrl: 'https://ariake.shopping-sumitomo-rd.com/event/4900/',
    tags: ['イルミネーション', 'クリスマス', '冬', '夜', '屋上'],
    recurring: 'annual',
    note: '公式イベントページに期間「2026.10.31（土）～2027.2.28（日）」、点灯は11月と2月が17:00〜23:00、12〜1月が16:00〜23:00と明記（2026-11-09確認）。サンタとの写真撮影（12/21〜25・モール2F中央吹抜広場）は事前WEB申込制で、当日3,000円以上のお買い上げレシートが必要です（公式 /event/5080/）。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '点灯期間', text: '2025年10月17日（金）から2026年2月28日（土）の点灯と発表されました。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000000387.000062100.html', sourceLabel: '住友不動産商業マネジメント（PR TIMES）', checkedAt: '2026-12-13' },
          { label: '点灯式', text: '初日の点灯式は10月17日17時30分から18時30分と発表されました。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000000387.000062100.html', sourceLabel: '住友不動産商業マネジメント（PR TIMES）', checkedAt: '2026-12-13' },
          { label: '点灯式の雨天', text: '点灯式は雨天中止で、中止の場合は10月18日から点灯開始と発表されました。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000000387.000062100.html', sourceLabel: '住友不動産商業マネジメント（PR TIMES）', checkedAt: '2026-12-13' },
          { label: '参加費', text: '点灯式の参加費は無料と発表されました。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000000387.000062100.html', sourceLabel: '住友不動産商業マネジメント（PR TIMES）', checkedAt: '2026-12-13' },
          { label: '園児', text: '点灯式には近隣の園児を招待すると発表されました。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000000387.000062100.html', sourceLabel: '住友不動産商業マネジメント（PR TIMES）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'futako-tamagawa-rise-christmas-illumination-2026',
    title: '二子玉川ライズ クリスマス＆ウィンターイルミネーション',
    lede: 'ガレリアに高さ約9mのツリーが立ち、15分ごとに音と光の演出が流れる二子玉川の冬の街。リボンストリートなどの通りもシャンパンゴールドの光で飾られ、ツリーはクリスマスまで、通りの光は2月末まで楽しめます。',
    category: 'illumination',
    startDate: '2026-11-07', endDate: '2027-02-28',
    venue: '二子玉川ライズ', area: 'tokyo', city: '世田谷区',
    officialUrl: 'https://www.rise.sc/eventnews/detail/?cd=001509',
    tags: ['イルミネーション', 'クリスマス', '冬', '夜', '駅近'],
    recurring: 'annual',
    note: '公式に、ガレリアのツリー「点灯期間：2026年11月7日（土）～12月25日（金）」、ウィンターイルミネーション「2026年11月7日（土）～2027年2月28日（日）」と明記（2026-11-09確認）。音と光の特別演出は16:00〜23:00の15分ごと。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: 'ツリーの点灯', text: 'ツリーは2025年11月8日から12月25日、16時から24時（最終演出23時45分）と発表されました。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000000016.000162228.html', sourceLabel: '東急株式会社（二子玉川ライズ）（PR TIMES）', checkedAt: '2026-12-13' },
          { label: 'イルミネーション', text: 'ウィンターイルミネーションの点灯は2026年3月1日までと発表されました。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000000016.000162228.html', sourceLabel: '東急株式会社（二子玉川ライズ）（PR TIMES）', checkedAt: '2026-12-13' },
          { label: 'スケートガーデン', text: 'スケートガーデンは2025年12月6日から2026年3月1日と発表されました。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000000016.000162228.html', sourceLabel: '東急株式会社（二子玉川ライズ）（PR TIMES）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'futako-tamagawa-rise-skate-garden-2026',
    title: '二子玉川ライズ スケートガーデン 2026',
    lede: '二子玉川ライズの中央広場に、本物の氷を張った屋外スケートリンクが期間限定で開きます。駅のすぐそばなので、買い物のついでに親子で初めての氷の上を試せるのが魅力。手袋が必須なので忘れずに。',
    category: 'sport',
    startDate: '2026-12-05', endDate: '2027-02-28',
    venue: '二子玉川ライズ 中央広場', area: 'tokyo', city: '世田谷区',
    officialUrl: 'https://www.rise.sc/eventnews/detail/?cd=001500',
    tags: ['スケート', '冬', '屋外', '駅近'],
    recurring: 'annual',
    note: '公式に「2026.12.05 - 2027.02.28」、平日13:00〜19:00・土日祝11:00〜19:00（受付は18:30まで）と明記（2026-11-09確認）。手袋の着用が必須。料金は公式ページに未掲載（11/9時点）なので来場前に確認を。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025-2026シーズン',
        facts: [
          { label: '会期', text: '2025年12月6日（土）から2026年3月1日（日）まで、中央広場で開かれました（2026年1月1日は休業）。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000000014.000162228.html', sourceLabel: '二子玉川ライズのプレスリリース（PR TIMES）', checkedAt: '2026-12-13' },
          { label: '料金', text: '貸靴代込みで、大人2,200円・学生（中・高・大）2,000円・小学生1,700円・未就学児1,200円でした。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000000014.000162228.html', sourceLabel: '二子玉川ライズのプレスリリース（PR TIMES）', checkedAt: '2026-12-13' },
          { label: '人数制限', text: '定員は150名で、状況により人数制限をすると案内されていました。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000000014.000162228.html', sourceLabel: '二子玉川ライズのプレスリリース（PR TIMES）', checkedAt: '2026-12-13' },
          { label: '未就学児向けの時間', text: '未就学児向けの「キッズタイム」は大人1,600円・未就学児600円（貸靴代込）で、「アシカそり」などの補助アイテムを無料で貸し出していました。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000000014.000162228.html', sourceLabel: '二子玉川ライズのプレスリリース（PR TIMES）', checkedAt: '2026-12-13' },
          { label: '親子教室', text: 'スケート未経験の子ども向けの「親子教室」がありました。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000000014.000162228.html', sourceLabel: '二子玉川ライズのプレスリリース（PR TIMES）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'puroland-christmas-2026',
    title: 'サンリオピューロランド Puroland Illumination Christmas',
    lede: 'ハローキティやキキ＆ララの声に導かれて、光を集めてサンタのおてつだいをするクリスマスのショーが館内で上演されます。全館屋内なので、寒い日や雨の日でも小さな子どもと過ごしやすいのが利点です。',
    category: 'show',
    startDate: '2026-11-06', endDate: '2026-12-25',
    venue: 'サンリオピューロランド', area: 'tokyo', city: '多摩市',
    price: 'パスポートが必要（公式サイトをご確認ください）',
    officialUrl: 'https://www.puroland.jp/parade-show/2026_christmas_illumination/',
    tags: ['室内', '雨の日OK', 'キャラクター', 'クリスマス'],
    recurring: 'annual',
    note: '公式に「スイートスパークルイルミネーション」開催期間「2026/11/06 ～ 2026/12/25」、場所 ピューロビレッジ1F、所要時間 約10分と明記（2026-11-09確認）。ハローキティとキキ＆ララは音声のみの出演です。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '期間', text: '2025年11月7日（金）から12月25日（木）の開催と発表されました。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000000471.000007643.html', sourceLabel: '株式会社サンリオエンターテイメント（PR TIMES）', checkedAt: '2026-12-13' },
          { label: 'フォトスポット', text: 'クリスマス期間限定でプレゼントボックスツリーのフォトスポットが登場すると発表されました。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000000471.000007643.html', sourceLabel: '株式会社サンリオエンターテイメント（PR TIMES）', checkedAt: '2026-12-13' },
          { label: 'アトラクション', text: 'ボートライドのアトラクションがクリスマス仕様になると発表されました。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000000471.000007643.html', sourceLabel: '株式会社サンリオエンターテイメント（PR TIMES）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'green-springs-illumination-2026',
    title: 'GREEN SPRINGS ILLUMINATION／たちかわイルミネーション',
    lede: '立川駅北口のGREEN SPRINGSで、入口から芝生広場までの木々と空中の光が冬の夜を彩ります。隣のサンサンロードではケヤキ並木が約60万球で照らされ、駅から歩いて二つの光をまとめて楽しめます。',
    category: 'illumination',
    startDate: '2026-11-01', endDate: '2027-02-14',
    venue: 'GREEN SPRINGS（立川）', area: 'tokyo', city: '立川市',
    officialUrl: 'https://greensprings.jp/event/10991/',
    tags: ['イルミネーション', '冬', '夜', '駅近'],
    recurring: 'annual',
    note: '公式に「会期：2026年11月1日(日)〜 2027年2月14日(日)※芝生広場のみ11月3日(火)～」と明記（2026-11-09確認）。サンサンロードの「2026 たちかわイルミネーション」（一般社団法人たちきたエリアマネジメント主催）は2026年11月1日〜2027年1月17日です。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '会期', text: '2025年11月1日（土）から2026年2月15日（日）の開催と掲載されています。', sourceUrl: 'https://greensprings.jp/event/9469/', sourceLabel: 'GREEN SPRINGS 公式サイト', checkedAt: '2026-12-13' },
          { label: '休止日', text: '2月8日は電気設備の法定点検日で除かれると案内されています。', sourceUrl: 'https://greensprings.jp/event/9469/', sourceLabel: 'GREEN SPRINGS 公式サイト', checkedAt: '2026-12-13' },
          { label: 'マルシェ', text: '12月20日と21日にマルシェ、キッチンカー、ワークショップが開かれると案内されています。', sourceUrl: 'https://greensprings.jp/event/9469/', sourceLabel: 'GREEN SPRINGS 公式サイト', checkedAt: '2026-12-13' },
          { label: '隣接のイルミネーション', text: '隣のサンサンロードの「2025 たちかわイルミネーション」は2026年1月18日までと案内されています。', sourceUrl: 'https://greensprings.jp/event/9469/', sourceLabel: 'GREEN SPRINGS 公式サイト', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'adachi-seibutsuen-yakan-hotaru-2026',
    title: '足立区生物園 夜間特別開園・冬のホタル観賞会',
    lede: '11月末から12月の土日に足立区生物園が夜21時まで開き、昼とは違う生きものの様子を見られます。屋内の暗室では本物のホタルが光る観賞会もあり、冬にホタルを見られる珍しい機会です。',
    category: 'show',
    startDate: '2026-11-28', endDate: '2026-12-20',
    venue: '足立区生物園', area: 'tokyo', city: '足立区',
    price: '入園料が必要（ホタル観賞会は無料）',
    officialUrl: 'https://seibutuen.jp/event/event.html',
    tags: ['夜', '生きもの', '屋内', 'ホタル'],
    recurring: 'annual',
    note: '公式のイベント告知に、実施日「2026年11月28日(土)、11月29日(日) 12月5日(土)、12月6日(日)、12月12日(土)、12月13日(日)、12月19日(土)、12月20日(日)」、夜間17:00〜21:00（最終入園20:30）と明記（2026-11-09確認）。ホタル観賞会は18:00〜21:00に20分ごと・各回40人で、出会いの広場に並ぶ方式。会場内は撮影できません。',
  },
  {
    slug: 'moomin-valley-park-christmas-2026',
    title: 'ムーミンバレーパーク「ムーミン谷のクリスマス 2026」',
    lede: '人工の雪で雪山が作られ、そりあそびや雪あそびが毎日できる冬のムーミン谷。夜はムーミン屋敷のライトアップや湖上の花火、ムーミンたちのクリスマスショーがあり、雪の少ない関東で冬らしさを味わえます。',
    category: 'seasonal',
    startDate: '2026-10-31', endDate: '2026-12-25',
    venue: 'ムーミンバレーパーク', area: 'saitama', city: '飯能市',
    price: '入園料が必要（16:00から入れるナイトパスは当日2,500円・前売2,300円）',
    officialUrl: 'https://metsa-hanno.com/news/press_release/48399/',
    tags: ['雪あそび', 'クリスマス', 'イルミネーション', '花火', 'キャラクター'],
    recurring: 'annual',
    note: '公式プレスリリース（2026年10月30日）に「開催期間：2026年10月31日（土）～12月25日（金）」と明記（2026-11-09確認）。そりは無料貸し出し（持ち込み不可）。湖上花火は期間中の土日祝と11/11・12/24・12/25の18:15から。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '会期', text: '2025年は11月1日(土)から12月25日(木)までの開催でした。', sourceUrl: 'https://metsa-hanno.com/event/40012/', sourceLabel: 'ムーミンバレーパーク（メッツァ）公式', checkedAt: '2026-12-13' },
          { label: 'ショー', text: 'ムーミン屋敷前のショーは、平日18時45分、土日祝17時30分と19時の開催と案内されました。', sourceUrl: 'https://metsa-hanno.com/event/40012/', sourceLabel: 'ムーミンバレーパーク（メッツァ）公式', checkedAt: '2026-12-13' },
          { label: 'ショーの長さ', text: 'ショーは各公演約15分間で、天候により変更や中止があると案内されました。', sourceUrl: 'https://metsa-hanno.com/event/40012/', sourceLabel: 'ムーミンバレーパーク（メッツァ）公式', checkedAt: '2026-12-13' },
          { label: 'ツリー', text: 'ムーミン屋敷の前に約5mのもみの木が登場しました。', sourceUrl: 'https://metsa-hanno.com/event/40012/', sourceLabel: 'ムーミンバレーパーク（メッツァ）公式', checkedAt: '2026-12-13' },
          { label: '花火', text: '12月24日・25日は湖上花火を18時から約5分間実施と案内され、小雨決行・強風荒天中止とされました。', sourceUrl: 'https://metsa-hanno.com/event/40012/', sourceLabel: 'ムーミンバレーパーク（メッツァ）公式', checkedAt: '2026-12-13' },
          { label: 'アーケードゲーム', text: 'アーケードゲームの参加賞付きは1回700円で、なくなり次第終了と案内されました。', sourceUrl: 'https://metsa-hanno.com/event/40012/', sourceLabel: 'ムーミンバレーパーク（メッツァ）公式', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'seaparadise-christmas-2026',
    title: '横浜・八景島シーパラダイス「Seaparadise Christmas」',
    lede: 'アクアミュージアム前の広場に、約5万2千個のアクリルビーズで作った高さ約8mのクリスタルツリーが登場。夕方からは音楽に合わせたライティングショーがあり、夜はイルカのナイトショーと合わせて楽しめます。',
    category: 'illumination',
    startDate: '2026-11-14', endDate: '2026-12-25',
    venue: '横浜・八景島シーパラダイス', area: 'kanagawa', city: '横浜市',
    officialUrl: 'https://www.seaparadise.co.jp/event/xmas2026.html',
    tags: ['イルミネーション', 'クリスマス', '水族館', '夜'],
    recurring: 'annual',
    note: '公式トップに「【11/14～12/25】シーパラならではのイルミネーションを毎夜お届け」と掲載（2026-11-09確認）。ツリーの点灯は16:30〜閉島まで、ライティングショーは点灯中の毎時20分と50分。イルカのナイトショー「LIGHTIA」は11/14〜2/28に毎日開催。',
  },
  {
    slug: 'winter-aquamarine-sanma-blue-2026',
    title: 'アクアマリンふくしま「ウィンターアクアマリン サンマブルーに輝く時」',
    lede: '生きて泳ぐサンマの青い輝きをテーマにした冬のアクアマリン。エントランスはサンマのぬいぐるみと冬の飾りで彩られ、夕方はイルミネーションに。クリスマスまでは高さ約5.5mのサンマツリーが立ち、年末年始は初もうで企画に替わります。',
    category: 'seasonal',
    startDate: '2026-11-21', endDate: '2027-01-11',
    venue: 'アクアマリンふくしま', area: 'fukushima', city: 'いわき市',
    officialUrl: 'https://www.aquamarine.or.jp/events/winteraquamarine-sanma/',
    tags: ['クリスマス', '水族館', 'イルミネーション', 'お正月', '室内'],
    recurring: 'annual',
    note: '公式イベントページに「2026年11月21日（土）～2027年1月11日（月・祝）」と明記（2026-11-23確認）。サンマツリーは12/25まで、「ごんべえ」からのクリスマスプレゼントは12/19・20・24・25の15:00〜（各日先着100名）。12/26〜1/3はサンマ絵馬や福笑いの初もうで企画。',
  },
  {
    slug: 'kawasui-fuyu-matsuri-2026',
    title: 'カワスイ 川崎水族館「カワスイ冬まつり」',
    lede: '「開運」をテーマにした川崎駅前の水族館の冬の催し。縁起のよい生きものを集めた企画展と、館内を巡ってクリアすると限定の魚朱印がもらえるクイズラリーがあり、クリスマスとお正月の限定メニューも登場します。',
    category: 'seasonal',
    startDate: '2026-12-04', endDate: '2027-01-31',
    venue: 'カワスイ 川崎水族館', area: 'kanagawa', city: '川崎市',
    officialUrl: 'https://prtimes.jp/main/html/rd/p/000000126.000102762.html',
    tags: ['水族館', 'クリスマス', 'お正月', 'クイズラリー', '室内'],
    recurring: 'annual',
    note: '公式リリースに「2026年12月4日(金)～2027年1月31日(日)」と明記（2026-11-23確認）。クリスマス限定メニューは12/25まで、開運福箱は12/26からなど、企画ごとに期間が異なります。',
  },
  {
    slug: 'seibuen-nostalgic-christmas-2026',
    title: '西武園ゆうえんち「ノスタルジック・クリスマス」',
    lede: '昭和の街並みが広がる西武園ゆうえんちがクリスマス仕様に。昼は夕日の丘商店街から冬限定のパレードが出て、夕方はクリスマスのショーがあり、12月の土日4日間はサンタとトナカイがお菓子を配ります。',
    category: 'seasonal',
    startDate: '2026-11-26', endDate: '2026-12-25',
    venue: '西武園ゆうえんち', area: 'saitama', city: '所沢市',
    officialUrl: 'https://www.seibuen-amusement-park.jp/event/christmas2026',
    tags: ['クリスマス', 'イルミネーション', 'パレード', '遊園地'],
    recurring: 'annual',
    note: '公式イベントページに「2026/11/26(木)-12/25(金)」と明記（2026-11-23確認）。パレードは13:00～、ショーは16:30～（18:00閉園の日は17:00～）。サンタとトナカイのお菓子プレゼントは12/12・13・19・20の12:00～。天候などで内容が変わる場合があります。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: 'パレード', text: '「ハイカラ・ウィンター・パレード」は2025年11月21日(金)から2026年3月15日(日)の開催と案内されました。', sourceUrl: 'https://www.seibuen-amusement-park.jp/event/nostalgic-christmas2025/index.html', sourceLabel: '西武園ゆうえんち 公式', checkedAt: '2026-12-13' },
          { label: 'ブギウギ祭の時間', text: '「ブギウギ祭 クリスマスの奇跡」は11月は毎日16時30分から、12月は平日16時30分、土日17時からと案内されました。', sourceUrl: 'https://www.seibuen-amusement-park.jp/event/nostalgic-christmas2025/index.html', sourceLabel: '西武園ゆうえんち 公式', checkedAt: '2026-12-13' },
          { label: 'サンタとトナカイ', text: '12月20日(土)・21日(日)の2日間、商店街にサンタとトナカイが来て、お菓子配りなどを実施すると案内されました。', sourceUrl: 'https://www.seibuen-amusement-park.jp/event/nostalgic-christmas2025/index.html', sourceLabel: '西武園ゆうえんち 公式', checkedAt: '2026-12-13' },
          { label: '焚火喫茶', text: '「焚火喫茶」は2025年12月20日(土)から30日(火)、16時からと案内されました。', sourceUrl: 'https://www.seibuen-amusement-park.jp/event/nostalgic-christmas2025/index.html', sourceLabel: '西武園ゆうえんち 公式', checkedAt: '2026-12-13' },
          { label: 'マシュマロ', text: '焚火喫茶では、売店で買ったマシュマロを好みの焼き加減で食べられると案内されました。', sourceUrl: 'https://www.seibuen-amusement-park.jp/event/nostalgic-christmas2025/index.html', sourceLabel: '西武園ゆうえんち 公式', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'hakata-hikari-no-machi-2026',
    title: '光の街・博多 イルミネーション',
    lede: 'JR博多駅前広場を約80万球の光で彩る冬恒例のイルミネーション。同じ広場では12月25日までクリスマスマーケットも開かれます。駅を出てすぐの会場なので、移動の合間に短時間だけ立ち寄る使い方もしやすいイベントです。',
    category: 'illumination',
    startDate: '2026-11-03', endDate: '2027-01-11',
    venue: 'JR博多駅前広場', area: 'fukuoka', city: '福岡市博多区',
    officialUrl: 'https://www.jrhakatacity.com/contents/2026illumination/',
    tags: ['イルミネーション', 'クリスマス', '駅前', '夜'],
    recurring: 'annual',
    note: '公式に「2026 11/3 (火•祝) 2027 1/11 (月•祝)」、点灯は17:00～23:00と明記（2026-11-23確認）。同じ広場のクリスマスマーケットは2026年11月7日～12月25日です。',
  },
  {
    slug: 'christmas-advent-tenjin-2026',
    title: 'クリスマスアドベント 天神会場',
    lede: '福岡市役所西側ふれあい広場に開かれる冬季限定のクリスマスマーケット。光の装飾に包まれた会場に屋台が並びます。土日祝は昼から営業するので、子連れなら明るい時間帯に行く選び方もできます。',
    category: 'market',
    startDate: '2026-11-14', endDate: '2026-12-26',
    venue: '福岡市役所西側ふれあい広場', area: 'fukuoka', city: '福岡市中央区',
    officialUrl: 'https://christmas-advent.jp/fukuoka-tenjin/',
    tags: ['クリスマスマーケット', 'クリスマス', '天神', 'イルミネーション'],
    recurring: 'annual',
    note: '公式に「2026年11月14日(土)～12月26日(土)」、営業は平日17:00-23:00・土日祝12:00-23:00と明記（2026-11-23確認）。11月28日(土)・29日(日)は休業です。',
  },
  {
    slug: 'kokura-illumination-2026',
    title: '小倉イルミネーション2026',
    lede: '小倉駅周辺から紫川河畔まで、小倉北区の中心部の各所が光で飾られる冬のイルミネーション。会場ごとに演出が異なり、街を歩きながら見て回れます。期間は年明けの1月まで続くので、冬休みの予定にも組み込みやすい行事です。',
    category: 'illumination',
    startDate: '2026-11-20', endDate: '2027-01-11',
    venue: '小倉北区都心部（小倉駅周辺・紫川河畔ほか）', area: 'fukuoka', city: '北九州市小倉北区',
    officialUrl: 'https://kokura-illumination.jp/',
    tags: ['イルミネーション', 'クリスマス', '冬休み', '夜'],
    recurring: 'annual',
    note: '公式に「2026 11/20 FRI – 2027 1/11 MON」、点灯は17:00〜22:00（一部エリアは23:00まで）と明記（2026-11-23確認）。会場によって期間が異なります。',
  },
  {
    slug: 'biwako-otsukan-illumination-2026',
    title: 'びわ湖大津館2026イルミネーション「光が織りなす世界旅行」',
    lede: '琵琶湖のほとりにあるびわ湖大津館のイングリッシュガーデンが、世界各地をイメージした光のエリアに変わる冬のイルミネーション。12月は毎日、1月は土日祝に点灯するので、行く日の曜日を先に確かめておくと安心です。',
    category: 'illumination',
    startDate: '2026-12-05', endDate: '2027-01-31',
    venue: 'びわ湖大津館', area: 'shiga', city: '大津市',
    price: '大人800円・小中学生400円',
    officialUrl: 'https://www.biwako-otsukan.jp/',
    tags: ['イルミネーション', 'クリスマス', '冬休み', '庭園'],
    recurring: 'annual',
    note: '公式に、2026年12月5日～31日は毎日、2027年1月9日～31日は土・日・祝のみ点灯と明記（2026-11-23確認）。ライトアップは17:00～20:30（最終入場20:00）です。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '会期', text: '2025年のびわ湖大津館イルミネーションは、2025年12月6日(土)から2026年2月1日(日)までと発表されました。', sourceUrl: 'https://www.city.otsu.lg.jp/soshiki/001/1003/g/dekigoto/R7/73790.html', sourceLabel: '大津市', checkedAt: '2026-12-13' },
          { label: '会場', text: '2025年の会場は、びわ湖大津館に隣接するイングリッシュガーデンと発表されました。', sourceUrl: 'https://www.city.otsu.lg.jp/soshiki/001/1003/g/dekigoto/R7/73790.html', sourceLabel: '大津市', checkedAt: '2026-12-13' },
          { label: '規模', text: '2025年は、約15万個の電球で飾られると発表されました。', sourceUrl: 'https://www.city.otsu.lg.jp/soshiki/001/1003/g/dekigoto/R7/73790.html', sourceLabel: '大津市', checkedAt: '2026-12-13' },
          { label: '内容', text: '2025年は、森・砂漠・氷・海の4つのゾーンに分けた「いきものの世界」がテーマと発表されました。', sourceUrl: 'https://www.city.otsu.lg.jp/soshiki/001/1003/g/dekigoto/R7/73790.html', sourceLabel: '大津市', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'light-parks-ehime-kodomonoshiro-2026',
    title: 'LIGHT PARKS in えひめこどもの城',
    lede: 'えひめこどもの城の夜の園内を使った冬のイルミネーションで、光の演出を見ながら謎解きに挑む物語仕立ての内容です。会場内ではクリスマスマーケットも予定され、子どもと一緒に冬の夜を楽しめます。',
    category: 'illumination',
    startDate: '2026-11-14', endDate: '2027-01-31',
    venue: 'えひめこどもの城', area: 'ehime', city: '松山市',
    price: 'おとな当日1,500円・こども（3歳〜中学生）当日800円',
    officialUrl: 'https://festaluce-ehime.jp/',
    tags: ['イルミネーション', 'クリスマス', '謎解き', '冬休み'],
    recurring: 'annual',
    note: '公式に「2026年11月14日（土）〜2027年1月31日（日）」、点灯は17:30〜21:30（21:00まで入場）と明記（2026-11-23確認）。毎日の開催ではないため、点灯日は公式で確認してください。',
  },
  {
    slug: 'tobe-zoo-illumination-2026',
    title: 'とべZOOイルミネーション2026',
    lede: 'とべ動物園の園内に、冬の土曜を中心にイルミネーションのエリアが登場します。通常の入園料だけで夜の動物園の光を楽しめ、点灯日によっては光る衣装のみきゃんとのグリーティングもあります。日にち限定の開催です。',
    category: 'illumination',
    startDate: '2026-11-07', endDate: '2026-12-19',
    venue: '愛媛県立とべ動物園', area: 'ehime', city: '伊予郡砥部町',
    price: '通常の入園料のみ',
    officialUrl: 'https://www.tobezoo.com/tobetopics/2026/10/209899.html',
    tags: ['イルミネーション', '動物園', 'クリスマス', '夜'],
    recurring: 'annual',
    note: '公式に開催日は2026年11月7日・14日・21日・22日・28日、12月5日・12日・19日と明記（2026-11-23確認）。点灯は17:00～20:30（入園は19:30まで）。連続開催ではないので日にちに注意してください。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '開催日', text: '2025年は11月1日・2日・3日・8日・15日・22日・29日と12月6日の8日間に開催すると告知されました。', sourceUrl: 'https://www.tobezoo.com/tobetopics/2025/09/048997.html', sourceLabel: '愛媛県立とべ動物園', checkedAt: '2026-12-13' },
          { label: '時間', text: '点灯は17時から21時で、入園は19時30分までと告知されました。11月1日のみ18時から21時の点灯です。', sourceUrl: 'https://www.tobezoo.com/tobetopics/2025/09/048997.html', sourceLabel: '愛媛県立とべ動物園', checkedAt: '2026-12-13' },
          { label: '料金', text: '通常の入園料でイルミネーションまで楽しめると告知されました。', sourceUrl: 'https://www.tobezoo.com/tobetopics/2025/09/048997.html', sourceLabel: '愛媛県立とべ動物園', checkedAt: '2026-12-13' },
          { label: '17時以降の動物', text: '17時以降に見られる動物は一部のみで、スネークハウス、フラミンゴ、アシカ舎などに限られると告知されました。', sourceUrl: 'https://www.tobezoo.com/tobetopics/2025/09/048997.html', sourceLabel: '愛媛県立とべ動物園', checkedAt: '2026-12-13' },
          { label: 'イルミネーションバス', text: '松山市内からとべ動物園までのイルミネーションバスは先着35名・事前予約制で、運賃は無料と告知されました。', sourceUrl: 'https://www.tobezoo.com/tobetopics/2025/09/048997.html', sourceLabel: '愛媛県立とべ動物園', checkedAt: '2026-12-13' },
          { label: '点灯式', text: '11月1日の18時からオアシスガーデンで点灯式を行うと告知されました。', sourceUrl: 'https://www.tobezoo.com/tobetopics/2025/09/048997.html', sourceLabel: '愛媛県立とべ動物園', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'angelland-christmas-illumination-2026',
    title: 'エンゼルランドふくい「クリスマスイルミネーション」',
    lede: '福井県児童科学館エンゼルランドふくいの「ファンタジーエッグ」が、クリスマスのイルミネーションで飾られます。開館時間中に見られる企画なので、夜の外出が難しい小さな子ども連れでも訪ねやすいのが特徴です。',
    category: 'seasonal',
    startDate: '2026-11-22', endDate: '2026-12-25',
    venue: 'エンゼルランドふくい', area: 'fukui', city: '坂井市',
    officialUrl: 'https://angelland.or.jp/modules/event/index.php?action=PageView&page_id=1534',
    tags: ['クリスマス', 'イルミネーション', '科学館'],
    recurring: 'annual',
    note: '公式に「2026年11月22日(日)〜2026年12月25日(金)」（休館日を除く）、9:30～17:00と明記（2026-11-23確認）。未就学児は保護者の同伴が必要です。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '会期', text: '2025年は11月23日から12月25日まで（休館日を除く）と案内されました。', sourceUrl: 'https://angelland.or.jp/modules/event/index.php?action=PageView&page_id=1252', sourceLabel: '福井県児童科学館（エンゼルランドふくい）', checkedAt: '2026-12-13' },
          { label: '時間', text: '11月24日から12月25日は9時30分から17時までと案内されました。', sourceUrl: 'https://angelland.or.jp/modules/event/index.php?action=PageView&page_id=1252', sourceLabel: '福井県児童科学館（エンゼルランドふくい）', checkedAt: '2026-12-13' },
          { label: '初日', text: '11月23日は点灯式終了後の14時30分から17時までと案内されました。', sourceUrl: 'https://angelland.or.jp/modules/event/index.php?action=PageView&page_id=1252', sourceLabel: '福井県児童科学館（エンゼルランドふくい）', checkedAt: '2026-12-13' },
          { label: '会場', text: '会場はファンタジーエッグと案内されました。', sourceUrl: 'https://angelland.or.jp/modules/event/index.php?action=PageView&page_id=1252', sourceLabel: '福井県児童科学館（エンゼルランドふくい）', checkedAt: '2026-12-13' },
          { label: '未就学児', text: '未就学児には保護者の同伴をお願いすると案内されました。', sourceUrl: 'https://angelland.or.jp/modules/event/index.php?action=PageView&page_id=1252', sourceLabel: '福井県児童科学館（エンゼルランドふくい）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'famirin-nishiyama-2026',
    title: '西山公園イルミネーション「ファミリンにしやま」',
    lede: '鯖江市の西山公園で、市内の家族が飾り付けた手作りのイルミネーションツリーが並ぶ冬の恒例行事。夜の公園が色とりどりの光に包まれます。展示は年明けの1月中旬まで続くので、冬休みの夕方の散歩にも組み込みやすい行事です。',
    category: 'illumination',
    startDate: '2026-10-31', endDate: '2027-01-15',
    venue: '西山公園', area: 'fukui', city: '鯖江市',
    officialUrl: 'https://www.city.sabae.fukui.jp/kosodate_kyoiku/shogaigakushu/oshirase/kyoikuhikari070930.html',
    tags: ['イルミネーション', '公園', '冬休み', '家族'],
    recurring: 'annual',
    note: '鯖江市公式に展示期間は「10月31日（土曜日）～ 令和9年1月15日（金曜日）」と明記（2026-11-23確認）。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '開催当日の参加者', text: '2026年10月31日の開催当日は、約60組の家族がツリーを飾ったと報告されました。', sourceUrl: 'https://www.city.sabae.fukui.jp/kosodate_kyoiku/shogaigakushu/oshirase/kyoikuhikari070930.html', sourceLabel: '鯖江市（公式）', checkedAt: '2026-12-13' },
          { label: '雨天', text: '荒天の場合は11月1日（日）に延期とされていました。', sourceUrl: 'https://www.city.sabae.fukui.jp/kosodate_kyoiku/shogaigakushu/oshirase/kyoikuhikari070930.html', sourceLabel: '鯖江市（公式）', checkedAt: '2026-12-13' },
          { label: '点灯式', text: 'イルミネーションの点灯式は午後5時30分からと案内されていました。', sourceUrl: 'https://www.city.sabae.fukui.jp/kosodate_kyoiku/shogaigakushu/oshirase/kyoikuhikari070930.html', sourceLabel: '鯖江市（公式）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'sendai-hikari-no-pageant-2026',
    title: '2026 SENDAI光のページェント',
    lede: '仙台・定禅寺通のケヤキ並木が光で包まれる、師走の仙台を代表するイルミネーション。点灯区間は仙台三越前から西へ続き、光に包まれた並木道を歩いて楽しめます。12月4日から27日までの24日間の開催です。',
    category: 'illumination',
    startDate: '2026-12-04', endDate: '2026-12-27',
    venue: '定禅寺通', area: 'miyagi', city: '仙台市青葉区',
    officialUrl: 'https://sendaihikape.jp/overview/',
    tags: ['イルミネーション', 'クリスマス', '並木道', '夜'],
    recurring: 'annual',
    note: '公式に「１２月４日（金）～１２月２７日（日）２４日間」、点灯は日～木18:00～21:00・金土18:00～22:00（12月24日は22:00まで）と明記（2026-11-23確認）。周辺は混み合うため公共交通機関での来場が呼びかけられています。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '会期', text: '2025年のSENDAI光のページェントは、12月5日(金)から12月28日(日)までの24日間と発表されました。', sourceUrl: 'https://sendaihikape.jp/press-release/press-release2025/', sourceLabel: 'SENDAI光のページェント公式サイト', checkedAt: '2026-12-13' },
          { label: '点灯時間', text: '2025年の点灯時間は、月曜から木曜が19時から22時と発表されました。', sourceUrl: 'https://sendaihikape.jp/press-release/press-release2025/', sourceLabel: 'SENDAI光のページェント公式サイト', checkedAt: '2026-12-13' },
          { label: '規模', text: '2025年は、約48万球のLEDを灯すと発表されました。', sourceUrl: 'https://sendaihikape.jp/press-release/press-release2025/', sourceLabel: 'SENDAI光のページェント公式サイト', checkedAt: '2026-12-13' },
          { label: '点灯区間', text: '2025年の点灯区間は定禅寺通で、東側は仙台三越前から西側は定禅寺ガーデンヒルズ迎賓館前までと発表されました。', sourceUrl: 'https://sendaihikape.jp/press-release/press-release2025/', sourceLabel: 'SENDAI光のページェント公式サイト', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'uminomori-christmas-2026',
    title: '仙台うみの杜水族館 UMINOMORI CHRISTMAS',
    lede: '仙台うみの杜水族館のクリスマス企画で、イルカ・アシカ・バードのパフォーマンス「STADIUM LIVE」が期間限定でクリスマス仕様になります。12月19日・20日は夜の水族館イベントもあり、館内で過ごせる冬の行き先です。',
    category: 'seasonal',
    startDate: '2026-11-30', endDate: '2026-12-25',
    venue: '仙台うみの杜水族館', area: 'miyagi', city: '仙台市宮城野区',
    officialUrl: 'https://www.uminomori.jp/umino/uminomorichristmas2026/index.html',
    tags: ['水族館', 'クリスマス', 'イルカショー', '室内'],
    recurring: 'annual',
    note: '公式に期間「２０２６年１１月３０日（月）～１２月２５日（金）」と明記（2026-11-23確認）。夜のイベントは12月19日（年間パスポート所持者限定）と20日で、別料金・当日の窓口販売なしです。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '会期', text: '2025年は、2025年11月28日(金)から12月25日(木)まで開催されると発表されました。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000000852.000011571.html', sourceLabel: '横浜八景島(仙台うみの杜水族館の運営会社)のプレスリリース', checkedAt: '2026-12-13' },
          { label: 'ショー', text: '2025年のクリスマス版ショーでは、毎年恒例のアシカのハンドベル演奏に加えて、イルカがコーラスで加わると発表されました。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000000852.000011571.html', sourceLabel: '横浜八景島(仙台うみの杜水族館の運営会社)のプレスリリース', checkedAt: '2026-12-13' },
          { label: 'オーナメント作り', text: '2025年のオーナメント作りは、11時から15時、500円(税込)と発表されました。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000000852.000011571.html', sourceLabel: '横浜八景島(仙台うみの杜水族館の運営会社)のプレスリリース', checkedAt: '2026-12-13' },
          { label: 'ペンギンパレード', text: '2025年のペンギンパレードは13時30分に行われ、12月20日から1月12日は10時30分の回も追加されると発表されました。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000000852.000011571.html', sourceLabel: '横浜八景島(仙台うみの杜水族館の運営会社)のプレスリリース', checkedAt: '2026-12-13' },
          { label: '写真撮影', text: '2025年は、ペンギンパレード終了後にオウサマペンギンとの記念撮影ができ、料金は1枚1,000円と発表されました。', sourceUrl: 'https://prtimes.jp/main/html/rd/p/000000852.000011571.html', sourceLabel: '横浜八景島(仙台うみの杜水族館の運営会社)のプレスリリース', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'doitsunomori-winter-illumination-2026',
    title: 'おかやまフォレストパーク ドイツの森 ウィンターイルミネーション',
    lede: '赤磐市のドイツの森で冬季に開かれる夜のイルミネーション。今季は「冬に咲く、光のローズガーデン」がテーマです。開催は金〜日曜・祝日と年末年始に限られるので、行く日を決める前に営業日を確かめておくと安心です。',
    category: 'illumination',
    startDate: '2026-11-21', endDate: '2027-02-14',
    venue: 'おかやまフォレストパーク ドイツの森', area: 'okayama', city: '赤磐市',
    price: '大人（中学生以上）1,500円・子ども（4歳〜小学生）1,000円・3歳以下無料',
    officialUrl: 'https://www.okayama-kanko.jp/event/detail_100588.html',
    tags: ['イルミネーション', '冬', '夜', 'テーマパーク'],
    recurring: 'annual',
    note: '岡山県観光連盟の公式に「2026年11月21日（土）～2027年2月14日（日）の金～日曜日・祝日、年末年始」と明記（2026-11-23確認）。点灯は17:00〜21:00（最終入園20:00）です。',
  },
  {
    slug: 'okayama-momotaro-fantasy-2026',
    title: 'おかやま桃太郎まつり MOMOTAROH FANTASY 2026',
    lede: 'JR岡山駅前の広場を中心に、駅周辺や市役所筋、ハレまち通りの一部が冬の電飾で彩られます。駅に近いので、買い物や食事のついでに子どもと夜の街歩きを楽しめます。年明けの連休まで続く、岡山の冬の定番です。',
    category: 'illumination',
    startDate: '2026-11-26', endDate: '2027-01-11',
    venue: 'JR岡山駅周辺', area: 'okayama', city: '岡山市北区',
    officialUrl: 'https://www.okayama-kanko.jp/event/detail_12448.html',
    tags: ['イルミネーション', '駅前', '冬', '夜'],
    recurring: 'annual',
    note: '公式に「2026年11月26日（木）～2027年1月11日（月・祝）」と明記（2026-11-23確認）。点灯は17:00〜22:00で、初日の11月26日は18:00以降です。',
  },
  {
    slug: 'saidaiji-garden-illumination-2026',
    title: 'ガーデンイルミネーションIN西大寺2026',
    lede: '岡山市東区の西大寺緑花公園で開かれる冬のイルミネーション。今季のテーマは「夜に咲くきらきらフラワーガーデン」で、センサーに反応して光が変わる体験型の演出があります。12月12日・1月9日・2月6日はワークショップとスタンプラリーも開かれます。',
    category: 'illumination',
    startDate: '2026-12-05', endDate: '2027-02-28',
    venue: '西大寺緑花公園', area: 'okayama', city: '岡山市東区',
    price: '入場無料',
    officialUrl: 'https://www.okayama-kanko.jp/event/detail_15529.html',
    tags: ['イルミネーション', '公園', '無料', 'ワークショップ'],
    recurring: 'annual',
    note: '公式に「2026年12月5日（土）～2027年2月28日（日）」と明記（2026-11-23確認）。点灯は17:00〜22:00。ワークショップとスタンプラリーは12月12日・1月9日・2月6日の3日間だけです。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '会期', text: '2025年のガーデンイルミネーションIN西大寺は、2025年12月6日(土)から2026年2月28日(土)までと発表されました。', sourceUrl: 'https://www.city.okayama.jp/kurashi/0000076066.html', sourceLabel: '岡山市', checkedAt: '2026-12-13' },
          { label: '点灯時間', text: '2025年の点灯時間は、午後5時から午後10時までと発表されました。', sourceUrl: 'https://www.city.okayama.jp/kurashi/0000076066.html', sourceLabel: '岡山市', checkedAt: '2026-12-13' },
          { label: '会場', text: '2025年の会場は、西大寺緑花公園(百花プラザ)と発表されました。', sourceUrl: 'https://www.city.okayama.jp/kurashi/0000076066.html', sourceLabel: '岡山市', checkedAt: '2026-12-13' },
          { label: '駐車場', text: '2025年は、公園駐車場のほかに東区役所の平面駐車場も用意すると発表されました。', sourceUrl: 'https://www.city.okayama.jp/kurashi/0000076066.html', sourceLabel: '岡山市', checkedAt: '2026-12-13' },
          { label: '関連イベント', text: '2025年は、点灯式や「しゃぼん玉ナイト IN SAIDAIJI」が行われると発表されました。', sourceUrl: 'https://www.city.okayama.jp/kurashi/0000076066.html', sourceLabel: '岡山市', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'notojima-kobito-sagashi-2026',
    title: '大発見！水辺のこびとさがしinのとじま水族館',
    lede: 'のとじま水族館の水槽に隠れた16人の「こびと」を探しながら館内をめぐる企画。全部見つけると缶バッジがもらえ、フォトスポットやグッズ売り場もあります。12月13日には作者のなばたとしたかさんのライブペイントとトークショーも開かれます。',
    category: 'seasonal',
    startDate: '2026-11-18', endDate: '2027-01-03',
    venue: 'のとじま水族館', area: 'ishikawa', city: '七尾市',
    price: 'こびとさがし参加費600円（入館料は別）',
    officialUrl: 'https://www.notoaqua.jp/news/p877',
    tags: ['水族館', 'こびとづかん', '室内', '冬休み'],
    note: '公式に「2026年11月18日（水）～2027年1月3日（日）」と明記（2026-11-23確認）。12月29日〜31日は休館です。',
  },
  {
    slug: 'korinbo-tree-fantasy-2026',
    title: '香林坊ツリー・ファンタジー',
    lede: '金沢・香林坊交差点から香林坊ラモーダへ向かうケヤキ並木28本を電飾で飾る、冬の街なかのイルミネーション。起点のアトリオ広場には雪吊りをしたケヤキのモニュメントもあります。バス停「香林坊」のすぐそばで、行きやすい場所です。',
    category: 'illumination',
    startDate: '2026-11-01', endDate: '2027-02-14',
    venue: '香林坊（香林坊交差点〜香林坊ラモーダのケヤキ並木）', area: 'ishikawa', city: '金沢市',
    officialUrl: 'https://www.hot-ishikawa.jp/event/detail_22463.html',
    tags: ['イルミネーション', '街なか', '冬', '金沢'],
    recurring: 'annual',
    note: '石川県観光連盟の公式に「2026年11月1日（日）～2027年2月14日（日）」と明記（2026-11-23確認）。点灯は17:00〜0:00で、12月24日は翌1:00、12月31日は翌6:00までです。',
  },
  {
    slug: 'gunma-flower-park-harmony-of-light-2026',
    title: 'ぐんまフラワーパーク HARMONY OF LIGHT 2026 光の花あそび',
    lede: '前橋市のぐんまフラワーパークプラスで開かれる冬の夜の体験型ライトアップ。ランタンを手に園内7か所の光の台で好きな色の花を集め、最後に解き放つと本物の花を1輪持ち帰れます。ランタンなしで楽しめる光の遊びもあります。',
    category: 'illumination',
    startDate: '2026-12-02', endDate: '2027-01-11',
    venue: 'ぐんまフラワーパーク', area: 'gunma', city: '前橋市',
    price: '入園料 大人900円・小人300円・未就学児無料（光の花摘み体験は1台500円）',
    officialUrl: 'https://www.flower-park.jp/harmony-of-light/',
    tags: ['イルミネーション', '体験型', '花', '冬休み'],
    recurring: 'annual',
    note: '公式に「2026/12/2（水）～2027/1/11（月・祝）」と明記（2026-11-23確認）。毎週火曜と12月30日〜1月1日は休園、12月29日は臨時営業です。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '会期', text: '2025年のHARMONY OF LIGHTは、2025年12月5日(金)から2026年3月1日(日)までと発表されました。', sourceUrl: 'https://www.pref.gunma.jp/site/houdou/732388.html', sourceLabel: '群馬県の報道発表', checkedAt: '2026-12-13' },
          { label: '時間', text: '2025年は、17時から20時30分までの開催と発表されました。', sourceUrl: 'https://www.pref.gunma.jp/site/houdou/732388.html', sourceLabel: '群馬県の報道発表', checkedAt: '2026-12-13' },
          { label: '料金', text: '2025年は、12月5日以降の入園料が大人1,500円、小人(小中学生)500円、未就学児は無料と発表されました。', sourceUrl: 'https://www.pref.gunma.jp/site/houdou/732388.html', sourceLabel: '群馬県の報道発表', checkedAt: '2026-12-13' },
          { label: '内容', text: '2025年は、光と音の体験型ナイトウォークとして発表されました。', sourceUrl: 'https://www.pref.gunma.jp/site/houdou/732388.html', sourceLabel: '群馬県の報道発表', checkedAt: '2026-12-13' },
          { label: '休園日', text: '2025年は、毎週火曜日が休園日(12月30日を除く)と発表されました。', sourceUrl: 'https://www.pref.gunma.jp/site/houdou/732388.html', sourceLabel: '群馬県の報道発表', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'amakusa-romantic-fantasy-2026',
    title: 'あまくさロマンティックファンタジー2026',
    lede: '天草市内の8会場で開かれる冬のイルミネーション。大江教会・天草ロザリオ館一帯、﨑津教会の周辺、下田の足湯広場、五和の鬼の城公園などが光で飾られます。会場ごとに期間と点灯時間が違うので、行く会場を先に決めておくと回りやすいです。',
    category: 'illumination',
    startDate: '2026-11-22', endDate: '2027-01-11',
    venue: '天草市内8会場', area: 'kumamoto', city: '天草市',
    officialUrl: 'https://www.t-island.jp/romantic-fantasy/',
    tags: ['イルミネーション', '教会', '冬', '天草'],
    recurring: 'annual',
    note: '天草宝島観光協会の公式に「2026年11月22日〜2027年1月11日」と明記（2026-11-23確認）。会場ごとに期間が違い、大江会場は11月29日〜1月3日の17:30〜22:00です。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '会期', text: '2025年のあまくさロマンティックファンタジーは、2025年11月23日(日)から2026年1月12日(月)までと案内されました。', sourceUrl: 'https://www.t-island.jp/event/2388', sourceLabel: '天草観光協会(熊本県天草観光ガイド)', checkedAt: '2026-12-13' },
          { label: '雨天', text: '2025年の案内では、できるだけ雨や雪の日を避けて来場するよう呼びかけられました。', sourceUrl: 'https://www.t-island.jp/blog/28358', sourceLabel: '天草観光協会(熊本県天草観光ガイド)', checkedAt: '2026-12-13' },
          { label: '会場ごとの時間', text: '2025年の案内では、会場ごとに開催期間と開催時間が異なると説明されました。', sourceUrl: 'https://www.t-island.jp/blog/28358', sourceLabel: '天草観光協会(熊本県天草観光ガイド)', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'kisosansen-fuyu-no-hikari-monogatari-2026',
    title: '木曽三川公園センター 冬の光物語「光の森のかくれんぼ」',
    lede: '海津市の木曽三川公園センターで開かれる冬のイルミネーション。今季は「光の森のかくれんぼ」がテーマで、園内の北ゾーンと南ゾーンを光の森に見立てて演出します。期間中は星空観察会や小物作りなどの体験教室、デジタルスタンプめぐりも開かれます。',
    category: 'illumination',
    startDate: '2026-11-21', endDate: '2027-01-11',
    venue: '国営木曽三川公園 木曽三川公園センター', area: 'gifu', city: '海津市',
    officialUrl: 'https://www.kisosansenkoen.jp/~center/mkisosansenevent_winter.html',
    tags: ['イルミネーション', '公園', '星空観察', '体験'],
    recurring: 'annual',
    note: '公式に「令和8年11月21日(土)～令和9年1月11日(月祝)」と明記（2026-11-23確認）。点灯は16:30〜21:00で、12月14日・12月31日・1月1日・1月4日は休業です。',
  },
  {
    slug: 'aquatotto-christmas-2026',
    title: 'アクア・トト ぎふのクリスマス',
    lede: '各務原市のアクア・トト ぎふのクリスマス企画。デンキウナギの放電に合わせてツリーが光る水槽が入口に置かれ、12月1日からは館内5か所でスタンプを集めてリースを完成させるスタンプラリーも始まります。土日祝はスノードーム作りの体験も開かれます。',
    category: 'seasonal',
    startDate: '2026-11-02', endDate: '2026-12-25',
    venue: '世界淡水魚園水族館 アクア・トトぎふ', area: 'gifu', city: '各務原市',
    price: 'ツリーとスタンプラリーは入館料のみ（スノードーム作りは800円）',
    officialUrl: 'https://aquatotto.com/info_list/info_list-40428/',
    tags: ['水族館', 'クリスマス', 'デンキウナギ', '工作'],
    recurring: 'annual',
    note: '公式に「2026年11月2日（月）～12月25日（金）」と明記（2026-11-23確認）。スタンプラリーは12月1日〜25日、スノードーム作りは土日祝（12月24・25日は平日も）です。',
  },
  // ── 2026-11-30 週次追加 ──
  {
    slug: 'akarenga-art-rink-2026',
    title: 'アートリンク in 横浜赤レンガ倉庫『Ice Coming Together』',
    lede: '横浜赤レンガ倉庫前のイベント広場に毎冬つくられる屋外スケートリンク。2005年から続く冬の催しで、アーティストの作品とアイススケートを組み合わせた演出が特徴です。料金に貸靴が含まれるので、手ぶらで行って親子で滑れます。',
    category: 'sport',
    startDate: '2026-11-28', endDate: '2027-02-14',
    venue: '横浜赤レンガ倉庫', area: 'kanagawa', city: '横浜市',
    ageLabel: '3歳から',
    price: '前期 大人2,000円・3歳〜高校生1,200円（貸靴付）／後期 大人1,700円・3歳〜高校生1,200円',
    officialUrl: 'https://www.yokohama-akarenga.jp/event/artrink2026/',
    tags: ['スケート', '冬', '屋外', 'みなとみらい'],
    recurring: 'annual',
    note: '赤レンガ倉庫公式に「開催日 2026年11月28日(土) ～ 2027年2月14日(日)」「2027年1月13日(水)は施設点検のため休場」と明記（2026-11-30確認）。料金は特設サイト（akarenga-artrink.yafjp.org）の2026年版。後期は2027年1月4日からで、平日13:00～19:00・土日祝11:00～20:00。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025-2026（『Left Turn』）',
        facts: [
          { label: '会期', text: '2025-2026は2025年11月29日(土)から2026年2月15日(日)までの開催でした。', sourceUrl: 'https://akarenga.yafjp.org/event/art_rink_2025_2026/', sourceLabel: '横浜赤レンガ倉庫1号館（横浜市芸術文化振興財団）公式', checkedAt: '2026-12-13' },
          { label: '休場日', text: '2026年1月14日(水)は設備点検のため休場でした。', sourceUrl: 'https://akarenga.yafjp.org/event/art_rink_2025_2026/', sourceLabel: '横浜赤レンガ倉庫1号館（横浜市芸術文化振興財団）公式', checkedAt: '2026-12-13' },
          { label: '前期の入場料', text: '前期の入場料は大人2000円、3歳から高校生1200円、付添観覧料300円で、貸靴料込みでした。', sourceUrl: 'https://akarenga.yafjp.org/event/art_rink_2025_2026/', sourceLabel: '横浜赤レンガ倉庫1号館（横浜市芸術文化振興財団）公式', checkedAt: '2026-12-13' },
          { label: '前期の時間', text: '前期の時間は、平日13時から21時、土日11時から21時と案内されました。', sourceUrl: 'https://akarenga.yafjp.org/event/art_rink_2025_2026/', sourceLabel: '横浜赤レンガ倉庫1号館（横浜市芸術文化振興財団）公式', checkedAt: '2026-12-13' },
          { label: '後期の入場料', text: '後期(2026年1月5日から)の大人の入場料は1700円と案内されました。', sourceUrl: 'https://akarenga.yafjp.org/event/art_rink_2025_2026/', sourceLabel: '横浜赤レンガ倉庫1号館（横浜市芸術文化振興財団）公式', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'akarenga-pandorobou-ten-2026',
    title: 'パンどろぼう展（横浜赤レンガ倉庫1号館）',
    lede: '絵本「パンどろぼう」シリーズ8作の原画とキャラクターデザイン、ラフスケッチを並べる展覧会。作品の世界に入り込めるフォトスポットも多く、描き下ろしの記念グッズも売られます。未就学児は無料なので、絵本好きの幼児連れでも行きやすい展示です。',
    category: 'other',
    startDate: '2026-12-12', endDate: '2027-01-11',
    venue: '横浜赤レンガ倉庫', area: 'kanagawa', city: '横浜市',
    ageLabel: '未就学児は無料',
    price: '当日 一般・大学生1,600円／高校生1,300円／小・中学生800円（未就学児無料）',
    officialUrl: 'https://akarenga.yafjp.org/event/pandorobou-ten/',
    tags: ['絵本', '展覧会', '原画', 'フォトスポット'],
    note: '横浜赤レンガ倉庫1号館公式に「[期間] 2026年12月12日(土)～2027年1月11日（月・祝）」と明記（2026-11-30確認）。会場は1号館2Fスペース、10:30～18:00（12/19～25は19:00まで、最終日は17:00まで）。1/1・1/2は閉場。前売りは各100～200円安い。',
  },
  {
    slug: 'yokohama-dezome-2027',
    title: '横浜消防出初式2027',
    lede: '横浜赤レンガ倉庫と象の鼻パークで開かれる、横浜市消防局の市民参加型イベント。消防や関係機関の災害対応の披露に加えて、防災体験やスタンプラリー、キッズスペースと赤ちゃん休憩室も用意されます。働く車が好きな子と冬休み明けの週末に。',
    category: 'other',
    startDate: '2027-01-10', endDate: '2027-01-10',
    venue: '横浜赤レンガ倉庫', area: 'kanagawa', city: '横浜市',
    officialUrl: 'https://www.yokohama-dezome.jp/',
    tags: ['消防', '働く車', '防災体験', '無料'],
    recurring: 'annual',
    note: '公式に「2027.1.10(日) 午前10時00分～午後3時00分（予定）」「会場：横浜赤レンガ倉庫＆象の鼻パーク」と明記（2026-11-30確認）。主催は横浜市消防局・ラジオ日本。キッズスペース／赤ちゃん休憩室の案内ページあり。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年（1月11日）',
        facts: [
          { label: '開催（前回の告知）', text: '横浜消防出初式2026は、2026年1月11日（日）の10時から15時まで、小雨決行で開くと横浜市が発表しました。', sourceUrl: 'https://www.city.yokohama.lg.jp/city-info/koho-kocho/press/shobo/2025/1110dezome.files/0005_20251107.pdf', sourceLabel: '横浜市の記者発表資料（2025年11月10日）', checkedAt: '2026-12-13' },
          { label: 'こども優先エリア', text: 'ステージの観客席に、小学生以下の子どもがいる家族を対象にした「こども優先エリア」（事前抽選）が設けられると告知されました。', sourceUrl: 'https://www.city.yokohama.lg.jp/city-info/koho-kocho/press/shobo/2025/1110dezome.files/0005_20251107.pdf', sourceLabel: '横浜市の記者発表資料（2025年11月10日）', checkedAt: '2026-12-13' },
          { label: 'キッズスペース', text: '赤レンガ倉庫1号館3階に、子どもと室内で遊べるキッズスペースを拡充して設けると告知されました。', sourceUrl: 'https://www.city.yokohama.lg.jp/city-info/koho-kocho/press/shobo/2025/1110dezome.files/0005_20251107.pdf', sourceLabel: '横浜市の記者発表資料（2025年11月10日）', checkedAt: '2026-12-13' },
          { label: '予約席', text: 'ふるさと納税の寄附者向けの「横浜消防応援席」は完全予約制と告知されました。', sourceUrl: 'https://www.city.yokohama.lg.jp/city-info/koho-kocho/press/shobo/2025/1110dezome.files/0005_20251107.pdf', sourceLabel: '横浜市の記者発表資料（2025年11月10日）', checkedAt: '2026-12-13' },
          { label: 'ステージ', text: 'ステージの第二部に、パウ・パトロールのステージイベントが予定されていました。', sourceUrl: 'https://www.city.yokohama.lg.jp/city-info/koho-kocho/press/shobo/2025/1110dezome.files/0005_20251107.pdf', sourceLabel: '横浜市の記者発表資料（2025年11月10日）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'takino-snow-world-2026',
    title: '国営滝野すずらん丘陵公園「滝野スノーワールド」',
    lede: '札幌市南区の国営公園が冬季に開く雪遊びのエリア。大きなチューブに乗るそりゲレンデ、スノーシューでの森の散策、小さな子向けの雪だるま・かまくら作りの雪遊びコーナーがあり、ファミリーゲレンデでスキーもできます。入園は無料です。',
    category: 'seasonal',
    startDate: '2026-12-23', endDate: '2027-03-31',
    venue: '国営滝野すずらん丘陵公園', area: 'hokkaido', city: '札幌市',
    price: '入園無料（駐車料金 普通車500円）',
    officialUrl: 'https://takinopark.com/winter/',
    tags: ['雪遊び', 'そり', 'スキー', '国営公園'],
    recurring: 'annual',
    note: '公式（takinopark.com/event/kouyoumatsuri/）に「滝野スノーワールド 令和8年度開園情報 開園期間（期間中無休） 2026年12月23日（水）～2027年3月31日（水） 開園時間 9:00～16:00 入園料金 無料 駐車料金 500円/台（普通車）」と明記（2026-11-30確認）。冬のページ（/winter/）にも「12/23より開園」。',
  },
  {
    slug: 'aquas-special-christmas-2026',
    title: 'アクアス スペシャルクリスマス！',
    lede: '浜田市のしまね海洋館アクアスがクリスマス仕様になる冬の企画。館内に隠れた「サンタなみちゃん」を探すと福引に参加でき、19日からはアシカ・アザラシのプログラムがクリスマス版に。19・20日はペンギン館のホワイトクリスマスや工作もあります。',
    category: 'seasonal',
    startDate: '2026-12-02', endDate: '2026-12-25',
    venue: '島根県立しまね海洋館アクアス', area: 'shimane', city: '浜田市',
    officialUrl: 'https://aquas.or.jp/newstopics/post-19666/',
    tags: ['水族館', 'クリスマス', 'ペンギン', '工作'],
    recurring: 'annual',
    note: '公式に「＜期間＞令和9年12月2日(水)～25日(金)※休館日除く」とあるが、掲載日2026年11月22日・本文「今年も」から令和8年（2026年）の誤記と判断し、月日だけ使用（2026-11-30確認）。福引の受付は各日16:00まで。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '期間', text: '2025年のクリスマス企画「サンタをさがせ」は、2025年12月1日(月)から12月25日(木)までと案内されました。', sourceUrl: 'https://aquas.or.jp/event/?month=2025-12', sourceLabel: '島根県立しまね海洋館アクアス', checkedAt: '2026-12-13' },
          { label: '料金', text: '2025年の「サンタをさがせ」は参加費無料で、入館料は別に必要と案内されました。', sourceUrl: 'https://aquas.or.jp/event/?month=2025-12', sourceLabel: '島根県立しまね海洋館アクアス', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'aquas-oyako-tomaru-night-2027',
    title: 'アクアス 親子で泊まる水族館ナイト',
    lede: 'しまね海洋館アクアスのサメの大水槽の前で、親子が寝袋で一晩過ごす宿泊企画。夜の生きものの様子を見に行くプログラムもあります。子どもは4歳以上が対象で、先着50名の申込制。寝具は各自で持っていく必要があります。',
    category: 'show',
    startDate: '2027-01-09', endDate: '2027-01-10',
    venue: '島根県立しまね海洋館アクアス', area: 'shimane', city: '浜田市',
    ageLabel: '4歳以上の子と保護者',
    price: '大人10,000円・小中高生8,000円・未就学児（4歳以上）5,000円',
    officialUrl: 'https://aquas.or.jp/eventnews/post-19656/',
    tags: ['水族館', 'お泊まり', '夜の水族館', '要予約'],
    note: '公式に「日時：令和9年1月9日(土)　18：00　～　1月10日(日)　8：30まで」と明記（2026-11-30確認）。申込は一般社団法人イワミノチカラが受け付ける。0〜3歳は対象外。',
  },
  {
    slug: 'vogelpark-winter-night-festival-2026',
    title: '松江フォーゲルパーク ウインターナイトフェスティバル2026',
    lede: '花と鳥のテーマパーク、松江フォーゲルパークが12月の指定日だけ夜まで開く冬の催し。屋内ガーデンを花とイルミネーションで飾り、ナイトフクロウショーやステージがあります。全天候型の施設なので、雨や雪の日でも出かけやすいのが利点です。',
    category: 'illumination',
    startDate: '2026-12-12', endDate: '2026-12-30',
    venue: '松江フォーゲルパーク', area: 'shimane', city: '松江市',
    ageLabel: '幼児は無料',
    price: '大人1,750円・小中学生880円・幼児無料',
    officialUrl: 'https://www.ichibata.co.jp/vogelpark/events/3009',
    tags: ['イルミネーション', 'フクロウ', '屋内', '夜'],
    note: '公式に開催日「12月12日（土）、13日（日）、19日（土）、20日（日）、26日（土）、27日（日）、29日（火）、30日（水）」と明記（2026-11-30確認）。毎日ではない。営業は20:45まで延長（最終入園19:45）。12/12・26・27は「しまねっこ」が来場。',
  },
  {
    slug: 'kamosui-saishu-ten-2026',
    title: 'かもすい 冬の企画展「採集展 ～水族館の生き物はどこからくる？～」',
    lede: 'クラゲの展示で知られる鶴岡市の加茂水族館が、初めて開く企画展。水族館の生きものがどう集められるかをパネルで紹介し、クラゲや釣りの採集体験、生きものの名前を調べるゲームで遊べます。1〜2月は小中学生の入館が無料です。',
    category: 'other',
    startDate: '2026-12-01', endDate: '2027-03-31',
    venue: '鶴岡市立加茂水族館', area: 'yamagata', city: '鶴岡市',
    price: '入館料のみ（一般1,500円・小中学生500円・幼児無料。1/1〜2/28は小中学生無料）',
    officialUrl: 'https://kamo-kurage.jp/topics/kikakuten_2026/',
    tags: ['水族館', 'クラゲ', '企画展', '体験'],
    note: '公式に「◆期間：2026年12月1日（火）～2027年3月31日（水）」、「1月1日（金）～2月28日（日）の期間は、小・中学生入館無料キャンペーン実施！」と明記（2026-11-30確認）。愛称は東北エプソンアクアリウムかもすい。',
  },
  {
    slug: 'sagae-illumiterrace-2026',
    title: 'さがえイルミテラス2026',
    lede: '寒河江市の最上川ふるさと総合公園で開かれる冬のイルミネーション。さくらんぼがテーマで、高さ最大7.5mの光のツリーや音楽に合わせた光のショーがあり、市内の園児が描いたシェードも飾られます。12/20と1/10は花火などのイベントデーです。',
    category: 'illumination',
    startDate: '2026-11-21', endDate: '2027-02-28',
    venue: '最上川ふるさと総合公園', area: 'yamagata', city: '寒河江市',
    officialUrl: 'https://sagae-illumiterrace.jp/',
    tags: ['イルミネーション', '公園', '花火', '夜'],
    recurring: 'annual',
    note: '公式サイトの画像の代替テキストに「令和8年11月21日（土）から令和9年2月28日（日）」と記載（2026-11-30確認）。2年目の開催。点灯時間と料金は画像のみで読めず未記載。',
  },
  {
    slug: 'otaru-aquarium-winter-penguin-2026',
    title: 'おたる水族館 冬期営業「ペンギンの雪中さんぽ」',
    lede: 'おたる水族館の冬期営業だけで見られる、ジェンツーペンギンが雪の上を歩く約10分のイベント。1日4回あり、期間中は年末年始も休まず営業します。駐車場が無料なのも子連れにはうれしい点。海獣公園と遊園地は冬は閉鎖です。',
    category: 'seasonal',
    startDate: '2026-12-12', endDate: '2027-02-23',
    venue: 'おたる水族館', area: 'hokkaido', city: '小樽市',
    price: '大人（高校生以上）1,300円・小中学生500円・幼児（3歳以上）300円',
    officialUrl: 'https://otaru-aq.jp/choineta/news/news-36909',
    tags: ['水族館', 'ペンギン', '雪', '冬休み'],
    recurring: 'annual',
    note: '公式に「営業期間：2026年12月12日（土）～2027年2月23日（火・祝）まで」と明記（2026-11-30確認）。10:00〜16:00（入館15:30まで）。雪中さんぽは11:30／12:40／13:30／14:40。',
  },
  {
    slug: 'sapporo-snow-festival-2027',
    title: '2027さっぽろ雪まつり',
    lede: '大通・つどーむ・すすきのの3会場で開かれる札幌の冬の祭り。2027年は3会場とも2月4日から11日の祝日までの同じ8日間です。各会場の催しの中身は公式で順次発表される段階なので、出かける前に最新の案内を確かめてください。',
    category: 'matsuri',
    startDate: '2027-02-04', endDate: '2027-02-11',
    venue: '大通公園ほか（さっぽろ雪まつり会場）', area: 'hokkaido', city: '札幌市',
    officialUrl: 'https://www.snowfes.com/',
    tags: ['雪まつり', '雪像', '冬', '祭り'],
    recurring: 'annual',
    note: '公式トップに「2027年」「2月4日(木)」「2月11日(木・祝)」と3会場の会期を表示（2026-11-30確認）。「2027さっぽろ雪まつりの情報は、順次更新予定」とあり、各会場の内容はまだ未発表。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年(第76回)',
        facts: [
          { label: '会期', text: '2026年のさっぽろ雪まつりは、2026年2月4日(水)から11日(水・祝)の8日間と発表されました。', sourceUrl: 'https://www.snowfes.com/news/917.html', sourceLabel: 'さっぽろ雪まつり実行委員会', checkedAt: '2026-12-13' },
          { label: '大通会場', text: '2026年の大通会場は、西1丁目から西11丁目と発表されました。', sourceUrl: 'https://www.snowfes.com/news/917.html', sourceLabel: 'さっぽろ雪まつり実行委員会', checkedAt: '2026-12-13' },
          { label: '雪像', text: '2026年は、大雪像5基を中心に展開する予定と発表されました。', sourceUrl: 'https://www.snowfes.com/news/917.html', sourceLabel: 'さっぽろ雪まつり実行委員会', checkedAt: '2026-12-13' },
          { label: '足元', text: '2026年の開幕時には、会場内は足元が非常に滑りやすいと案内されました。', sourceUrl: 'https://www.snowfes.com/news/941.html', sourceLabel: 'さっぽろ雪まつり実行委員会', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'umami-kirameki-marche-christmas-2026',
    title: 'きらめきマルシェin馬見クリスマス',
    lede: '奈良県営馬見丘陵公園で、クリスマス前の1週間だけ開かれる催し。約18万球のイルミネーションと高さ5mのツリーが灯り、同じ会場で広陵クリスマスフェスタの物販と飲食も並びます。入園料と駐車場は無料なので気軽に寄れます。',
    category: 'illumination',
    startDate: '2026-12-19', endDate: '2026-12-25',
    venue: '奈良県営馬見丘陵公園', area: 'nara', city: '河合町',
    price: '入園・駐車場無料',
    officialUrl: 'https://www.pref.nara.lg.jp/n157/event/00001.html',
    tags: ['イルミネーション', 'クリスマス', '公園', '無料'],
    recurring: 'annual',
    note: '奈良県公式に「2026年12月19日（土曜日）から2026年12月25日（金曜日）」と明記（2026-11-30確認）。点灯は日没後〜21時、イベントは15〜21時。同時開催の「第9回広陵クリスマスフェスタ」は広陵町主催。荒天時は中止の場合あり。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '日程', text: '2025年のきらめきマルシェin馬見クリスマスは、2025年12月20日(土)から12月25日(木)までと案内されました。', sourceUrl: 'https://www.pref.nara.lg.jp/n157/70604.html', sourceLabel: '奈良県', checkedAt: '2026-12-13' },
          { label: '時間', text: '2025年のイベント開催時間は、15時から21時と案内されました。', sourceUrl: 'https://www.pref.nara.lg.jp/n157/70604.html', sourceLabel: '奈良県', checkedAt: '2026-12-13' },
          { label: 'ペット', text: '2025年は、ペットを連れての入園はできないと案内されました。', sourceUrl: 'https://www.pref.nara.lg.jp/n157/70604.html', sourceLabel: '奈良県', checkedAt: '2026-12-13' },
          { label: '駐車場', text: '2025年は、北駐車場と中央駐車場のみ21時30分まで開放すると案内されました。', sourceUrl: 'https://www.pref.nara.lg.jp/n157/70604.html', sourceLabel: '奈良県', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'wakakusa-yamayaki-2027',
    title: '若草山焼き2027',
    lede: '毎年1月の第4土曜日に奈良公園の若草山で行われる伝統行事。18時15分に尺玉を含む花火が上がり、その後に約300名の消防団が山の枯れ草に火を入れます。山全体が燃える様子は奈良市街の広い範囲から見られます。',
    category: 'matsuri',
    startDate: '2027-01-23', endDate: '2027-01-23',
    venue: '若草山（奈良公園）', area: 'nara', city: '奈良市',
    officialUrl: 'https://yamayaki.pref.nara.lg.jp/',
    tags: ['伝統行事', '花火', '奈良公園', '夜'],
    recurring: 'annual',
    note: '公式サイトの題名に「2027年1月23日（土）開催」と明記（2026-11-30確認）。花火18:15、点火18:30。有料観覧エリアあり（料金は未確認）。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '開催日', text: '2026年の若草山焼きは、令和8年1月24日(土)に行われると案内されました。', sourceUrl: 'https://www.pref.nara.lg.jp/n002/70472.html', sourceLabel: '奈良県', checkedAt: '2026-12-13' },
          { label: '点火', text: '2026年は、18時30分に一斉点火すると案内されました。', sourceUrl: 'https://www.pref.nara.lg.jp/n002/70472.html', sourceLabel: '奈良県', checkedAt: '2026-12-13' },
          { label: '荒天', text: '2026年は、荒天の場合は中止となり、払い戻しはないと案内されました。', sourceUrl: 'https://www.pref.nara.lg.jp/n002/70472.html', sourceLabel: '奈良県', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'sendai-museum-fuyu-koso-2026',
    title: '仙台市博物館「わくわく！冬こそ博物館」',
    lede: '冬休みから2月にかけて仙台市博物館で開かれる、大人も子どもも楽しめる企画。仙台の伝統的な門松の再現展示や、ミニたこ・ミニ屏風を作る工作、影絵や福笑いで遊べる昔遊びのコーナーがあります。工作は申込なしで参加できます。',
    category: 'workshop',
    startDate: '2026-12-22', endDate: '2027-02-23',
    venue: '仙台市博物館', area: 'miyagi', city: '仙台市青葉区',
    price: '常設展観覧券が必要',
    officialUrl: 'https://www.city.sendai.jp/museum/shisetsuannai/huyuhaku2026.html',
    tags: ['博物館', '工作', '昔遊び', 'お正月'],
    recurring: 'annual',
    note: '公式に「「わくわく！冬こそ博物館」を令和8年12月22日（火曜日）から令和9年2月23日（火曜・祝日）まで実施します」と明記（2026-11-30確認）。ミニたこ作りは12/22〜1/24、ミニ屏風作りは2/9〜3/14、門松の展示は12/15〜1/31。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年度',
        facts: [
          { label: '期間', text: '2025年度の「わくわく！冬こそ博物館」は、12月23日(火)から令和8年3月22日(日)までと発表されました。', sourceUrl: 'https://www.city.sendai.jp/museum/kishahappyou/251216.html', sourceLabel: '仙台市博物館(仙台市の報道発表)', checkedAt: '2026-12-13' },
          { label: '先着配布', text: '2025年度は、先着1,000名に伊達政宗所用の具足のペーパースタンドをプレゼントすると発表されました。', sourceUrl: 'https://www.city.sendai.jp/museum/kishahappyou/251216.html', sourceLabel: '仙台市博物館(仙台市の報道発表)', checkedAt: '2026-12-13' },
          { label: '申込', text: '2025年度のプレイミュージアムイベントは、申し込み不要で、受け付けは16時までと発表されました。', sourceUrl: 'https://www.city.sendai.jp/museum/kishahappyou/251216.html', sourceLabel: '仙台市博物館(仙台市の報道発表)', checkedAt: '2026-12-13' },
          { label: '観覧料', text: '2025年度の観覧料は、一般・大学生460円、高校生230円、小・中学生110円と発表されました。', sourceUrl: 'https://www.city.sendai.jp/museum/kishahappyou/251216.html', sourceLabel: '仙台市博物館(仙台市の報道発表)', checkedAt: '2026-12-13' },
          { label: '開館時間', text: '2025年度の開館時間は9時から16時45分までで、入館は16時15分までと発表されました。', sourceUrl: 'https://www.city.sendai.jp/museum/kishahappyou/251216.html', sourceLabel: '仙台市博物館(仙台市の報道発表)', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'kyoto-aquarium-fuyu-attaka-2026',
    title: '京都水族館「冬のあったかすいぞくかん」',
    lede: '京都水族館の冬の企画。クラゲ20種をかたどった約60個のランプが館内を照らし、GURURI水槽にはクラゲのふわふわソファが置かれます。オットセイのエリアには子どもの背丈に合わせた部屋もあり、追加料金なしで楽しめます。',
    category: 'seasonal',
    startDate: '2026-11-21', endDate: '2027-03-31',
    venue: '京都水族館', area: 'kyoto', city: '京都市',
    price: '入場料のみ',
    officialUrl: 'https://www.kyoto-aquarium.com/news/k_20261105/',
    tags: ['水族館', 'クラゲ', '冬', '屋内'],
    recurring: 'annual',
    note: '公式に「2026年11月21日（土）～2027年3月31日（水）」と明記（2026-11-30確認）。期間中は飼育スタッフの解説付き観察プログラムも予定。',
  },
  {
    slug: 'hirakawa-zoo-fuyu-matsuri-2026',
    title: '平川動物公園「メェェ～いっぱい楽しめる！冬の動物公園まつり」',
    lede: '鹿児島市平川動物公園の冬の催し。来年の干支の未にちなみ、ヒツジとの写真撮影や干支の交代式、中学生以下が対象の干支クイズラリーがあります。正月のどうぶつかるた大会や節分行事、羊毛のオーナメント作りなど日替わりの企画も。',
    category: 'seasonal',
    startDate: '2026-12-05', endDate: '2027-01-31',
    venue: '鹿児島市平川動物公園', area: 'kagoshima', city: '鹿児島市',
    officialUrl: 'https://hirakawazoo.jp/2026/11/13/%e3%83%a1%e3%82%a7%e3%82%a7%ef%bd%9e%e3%81%84%e3%81%a3%e3%81%b1%e3%81%84%e6%a5%bd%e3%81%97%e3%82%81%e3%82%8b%ef%bc%81%e5%86%ac%e3%81%ae%e5%8b%95%e7%89%a9%e5%85%ac%e5%9c%92%e3%81%be%e3%81%a4%e3%82%8a/',
    tags: ['動物園', '干支', 'お正月', '節分'],
    note: '公式に「12月5日（土）～1月31日（日）」と明記（2026-11-30確認）。ヒツジとの写真撮影は12/5・6、干支の交代式12/27、どうぶつかるた大会1/2、節分行事1/24〜31。干支クイズラリーは各日先着100名。',
  },
  {
    slug: 'hanakairou-flower-illumination-2026',
    title: 'とっとり花回廊 フラワーイルミネーション2026',
    lede: '鳥取県南部町のとっとり花回廊で開かれる冬の夜のイルミネーション。点灯は17時30分からで、土日祝や年末年始には冬花火も上がります。小学生以下にお菓子を配るサンタの企画もあり、休園日が週によってあるので確認してから出かけたい催しです。',
    category: 'illumination',
    startDate: '2026-11-14', endDate: '2027-01-11',
    venue: 'とっとり花回廊', area: 'tottori', city: '南部町',
    officialUrl: 'https://www.tottorihanakairou.or.jp/event/page/winter_irumineshon2026/',
    tags: ['イルミネーション', '花火', 'フラワーパーク', '夜'],
    recurring: 'annual',
    note: '公式に「２０２６年１１月１4日（土）～２０２７年１月１１日（月祝）」と明記（2026-11-30確認）。点灯17:30〜21:00。休園日は12/1・8・15・31、1/5。冬花火は土日祝と12/24〜30、1/1〜3。夜間料金は公式イベントページに記載がなく未記載。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '会期', text: '2025年は11月14日から2026年1月12日まで開催と案内されました。', sourceUrl: 'https://web.archive.org/web/2025/https://www.tottorihanakairou.or.jp/event/page/winter_irumineshon2025/', sourceLabel: 'とっとり花回廊 公式サイト（保存ページ）', checkedAt: '2026-12-13' },
          { label: '点灯時間', text: '点灯時間は17時30分から21時と案内されました。', sourceUrl: 'https://web.archive.org/web/2025/https://www.tottorihanakairou.or.jp/event/page/winter_irumineshon2025/', sourceLabel: 'とっとり花回廊 公式サイト（保存ページ）', checkedAt: '2026-12-13' },
          { label: '休園日', text: '期間中の休園日は12月2日、9日、16日と1月6日と案内されました。', sourceUrl: 'https://web.archive.org/web/2025/https://www.tottorihanakairou.or.jp/event/page/winter_irumineshon2025/', sourceLabel: 'とっとり花回廊 公式サイト（保存ページ）', checkedAt: '2026-12-13' },
          { label: '花火', text: '期間中の土日祝などに19時から約4分間、園内から約400発の花火が上がると案内されました（雨天決行・荒天中止）。', sourceUrl: 'https://web.archive.org/web/2025/https://www.tottorihanakairou.or.jp/event/page/winter_irumineshon2025/', sourceLabel: 'とっとり花回廊 公式サイト（保存ページ）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'gmnh-gunma-shizen-ima-2027',
    title: '群馬県立自然史博物館 特別展「ぐんまの自然の『いま』を伝える」',
    lede: '群馬の自然を調べ、守る活動をしている人たちの新しい発見や取り組みを紹介する特別展。入場は無料です。初日には報告会と絵本の読み聞かせがあり、2月7日には小学生以上が対象のチョウの標本作りワークショップ（要申込）も開かれます。',
    category: 'other',
    startDate: '2027-01-23', endDate: '2027-02-14',
    venue: '群馬県立自然史博物館', area: 'gunma', city: '富岡市',
    price: '特別展は無料（常設展は有料）',
    officialUrl: 'https://www.gmnh.pref.gunma.jp/event/id16009/',
    tags: ['博物館', '自然', '標本', '無料'],
    note: '公式に「2027年1月23日(土)～2027年2月14日(日)」と明記（2026-11-30確認）。同館は12/14〜1/1と1/4〜1/8が休館。',
  },
  {
    slug: 'pyonta-planetarium-aurora-2026',
    title: '広島市こども文化科学館 プラネタリウム「広島でオーロラ？！ぴょん太の宇宙天気予報士は名探偵！」',
    lede: '広島市こども文化科学館のプラネタリウムで冬に上映される番組。その日の星空の解説と、オーロラや宇宙の天気をテーマにした番組で約45分です。幼児と小中学生は観覧無料なので、冬休みに親子で気軽に入れます。',
    category: 'show',
    startDate: '2026-12-01', endDate: '2027-01-17',
    venue: '広島市こども文化科学館', area: 'hiroshima', city: '広島市中区',
    ageLabel: '幼児・小中学生は無料',
    price: 'おとな510円・高校生とシニア250円・幼児と小中学生無料',
    officialUrl: 'https://www.pyonta.city.hiroshima.jp/event_guide/list/detail?id=39896',
    tags: ['プラネタリウム', '科学館', '宇宙', '冬休み'],
    note: '公式に「2026年12月1日（火）～2027年1月17日（日）」と明記（2026-11-30確認）。平日11時、土日祝と冬休み（12/24〜1/6）の平日は10時・13時。',
  },
  {
    slug: 'numaji-winter-festival-2027',
    title: 'ヌマジ交通ミュージアム ウィンターフェスティバル2027',
    lede: '広島市交通科学館（ヌマジ交通ミュージアム）が年明けの三連休に開く催し。消防音楽隊のコンサートやご当地ヒーローのショーが無料で見られ、幼児から小学生向けに獅子舞や灯台を作る工作教室も開かれます。',
    category: 'show',
    startDate: '2027-01-09', endDate: '2027-01-11',
    venue: '広島市交通科学館', area: 'hiroshima', city: '広島市安佐南区',
    price: 'ステージ無料／工作教室100〜200円',
    officialUrl: 'https://www.vehicle.city.hiroshima.jp/event/detail?id=52096',
    tags: ['乗りもの', 'ヒーローショー', '工作', 'お正月'],
    recurring: 'annual',
    note: '公式に「2027年1月9日（土）～11日（月・祝）」と明記（2026-11-30確認）。消防音楽隊1/9、安芸戦士メープルカイザーのショー1/10・11。工作教室は整理券制。',
  },
  {
    slug: 'kasai-aquarium-oshogatsu-2027',
    title: '葛西臨海水族園「水族園のお正月2027」',
    lede: '葛西臨海水族園の毎年恒例のお正月イベント。1月2日はペンギンがお出迎えし、両日とも縁起のよい生きものを探す観察シートが配られます。新春の寄席や和太鼓の演奏と体験もあり、正月の開園日に家族で出かけるのにちょうどいい企画です。',
    category: 'seasonal',
    startDate: '2027-01-02', endDate: '2027-01-03',
    venue: '葛西臨海水族園', area: 'tokyo', city: '江戸川区',
    officialUrl: 'https://www.tokyo-zoo.net/kasai/news/14307/index.html',
    tags: ['水族館', 'お正月', 'ペンギン', '和太鼓'],
    recurring: 'annual',
    note: '公式に「2027年1月2日（土）［雨天中止］」（ペンギンのお出迎え）と明記（2026-11-30確認）。観察シートは各日先着5,000部（公式の日付表記に「202年」の誤植あり）。新春かさりん寄席1/2、寿太鼓1/3。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年（1月2日〜4日）',
        facts: [
          { label: 'おみくじ（前回の告知）', text: '「開運・かさりんみくじ」は1月2日〜4日の各日9時30分〜16時に、各日先着5,000部を配ると告知されました。', sourceUrl: 'https://www.metro.tokyo.lg.jp/information/press/2025/11/2025112726', sourceLabel: '東京都の報道発表（2025年11月27日）', checkedAt: '2026-12-13' },
          { label: '観察シート', text: '「おめでたい生き物」観察シートは各日先着2,000部で、なくなり次第終了と告知されました。ゴールの受付は10時から、配布は16時までです。', sourceUrl: 'https://www.metro.tokyo.lg.jp/information/press/2025/11/2025112726', sourceLabel: '東京都の報道発表（2025年11月27日）', checkedAt: '2026-12-13' },
          { label: '太鼓の体験', text: '1月3日の江戸川太鼓の演奏では、演奏のほかに太鼓を打つ体験ができると告知されました（雨天中止）。', sourceUrl: 'https://www.metro.tokyo.lg.jp/information/press/2025/11/2025112726', sourceLabel: '東京都の報道発表（2025年11月27日）', checkedAt: '2026-12-13' },
          { label: '寄席', text: '「新春かさりん寄席」は各回約80名の先着順と告知されました。', sourceUrl: 'https://www.metro.tokyo.lg.jp/information/press/2025/11/2025112726', sourceLabel: '東京都の報道発表（2025年11月27日）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'tama-zoo-eto-hitsuji-2027',
    title: '多摩動物公園 干支の企画展「フムフム、ムフロン！！」',
    lede: '来年の干支の未にちなみ、多摩動物公園がヒツジの祖先の一種ムフロンをパネルと標本で紹介する企画展。会場はウォッチングセンターです。1月9日には小学生以上向けのヒツジの講演会（要申込・定員100名）も開かれます。',
    category: 'other',
    startDate: '2026-12-17', endDate: '2027-02-23',
    venue: '多摩動物公園', area: 'tokyo', city: '日野市',
    officialUrl: 'https://www.tokyo-zoo.net/tama/eto-hitsuji/2027/index.html',
    tags: ['動物園', '干支', 'ヒツジ', '企画展'],
    recurring: 'annual',
    note: '公式に「2026年12月17日（木）～2027年2月23日（火・祝）」と明記（2026-11-30確認）。講演会は2027年1月9日、締切12/19。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年（午年）',
        facts: [
          { label: '会期', text: '午年の干支の企画展は、2025年12月18日（木）から2026年2月24日（火）まで、ウォッチングセンターで開かれる予定と発表されました。', sourceUrl: 'https://www.metro.tokyo.lg.jp/information/press/2025/11/2025112726', sourceLabel: '東京都の報道発表（2025年11月27日）', checkedAt: '2026-12-13' },
          { label: '内容', text: 'モウコノウマと家畜の馬を、解説パネルや動画で紹介する内容と発表されました。', sourceUrl: 'https://www.metro.tokyo.lg.jp/information/press/2025/11/2025112726', sourceLabel: '東京都の報道発表（2025年11月27日）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'sorahaku-nichio-uchu-ten-2026',
    title: '岐阜かかみがはら航空宇宙博物館「日欧宇宙展」',
    lede: '各務原市の岐阜かかみがはら航空宇宙博物館で開かれている、日本とヨーロッパの宇宙開発をテーマにした企画展。追加料金なしの入館料だけで見られ、会期は3月中旬までと長いので、冬休みや春休みの屋内のおでかけ先に使えます。',
    category: 'other',
    startDate: '2026-10-17', endDate: '2027-03-15',
    venue: '岐阜かかみがはら航空宇宙博物館', area: 'gifu', city: '各務原市',
    price: '入館料のみ',
    officialUrl: 'https://www.sorahaku.net/exhibition/special/japan_europe_space_exhibition/',
    tags: ['博物館', '宇宙', '展覧会', '屋内'],
    note: '公式に「2026年10月17日（土）～2027年3月15日（月）」と明記（2026-11-30確認）。',
  },
  {
    slug: 'sunshine-aquarium-fuyuyasumi-2026',
    title: 'サンシャイン水族館の冬休み',
    lede: 'サンシャイン水族館の冬休みの企画。12月25日まではサンタダイバーやサンタ衣装の飼育員が登場するパフォーマンスとホリデー装飾、24・25日は特別パフォーマンスと20時までの延長営業があり、元日からは正月版のパフォーマンスに変わります。',
    category: 'seasonal',
    startDate: '2026-12-18', endDate: '2027-01-04',
    venue: 'サンシャイン水族館', area: 'tokyo', city: '豊島区',
    officialUrl: 'https://sunshinecity.jp/aquarium/event_performance/event/entry-39407.html',
    tags: ['水族館', 'クリスマス', 'お正月', '池袋'],
    recurring: 'annual',
    note: '公式に「2026/12/18(金)～2027/01/04(月)」と明記（2026-11-30確認）。ホリデーver.は12/18〜25、正月ver.は1/1〜4。干支の未にちなむ生きもの（コブダイ・アカヒメジ）の展示もある。',
  },
  {
    slug: 'inokashira-zoo-shinnen-2027',
    title: '井の頭自然文化園「未年だよ！文化園の新年イベント」',
    lede: '井の頭自然文化園の新年の催し。1月2日の開園日にお正月の祝福芸能があり、2・3日は園長のお出迎えとどうぶつおみくじ（各日先着300名）。2月14日まで干支のクイズラリーも開かれ、干支のフォトスポットは12月から置かれます。',
    category: 'seasonal',
    startDate: '2027-01-02', endDate: '2027-02-14',
    venue: '井の頭自然文化園', area: 'tokyo', city: '武蔵野市',
    officialUrl: 'https://www.tokyo-zoo.net/inokashira/news/14087/index.html',
    tags: ['動物園', 'お正月', '干支', 'クイズラリー'],
    recurring: 'annual',
    note: '公式に「2027年は1月2日（土）から開園します」、クイズラリー「2027年1月2日（土）～2月14日（日）」と明記（2026-11-30確認）。干支フォトスポットは2026年12月8日〜2027年2月14日。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年（午年）',
        facts: [
          { label: '開園日', text: '年末年始の休みのあと、2026年は1月2日から開園すると告知されました。', sourceUrl: 'https://www.tokyo-zoo.net/topic/topics_detail?kind=event&inst=ino&link_num=29429', sourceLabel: '東京動物園協会（東京ズーネット）', checkedAt: '2026-12-13' },
          { label: 'クイズラリー', text: '干支クイズラリーは2026年1月2日から2月1日までと告知されました。', sourceUrl: 'https://www.tokyo-zoo.net/topic/topics_detail?kind=event&inst=ino&link_num=29429', sourceLabel: '東京動物園協会（東京ズーネット）', checkedAt: '2026-12-13' },
          { label: 'どうぶつおみくじ', text: '1月2日と3日の12時から、各日先着300名のどうぶつおみくじが予定と告知されました。', sourceUrl: 'https://www.tokyo-zoo.net/topic/topics_detail?kind=event&inst=ino&link_num=29429', sourceLabel: '東京動物園協会（東京ズーネット）', checkedAt: '2026-12-13' },
          { label: 'お正月の祝福芸能', text: '浅草雑芸団によるお正月パレードや玉すだれが、1月2日の11時から15時に予定され、荒天中止と告知されました。', sourceUrl: 'https://www.tokyo-zoo.net/topic/topics_detail?kind=event&inst=ino&link_num=29429', sourceLabel: '東京動物園協会（東京ズーネット）', checkedAt: '2026-12-13' },
          { label: '着ぐるみのお出迎え', text: '園長と着ぐるみの動物のお出迎えは、1月2日と3日の9時30分ごろから10時ごろで、着ぐるみは雨天中止と告知されました。', sourceUrl: 'https://www.tokyo-zoo.net/topic/topics_detail?kind=event&inst=ino&link_num=29429', sourceLabel: '東京動物園協会（東京ズーネット）', checkedAt: '2026-12-13' },
          { label: 'お正月遊び', text: 'ボランティアによるお正月遊びは1月2日の13時30分から14時30分で、先着100名と告知されました。', sourceUrl: 'https://www.tokyo-zoo.net/topic/topics_detail?kind=event&inst=ino&link_num=29429', sourceLabel: '東京動物園協会（東京ズーネット）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'tokyo-zoo-nazomeguri-2027',
    title: '都立動物園・水族園 冬の周遊キャンペーン2027「謎めぐり」',
    lede: '上野動物園・多摩動物公園・井の頭自然文化園・葛西臨海水族園・大島公園動物園の5園を回る、スマートフォンを使った謎解きの冬のキャンペーン。参加は無料（入園料は別）で、3月中旬までの長い会期なので冬休みから春休み前まで使えます。',
    category: 'other',
    startDate: '2027-01-07', endDate: '2027-03-14',
    venue: '上野動物園ほか都立動物園・水族園', area: 'tokyo', city: '台東区ほか',
    price: '参加無料（入園料は別）',
    officialUrl: 'https://www.tokyo-zoo.net/news/14083/index.html',
    tags: ['動物園', '謎解き', 'スタンプラリー', '冬休み'],
    recurring: 'annual',
    note: '公式に「2027年1月7日（木）～3月14日（日）」と明記（2026-11-30確認）。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '会期', text: '2026年1月8日（木）から3月8日（日）まで、上野・多摩・井の頭・葛西の4園で開くと発表されました。', sourceUrl: 'https://www.metro.tokyo.lg.jp/information/press/2025/11/2025112726', sourceLabel: '東京都の報道発表（2025年11月27日）', checkedAt: '2026-12-13' },
          { label: '内容', text: 'スマートフォンを使う謎解きで、各園の謎を1つ解くごとにスタンプがもらえる形でした。', sourceUrl: 'https://www.metro.tokyo.lg.jp/information/press/2025/11/2025112726', sourceLabel: '東京都の報道発表（2025年11月27日）', checkedAt: '2026-12-13' },
          { label: '料金', text: '謎解きへの参加は無料で、入園料と通信料は自己負担と案内されました。', sourceUrl: 'https://www.metro.tokyo.lg.jp/information/press/2025/11/2025112726', sourceLabel: '東京都の報道発表（2025年11月27日）', checkedAt: '2026-12-13' },
          { label: '景品', text: 'スタンプを6個以上集めた人から抽選で、限定500名に刺繍バッグが当たる内容でした。', sourceUrl: 'https://www.metro.tokyo.lg.jp/information/press/2025/11/2025112726', sourceLabel: '東京都の報道発表（2025年11月27日）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'rb-tawada-hikarium-2026',
    title: 'ローザンベリー多和田 HIKARIUM 2026',
    lede: '滋賀県米原市のローザンベリー多和田で限定日に開かれる冬のイルミネーション。約120万球のLEDに加え、「ひつじのショーン」のランタンが園内を飾ります。3歳以下は無料で、クリスマスの2日間は特別営業になります。',
    category: 'illumination',
    startDate: '2026-10-09', endDate: '2027-02-14',
    venue: 'ローザンベリー多和田', area: 'shiga', city: '米原市',
    ageLabel: '3歳以下は無料',
    price: 'おとな（中学生以上）2,100円・こども（4歳以上）1,000円（12/24・25は2,500円・1,500円）',
    officialUrl: 'https://www.illumi.rb-tawada.com/',
    tags: ['イルミネーション', 'ひつじのショーン', 'ガーデン', '夜'],
    recurring: 'annual',
    note: '公式に「2026年10月9日（金）～2027年2月14日（日）の予定」（限定日開催）と明記（2026-11-30確認）。開催日は公式の日程ページで確認が必要。12/31・1/1は休み、12/24・25は12:00〜21:30の特別営業。',
  },
  {
    slug: 'nihondaira-zoo-fuyu-matsuri-2026',
    title: '日本平動物園 冬の動物園まつり',
    lede: '12月中旬から1月の連休まで続く冬の企画。飼育員のガイドやおやつタイムの観察、ふれあい動物園のウサギのブラッシングなど日ごとに内容が変わり、ビジターセンターでは干支のヒツジの展示とフォトスポットも同時に開かれます。',
    category: 'seasonal',
    startDate: '2026-12-12', endDate: '2027-01-11',
    venue: '静岡市立日本平動物園', area: 'shizuoka', city: '静岡市駿河区',
    ageLabel: '0歳〜', price: '入園料のみ（料金は公式サイトをご確認ください）',
    officialUrl: 'https://www.nhdzoo.jp/event/naka.php?id=636',
    tags: ['動物園', '冬休み', 'お正月', '屋外'],
    recurring: 'annual',
    note: '公式に「開催期間 令和8年12月12日土から令和9年1月11日月祝まで」と明記（2026-12-07確認）。12/12・13は世界サルの日の特別イベント、12/12・19はウサギのブラッシング（先着5組・整理券）など日ごとに内容が異なり、動物の健康状態で中止の場合あり。同時期にビジターセンターで干支展「未」（令和8年12月8日〜令和9年1月11日、公式 naka.php?id=635）を開催。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '会期', text: '2025年の冬の動物園まつりは、令和7年12月13日(土)から令和8年1月12日(月・祝)までと案内されました。', sourceUrl: 'https://www.nhdzoo.jp/event/naka.php?id=592', sourceLabel: '静岡市立日本平動物園', checkedAt: '2026-12-13' },
          { label: '先行イベント', text: '2025年は、サルのイベントが12月6日(土)から先行して開催されると案内されました。', sourceUrl: 'https://www.nhdzoo.jp/event/naka.php?id=592', sourceLabel: '静岡市立日本平動物園', checkedAt: '2026-12-13' },
          { label: '先着', text: '2025年12月14日のアザラシの特別お食事タイムは、先着50名で、アジがなくなり次第終了と案内されました。', sourceUrl: 'https://www.nhdzoo.jp/event/naka.php?id=592', sourceLabel: '静岡市立日本平動物園', checkedAt: '2026-12-13' },
          { label: '抽選', text: '2025年1月10日のハイエナのエサやり体験は、13時40分に配り終えた後、その場で抽選を行うと案内されました。', sourceUrl: 'https://www.nhdzoo.jp/event/naka.php?id=592', sourceLabel: '静岡市立日本平動物園', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'enosui-eto-kazari-workshop-2027',
    title: '新江ノ島水族館 干支飾りワークショップ「松ぼっくりの羊でお祝いしよう」',
    lede: '水族館の目の前の砂浜で見つけた貝がらと松ぼっくりで、2027年の干支・羊のお正月飾りを作る約30分の体験。参加は無料で、冬休みの年末から1月中旬まで開かれます。',
    category: 'workshop',
    startDate: '2026-12-26', endDate: '2027-01-17',
    venue: '新江ノ島水族館', area: 'kanagawa', city: '藤沢市',
    ageLabel: 'どなたでも（小学生未満は保護者同伴）', price: '無料（水族館の入館料が別に要るかは公式サイトをご確認ください）',
    officialUrl: 'http://www.enosui.com/experienceentry.php?eid=01278',
    tags: ['水族館', '工作', 'お正月', '冬休み', '屋内'],
    note: '公式に「12月26日(土)~1月8日(金)」「1月12日(火)~1月17日(日)」「2027年の干支は『未』」と明記（2026-12-07確認。曜日は2026〜27年の暦と一致）。会場はなぎさの体験学習館1F発見創作ラボ、各回約30分、1組8名まで。12/26〜1/6と1/16・17は予約制、それ以外の日は予約不要。1/9〜1/11は開催なし。',
  },
  {
    slug: 'kamogawa-seaworld-winter-night-adventure-2026',
    title: '鴨川シーワールド 冬のナイトアドベンチャー',
    lede: '年末年始の10日間だけ開かれる、飼育員の解説つきの夜の水族館ツアー。立ったまま眠るペンギンや水面で呼吸するシャチなど、昼とは違う姿を約1時間かけて見て回ります。3歳以下は無料です。',
    category: 'show',
    startDate: '2026-12-26', endDate: '2027-01-04',
    venue: '鴨川シーワールド', area: 'chiba', city: '鴨川市',
    ageLabel: '全年齢（3歳以下無料）', price: '大人1,800円・小中学生1,100円・幼児（4歳以上）700円（日中の入館料は別）',
    officialUrl: 'https://www.kamogawa-seaworld.jp/event/event_info/16472/',
    tags: ['水族館', '夜', '冬休み', 'お正月'],
    recurring: 'annual',
    note: '公式に「2026年12月26日(土)から2027年1月4日(月)までの期間限定」と明記（2026-12-07確認）。各日定員100名、出発は20:00・20:10・20:20の3回で各約1時間。',
  },
  {
    slug: 'motherfarm-hitsuji-daikoushin-2027',
    title: 'マザー牧場 年末年始イベント「ひつじの大行進〜未年編〜」',
    lede: '2027年の未年にあわせて、約200頭のひつじが牧場の斜面に「羊」の字を描く年末年始の企画。見学は無料・予約不要で、羊毛に包まれたふわもこハウスやウォークラリーも同じ期間に開かれます。',
    category: 'seasonal',
    startDate: '2026-12-05', endDate: '2027-01-31',
    venue: 'マザー牧場', area: 'chiba', city: '富津市',
    ageLabel: '0歳〜', price: '大行進の見学は無料（入場料は別）',
    officialUrl: 'https://www.motherfarm.co.jp/info/2026-winter-event/',
    tags: ['牧場', 'ひつじ', 'お正月', '冬休み', '屋外'],
    note: '公式に「2026年12月1日~2027年1月31日」の年末年始イベント、ひつじの大行進は「12/5~1/31の土日祝・12/24~1/5の毎日」「12:30~(約15分間)」「料金 無料(予約不要)」と明記（2026-12-07確認）。12/19はトレイルランのため14:30から。休園日（12/14〜18・1/6〜8・1/12〜15）に注意。',
  },
  {
    slug: 'kodomonokuni-field-game-fuyu-2026',
    title: 'こどもの国 フィールドゲーム＜冬バージョン＞',
    lede: 'こどもの国の園内を歩いて回る冬のフィールドゲーム。段差が少なめの「鳥さんぽコース」と「たんけんコース」の2種類があり、1枚100円でゴールすると景品がもらえます。2月末まで開かれます。',
    category: 'seasonal',
    startDate: '2026-12-05', endDate: '2027-02-28',
    venue: 'こどもの国', area: 'kanagawa', city: '横浜市青葉区',
    price: '1枚100円（入園料は別）',
    officialUrl: 'https://www.kodomonokuni.org/event_topics/detail.html?id=95',
    tags: ['公園', '外遊び', '冬休み', '屋外'],
    recurring: 'annual',
    note: '公式に「12/5(土)～2/28(日)」と明記（2026-12-05更新、2026-12-07確認。曜日は2026〜27年の暦と一致）。受付は正面入口案内所、受付は14時まで・ゴールは16時まで、ペグシル付き。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025-2026シーズン',
        facts: [
          { label: '会期', text: '2025年12月6日（土）から2026年3月1日（日）まで開かれました。', sourceUrl: 'https://www.welcome.city.yokohama.jp/eventinfo/ev_detail.php?bid=yw9153', sourceLabel: '横浜市観光情報', checkedAt: '2026-12-13' },
          { label: '内容', text: '園内にかくされた文字を歩きながら探すゲームで、2種類から選べました。', sourceUrl: 'https://www.welcome.city.yokohama.jp/eventinfo/ev_detail.php?bid=yw9153', sourceLabel: '横浜市観光情報', checkedAt: '2026-12-13' },
          { label: '参加費', text: '1枚100円（ささやかな景品つき）で、受付は正面入口案内所でした。', sourceUrl: 'https://www.welcome.city.yokohama.jp/eventinfo/ev_detail.php?bid=yw9153', sourceLabel: '横浜市観光情報', checkedAt: '2026-12-13' },
          { label: '受付時間', text: '受付は開園から14:00まで、ゴールは16:00まででした。', sourceUrl: 'https://www.welcome.city.yokohama.jp/eventinfo/ev_detail.php?bid=yw9153', sourceLabel: '横浜市観光情報', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'kodomonokuni-fuyu-no-mori-takaramono-2026',
    title: 'こどもの国「冬の森のたからもの」',
    lede: '冬の森で拾った木の実などを、9マスに仕切られた箱に集めて自分だけの「たから箱」を作る企画。解説ガイド付きで1箱200円、入園者なら開園中いつでも始められます。',
    category: 'workshop',
    startDate: '2026-12-12', endDate: '2027-02-14',
    venue: 'こどもの国', area: 'kanagawa', city: '横浜市青葉区',
    price: '1箱200円（解説ガイド付き・入園料は別）',
    officialUrl: 'https://www.kodomonokuni.org/event_topics/detail.html?id=94',
    tags: ['公園', '自然', '冬休み', '屋外'],
    note: '公式に「12/12(土)～2/14(日)」と明記（2026-12-06更新、2026-12-07確認）。販売は正面入口案内所で入園者のみ、在庫次第で早めに終了する場合あり。',
  },
  {
    slug: 'zoorasia-english-ten-2026',
    title: 'よこはま動物園ズーラシア 企画展「動物園×English 〜この動物、英語でなんていうの？〜」',
    lede: '「キリンの群れは英語でなんていう？」といった問いかけで、動物を英語から見るパネル展。屋内のアマゾンセンターで開かれるので、寒い日や雨の日の立ち寄り先にもなります。',
    category: 'other',
    startDate: '2026-12-09', endDate: '2027-03-08',
    venue: 'よこはま動物園ズーラシア', area: 'kanagawa', city: '横浜市旭区',
    price: '入園料のみ（料金は公式サイトをご確認ください）',
    officialUrl: 'https://www.hama-midorinokyokai.or.jp/zoo/zoorasia/details/2026/english.php',
    tags: ['動物園', '展示', '屋内', '冬休み'],
    note: '公式に「開催日 2026年12月9日(水)～2027年3月8日(月)」「場所 アマゾンセンター」と明記（2026-12-07確認）。関連イベントは日程が決まりしだい公式で発表。',
  },
  {
    slug: 'postal-museum-nengajo-ten-2027',
    title: '郵政博物館 企画展「Xmas＆令和9年 未年 年賀状 展」',
    lede: '東京スカイツリータウンの郵政博物館で開く、クリスマスと新年の年賀状の企画展。館の資料から「未」や「羊」を探すクイズコーナーがあり、会期中はワークショップも開かれます（参加には博物館入館料が必要）。',
    category: 'other',
    startDate: '2026-12-05', endDate: '2027-01-17',
    venue: '郵政博物館', area: 'tokyo', city: '墨田区',
    price: '博物館入館料（料金は公式サイトをご確認ください）',
    officialUrl: 'https://www.postalmuseum.jp/event/2026/11/nengajo2027.html',
    tags: ['博物館', 'お正月', '冬休み', '屋内', '雨でもOK'],
    note: '公式に「【会期】令和8年12月5日(土)~令和9年1月17日(日)」と明記（2026-12-07確認）。特別開館は12/21・1/1・1/4、休館日は12/7・12/14・12/28〜31・1/12。ワークショップの参加にも博物館入館料が必要。',
  },
  {
    slug: 'funabashi-andersen-tulip-matsuri-2027',
    title: 'ふなばしアンデルセン公園 チューリップまつり',
    lede: '真冬の1月に、園内が約20種類4万株のチューリップで彩られるまつり。メルヘンの丘ゾーンには約1万株で作るチューリップ迷路もできます。お正月明けの1月2日から月末まで開かれます。',
    category: 'seasonal',
    startDate: '2027-01-02', endDate: '2027-01-31',
    venue: 'ふなばしアンデルセン公園', area: 'chiba', city: '船橋市',
    ageLabel: '0歳〜', price: '入園料のみ（料金は公式サイトをご確認ください）',
    officialUrl: 'https://www.park-funabashi.or.jp/and/aevents/event_tulipmaturi.html',
    tags: ['公園', '花', 'お正月', '屋外'],
    recurring: 'annual',
    note: '公式に「日程:1月2日(土)~1月31日(日)」「約20種類4万株」「約1万株で作るチューリップ迷路」と明記（2026-12-03更新、2026-12-07確認。1/2が土曜なのは2027年と一致）。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年（冬）',
        facts: [
          { label: '規模', text: '前回の冬は約4万株を植え、20種類のチューリップが咲いたと船橋市が紹介しています。', sourceUrl: 'https://www.city.funabashi.lg.jp/funabashistyle/jp/past-topics/p066503.html', sourceLabel: '船橋市 FUNABASHI Style（2026年1月8日更新）', checkedAt: '2026-12-13' },
          { label: 'チューリップ迷路', text: 'メルヘンの丘ゾーンに、約1万株で作られたチューリップ迷路がありました。', sourceUrl: 'https://www.city.funabashi.lg.jp/funabashistyle/jp/past-topics/p066503.html', sourceLabel: '船橋市 FUNABASHI Style（2026年1月8日更新）', checkedAt: '2026-12-13' },
          { label: '見ごろ', text: '2026年1月8日時点で、1月末頃まで咲く見込みとされていました。', sourceUrl: 'https://www.city.funabashi.lg.jp/funabashistyle/jp/past-topics/p066503.html', sourceLabel: '船橋市 FUNABASHI Style（2026年1月8日更新）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'saitama-kodomo-zoo-capybara-onsen-2026',
    title: '埼玉県こども動物自然公園 カピバラ温泉2026',
    lede: '冬の午後、カピバラ広場でお湯につかって温まるカピバラを見られる恒例の展示。事前申込は不要で、3月中旬まで続くので冬休みから春休み前まで使えます。',
    category: 'seasonal',
    startDate: '2026-12-01', endDate: '2027-03-14',
    venue: '埼玉県こども動物自然公園', area: 'saitama', city: '東松山市',
    ageLabel: '0歳〜', price: '入園料のみ（料金は公式サイトをご確認ください）',
    officialUrl: 'https://www.parks.or.jp/sczoo/event/009/009436.html',
    tags: ['動物園', 'カピバラ', '冬休み', '屋外'],
    recurring: 'annual',
    note: '公式に「開催日 2026年12月1日(火曜)~2027年3月14日(日曜)」「実施時間 午後2時~4時」「事前申込不要」と明記（2026-12-07確認）。暖かい日やカピバラの気分によってはお風呂に入らないことがあると公式に注意書きあり。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年度（カピバラ温泉2025）',
        facts: [
          { label: '開催日', text: '2025年度は2025年12月2日(火)から2026年3月15日(日)までの開催でした。', sourceUrl: 'https://web.archive.org/web/20260123200708/https://parks.or.jp/sczoo/event/008/008233.html', sourceLabel: '埼玉県こども動物自然公園 公式（保存ページ）', checkedAt: '2026-12-13' },
          { label: '実施時間', text: '実施時間は午後2時から4時(カピバラが部屋に帰るまで)で、午後2時頃からお湯を入れ始めると案内されました。', sourceUrl: 'https://web.archive.org/web/20260123200708/https://parks.or.jp/sczoo/event/008/008233.html', sourceLabel: '埼玉県こども動物自然公園 公式（保存ページ）', checkedAt: '2026-12-13' },
          { label: '場所', text: '場所はカピバラ・ワラビー広場でした。', sourceUrl: 'https://web.archive.org/web/20260123200708/https://parks.or.jp/sczoo/event/008/008233.html', sourceLabel: '埼玉県こども動物自然公園 公式（保存ページ）', checkedAt: '2026-12-13' },
          { label: '入らない日', text: '暖かい日やカピバラの気分によっては、お風呂に入らないことがあると案内されました。', sourceUrl: 'https://web.archive.org/web/20260123200708/https://parks.or.jp/sczoo/event/008/008233.html', sourceLabel: '埼玉県こども動物自然公園 公式（保存ページ）', checkedAt: '2026-12-13' },
          { label: '足湯体験', text: '足湯体験は期間中の土日祝日の午後2時30分から3時30分と案内されました。', sourceUrl: 'https://web.archive.org/web/20260123200708/https://parks.or.jp/sczoo/event/008/008233.html', sourceLabel: '埼玉県こども動物自然公園 公式（保存ページ）', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'showa-kinen-shogatsu-kazari-2026',
    title: '国営昭和記念公園 こもれびの里 年中行事「正月飾り」',
    lede: 'こもれびの里で、砂川で行われていた正月飾りを里全体に飾る年中行事。見学は無料で、年末から1月7日まで昔のお正月の風景を親子で見られます。',
    category: 'seasonal',
    startDate: '2026-12-26', endDate: '2027-01-07',
    venue: '国営昭和記念公園', area: 'tokyo', city: '立川市',
    ageLabel: '0歳〜', price: '無料（入園料は別）',
    officialUrl: 'https://www.showakinen-koen.jp/event/77016/',
    tags: ['公園', 'お正月', '伝統行事', '屋外'],
    recurring: 'annual',
    note: '公式に「日時12/26(土)~1/7(木)10:00~15:30」「無料」と明記（2026-12-07確認。曜日は2026〜27年の暦と一致）。農家が開いている10:00〜15:30に見学。12/28・1/4は農家エリアに入れない日がある旨の注記あり。年末年始の休園日は公式の開園案内で確認が必要。',
  },
  {
    slug: 'kidsplaza-osaka-oshogatsu-2027',
    title: 'キッズプラザ大阪 キッズプラザでお正月2027',
    lede: 'とんとん相撲・けん玉・こま回しなど昔ながらの遊びを集めた「新春！こども遊び横丁」と、乗れる未年の大きな張り子が並ぶお正月の企画。獅子舞や紙切り芸の公演、サイエンスショーも日替わりで開かれます。',
    category: 'seasonal',
    startDate: '2027-01-03', endDate: '2027-01-11',
    venue: 'キッズプラザ大阪', area: 'osaka', city: '大阪市北区',
    price: '入館料（料金は公式サイトをご確認ください）',
    officialUrl: 'https://www.kidsplaza.or.jp/news/2026/12/003012/',
    tags: ['屋内', 'お正月', '伝統遊び', '雨でもOK'],
    recurring: 'annual',
    note: '公式に「お正月常設展示【1月3日(日)~11日(月・祝)】」と明記（2026-12-07確認。曜日は2027年と一致）。1/3獅子舞、1/3・4缶バッジ、1/9あそび小屋、1/10立体紙切り、1/11サイエンスショー。お正月の絵本特集は12/26〜1/17（期間中休館日あり）。',
  },
  {
    slug: 'nifrel-happy-holidays-2026',
    title: 'ニフレル HAPPY HOLIDAYS from NIFREL',
    lede: 'クリスマスから年明けの連休まで続くニフレルの冬の企画。クリスマスツリーや、生きものたちへのクリスマスプレゼント、お正月にちなんだ飼育環境の工夫が見られます。',
    category: 'seasonal',
    startDate: '2026-11-25', endDate: '2027-01-11',
    venue: 'ニフレル', area: 'osaka', city: '吹田市',
    price: '入館料のみ（料金は公式サイトをご確認ください）',
    officialUrl: 'https://www.nifrel.jp/eventnews/2026/11/post-248.html',
    tags: ['水族館', 'クリスマス', 'お正月', '屋内', '雨でもOK'],
    recurring: 'annual',
    note: '公式に「2026年11月25日(水)から2027年1月11日(月・祝)まで、冬季イベント「HAPPY HOLIDAYS from NIFREL」を開催」と明記（2026-12-07確認）。生きものへのクリスマスプレゼントは12/24・25に実施（時間は公式ページ参照）。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '夜にふれる', text: '2025年は、12月19日(金)から25日(木)の18時から20時に、閉館後の夜間観察「夜にふれる」が開催されると告知されました。', sourceUrl: 'https://www.nifrel.jp/eventnews/2025/11/happy-holidays-from-nifrel.html', sourceLabel: 'ニフレル公式サイト', checkedAt: '2026-12-13' },
          { label: '展示', text: '2025年は、生きもののぬいぐるみでつくる巨大アートツリーが登場すると告知されました。', sourceUrl: 'https://www.nifrel.jp/eventnews/2025/11/happy-holidays-from-nifrel.html', sourceLabel: 'ニフレル公式サイト', checkedAt: '2026-12-13' },
          { label: '料金(カフェ)', text: '2025年のふわゆきドーナツは、単品650円、ドリンクセット950円と告知されました。', sourceUrl: 'https://www.nifrel.jp/eventnews/2025/11/happy-holidays-from-nifrel.html', sourceLabel: 'ニフレル公式サイト', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'nagoya-science-museum-hyogaki-ten-2026',
    title: 'ＦＵＪＩなごや科学館 特別展「氷河期展 〜人類が見た4万年前の世界〜」',
    lede: '人類とマンモスなどの巨大な動物が共に生きていた氷河期を紹介する特別展。未就学児は入場無料で、冬休みを挟んで2月下旬まで開かれる屋内の展示です。',
    category: 'other',
    startDate: '2026-11-28', endDate: '2027-02-23',
    venue: 'ＦＵＪＩなごや科学館', area: 'aichi', city: '名古屋市中区',
    ageLabel: '未就学児は無料', price: '当日 一般2,000円・大学生1,000円・高校生500円・小中学生500円（未就学児無料）',
    officialUrl: 'https://www.ncsm.city.nagoya.jp/visit/attraction/special_exhibition/iceage.html',
    tags: ['科学館', '特別展', '屋内', '雨でもOK', '冬休み'],
    note: '公式に「期間:2026/11/28(土)～2027/02/23(火)」、入場料（前売/当日）一般1,800円/2,000円・大学生800円/1,000円・高校生300円/500円・小中学生300円/500円、「未就学児は入場無料」と明記（2026-12-07確認）。会場は理工館地下2階FUJIイベントホール。',
  },
  {
    slug: 'nagoya-aquarium-quizknock-2026',
    title: '名古屋港水族館「もっと深く！QuizKnockとめぐる海の未来」',
    lede: '館内7か所の展示を見ながら海の生き物のクイズに答えるラリー。公式に「小学生でも挑戦しやすい難易度」とあり、参加は無料、7問解くとオリジナルステッカーがもらえます。',
    category: 'other',
    startDate: '2026-12-15', endDate: '2027-01-17',
    venue: '名古屋港水族館', area: 'aichi', city: '名古屋市港区',
    ageLabel: '小学生〜', price: '参加無料（入館料は別）',
    officialUrl: 'https://nagoyaaqua.jp/news/event/32058/',
    tags: ['水族館', 'クイズ', '冬休み', '屋内', '雨でもOK'],
    note: '公式に「前期:2026年12月15日(火)〜2027年1月17日(日)」「後期:2027年2月23日(火)〜2027年4月11日(日)」（休館日を除く）と明記（2026-12-07確認）。ここでは前期の会期で登録。特典はなくなり次第終了の場合あり。',
  },
  {
    slug: 'maruyama-zoo-eto-ten-2026',
    title: '札幌市円山動物園 令和8年度 干支展「未」',
    lede: '2027年の干支・ヒツジにちなんで、こども動物園でヒツジを紹介する年末年始の企画展。パネル展やフォトスポット、ヒツジの福笑いなどの遊びブースがあり、参加は無料です（入園料は別）。',
    category: 'seasonal',
    startDate: '2026-12-10', endDate: '2027-01-12',
    venue: '札幌市円山動物園', area: 'hokkaido', city: '札幌市中央区',
    ageLabel: 'どなたでも', price: '無料（入園料は別）',
    officialUrl: 'https://www.city.sapporo.jp/zoo/04event/r8/241777.html',
    tags: ['動物園', 'お正月', '冬休み'],
    recurring: 'annual',
    note: '公式に「開催日 2026年12月10日(木曜日)から2027年1月12日(火曜日)」「費用 無料(入園料は別途かかります)」と明記（2026-12-07確認）。三が日の絵馬配布の欄は「1月1日(木曜日)から1月3日(土曜日)」と2027年の暦と曜日が合わないため、ここでは書いていない。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '令和7年度(2025年度)',
        facts: [
          { label: '写真撮影と特別ガイド', text: '令和7年度の干支展「午」では、ウマとの写真撮影と特別ガイドが12月13日と26日に開催されると案内されました。', sourceUrl: 'https://www.city.sapporo.jp/zoo/04event/r7/080110etoten.html', sourceLabel: '札幌市円山動物園', checkedAt: '2026-12-13' },
          { label: '新年のお出迎え', text: '令和7年度の干支展「午」では、新年のウマのお出迎えが1月10日と11日に開催されると案内されました。', sourceUrl: 'https://www.city.sapporo.jp/zoo/04event/r7/080110etoten.html', sourceLabel: '札幌市円山動物園', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'churaumi-kasaneoshi-stamp-rally-2026',
    title: '海洋博公園・沖縄美ら海水族館 重ね捺しスタンプラリー（海洋博美ら海ウィンタースペシャル）',
    lede: '海洋博公園内の4か所を回ってスタンプを重ねて押すと1枚の絵が完成する、年末年始のスタンプラリー。4つ押すとノベルティがもらえるので、水族館と公園を一緒に歩く日の目当てになります。',
    category: 'seasonal',
    startDate: '2026-12-26', endDate: '2027-01-11',
    venue: '沖縄美ら海水族館', area: 'okinawa', city: '本部町',
    price: '参加費は公式に記載なし（水族館は入館料が必要）',
    officialUrl: 'https://churaumi.okinawa/topics/1795660198/',
    tags: ['水族館', '公園', 'お正月', '冬休み'],
    note: '公式に「【期間】2026年12月26日(土)~2027年1月11日(月・祝)※但し期間中の毎週水曜日を除く【時間】8:30~16:30」と明記（2026-12-07確認）。ノベルティはハイサイプラザで受け取り（17:00まで）。同じページのお正月水槽は「2026年1月1日～31日」と年の表記が合わないため登録していない。',
  },
  {
    slug: 'kaikyokan-christmas-2026',
    title: '海響館 de クリスマス',
    lede: '下関の水族館・海響館で毎年恒例のクリスマス企画。2階セントラルホールなどでクリスマスの展示が開かれ、関門海峡水槽のダイバートークには「サンタダイバー」が登場します。',
    category: 'seasonal',
    startDate: '2026-11-14', endDate: '2026-12-25',
    venue: '下関市立しものせき水族館「海響館」', area: 'yamaguchi', city: '下関市',
    price: '入館料のみ（料金は公式サイトをご確認ください）',
    officialUrl: 'https://www.kaikyokan.com/cms/cp_event/2026christmas/',
    tags: ['水族館', 'クリスマス', '屋内', '雨でもOK'],
    recurring: 'annual',
    note: '公式に「期間 令和8年11月14日(土)~12月25日(金)」「開催場所 2階セントラルホール、とれとれタンク、3階関門海峡水槽」「毎年恒例」と明記（2026-12-07確認）。',
    // 前回の記録（2026-12-13 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2025年',
        facts: [
          { label: '会期', text: '2025年のクリスマス展示＆イベントは令和7年11月15日から12月25日までと案内されました。', sourceUrl: 'https://www.kaikyokan.com/cms/cp_event/2025christmas/', sourceLabel: '下関市立しものせき水族館「海響館」', checkedAt: '2026-12-13' },
          { label: 'サンタダイバー', text: '3階「関門海峡」水槽のダイバートークに、サンタクロースに扮したダイバーが登場すると案内されました。', sourceUrl: 'https://www.kaikyokan.com/cms/cp_event/2025christmas/', sourceLabel: '下関市立しものせき水族館「海響館」', checkedAt: '2026-12-13' },
          { label: '会場', text: '2階セントラルホールと2階とれとれタンクなど館内各所で展示すると案内されました。', sourceUrl: 'https://www.kaikyokan.com/cms/cp_event/2025christmas/', sourceLabel: '下関市立しものせき水族館「海響館」', checkedAt: '2026-12-13' },
          { label: 'ツリー探し', text: '貝殻・海藻押し葉・ウニの殻で飾った館内3本のツリーを探せると案内されました。', sourceUrl: 'https://www.kaikyokan.com/cms/cp_event/2025christmas/', sourceLabel: '下関市立しものせき水族館「海響館」', checkedAt: '2026-12-13' },
        ],
      },
    ],
  },
  {
    slug: 'fukushima-museum-aizu-no-umi-2027',
    title: '福島県立博物館 特集展「深淵なる“あいづの海”と化石の世界」',
    lede: '「あいづの海」と化石の世界をテーマにした冬の特集展。不思議な形の深海魚も登場し、高校生以下は無料で見られます。2月には深海魚を観察する講座も予定されています。',
    category: 'other',
    startDate: '2027-01-23', endDate: '2027-03-22',
    venue: '福島県立博物館', area: 'fukushima', city: '会津若松市',
    ageLabel: '高校生以下は無料', price: '一般・大学生400円（常設展料金で観覧可）・高校生以下無料',
    officialUrl: 'https://general-museum.fcs.ed.jp/page_exhibition/special/2026winter1',
    tags: ['博物館', '化石', '深海魚', '屋内', '雨でもOK'],
    note: '公式に「会期 令和9年1月23日(土)~3月22日(月・祝)」「一般・大学生400円」「高校生以下無料」「常設展料金でご覧いただけます」と明記（2026-12-07確認）。休館日は3/22を除く月曜日と2/12・2/24。関連講座「深海魚を見よう!食べよう!耳石をとろう!」は令和9年2月27日（申込制）。',
  },
  {
    slug: 'miyazaki-zoo-oshogatsu-2027',
    title: '宮崎市フェニックス自然動物園 動物園のお正月イベント！',
    lede: '三が日の3日間、ヤギとポニーが入園ゲートで出迎え、アジアゾウの「みどり」が鼻を使って書初めをするお正月の企画。各日先着300名にオリジナルグッズが配られ、無料のどうぶつえんビンゴもあります。',
    category: 'seasonal',
    startDate: '2027-01-01', endDate: '2027-01-03',
    venue: '宮崎市フェニックス自然動物園', area: 'miyazaki', city: '宮崎市',
    price: '期間中の入園料 大人1,000円・中学生500円・小学生400円（特別企画料含む）',
    officialUrl: 'https://www.miyazaki-city-zoo.jp/news_t/2027syoueve/',
    tags: ['動物園', 'お正月', '屋外'],
    recurring: 'annual',
    note: '公式に「【開催期間】2027年1月1日(金・祝)~3日(日)」「【期間中の入園料】大人1,000円、中学生500円、小学生400円(特別企画料含む)」「9:00~17:00※1月1日のみ10:00開園」と明記（2026-12-07確認）。ゾウの書初めは10:45〜。',
  },
  {
    slug: 'fukuoka-science-museum-licca-ten-2027',
    title: '福岡市科学館 リカちゃんのON/OFF展',
    lede: 'リカちゃんの「ON」と「OFF」をテーマにした企画展。未就学児は無料で、1月中旬から3月中旬まで福岡市科学館の3階企画展示室で開かれます。',
    category: 'other',
    startDate: '2027-01-16', endDate: '2027-03-14',
    venue: '福岡市科学館', area: 'fukuoka', city: '福岡市中央区',
    ageLabel: '未就学児は無料', price: '一般2,000円（前売1,900円）・小中学生1,500円（前売1,400円）・未就学児無料',
    officialUrl: 'https://www.fukuokacity-kagakukan.jp/sp_exhibition/2026/11/LICCA-ex.html',
    tags: ['科学館', '企画展', 'リカちゃん', '屋内', '雨でもOK'],
    note: '公式に「期間 2027年1月16日(土)~2027年3月14日(日)」「料金 一般2,000(1,900)円 小中学生1,500(1,400)円」「未就学児無料」と明記（2026-12-07確認）。火曜休館（2/23は開館・2/24休館）、9:30〜18:00（入場は17:30まで）。',
  },
  {
    slug: 'ibaraki-nature-museum-nihon-retto-2026',
    title: 'ミュージアムパーク茨城県自然博物館 第96回企画展「日本列島誕生のひみつ〜石から発見！大地の成り立ち〜」',
    lede: '日本列島がどうやってできたのかを、石から読み解く企画展。冬休みを挟んで2月上旬まで開かれる屋内の展示です。',
    category: 'other',
    startDate: '2026-10-24', endDate: '2027-02-07',
    venue: 'ミュージアムパーク茨城県自然博物館', area: 'ibaraki', city: '坂東市',
    price: '入館料（企画展開催期の料金は公式サイトをご確認ください）',
    officialUrl: 'https://www.nat.museum.ibk.ed.jp/exhibits/special/9091',
    tags: ['博物館', '地学', '屋内', '雨でもOK', '冬休み'],
    note: '公式に「開催期間 2026年10月24日(土)~2027年2月7日(日)」「開館時間 午前9時30分~午後5時(入館は午後4時30分まで)」「休館日 毎週月曜日(月曜日が祝日の場合は翌日)」と明記（2026-12-07確認）。',
  },
  // ── 2026-12-14 週次: 東京の年末年始（公式・自治体・観光団体の本文で日付を照合済み） ──
  {
    slug: 'setagaya-boroichi-december',
    title: '世田谷ボロ市（12月）',
    lede: '440年以上続く世田谷の市。代官屋敷を中心にしたボロ市通りに骨董や日用品の露店がずらりと並び、各地の名産品を集めた物産展も同時に開かれます。12月と1月の15・16日の年2回で、通りを歩くだけでも年末らしい賑わいを味わえます。',
    category: 'market',
    startDate: '2026-12-15', endDate: '2026-12-16',
    venue: 'ボロ市通り（世田谷代官屋敷周辺）', area: 'tokyo', city: '世田谷区',
    officialUrl: 'https://www.city.setagaya.lg.jp/kuhou/oshirase20261125/p01.html',
    tags: ['市', '露店', '年末', '屋外'],
    recurring: 'annual',
    note: '区報（2026-11-25号）に「12月15日（火曜日）・16日（水曜日）」「1月15日（金曜日）・16日（土曜日）」と明記（2026-12-14照合）。区の紹介ページ /02072/10108.html に「12月（15日・16日）と1月（15日・16日）の年2回」「ふるさと物産展」。1月分は setagaya-boroichi-january。',
  },
  {
    slug: 'setagaya-boroichi-january',
    title: '世田谷ボロ市（1月）',
    lede: '12月に続いて開かれる、年明けの世田谷ボロ市。代官屋敷周辺のボロ市通りに骨董・古着・日用品の露店が並び、各地の名産品の物産展も同時に開かれます。2027年は16日が土曜日なので、子どもと出かけやすい回です。',
    category: 'market',
    startDate: '2027-01-15', endDate: '2027-01-16',
    venue: 'ボロ市通り（世田谷代官屋敷周辺）', area: 'tokyo', city: '世田谷区',
    officialUrl: 'https://www.city.setagaya.lg.jp/kuhou/oshirase20261125/p01.html',
    tags: ['市', '露店', '新春', '屋外'],
    recurring: 'annual',
    note: '区報（2026-11-25号）に「1月15日（金曜日）・16日（土曜日）」と明記（2026-12-14照合）。',
    // 前回の記録（2026-12-28 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '開催日・時間', text: '2026年1月は15日（木）・16日（金）の両日とも午前9時〜午後8時と告知されました。', sourceUrl: 'https://www.city.setagaya.lg.jp/kuhou/oshirase20251125/p01.html', sourceLabel: '世田谷区', checkedAt: '2026-12-28' },
          { label: '交通規制', text: '午前7時〜午後10時に、ボロ市通りとその周辺道路で交通規制を行うと告知されました。', sourceUrl: 'https://www.city.setagaya.lg.jp/kuhou/oshirase20251125/p01.html', sourceLabel: '世田谷区', checkedAt: '2026-12-28' },
          { label: '駐車場', text: '駐車場はなく、公共交通機関か、近隣の人は徒歩で来るよう案内されました。', sourceUrl: 'https://www.city.setagaya.lg.jp/kuhou/oshirase20251125/p01.html', sourceLabel: '世田谷区', checkedAt: '2026-12-28' },
          { label: '物産展', text: '各地の名産品がそろう「ふるさと物産展」も同時に開くと告知されました。', sourceUrl: 'https://www.city.setagaya.lg.jp/kuhou/oshirase20251125/p01.html', sourceLabel: '世田谷区', checkedAt: '2026-12-28' },
        ],
      },
    ],
  },
  {
    slug: 'sensoji-hagoita-ichi',
    title: '浅草寺 歳の市（羽子板市）2026',
    lede: '浅草寺の境内に羽子板の露店が並ぶ年末の風物詩。今年は子どもの絵や手形で作る羽子板の体験があり、伝統工芸の実演・体験のブースも出ます。18日には和太鼓の演奏も。正月準備を兼ねて、年の瀬の浅草を親子で歩けます。',
    category: 'market',
    startDate: '2026-12-17', endDate: '2026-12-19',
    venue: '浅草寺', area: 'tokyo', city: '台東区',
    officialUrl: 'https://e-asakusa.jp/culture-experience/112545',
    tags: ['羽子板', '年末', '伝統工芸', '屋外'],
    recurring: 'annual',
    note: '浅草観光連盟のページに「2026年12月17(木),18(金),19日(土)　10:00-19:30頃」「お絵かき羽子板、手形羽子板」と明記（2026-12-14照合）。東京観光財団 GO TOKYO（/jp/spot/ev152/）にも「2026年12月17日」。浅草寺の年中行事ページは年の記載なし（12月17日〜19日）。',
  },
  {
    slug: 'tokyo-dezome',
    title: '令和9年 東京消防出初式',
    lede: '東京消防庁の新春恒例の行事。今回は会場が変わり、有明ガーデンの展示会場は受付なしで誰でも入れて、車両展示や起震車での地震体験、VRの防災体験ができます。はしご乗りや分列行進がある式典会場は事前応募の当選者のみです。',
    category: 'other',
    startDate: '2027-01-06', endDate: '2027-01-06',
    venue: '有明ガーデン（展示会場）・東京臨海広域防災公園（式典会場）', area: 'tokyo', city: '江東区',
    officialUrl: 'https://www.tfd.metro.tokyo.lg.jp/inf/dezome/',
    tags: ['消防', '働く車', '防災体験', '新春'],
    recurring: 'annual',
    note: '公式に「令和9年1月6日(水)」、展示会場は「開始:10時00分 終了:15時00分」「有明ガーデン」「来場受付の必要はございません。(観覧自由)」、式典会場は「当選者のみご入場いただけます」と明記（2026-12-14照合）。式典・展示とも例年と会場が異なる。',
    // 前回の記録（2026-12-28 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '開催日・会場', text: '2026年は1月6日（火）10時から、屋外式典は東京ビッグサイト東棟屋外臨時駐車場で行うと告知されました。', sourceUrl: 'https://www.tfd.metro.tokyo.lg.jp/kouhyou/kts/kts_59/kts11.html', sourceLabel: '東京消防庁', checkedAt: '2026-12-28' },
          { label: '屋外式典の内容', text: '消防車両の行進や消防活動の演技、江戸消防記念会によるはしご乗りなどを披露すると告知されました。', sourceUrl: 'https://www.tfd.metro.tokyo.lg.jp/kouhyou/kts/kts_59/kts11.html', sourceLabel: '東京消防庁', checkedAt: '2026-12-28' },
          { label: '観覧の抽選', text: '屋外式典の観覧は抽選で、応募の締め切りは2025年11月6日（木）必着でした。', sourceUrl: 'https://www.tfd.metro.tokyo.lg.jp/kouhyou/kts/kts_59/kts11.html', sourceLabel: '東京消防庁', checkedAt: '2026-12-28' },
          { label: 'キャンセル待ち', text: '当日の午前9時に東展示場第6ホールの一般来場受付横でキャンセル待ちの整理券を配り、1グループ4名分までと案内されました。', sourceUrl: 'https://www.tfd.metro.tokyo.lg.jp/page_00241.html', sourceLabel: '東京消防庁', checkedAt: '2026-12-28' },
        ],
      },
    ],
  },
  {
    slug: 'tatemonoen-oshogatsu',
    title: 'たてもの園でお正月（2027年）',
    lede: '小金井公園の中にある江戸東京たてもの園の新春行事。農家の前で羽根つき遊びができ、3日は餅つきと餅つき歌も披露されます。縁起物の宝船絵の配布もあり、観覧は無料。昔の家並みの中で、子どもと昔ながらの正月遊びに触れられます。',
    category: 'seasonal',
    startDate: '2027-01-02', endDate: '2027-01-03',
    venue: '江戸東京たてもの園', area: 'tokyo', city: '小金井市',
    officialUrl: 'https://www.tatemonoen.jp/event/page/2027_newyear.php',
    tags: ['お正月', '羽根つき', '餅つき', '無料'],
    recurring: 'annual',
    note: '公式に「2027年（令和9）1月2日（土）・3日（日）」と明記（2026-12-14照合）。羽根つき（両日10:00〜16:00）、餅つきと餅つき歌（1/3）、宝船絵の配布（なくなり次第終了）。「観覧無料」。',
  },
  {
    slug: 'tokyo-teien-oshogatsu',
    title: '年の初めは都立庭園でお正月（2027年）',
    lede: '浜離宮恩賜庭園や六義園など都立の8庭園で開かれる新春の催し。各庭園で羽根つきや独楽回しのお正月遊びができ、浜離宮では放鷹術の実演や獅子舞も。正月飾りの展示もあり、冬の庭園散歩と一緒に楽しめます。',
    category: 'seasonal',
    startDate: '2027-01-02', endDate: '2027-01-03',
    venue: '浜離宮恩賜庭園ほか都立8庭園', area: 'tokyo', city: '中央区ほか',
    officialUrl: 'https://www.metro.tokyo.lg.jp/information/press/2026/11/2026112505',
    tags: ['お正月', '庭園', '羽根つき', '獅子舞'],
    recurring: 'annual',
    note: '東京都の報道発表（2026-11-25）に「令和9年1月2日（土曜日）・3日（日曜日）」、放鷹術・獅子舞・羽根つき等と明記（2026-12-14照合）。対象は浜離宮・旧芝離宮・小石川後楽園・六義園・旧岩崎邸・清澄・旧古河・殿ヶ谷戸の8庭園。入園料の記載は発表本文になし。',
  },
  {
    slug: 'tnm-hakubutsukan-ni-hatsumoude',
    title: '東京国立博物館「博物館に初もうで」2027',
    lede: '東京国立博物館の新年恒例の企画。干支をテーマにした特集展示や吉祥の作品が並び、1月1日〜3日は和太鼓や獅子舞の新春限定企画もあります。東博コレクション展は高校生以下と満18歳未満が無料なので、上野へ出かけるついでに立ち寄りやすい施設です。',
    category: 'other',
    startDate: '2027-01-01', endDate: '2027-01-31',
    venue: '東京国立博物館', area: 'tokyo', city: '台東区',
    price: '一般1,000円・大学生500円（高校生以下・満18歳未満は無料）',
    officialUrl: 'https://www.tnm.jp/modules/r_event/index.php?controller=dtl&cid=5&id=11845',
    tags: ['博物館', 'お正月', '干支', '上野'],
    recurring: 'annual',
    note: '公式に「2027年1月1日(金・祝)12時より開館し、恒例のお正月企画「博物館に初もうで」を開催」、1/1〜3に和太鼓・獅子舞、一般1,000円（高校生以下および満18歳未満は無料）と明記（2026-12-14照合）。トップの予告は「2027年1月1日（金）～2027年1月31日（日）」。休館日は公式で確認のこと。',
  },
  {
    slug: 'setagaya-shinnen-kodomo-matsuri',
    title: '世田谷区 第48回新年子どもまつり',
    lede: '世田谷区の子ども向け新春イベント。交流自治体の十日町市松代から届く雪でかまくらや雪遊びのコーナーが作られ、手作りおもちゃの体験や屋台も並びます。今回から会場が区役所中庭広場と若林公園周辺に変わりました。車での来場はできません。',
    category: 'seasonal',
    startDate: '2027-01-10', endDate: '2027-01-10',
    venue: '世田谷区役所中庭広場・若林公園周辺', area: 'tokyo', city: '世田谷区',
    officialUrl: 'https://www.city.setagaya.lg.jp/02059/36618.html',
    tags: ['雪遊び', 'かまくら', '子ども向け', '無料の区の行事'],
    recurring: 'annual',
    note: '公式に「令和9年(2027年)1月10日(日曜日)10時00分から…15時00分」「小雨決行・荒天中止」、雪は十日町市松代から提供、会場は区役所中庭広場・若林公園およびその周辺と明記（2026-12-14照合）。対象者欄は幼稚園児〜中学生とその保護者。料金の記載なし。',
  },
  {
    slug: 'setagaya-kamiuma-mukashi-asobi',
    title: '世田谷区 第54回新春子ども昔遊び体験会（駒沢小学校）',
    lede: '青少年上馬地区委員会が毎年開く新春の昔遊びの会。駒沢小学校の校庭で、羽根つきやコマ、めんこ、けん玉、竹馬に挑戦でき、もちつき体験もあります。雨の日は体育館で行い、参加は無料です。',
    category: 'workshop',
    startDate: '2027-01-17', endDate: '2027-01-17',
    venue: '世田谷区立駒沢小学校', area: 'tokyo', city: '世田谷区',
    price: '無料',
    officialUrl: 'https://www.city.setagaya.lg.jp/01012/36560.html',
    tags: ['昔遊び', 'もちつき', '新春', '無料'],
    recurring: 'annual',
    note: '公式に「2027年1月17日（日曜日）」、会場は駒沢小学校、もちつき・けん玉等と明記（2026-12-14照合）。時間は10:00〜12:00（受付9:30）、雨天は体育館。',
    // 前回の記録（2026-12-31 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '開催日', text: '第53回は2026年1月18日（日）の午前10時から、駒沢小学校の校庭で開かれました。', sourceUrl: 'https://www.city.setagaya.lg.jp/01012/30920.html', sourceLabel: '世田谷区', checkedAt: '2026-12-31' },
          { label: '参加者', text: '未就学の子どもから大人まで、多くの人が集まったと報告されています。', sourceUrl: 'https://www.city.setagaya.lg.jp/01012/30920.html', sourceLabel: '世田谷区', checkedAt: '2026-12-31' },
          { label: '内容', text: 'コーナーごとに分かれて、こま回しやけん玉、めんこなどの昔遊びと、もちつきが行われました。', sourceUrl: 'https://www.city.setagaya.lg.jp/01012/30920.html', sourceLabel: '世田谷区', checkedAt: '2026-12-31' },
          { label: '参加賞', text: '参加した人には参加賞が配られました。', sourceUrl: 'https://www.city.setagaya.lg.jp/01012/30920.html', sourceLabel: '世田谷区', checkedAt: '2026-12-31' },
        ],
      },
    ],
  },
  {
    slug: 'ichinoe-makkotei-oshogatsu',
    title: '一之江抹香亭「お正月をたのしもう！」',
    lede: '江戸川区の一之江抹香亭で開かれるお正月の催し。防災ひろばでけん玉や羽根つき、コマ回しの昔遊びができ、10日は日本舞踊、11日は箏の演奏会と体験会があります。参加は無料で、三連休の散歩がてら立ち寄れます。',
    category: 'seasonal',
    startDate: '2027-01-10', endDate: '2027-01-11',
    venue: '一之江抹香亭', area: 'tokyo', city: '江戸川区',
    price: '無料',
    officialUrl: 'https://www.city.edogawa.tokyo.jp/event/makko0110.html',
    tags: ['昔遊び', 'お正月', '古民家', '無料'],
    note: '公式に「2027年1月10日（日曜日）から2027年1月11日（月曜日）」、羽根つき・コマ回し、無料と明記（2026-12-14照合）。',
  },
  {
    slug: 'torigoe-jinja-tondoyaki',
    title: '鳥越神社 とんど焼き 2027',
    lede: '台東区の鳥越神社で毎年1月8日に行われる、正月飾りやお守りを焚き上げる行事。その火で焼いたお餅を食べると一年を健康に過ごせるといわれます。昼過ぎの短い時間の行事なので、見に行くなら時間に合わせて。',
    category: 'seasonal',
    startDate: '2027-01-08', endDate: '2027-01-08',
    venue: '鳥越神社', area: 'tokyo', city: '台東区',
    officialUrl: 'https://www.gotokyo.org/jp/spot/ev158/index.html',
    tags: ['神社', 'どんど焼き', 'お正月', '伝統行事'],
    recurring: 'annual',
    note: '東京観光財団 GO TOKYO に「2027年1月8日」と明記（2026-12-14照合）。時間は13:00〜14:00頃。神社の公式サイトでの今年の告知は未確認。',
  },
  {
    slug: 'takahata-fudoson-hatsufudo',
    title: '高幡不動尊 初不動（だるま市）2027',
    lede: '日野市の高幡不動尊で毎年1月28日に開かれる初不動の縁日。関東各地から約100軒の露店が出て、大小のだるまが並びます。色とりどりのだるまを眺めて歩くだけでも子どもは楽しめます。',
    category: 'market',
    startDate: '2027-01-28', endDate: '2027-01-28',
    venue: '高幡不動尊', area: 'tokyo', city: '日野市',
    officialUrl: 'https://www.gotokyo.org/jp/spot/ev177/index.html',
    tags: ['だるま市', '縁日', '寺', '屋外'],
    recurring: 'annual',
    note: '東京観光財団 GO TOKYO に「2027年1月28日」、約100軒の露店と明記（2026-12-14照合）。寺の公式サイトは取得できず。',
  },
  {
    slug: 'play-museum-kogumachan-shirokumachan-2026',
    title: 'PLAY! MUSEUM「こぐまちゃん と しろくまちゃん」展',
    lede: '絵本「こぐまちゃん」シリーズの展覧会。高さ180cmの巨大絵本15冊が出迎え、「100枚のホットケーキ」や「どろんこプール」の遊べる展示もあります。原画や下絵など約70点も並び、未就学児は無料。小さな子と行きやすい展示です。',
    category: 'other',
    startDate: '2026-12-23', endDate: '2027-02-23',
    venue: 'PLAY! MUSEUM', area: 'tokyo', city: '立川市',
    price: '一般1,800円・大学生1,200円・高校生1,000円・中学生600円・小学生600円・未就学児無料',
    officialUrl: 'https://play2020.jp/article/kogumachan/',
    tags: ['絵本', '展覧会', '屋内', '未就学児無料'],
    note: '公式に「2026年12月23日（水）ー2027年2月23日（火・祝）」、料金、巨大絵本（180cm）、100枚のホットケーキ、どろんこプール、原画・下絵など約70点と明記（2026-12-14照合）。保護者1名につき子ども2名までの記載あり。日時指定券・休館日は公式で確認。',
  },
  {
    slug: 'chihiro-tokyo-tabi-no-tanoshimi-2026',
    title: 'ちひろ美術館・東京「ちひろ 旅のたのしみ」',
    lede: 'いわさきちひろが旅先で描いたスケッチや撮った写真とともに、絵本『あかいふうせん』など旅の実感から生まれた作品を紹介する展示。高校生以下は入館無料なので、絵本好きの子と気軽に出かけられます。年末年始の休館に注意。',
    category: 'other',
    startDate: '2026-10-30', endDate: '2027-01-31',
    venue: 'ちひろ美術館・東京', area: 'tokyo', city: '練馬区',
    price: '大人1,200円・高校生以下無料',
    officialUrl: 'https://chihiro.jp/tokyo/exhibitions/51164/',
    tags: ['絵本', '美術館', '屋内', '高校生以下無料'],
    note: '公式に「2026年10月30日（金）～2027年1月31日（日）」、絵本『あかいふうせん』と明記（2026-12-14照合）。料金は /tokyo/exhibition/ に「1200円」「高校生以下無料」。休館日は公式で確認。',
  },
  {
    slug: 'tamarokuto-robot-park-winter-2026',
    title: '多摩六都科学館「ロクトロボットパーク2026」冬の特別イベント',
    lede: '多摩六都科学館のイベントホールで開かれる冬休みの体験イベント。ロボットバトルやトイドローンに何度でも挑戦でき、生成AIで楽しむお絵描きや、月面へ通信しているようなロボットハンドも登場します。参加は入館料だけで、当日自由参加です。',
    category: 'workshop',
    startDate: '2026-12-25', endDate: '2027-01-11',
    venue: '多摩六都科学館', area: 'tokyo', city: '西東京市',
    price: '参加費は入館料のみ',
    officialUrl: 'https://www.tamarokuto.or.jp/event/index.html?c=event&info=3721&day=2026-12-25',
    tags: ['科学館', 'ロボット', '冬休み', '屋内'],
    note: '公式に「2026年 12月25日(金) ～ 2027年 1月11日(月)」「参加費 : 入館料のみ」「自由参加」と明記（2026-12-14照合）。年末年始の休館日は公式で確認。',
  },
  {
    slug: 'minato-kagakukan-kuuki-no-chikara-2026',
    title: 'みなと科学館 冬の企画展「空気のチカラ」',
    lede: '港区立みなと科学館の冬の企画展。体験や実物資料で、飛行機が飛ぶ仕組みやフォーミュラカーが安定して走る理由など、空気を操る技術を紹介します。かんたんホバークラフトの工作もあり、参加無料・予約不要です。',
    category: 'other',
    startDate: '2026-12-16', endDate: '2027-02-07',
    venue: 'みなと科学館', area: 'tokyo', city: '港区',
    price: '無料',
    officialUrl: 'https://minato-kagaku.tokyo/event/2026winter_air/',
    tags: ['科学館', '企画展', '工作', '無料'],
    recurring: 'annual',
    note: '公式に「2026年12月16日(水)～2027年2月7日(日)」、無料・予約不要、ホバークラフト、飛行機・フォーミュラカーと明記（2026-12-14照合）。冬の企画展は毎年（テーマは毎回変わる）。休館日は公式で確認。',
  },
  {
    slug: 'suido-rekishikan-shinshun-edo-2027',
    title: '東京都水道歴史館「新春江戸イベント2027」',
    lede: '東京都水道歴史館の新春イベント。10日は紙の絵馬に描く書き初め、11日はふだん入れない展示の江戸長屋の中に入って体験や記念撮影ができます。参加は無料。お茶の水・本郷あたりへ出かける三連休に。',
    category: 'workshop',
    startDate: '2027-01-10', endDate: '2027-01-11',
    venue: '東京都水道歴史館', area: 'tokyo', city: '文京区',
    price: '無料',
    officialUrl: 'https://www.suidorekishi.jp/event/shinsyun2701/',
    tags: ['書き初め', '江戸', 'お正月', '無料'],
    note: '公式に「2027年1月10日(日)･11日(月･祝)」、無料、絵馬・書き初め・江戸長屋と明記（2026-12-14照合）。書き初めは各回の人数に限りあり。',
  },
  {
    slug: 'shobo-museum-kyukyu-saizensen-2026',
    title: '消防博物館 特別企画展「東京の救急 最前線！」',
    lede: '消防博物館で開かれている、東京の救急の90年をたどる特別企画展。実物大で再現した救急車の中に入ったり、救急隊のバッグを実際に持ったりできます。働く車が好きな子と、冬休みに出かけられる屋内の展示です。',
    category: 'other',
    startDate: '2026-11-07', endDate: '2027-03-07',
    venue: '消防博物館', area: 'tokyo', city: '新宿区',
    officialUrl: 'https://www.tfd.metro.tokyo.lg.jp/taiken/hkkan/20260627_00001.html',
    tags: ['消防', '救急車', '働く車', '屋内'],
    note: '公式に「令和８年１１月７日（土）から令和９年３月７日（日）」、救急車・救急隊のバッグ・90年と明記（2026-12-14照合）。料金の記載はこのページになし。',
  },
  // ── 2026-12-17（木）週次の積み上げ：東京の1〜2月の施設企画・毎年の行事 16件（公式本文と機械照合済み） ──
  {
    slug: 'mukojima-hyakkaen-haru-no-nanakusa',
    title: '向島百花園 春の七草展示（2027年）',
    lede: '墨田区の向島百花園で、松の内の4日間だけ春の七草を展示します。七草がゆの日を前に、図鑑で見るだけだった七つの草を子どもと実物で見比べられます。入園料は小学生以下無料。',
    category: 'seasonal',
    startDate: '2027-01-04', endDate: '2027-01-07',
    venue: '向島百花園', area: 'tokyo', city: '墨田区',
    price: '入園料 一般150円・65歳以上70円・小学生以下と都内在住在学の中学生は無料',
    officialUrl: 'https://www.metro.tokyo.lg.jp/information/press/2026/11/2026111812',
    tags: ['七草', 'お正月', '庭園', '屋外'],
    recurring: 'annual',
    note: '東京都の報道発表に「令和9年1月4日（月曜日）～7日（木曜日）」、入園料と小学生以下無料を明記（2026-12-17照合）。展示のみで体験プログラムはなし。',
  },
  {
    slug: 'mukojima-hyakkaen-ume-matsuri',
    title: '向島百花園 梅まつり（2027年）',
    lede: '向島百花園の梅まつり。期間中は毎日、梅を詠んだ俳句や和歌の短冊が四阿に飾られます。2月6日と28日には江戸大道芸、2月7日と21日にはすずめ踊りがあり、どちらも当日自由に見られます（雨天中止）。',
    category: 'seasonal',
    startDate: '2027-02-06', endDate: '2027-02-28',
    venue: '向島百花園', area: 'tokyo', city: '墨田区',
    price: '催しは無料（入園料 一般150円・小学生以下無料）',
    officialUrl: 'https://www.metro.tokyo.lg.jp/information/press/2026/12/2026120901',
    tags: ['梅', '大道芸', '庭園', '屋外'],
    recurring: 'annual',
    note: '東京都の報道発表に「令和9年2月6日（土曜日）～28日（日曜日）」、梅を詠む・江戸大道芸・すずめ踊りを明記（2026-12-17照合）。大道芸と踊りは雨天中止。',
    // 前回の記録（2026-12-28 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '会期', text: '2026年は2月7日（土）〜3月1日（日）の9時〜17時（入園は16時30分まで）と告知されました。', sourceUrl: 'https://www.tokyo-park.or.jp/park/mukojima-hyakkaen/news/2025/2026_1.html', sourceLabel: '東京都公園協会', checkedAt: '2026-12-28' },
          { label: '大道芸', text: '江戸大道芸は2月7日と23日の11時40分・13時・15時から、各回30分程度の予定と告知されました（雨天中止）。', sourceUrl: 'https://www.tokyo-park.or.jp/park/mukojima-hyakkaen/news/2025/2026_1.html', sourceLabel: '東京都公園協会', checkedAt: '2026-12-28' },
          { label: '茶会の定員', text: 'お茶会は1席1,500円（入園料別途）、各回13名の当日先着順と告知されました。', sourceUrl: 'https://www.tokyo-park.or.jp/park/mukojima-hyakkaen/news/2025/2026_1.html', sourceLabel: '東京都公園協会', checkedAt: '2026-12-28' },
          { label: '観察会', text: '野草ウォッチングは参加費無料（入園料別途）、各回20名の当日先着順と告知されました（雨天中止）。', sourceUrl: 'https://www.tokyo-park.or.jp/park/mukojima-hyakkaen/news/2025/2026_1.html', sourceLabel: '東京都公園協会', checkedAt: '2026-12-28' },
        ],
      },
    ],
  },
  {
    slug: 'setagaya-ume-matsuri',
    title: '第48回 せたがや梅まつり（羽根木公園）',
    lede: '世田谷区の羽根木公園で毎年2月に開かれる、第48回のせたがや梅まつり。会期中は土日祝日を中心に催し物が開かれます。今回の催しの中身は、実行委員会が後日決めて公式で発表する予定です。',
    category: 'seasonal',
    startDate: '2027-02-06', endDate: '2027-02-28',
    venue: '羽根木公園', area: 'tokyo', city: '世田谷区',
    officialUrl: 'https://setagaya-umematsuri.com/2026/10/27/1358/',
    tags: ['梅', '公園', '屋外'],
    recurring: 'annual',
    note: '実行委員会公式に「令和９年（２０２７年）２月６日（土）から令和９年（２０２７年）２月２８日（日）まで」と明記（2026-12-17照合）。催しの詳細と料金は未発表。',
    // 前回の記録（2026-12-28 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '会期', text: '第47回は2026年2月7日（土）〜3月1日（日）に羽根木公園で開かれました。', sourceUrl: 'https://www.city.setagaya.lg.jp/02205/22391.html', sourceLabel: '世田谷区', checkedAt: '2026-12-28' },
          { label: '梅の開花', text: '約670本の梅のうち、2月18日までに計600本が開花したと案内されました（一輪でも開いた木の累計）。', sourceUrl: 'https://setagaya-umematsuri.com/2026/02/19/1337/', sourceLabel: 'せたがや梅まつり実行委員会', checkedAt: '2026-12-28' },
          { label: '平日の出店', text: '一部の平日も、丘の上広場にキッチンカーや一部の模擬店、売店が出ていました。天候などで出ない日もあるとの案内でした。', sourceUrl: 'https://setagaya-umematsuri.com/2026/02/12/1332/', sourceLabel: 'せたがや梅まつり実行委員会', checkedAt: '2026-12-28' },
          { label: '自転車', text: '土日祝日に限り、公園の南西側「梅ヶ丘駅口」付近の原っぱ広場の一角が臨時駐輪場として開放されました。', sourceUrl: 'https://setagaya-umematsuri.com/2026/02/19/1340/', sourceLabel: 'せたがや梅まつり実行委員会', checkedAt: '2026-12-28' },
        ],
      },
    ],
  },
  {
    slug: 'jindai-shokubutsu-koen-shinshun',
    title: '神代植物公園 新春の植物展・小学生の絵画展（2027年）',
    lede: '調布市の神代植物公園で、春の七草や松竹梅、千両・万両などお正月らしい植物を展示します。近くの小学校の子どもたちが描いた園内の写生画も並びます。1月2日・3日は芝生広場で邦楽の新春コンサートも。',
    category: 'seasonal',
    startDate: '2027-01-02', endDate: '2027-01-11',
    venue: '神代植物公園', area: 'tokyo', city: '調布市',
    price: '催しは参加費無料（入園料別途）',
    officialUrl: 'https://www.metro.tokyo.lg.jp/information/press/2026/12/2026120202',
    tags: ['お正月', '七草', '植物園', '授乳室あり'],
    recurring: 'annual',
    note: '東京都の報道発表（2026年12月）に「1月2日（土曜日）～11日（月曜日・祝日）」、休園日「令和8年12月29日～令和9年1月1日」、授乳室・おむつ交換室・ベビーカー置場ありと明記（2026-12-17照合）。',
  },
  {
    slug: 'kunitachi-mukashi-no-kurashi-2027',
    title: 'くにたち郷土文化館 企画展「むかしのくらし」',
    lede: '国立市のくにたち郷土文化館で開かれる、昔の暮らしの道具を集めた企画展。谷保の農家で燃料店も営んだ佐藤家の暮らしの移り変わりを紹介します。観覧は無料で、市内の小学3年生向けに、民具を使う体験型の学習も行われる企画です。',
    category: 'other',
    startDate: '2027-01-04', endDate: '2027-03-14',
    venue: 'くにたち郷土文化館', area: 'tokyo', city: '国立市',
    price: '無料',
    officialUrl: 'https://kuzaidan.or.jp/province/kikaku/mukashinokurashi2027/',
    tags: ['昔のくらし', '博物館', '屋内', '無料'],
    note: '公式に「2027年1月4日（月）〜 3月14日（日）」、観覧無料、佐藤家の暮らしを明記（2026-12-17照合）。休館日は公式のカレンダー参照。',
  },
  {
    slug: 'kunitachi-kominka-mayudama',
    title: '国立市古民家 伝統行事「まゆ玉飾り作り」（2027年）',
    lede: '国立市古民家で、だんごを作ってみかんと一緒にカシの木へ飾り付ける小正月の行事。古い農家の土間で季節の飾りを手作りできます。小学生以上が対象で、申込みは12月25日まで。多いときは抽選です。',
    category: 'workshop',
    startDate: '2027-01-10', endDate: '2027-01-10',
    venue: '国立市古民家', area: 'tokyo', city: '国立市',
    ageLabel: '小学生以上（小学4年生以下は保護者と参加）',
    price: '参加費300円',
    officialUrl: 'https://kuzaidan.or.jp/province/event/mayudama-20260111/',
    tags: ['まゆ玉', '小正月', '古民家', '要申込'],
    recurring: 'annual',
    note: '公式に「2027年1月10日（日）10：00～12：00」、参加費300円、定員16名（多数時抽選）、申込み12月5日〜12月25日16:00と明記（2026-12-17照合）。会場は郷土文化館ではなく古民家（国立市泉5-21-20）。',
  },
  {
    slug: 'kunitachi-kominka-mamemaki',
    title: '国立市古民家 伝統行事「節分豆まき」（2027年）',
    lede: '国立市古民家で節分の日に開かれる、昔ながらの豆まき。古民家にひそむ鬼を子どもたちが退治します。参加は無料で申込みもいらず、当日直接行けばよい30分ほどの行事です。',
    category: 'seasonal',
    startDate: '2027-02-03', endDate: '2027-02-03',
    venue: '国立市古民家', area: 'tokyo', city: '国立市',
    price: '無料（申込み不要）',
    officialUrl: 'https://kuzaidan.or.jp/province/event/mamemaki2027/',
    tags: ['節分', '豆まき', '古民家', '無料'],
    recurring: 'annual',
    note: '公式に「2027年2月3日（水）14：30～15：00」、参加費無料・申込み不要、小学4年生以下は保護者と参加と明記（2026-12-17照合）。',
  },
  {
    slug: 'fuchu-chotto-mukashi-no-kurashi-8',
    title: '府中市郷土の森博物館 企画展「ちょっとむかしのくらし その8」',
    lede: '府中市郷土の森博物館で、衣服・食事・住まいの生活用具を並べる冬の企画展。洗たく機や炊飯器、石油ストーブなど、祖父母の世代が使った道具を子どもと一緒に見られます。今回は暖房器具を特集しています。',
    category: 'other',
    startDate: '2026-12-12', endDate: '2027-03-14',
    venue: '府中市郷土の森博物館', area: 'tokyo', city: '府中市',
    price: '無料（博物館入場料が別に必要）',
    officialUrl: 'https://www.fuchu-cpf.or.jp/museum/tenji/1000074/1008199.html',
    tags: ['昔のくらし', '博物館', '屋内'],
    note: '公式に「2026年12月12日（土曜日）～2027年3月14日（日曜日）」、本館2階企画展示室、料金無料（博物館入場料が別に必要）と明記（2026-12-17照合）。',
  },
  {
    slug: 'fuchu-baby-planetarium-2026-winter',
    title: '府中市郷土の森博物館 特別投映「ベビープラネタリウム」（冬の回）',
    lede: '小さな子と家族のための、真っ暗にならないプラネタリウム。泣いてもおしゃべりしてもお互い様という回で、ノンタンの番組と星のお姉さん・お兄さんの回が交互にあります。冬は12月27日から2月14日までの日曜に5回。',
    category: 'show',
    startDate: '2026-12-27', endDate: '2027-02-14',
    venue: '府中市郷土の森博物館', area: 'tokyo', city: '府中市',
    officialUrl: 'https://www.fuchu-cpf.or.jp/museum/1000077/1007375/index.html',
    tags: ['プラネタリウム', '赤ちゃん', '屋内'],
    note: '公式の直近の予定に12月27日・2027年1月10日・1月24日・2月7日・2月14日（いずれも日曜）、投映開始10時15分・各回30分と明記（2026-12-17照合）。会期中の毎日ではなく、この5日だけ。料金はこのページに記載なし。',
  },
  {
    slug: 'meguro-kominka-mukashi-no-kurashi-2027',
    title: '目黒区古民家 昔のくらしと道具展「今と昔の一日」',
    lede: '碑文谷のすずめのお宿緑地公園にある目黒区古民家（旧栗山家主屋）で開かれる、昔の道具の展示。お櫃などの暮らしの道具を通して、今と昔の一日を比べます。会期中は唐箕や薪割りを試せる日もあります。',
    category: 'other',
    startDate: '2027-01-09', endDate: '2027-03-14',
    venue: '目黒区古民家（旧栗山家主屋）', area: 'tokyo', city: '目黒区',
    price: '無料',
    officialUrl: 'https://www.city.meguro.tokyo.jp/shougaigakushuu/event/kikaku-26winter.html',
    tags: ['昔のくらし', '古民家', '無料'],
    note: '公式に「令和9年1月9日（土曜日）から令和9年3月14日（日曜日）まで」、無料、唐箕（1月23日ほか）・薪割り（1月31日ほか）と明記（2026-12-17照合）。休館日は公式で確認。',
  },
  {
    slug: 'hachioji-museum-showa100-2026',
    title: '八王子歴史・郷土ミュージアム オープン記念特別展「昭和100年～八王子万博100選～」',
    lede: '八王子市に開館した歴史・郷土ミュージアムの記念特別展。昭和100年にちなんだ展示で、昭和の遊びを体験できるコーナーもあります。1月24日には福引き大会と出張駄菓子屋が開かれ、大人も子どもも参加できます。未就学児は無料。',
    category: 'other',
    startDate: '2026-10-03', endDate: '2027-01-31',
    venue: '八王子歴史・郷土ミュージアム', area: 'tokyo', city: '八王子市',
    price: '一般800円・中学生以下400円・未就学児無料',
    officialUrl: 'https://museum.sotonomori.jp/exhibition/202610showa/',
    tags: ['昭和', '昔あそび', '博物館', '屋内'],
    note: '公式に「2026年10月3日（土）〜2027年1月31日（日）」、昭和の遊びの体験コーナー、料金を明記。福引き大会・出張駄菓子屋は別ページに「2027年1月24日」（2026-12-17照合）。',
  },
  {
    slug: 'tamarokuto-yuki-to-koori-2027',
    title: '多摩六都科学館「天から送られた手紙」にふれてみよう ～雪と氷がおしえてくれること～',
    lede: '多摩六都科学館の地球の部屋で、雪の結晶のレプリカ「雪の化石」や人工雪製作装置の複製を見せる冬の催し。雪がどうやってできるのかを、実物に近いもので確かめられます。入館料だけで参加でき、対象はどなたでも。',
    category: 'workshop',
    startDate: '2027-01-13', endDate: '2027-02-07',
    venue: '多摩六都科学館', area: 'tokyo', city: '西東京市',
    ageLabel: 'どなたでも',
    price: '入館料のみ',
    officialUrl: 'https://www.tamarokuto.or.jp/event/index.html?c=event&info=3727&day=2027-01-13',
    tags: ['雪', '科学館', '屋内'],
    note: '公式に「2027年1月13日(水),16日(土),17日(日)」ほか2月7日までの水土日、参加費は入館料のみ、対象どなたでもと明記（2026-12-17照合）。毎日ではなく決まった日だけ。',
  },
  {
    slug: 'yumenoshima-eto-shokubutsu-2027',
    title: '夢の島熱帯植物館 干支の植物展（2027年 未）',
    lede: '江東区の夢の島熱帯植物館で毎年開かれる、干支にちなんだ植物の展示。2027年は未（ひつじ）にちなむ植物を紹介します。年末年始をはさんだ会期で、冬休みの屋内のおでかけ先になります。',
    category: 'other',
    startDate: '2026-12-26', endDate: '2027-01-24',
    venue: '夢の島熱帯植物館', area: 'tokyo', city: '江東区',
    officialUrl: 'https://www.yumenoshima.jp/botanicalhall/exhibition/archive/5832',
    tags: ['干支', 'お正月', '植物園', '屋内'],
    note: '公式に「2026年12月26日(土)〜2027年01月24日(日)開催」、「未」にちなんだ植物と明記（2026-12-17照合）。料金はこのページに記載なし。',
  },
  {
    slug: 'fukagawa-edo-shiryokan-shogatsu',
    title: '深川江戸資料館 年中行事再現「正月飾り」と正月特別開館「獅子舞」（2027年）',
    lede: '江戸末期の深川の町並みを再現した深川江戸資料館に、当時の正月飾りを再現します。1月3日は正月特別開館で、砂村囃子の獅子舞が3回披露されます。江戸の町並みの中で、昔のお正月の飾りを見られます。',
    category: 'seasonal',
    startDate: '2026-12-22', endDate: '2027-01-13',
    venue: '深川江戸資料館', area: 'tokyo', city: '江東区',
    price: '大人400円・小中学生・高校生等50円',
    officialUrl: 'https://www.city.koto.lg.jp/011501/kuse/koho/kuho/r08/text/120111.html',
    tags: ['お正月', '獅子舞', '江戸', '屋内'],
    recurring: 'annual',
    note: 'こうとう区報 令和8年12月1日号に「12月22日（火曜日）～1月13日（水曜日）」、正月特別開館「獅子舞」（1月3日）、観覧料を明記（2026-12-17照合）。年末年始の休館日は区報で未確認。',
  },
  {
    slug: 'katsushika-kyodo-karuta-gengaten-2027',
    title: '葛飾区郷土と天文の博物館「かつしか郷土かるた原画展」',
    lede: '葛飾区の小学校の郷土学習でも使われる「かつしか郷土かるた」の原画を集めた展示。かるた遊びをするお正月明けの時期に、札の絵の原画を見に行けます。観覧料は無料で、入館料も土曜は中学生以下無料です。',
    category: 'other',
    startDate: '2027-01-23', endDate: '2027-02-23',
    venue: '葛飾区郷土と天文の博物館', area: 'tokyo', city: '葛飾区',
    price: '観覧料無料（入館料 大人100円・小中学生50円・幼児無料。土曜は中学生以下無料）',
    officialUrl: 'https://www.museum.city.katsushika.lg.jp/exhibition/2026/12/post-44.php',
    tags: ['かるた', 'お正月', '博物館', '屋内'],
    note: '公式に「令和9年1月23日（土曜日）から2月23日（火曜日・祝日）」、観覧料無料、入館料を明記（2026-12-17照合）。月曜と第2・第4火曜は休館（祝日は開館）。',
  },
  {
    slug: 'tokyo-tower-everest-2026',
    title: '東京タワー「エベレスト：初登頂の追体験」',
    lede: '東京タワーのフットタウン地下1階で開かれる没入型の体験。吹雪や断崖絶壁を越えてエベレストの頂を目指す道のりを、自分の足で歩いてたどります。所要は約60分で、7歳以上が対象。小学生向けの料金があります。',
    category: 'other',
    startDate: '2026-12-21', endDate: '2027-04-11',
    venue: '東京タワー', area: 'tokyo', city: '港区',
    ageLabel: '7歳以上',
    price: '小学生1,400円・中高生1,900円・大人4,000円（平日）／4,500円（土日祝）',
    officialUrl: 'https://www.tokyotower.co.jp/event/xreverest/',
    tags: ['体験', '屋内', '小学生'],
    note: '公式に「2026年12月21日（月）～2027年4月11日（日）」、7歳以上、約60分、料金を明記（2026-12-17照合）。2月23日〜3月6日は休止、1月12日〜3月19日の平日は15時〜21時のみ。',
  },
  {
    slug: 'kameido-tenjin-usokae',
    title: '亀戸天神社 うそかえ神事（2027年）',
    lede: '江東区の亀戸天神社で毎年1月24日・25日に行われる、前の年の鷽（うそ）の置物を納めて新しいものと替える神事。25日は一年で最初の天神様の日で、神道の音楽や舞も奉納されます。木彫りの鷽は数に限りがあり、なくなり次第終了です。',
    category: 'seasonal',
    startDate: '2027-01-24', endDate: '2027-01-25',
    venue: '亀戸天神社', area: 'tokyo', city: '江東区',
    price: '鷽 500〜8,000円',
    officialUrl: 'https://www.gotokyo.org/jp/spot/ev178/index.html',
    tags: ['神社', '伝統行事', 'お正月', '縁起物'],
    recurring: 'annual',
    note: '東京観光財団 GO TOKYO に「2027年1月24日 - 2027年1月25日」「8:30から授与開始」「500～8,000円」と明記（2026-12-21照合）。神社の公式サイトでの今年の告知は未確認。',
    // 前回の記録（2026-12-31 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '会期', text: '2026年は1月24日・25日に行われると発表されました。', sourceUrl: 'https://www.city.koto.lg.jp/kuse/koho/houdou/r07/r0801/r080115usokae.html', sourceLabel: '江東区 報道発表', checkedAt: '2026-12-31' },
          { label: '用意された数', text: '約3万体の鷽を作る作業が、神事に向けて進められていると発表されました。', sourceUrl: 'https://www.city.koto.lg.jp/kuse/koho/houdou/r07/r0801/r080115usokae.html', sourceLabel: '江東区 報道発表', checkedAt: '2026-12-31' },
          { label: '大きさ', text: '高さ4cmの懐中用から21.2cmまで、11種類あると発表されました。', sourceUrl: 'https://www.city.koto.lg.jp/kuse/koho/houdou/r07/r0801/r080115usokae.html', sourceLabel: '江東区 報道発表', checkedAt: '2026-12-31' },
          { label: '混み具合', text: '例年多くの参拝者が詰めかけ、すべての鷽がなくなると紹介されました。', sourceUrl: 'https://www.city.koto.lg.jp/kuse/koho/houdou/r07/r0801/r080115usokae.html', sourceLabel: '江東区 報道発表', checkedAt: '2026-12-31' },
          { label: '抽選', text: '鷽と一緒に渡される紙に抽選番号があり、当選すると純金製の鷽が贈られると紹介されました。', sourceUrl: 'https://www.city.koto.lg.jp/kuse/koho/houdou/r07/r0801/r080115usokae.html', sourceLabel: '江東区 報道発表', checkedAt: '2026-12-31' },
        ],
      },
    ],
  },
  {
    slug: 'ome-daruma-ichi',
    title: '青梅だるま市（2027年）',
    lede: '青梅市で毎年1月12日に開かれるだるま市。当日は青梅駅周辺の旧青梅街道が歩行者天国になり、だるまを売る露店がずらりと並びます。出店は午後から夜までなので、小さい子と行くなら明るいうちに歩くのがよさそうです。',
    category: 'market',
    startDate: '2027-01-12', endDate: '2027-01-12',
    venue: '青梅駅周辺の旧青梅街道沿い', area: 'tokyo', city: '青梅市',
    officialUrl: 'https://www.gotokyo.org/jp/spot/ev117/index.html',
    tags: ['だるま市', '縁日', '歩行者天国', '屋外'],
    recurring: 'annual',
    note: '東京観光財団 GO TOKYO に「2027年1月12日」、出店時間13:30～20:00、交通規制13:00～21:00、旧青梅街道が歩行者天国と明記（2026-12-21照合）。',
  },
  {
    slug: 'hamura-katsuryokuichi-daruma-ichi',
    title: '活力市 だるま市（羽村市・2027年）',
    lede: '羽村市農産物直売所で開かれる新春のだるま市。赤だけでなくいろいろな色・大きさのだるまが並び、買うと露店の店主が手締めをしてくれるのが恒例です。軽食や雑貨の出店もあります。JR青梅線小作駅から歩いて約13分。',
    category: 'market',
    startDate: '2027-01-09', endDate: '2027-01-10',
    venue: '羽村市農産物直売所', area: 'tokyo', city: '羽村市',
    officialUrl: 'https://www.gotokyo.org/jp/spot/ev116/index.html',
    tags: ['だるま市', '縁日', '屋外'],
    recurring: 'annual',
    note: '東京観光財団 GO TOKYO に「2027年1月9日 - 2027年1月10日」、時間9:30～15:30、小作駅から徒歩約13分と明記（2026-12-21照合）。',
    // 前回の記録（2026-12-31 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '会期と時間', text: '2026年は1月10日（土）・11日（日）の午前9時30分から午後3時30分に開かれました。', sourceUrl: 'https://www.city.hamura.tokyo.jp/0000020347.html', sourceLabel: '羽村市', checkedAt: '2026-12-31' },
          { label: '来場', text: '羽村市は開催後に「2日間とも多くの方にご来場いただきました」と報告しています。', sourceUrl: 'https://www.city.hamura.tokyo.jp/0000020347.html', sourceLabel: '羽村市', checkedAt: '2026-12-31' },
          { label: '名入れ', text: '買った福だるまへの名入れは有料で、当日に注文した場合は渡すまで概ね1週間かかると案内されました。', sourceUrl: 'https://www.city.hamura.tokyo.jp/0000020347.html', sourceLabel: '羽村市', checkedAt: '2026-12-31' },
          { label: '混雑の案内', text: '会場は混みあうことが予想されるとして、公共交通機関の利用が呼びかけられました。', sourceUrl: 'https://www.city.hamura.tokyo.jp/0000020347.html', sourceLabel: '羽村市', checkedAt: '2026-12-31' },
        ],
      },
    ],
  },
  {
    slug: 'shimokitazawa-tengu-matsuri',
    title: '第95回 下北沢天狗まつり（2027年）',
    lede: '節分の豆まきを下北沢流にした祭り。1月30日（土）の「天下一天狗道中」では大天狗・烏天狗が商店街を練り歩いて福豆をまき、高さ3メートルの天狗の面の山車が続きます。31日はスタンプラリーやゲーム（先着300名）。29日夜の行事は飲食店を回るものです。',
    category: 'matsuri',
    startDate: '2027-01-29', endDate: '2027-01-31',
    venue: '下北沢の商店街', area: 'tokyo', city: '世田谷区',
    officialUrl: 'https://www.gotokyo.org/jp/spot/ev120/index.html',
    tags: ['節分', '豆まき', '祭り', '屋外'],
    recurring: 'annual',
    note: '東京観光財団 GO TOKYO に「2027年1月29日 - 2027年1月31日」、1/30 14:00~15:30 天下一天狗道中（小雨決行）、1/31 13:00~ 先着300名と明記（2026-12-21照合）。',
  },
  {
    slug: 'koishikawa-korakuen-ume',
    title: '小石川後楽園「梅香る庭園へ」（2027年）',
    lede: '梅の見頃にあわせた小石川後楽園の催し。2月11日（祝）は神田囃子と寿獅子の公演、23日は琴の演奏があり、土日月祝には庭園ガイドとキッチンカーが出ます。入園は一般300円で、小学生以下と都内在住・在学の中学生は無料。',
    category: 'seasonal',
    startDate: '2027-02-06', endDate: '2027-02-28',
    venue: '小石川後楽園', area: 'tokyo', city: '文京区',
    price: '一般300円・65歳以上150円（小学生以下と都内在住・在学の中学生は無料）',
    officialUrl: 'https://www.metro.tokyo.lg.jp/information/press/2026/12/2026121610',
    tags: ['梅', '庭園', '伝統芸能', '屋外'],
    recurring: 'annual',
    note: '東京都の報道発表（2026-12-16）に「令和9年2月6日（土曜日）～2月28日（日曜日）」、神田囃子・寿獅子、入園料と明記（2026-12-21照合）。書写体験（2/6・事前申込・1,500円）もあり。',
    // 前回の記録（2026-12-28 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '会期', text: '2026年は2月7日（土）〜3月1日（日）の9時〜17時（最終入園は16時30分）と告知されました。', sourceUrl: 'https://www.tokyo-park.or.jp/park/koishikawakorakuen/news/2026/park_info_67.html', sourceLabel: '東京都公園協会', checkedAt: '2026-12-28' },
          { label: 'スタンプラリー', text: '「小梅ちゃん」の重ね押しスタンプラリーを期間中毎日行うと告知されました。台紙は庭園入口付近に置く形でした。', sourceUrl: 'https://www.tokyo-park.or.jp/park/koishikawakorakuen/news/2026/park_info_67.html', sourceLabel: '東京都公園協会', checkedAt: '2026-12-28' },
          { label: '雨の日の公演', text: '紙切りの公演は、雨天なら涵徳亭に移し、各回開始20分前から定員70名を先着順で受け付けると告知されました。', sourceUrl: 'https://www.tokyo-park.or.jp/park/koishikawakorakuen/news/2026/park_info_67.html', sourceLabel: '東京都公園協会', checkedAt: '2026-12-28' },
          { label: '開花の様子', text: '2月6日の時点で「見ごろ」と案内され、約150本のうちおよそ35種類の開花が確認されていました。', sourceUrl: 'https://www.tokyo-park.or.jp/park/koishikawakorakuen/news/2026/6.html', sourceLabel: '東京都公園協会', checkedAt: '2026-12-28' },
        ],
      },
    ],
  },
  {
    slug: 'suginami-kyodo-shishimai',
    title: '杉並区立郷土博物館「大宮前の獅子舞と大黒舞」（2027年）',
    lede: '杉並区立郷土博物館の古民家の座敷で演じられる、新年を祝う獅子舞と大黒舞。舞のあとには、疫病退散の願いを込めてお獅子が頭をかんでくれます。30分ほどの短い行事なので、時間に合わせて行くのがおすすめ。',
    category: 'seasonal',
    startDate: '2027-01-10', endDate: '2027-01-10',
    venue: '杉並区立郷土博物館', area: 'tokyo', city: '杉並区',
    officialUrl: 'https://www.city.suginami.tokyo.jp/histmus/1092833.html',
    tags: ['獅子舞', 'お正月', '古民家', '伝統行事'],
    recurring: 'annual',
    note: '杉並区公式「博物館の年中行事」に「令和9年1月10日（日曜日）午後2時から2時30分まで」、出演は大宮前郷土芸能保存会と明記（2026-12-21照合）。同館では1/10〜1/17に古民家へまゆだんごを飾る「小正月」展示もある。',
  },
  {
    slug: 'suginami-kyodo-mayudango',
    title: '杉並区立郷土博物館 子ども博物館教室「まゆだんごを作ろう」（2027年）',
    lede: '杉並区立郷土博物館の古民家で、新年に豊作を祈って飾る「まゆだんご」を作る子ども向けの教室。農家の昔ながらの正月行事を体験できます。申し込みが必要で、受付の開始日は博物館の公式ページで案内されます。',
    category: 'workshop',
    startDate: '2027-01-16', endDate: '2027-01-16',
    venue: '杉並区立郷土博物館', area: 'tokyo', city: '杉並区',
    officialUrl: 'https://www.city.suginami.tokyo.jp/histmus/1092833.html',
    tags: ['ワークショップ', '要申込', '古民家', '伝統行事'],
    recurring: 'annual',
    note: '杉並区公式に「令和9年1月16日（土曜日）午前10時から正午まで」、申し込みが必要・受付開始日は別途案内と明記（2026-12-21照合）。定員・対象年齢は未記載。',
  },
  {
    slug: 'suginami-kyodo-setsubun',
    title: '杉並区立郷土博物館「節分」紙芝居と豆まき（2027年）',
    lede: '杉並区立郷土博物館で、節分のお話と杉並昔話紙芝居一座「すかい」の紙芝居のあと、古民家で豆まきをします。博物館には毎年大きな鬼がやってくるそうで、みんなで追い払います。30分ほどの行事です。',
    category: 'seasonal',
    startDate: '2027-01-31', endDate: '2027-01-31',
    venue: '杉並区立郷土博物館', area: 'tokyo', city: '杉並区',
    officialUrl: 'https://www.city.suginami.tokyo.jp/histmus/1092833.html',
    tags: ['節分', '豆まき', '紙芝居', '古民家'],
    recurring: 'annual',
    note: '杉並区公式に「令和9年1月31日（日曜日）午後2時から午後2時30分まで」、紙芝居口演は杉並昔話紙芝居一座「すかい」と明記（2026-12-21照合）。',
  },
  {
    slug: 'showa-kinen-hana-midori-inochi-kokoro-ten-2026',
    title: '国営昭和記念公園 第13回 花とみどり・いのちと心展「地球と、いる」',
    lede: '国営昭和記念公園の花みどり文化センターで開かれる、35名の作家による現代美術展。子どもから大人まで楽しめる構成とうたわれ、観覧は無料です。寒い時期の公園で、屋内でひと休みしながら見られるのがうれしいところ。',
    category: 'other',
    startDate: '2026-12-24', endDate: '2027-01-24',
    venue: '国営昭和記念公園 花みどり文化センター', area: 'tokyo', city: '立川市',
    price: '観覧無料',
    officialUrl: 'https://www.showakinen-koen.jp/event/77726/',
    tags: ['展覧会', 'アート', '屋内', '無料'],
    note: '公式に「令和8年12月24日（木）～令和9年1月24日（日）」、9:30〜16:30、令和9年1月18日〜22日は休園、観覧無料と明記（2026-12-21照合）。',
  },
  {
    slug: 'inokashira-zoo-shiikugakari-camera-roll-2026',
    title: '井の頭自然文化園 写真展「ちょっとおひろめ 飼育係のカメラロール」',
    lede: '井の頭自然文化園の資料館で開かれている、飼育係が撮った写真の展示。バックヤードでの動物のようすや、その動物らしさが出た瞬間など、飼育係にしか撮れない写真が並びます。1月11日までなので冬休みのうちに。',
    category: 'other',
    startDate: '2026-10-31', endDate: '2027-01-11',
    venue: '井の頭自然文化園', area: 'tokyo', city: '武蔵野市',
    officialUrl: 'https://www.tokyo-zoo.net/inokashira/news/13761/index.html',
    tags: ['動物園', '写真展', '屋内'],
    note: '東京動物園協会公式に「2026年10月31日（土）～2027年1月11日（月・祝）」、資料館1階の特設展示コーナーと明記（2026-12-21照合）。入園料は別。',
  },
  {
    slug: 'toy-museum-oshaberi-kanshokai-2027-01',
    title: '東京おもちゃ美術館 おしゃべり鑑賞会「あなたなら何を集める？」',
    lede: '東京おもちゃ美術館の企画展示「全部、馬！」で、世界各国の馬のおもちゃを親子で見ながら話す鑑賞会。1回15〜20分ほど、各回4組の当日申込制です。参加費は無料で、入館料が別にかかります。',
    category: 'workshop',
    startDate: '2027-01-17', endDate: '2027-01-17',
    venue: '東京おもちゃ美術館', area: 'tokyo', city: '新宿区',
    ageLabel: '小学生',
    price: '参加無料（入館料別）',
    officialUrl: 'https://art-play.or.jp/ttm/news/news-8795/',
    tags: ['美術館', 'おもちゃ', '当日申込', '屋内'],
    note: '公式に「2027年1月17日（日）」、11:00・13:00・14:00、各回4組、対象年齢 小学生、参加費無料（入館料別）と明記（2026-12-21照合）。',
  },
  {
    slug: 'toy-museum-tsumande-ohinasama-2027',
    title: '東京おもちゃ美術館 手作りおもちゃ「つまんでおひなさま」',
    lede: '東京おもちゃ美術館の1月の工作メニュー。木のピンチで作ったおひなさまが、花のモチーフを行ったり来たりするおもちゃを作ります。ひなまつり前にちょうどいい工作で、当日に館内の予約カウンターで申し込みます。',
    category: 'workshop',
    startDate: '2027-01-24', endDate: '2027-01-24',
    venue: '東京おもちゃ美術館', area: 'tokyo', city: '新宿区',
    price: '500円（入館料別）',
    officialUrl: 'https://art-play.or.jp/ttm/news/news-9200/',
    tags: ['美術館', '工作', 'ひなまつり', '屋内'],
    note: '公式「2027年1月の手作りおもちゃメニュー」に「1/24（日）」、13:45・14:45の各回8名、500円、小学生以下は保護者同伴と明記（2026-12-21照合）。日付の年はページ見出しから。',
  },
  {
    slug: 'minato-kagakukan-hoshi-to-eigo-2027-01',
    title: 'みなと科学館「星と英語であそぼう！in プラネタリウム」1月',
    lede: 'みなと科学館のプラネタリウムで、ネイティブの英語の先生と解説員が一緒に星空を案内する40分の回。英語で星を数えたり星座を探したりします。未就学の子とその家族におすすめとされ、未就学児は無料、予約は不要です。',
    category: 'show',
    startDate: '2027-01-23', endDate: '2027-01-23',
    venue: 'みなと科学館', area: 'tokyo', city: '港区',
    price: '大人500円・小中高生200円・未就学児無料',
    officialUrl: 'https://minato-kagaku.tokyo/event/enjoy_english_20270123/',
    tags: ['プラネタリウム', '英語', '予約不要', '屋内'],
    note: '公式に「2027年1月23日（土） 10:30～11:10」、定員121名、予約不要、料金と「未就学のお子様とそのご家族におすすめ」と明記（2026-12-21照合）。',
  },
  {
    slug: 'minato-kagakukan-burubu-science-show-2027',
    title: 'みなと科学館「音をさがせ！ぶるぶるサイエンスショー」',
    lede: 'みなと科学館の実験室で、音がどうやって伝わるのかをさまざまな実験で見せる20分のサイエンスショー。1日4回、各回40名で、整理券を当日実験室の前で配ります。参加費は無料です。',
    category: 'show',
    startDate: '2027-01-23', endDate: '2027-01-23',
    venue: 'みなと科学館', area: 'tokyo', city: '港区',
    price: '無料',
    officialUrl: 'https://minato-kagaku.tokyo/event/show-20270123/',
    tags: ['科学館', 'サイエンスショー', '無料', '屋内'],
    note: '公式に「2027年1月23日(土)」、10:00・11:30・14:30・16:00の各20分、各回40名、整理券は各回30分前から、小学校3年生以下は18歳以上の保護者付き添い必須と明記（2026-12-21照合）。',
  },
  {
    slug: 'minato-kagakukan-air-festival-2027-01-11',
    title: 'みなと科学館「エアーフェスティバル！～空気を使って、飛ばそう！浮かそう！～」1月11日',
    lede: 'みなと科学館の冬の企画展「空気のチカラ」にあわせた体験イベント。ストロー飛行機を飛ばしたり、空気でものを浮かせたりするブースがあります。無料・予約不要で、1月は11日（祝）と31日の2日間です。',
    category: 'workshop',
    startDate: '2027-01-11', endDate: '2027-01-11',
    venue: 'みなと科学館', area: 'tokyo', city: '港区',
    price: '無料',
    officialUrl: 'https://minato-kagaku.tokyo/event/fes_2026winter/',
    tags: ['科学館', '工作', '無料', '予約不要'],
    note: '公式に「2027年1月11日(月・祝)、1月31日(日)」の2日のみ（間の日は開催なし）、10:00〜12:00・14:00〜16:00、小学校3年生以下は18歳以上の保護者付き添い必須と明記（2026-12-21照合）。',
  },
  {
    slug: 'minato-kagakukan-air-festival-2027-01-31',
    title: 'みなと科学館「エアーフェスティバル！～空気を使って、飛ばそう！浮かそう！～」1月31日',
    lede: 'ストロー飛行機を飛ばすブースと、空気でものを浮かせる「ふわふわ浮かそう！」のブースで遊べる体験の日。1つ約15分で、どなたでも参加できます。午前は11時45分、午後は15時45分が最終受付。小学3年生以下は18歳以上の付き添いが必要です。',
    category: 'workshop',
    startDate: '2027-01-31', endDate: '2027-01-31',
    venue: 'みなと科学館', area: 'tokyo', city: '港区',
    price: '無料',
    officialUrl: 'https://minato-kagaku.tokyo/event/fes_2026winter/',
    tags: ['科学館', '工作', '無料', '予約不要'],
    note: '公式に「2027年1月11日(月・祝)、1月31日(日)」の2日のみ（間の日は開催なし）、10:00〜12:00・14:00〜16:00、小学校3年生以下は18歳以上の保護者付き添い必須と明記（2026-12-21照合）。',
  },
  {
    slug: 'kagaku-gijutsukan-mangekyo-2027-01',
    title: '科学技術館 Chim-Donひろば「ヒミツ発見★My万華鏡を作ろう」',
    lede: '科学技術館で、鏡の反射のしくみを知りながら自分だけの万華鏡を作る工作の回。1回約45分、各回12名で、整理券は当日朝に会場で配ります。参加費は3,000円（現金のみ）で入館料が別にかかります。',
    category: 'workshop',
    startDate: '2027-01-17', endDate: '2027-01-17',
    venue: '科学技術館', area: 'tokyo', city: '千代田区',
    price: '3,000円（入館料別）',
    officialUrl: 'https://www.jsf.or.jp/event/chim-don-202701-01.html',
    tags: ['科学館', '工作', '屋内'],
    note: '公式に「2027年1月17日（日）」、10:30・11:30・13:30・14:30、整理券は09:30から配布、1人3,000円と明記（2026-12-21照合）。',
  },
  {
    slug: 'kagaku-gijutsukan-kaden-recycle-mission-2027',
    title: '科学技術館「家電リサイクルワールド 調査ミッションに挑戦!」',
    lede: '冬休み中の科学技術館で、家電リサイクルの展示を体験しながら答えていくクイズラリー。展示室の入口でミッションシートを受け取り、クリアするとオリジナルグッズがもらえます。参加無料で、入館料が別にかかります。',
    category: 'other',
    startDate: '2027-01-05', endDate: '2027-01-05',
    venue: '科学技術館', area: 'tokyo', city: '千代田区',
    price: '参加無料（入館料別）',
    officialUrl: 'https://www.jsf.or.jp/event/20270105.html',
    tags: ['科学館', 'クイズラリー', '屋内'],
    note: '公式に「2027年1月5日(火)」、10:30～12:00・12:40～15:30（時間内随時受付）、4階E室、参加費無料・入館料は必要と明記（2026-12-21照合）。',
  },
  {
    slug: 'shinagawa-aquarium-oshogatsu',
    title: 'しながわ水族館「しな水のお正月2027」',
    lede: 'しながわ水族館のお正月企画。未年にちなんで、英名に「羊の頭」の意味をもつ魚コブダイを干支水槽で展示します。1月2日からは、イルカ・アシカ・アザラシのショーもお正月らしい内容に。アザラシのショーはおみくじの運試しです。',
    category: 'show',
    startDate: '2026-12-29', endDate: '2027-01-11',
    venue: 'しながわ水族館', area: 'tokyo', city: '品川区',
    officialUrl: 'https://www.aquarium.gr.jp/news/events/28607',
    tags: ['水族館', 'お正月', 'イルカショー', '屋内'],
    recurring: 'annual',
    note: '公式に開催期間「2026年12月29日(火)～2027年1月11日(月・祝)」、お正月のイルカ・アシカ・アザラシのショーは1月2日～11日と明記（2026-12-24照合）。',
  },
  {
    slug: 'puroland-new-year',
    title: 'サンリオピューロランド「NEW YEAR PUROLAND 2027」',
    lede: 'サンリオピューロランドのお正月イベント。着物姿のキャラクターとハイタッチできるグリーティングが期間中に開かれ、ひつじ年の主役としてマイスウィートピアノもお正月のコスチュームで登場します。屋内の施設なので、寒い日のお出かけにも。',
    category: 'show',
    startDate: '2026-12-26', endDate: '2027-01-12',
    venue: 'サンリオピューロランド', area: 'tokyo', city: '多摩市',
    officialUrl: 'https://www.puroland.jp/event-campaign/2027_newyear/',
    tags: ['サンリオ', 'お正月', 'キャラクター', '屋内'],
    recurring: 'annual',
    note: '公式に開催期間「2026/12/26～2027/01/12」と明記。着物グリーティング（キャラグリレジデンス）は1月5日までで整理券が必要（2026-12-24照合）。',
  },
  {
    slug: 'skytree-oshogatsu',
    title: '東京スカイツリーのお正月イベント2027',
    lede: '東京スカイツリー天望デッキのお正月。未年にちなんだ羊の装飾や、年賀状のような写真が撮れるフォトスポットが登場します。元日は獅子舞のお出迎え、三が日は墨田区の部屋の力士と力比べをして写真を撮れる企画もあります。',
    category: 'seasonal',
    startDate: '2026-12-26', endDate: '2027-01-07',
    venue: '東京スカイツリー', area: 'tokyo', city: '墨田区',
    officialUrl: 'https://www.tokyo-skytree.jp/event/newyear2027/',
    tags: ['お正月', '展望台', '獅子舞', 'フォトスポット'],
    recurring: 'annual',
    note: '公式に期間「2026年12月26日(土)～2027年1月7日(木)」、獅子舞は1月1日、力士との力比べは1月1日～3日、絵馬ストラップは三が日の各日先着2,027名と明記（2026-12-24照合）。',
  },
  {
    slug: 'tama-zoo-shinnen',
    title: '多摩動物公園「新年イベント2027」',
    lede: '多摩動物公園の新年イベント。未年にちなみ、野生のヒツジのなかまムフロンが主役です。1月2日と3日は園長と着ぐるみがお出迎え。ムフロンの「かんさつシート」は1月31日まで配られ、飼育担当者のお話や角の標本ガイドもあります。',
    category: 'seasonal',
    startDate: '2027-01-02', endDate: '2027-01-31',
    venue: '多摩動物公園', area: 'tokyo', city: '日野市',
    officialUrl: 'https://www.tokyo-zoo.net/tama/news/14644/index.html',
    tags: ['動物園', 'お正月', '干支', 'ムフロン'],
    recurring: 'annual',
    note: '公式に、園長と着ぐるみのお出迎えは1月2日・3日（各日開園から20分程度・着ぐるみは雨天中止）、かんさつシートの配布は1月2日～1月31日（なくなり次第終了）、キーパーズトークは1月2日～4日と明記（2026-12-24照合）。',
  },
  {
    slug: 'sunshine-aquarium-zokuzoku-shinkai',
    title: 'サンシャイン水族館「ゾクゾク深海生物2027」',
    lede: 'サンシャイン水族館で開かれる、深海生物の謎を紐解くイベント。11回目の今回のテーマは「捕食」です。食べ物が少ない深海で、生き物たちが獲物をとらえ、外敵から身を守るために身につけた生き残り方を、見て体感できる内容です。',
    category: 'show',
    startDate: '2027-01-15', endDate: '2027-04-04',
    venue: 'サンシャイン水族館', area: 'tokyo', city: '豊島区',
    officialUrl: 'https://co.sunshinecity.co.jp/press-room/news-release/2026-12-18-3.html?year=2026',
    tags: ['水族館', '深海生物', '屋内'],
    recurring: 'annual',
    note: '運営会社サンシャインシティの発表（2026-12-18）に「2027年1月15日(金)～4月4日(日)」、第11回・テーマは「捕食」と明記（2026-12-24照合）。',
    // 前回の記録（2026-12-31 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '会期', text: '2026年は1月16日（金）〜5月10日（日）に開催すると発表されました。', sourceUrl: 'https://co.sunshinecity.co.jp/press-room/news-release/2025-12-16.html', sourceLabel: 'サンシャインシティ', checkedAt: '2026-12-31' },
          { label: '期間の長さ', text: '10回目の記念として、例年より開催期間を延ばすと発表されました。', sourceUrl: 'https://co.sunshinecity.co.jp/press-room/news-release/2025-12-16.html', sourceLabel: 'サンシャインシティ', checkedAt: '2026-12-31' },
          { label: 'ふれる体験', text: 'ふだん目にすることのない深海魚にふれられるイベントを開くと発表されました。', sourceUrl: 'https://co.sunshinecity.co.jp/press-room/news-release/2025-12-16.html', sourceLabel: 'サンシャインシティ', checkedAt: '2026-12-31' },
          { label: '食べる体験', text: '深海生物の未利用魚を使った「深海汁」を味わえるイベントを開くと発表されました。', sourceUrl: 'https://co.sunshinecity.co.jp/press-room/news-release/2025-12-16.html', sourceLabel: 'サンシャインシティ', checkedAt: '2026-12-31' },
        ],
      },
    ],
  },
  {
    slug: 'kodomonotomo-70th-matsuya-ginza-2026',
    title: '松屋銀座「月刊絵本こどものとも70周年記念展」',
    lede: '『ぐりとぐら』『おおきなかぶ』『はじめてのおつかい』などを生んだ月刊絵本「こどものとも」の70周年記念展。草創期から最新作までの原画や全点の表紙展示、一緒に写真が撮れるフォトスポットで紹介します。1月1日と2日は休業です。',
    category: 'other',
    startDate: '2026-12-29', endDate: '2027-01-18',
    venue: '松屋銀座 8階イベントスクエア', area: 'tokyo', city: '中央区',
    price: '一般2,000円・高校生1,400円・中学生700円・小学生600円（通常入場券。前売りは割引あり）',
    officialUrl: 'https://www.fukuinkan.co.jp/oshirase/detail?id=1234',
    tags: ['絵本', '原画展', 'フォトスポット', '屋内'],
    note: '福音館書店の告知に会期「2026年12月29日～2027年1月18日」（1月1日・2日は休業）と明記。料金と一部日時指定制は主催側の報道発表（PR TIMES）で確認（2026-12-24照合）。',
  },
  {
    slug: 'chibimaruko-40th-shibuya-2027',
    title: 'ちびまる子ちゃん 原作40周年特別展（東急プラザ渋谷）',
    lede: '『ちびまる子ちゃん』の原作40周年を記念した特別展。テーマは「40年目の転校生」で、来場者はまる子やたまちゃんが過ごす3年4組に、転校生として迎えられます。クラスメイトの一員になって作品の世界を楽しめる展覧会です。',
    category: 'other',
    startDate: '2027-02-06', endDate: '2027-03-28',
    venue: '東急プラザ渋谷 3階', area: 'tokyo', city: '渋谷区',
    officialUrl: 'https://sakuraproduction.jp/maruko-40th/',
    tags: ['キャラクター', '展覧会', '屋内'],
    note: '展覧会公式に会期「2027年2月6日(土)～3月28日(日) 会期中無休」、11:00～20:00（最終入場19:30）と明記。チケットの料金・発売日は確認時点で未発表（2026-12-24照合）。',
  },
  {
    slug: 'edo-tokyo-museum-oshogatsu-2027',
    title: '江戸東京博物館 正月特別開館（2027年）',
    lede: '江戸東京博物館のお正月。1月2日と3日は箏と尺八の演奏があり、常設展示室の来場者には各日先着5,000名に「七福神 宝船」の刷物が贈られます。初夢に枕の下へ敷くとよいとされた、江戸のお正月の縁起物です。',
    category: 'seasonal',
    startDate: '2027-01-02', endDate: '2027-01-03',
    venue: '江戸東京博物館', area: 'tokyo', city: '墨田区',
    officialUrl: 'https://www.edo-tokyo-museum.or.jp/news/exclusive-gift-2027.html',
    tags: ['博物館', 'お正月', '屋内'],
    note: '公式に「1月2日(土)・3日(日)の各日、常設展示室の来場者 先着5,000名」と明記。箏と尺八の演奏「2027年1月2日(土) - 2027年1月3日(日)」は公式の催し一覧で確認（2026-12-24照合）。',
  },
  {
    slug: 'edo-tokyo-museum-shogatsu-yose-2027',
    title: '江戸東京博物館 えどはく寄席「正月寄席」（2027年）',
    lede: '江戸東京博物館の常設展示室5階、中村座前で開かれるお正月の寄席。1月5日と6日は寿獅子舞とものまね、7日は三味線漫談と落語が披露されます。1回30〜40分で、当日受付・申込み不要。展示を見る合間に伝統芸能に触れられます。',
    category: 'show',
    startDate: '2027-01-05', endDate: '2027-01-07',
    venue: '江戸東京博物館', area: 'tokyo', city: '墨田区',
    officialUrl: 'https://www.edo-tokyo-museum.or.jp/education/event/13362/',
    tags: ['獅子舞', '落語', 'お正月', '屋内'],
    note: '公式に「2027年1月5日・6日・7日」、会場は常設展示室5階 中村座前、公演時間は各回30～40分と明記。当日受付・申込み不要は公式の催し一覧で確認（2026-12-24照合）。',
  },
  {
    slug: 'shitamachi-museum-oshogatsu-2027',
    title: '台東区立したまちミュージアム お正月開館（2027年）',
    lede: '上野公園にある台東区立したまちミュージアムの臨時開館。1月2日と3日に獅子舞と大黒舞があり、3日は南京玉すだれも見られます。両日ともコマ回し体験があり、館内ではテーマ展示「お正月」や正月飾りの展示も開かれています。',
    category: 'seasonal',
    startDate: '2027-01-02', endDate: '2027-01-03',
    venue: '台東区立したまちミュージアム', area: 'tokyo', city: '台東区',
    officialUrl: 'https://www.taitogeibun.net/shitamachi/oshirase/news/2178/',
    tags: ['お正月', '獅子舞', '昔あそび', '屋内'],
    note: '公式に「2027年1月2日(土)・3日(日)を臨時開館」、獅子舞・大黒舞は両日とも午前9時30分頃～と午後3時頃～、南京玉すだれは3日のみと明記（2026-12-24照合）。',
  },
  {
    slug: 'chikahaku-fuyuyasumi',
    title: '地下鉄博物館「2026冬休みイベント」',
    lede: '葛西の地下鉄博物館の冬休み企画。12月29日には国の重要文化財1001号車の車内が特別公開され、年明けは1月5日に新春お年玉プレゼント、11日まで館内探検「これど〜こだ？」などが続きます。年末年始の休館日があるので日程の確認を。',
    category: 'seasonal',
    startDate: '2026-12-27', endDate: '2027-01-11',
    venue: '地下鉄博物館', area: 'tokyo', city: '江戸川区',
    officialUrl: 'https://www.chikahaku.jp/event/2026/winter-event/',
    tags: ['電車', '博物館', '冬休み', '屋内'],
    recurring: 'annual',
    note: '公式トップに開催期間「2026年12月27日(日)～2027年1月11日(月)」、詳細ページに日ごとの催しを明記。休館は毎週月曜（祝日の場合は翌日）と12/30～1/3（2026-12-24照合）。',
  },
  {
    slug: 'chikahaku-tozai-60nen-2026',
    title: '地下鉄博物館 特別展「東西線を走ったパープルライン」',
    lede: '葛西の地下鉄博物館の特別展。東京メトロ東西線とJR線の相互直通運転60年のあゆみをたどります。会期は3月14日まで。電車が好きな子と、博物館の常設の展示とあわせて見るのがおすすめです。',
    category: 'other',
    startDate: '2026-12-15', endDate: '2027-03-14',
    venue: '地下鉄博物館', area: 'tokyo', city: '江戸川区',
    officialUrl: 'https://www.chikahaku.jp/event/2026/special-2026_1215_0314.html',
    tags: ['電車', '博物館', '特別展', '屋内'],
    note: '公式トップに「開催期間 2026年12月15日(火)～2027年3月14日(日)」と明記（2026-12-24照合）。',
  },
  {
    slug: 'tobu-museum-wakuwaku-workshop-2027',
    title: '東武博物館「わくわくワークショップ」（2027年1月）',
    lede: '東向島の東武博物館で開かれるワークショップの2日間。ジオラマ作り、ダンボール工作、手形・足形アートなど5つの体験が並び、お子さまから大人まで楽しめるとうたわれています。会場は館内のデハ1形5号電車の前。予約が必要なものもあります。',
    category: 'workshop',
    startDate: '2027-01-09', endDate: '2027-01-10',
    venue: '東武博物館', area: 'tokyo', city: '墨田区',
    price: 'ワークショップごとに異なる（入館料別）',
    officialUrl: 'https://www.tobu.co.jp/museum/information/2026/20261201.html',
    tags: ['電車', 'ワークショップ', '工作', '屋内'],
    note: '公式に「2027年1月9日(土)・10日(日)」10:00～15:30、参加費は各店舗によって異なる、事前予約が必要なものがあると明記（2026-12-24照合）。',
  },
  {
    slug: 'tobu-museum-ecobag-2027',
    title: '東武博物館「オリジナルエコバックを作っちゃおう！」',
    lede: '東武博物館のお正月明けの工作イベント。好きな色を塗って、自分だけのエコバッグを作ります。参加費は300円で、受付は14時30分まで。会場はデハ1形5号電車の前なので、電車を見ながら気軽に立ち寄れます。',
    category: 'workshop',
    startDate: '2027-01-05', endDate: '2027-01-06',
    venue: '東武博物館', area: 'tokyo', city: '墨田区',
    price: '300円（入館料別）',
    officialUrl: 'https://www.tobu.co.jp/museum/information/2026/20261201.html',
    tags: ['電車', '工作', '冬休み', '屋内'],
    note: '公式に「2027年1月5日(火)・6日(水)」10:00～15:00（最終受付14:30）、参加費300円、対象は入館者と明記（2026-12-24照合）。',
  },
  {
    slug: 'galaxcity-star-vacation-2027',
    title: 'ギャラクシティ「Star Vacation」プラネタリウムライブ',
    lede: '足立区のギャラクシティのプラネタリウムで開かれる、星と音楽と演劇のライブ。一緒に歌ったり、踊ったり、サイリウムを振ったりする観客参加型です。1回40分、どなたでも入れて、未就学児は保護者の同伴が必要。事前申込制です。',
    category: 'show',
    startDate: '2027-01-11', endDate: '2027-01-11',
    venue: 'ギャラクシティ', area: 'tokyo', city: '足立区',
    price: '一般2,000円・18歳以下400円',
    officialUrl: 'https://www.galaxcity.jp/future-creation-hall/event/20270111-009326.html',
    tags: ['プラネタリウム', '音楽', '要申込', '屋内'],
    note: '公式に「2027年1月11日(月・祝)」、11:30～12:10と13:00～13:40の2回、事前申込制（空きがあれば当日券）と明記（2026-12-24照合）。',
  },
  {
    slug: 'itabashi-art-museum-corraini-2026',
    title: '板橋区立美術館「コッライーニの本づくり」展',
    lede: 'イタリアの出版社コッライーニの本づくりを、子どもに向けた本を中心に紹介する展覧会。会場には日本ではあまり見ることのない本も並びます。高校生以下は無料。赤塚の板橋区立美術館で1月11日まで開かれています。',
    category: 'other',
    startDate: '2026-11-21', endDate: '2027-01-11',
    venue: '板橋区立美術館', area: 'tokyo', city: '板橋区',
    price: '一般900円・大学生600円・高校生以下無料',
    officialUrl: 'https://www.city.itabashi.tokyo.jp/artmuseum/4000016/4002027/4002033.html',
    tags: ['絵本', '美術館', '屋内'],
    note: '公式に会期「2026年11月21日(土曜日)～2027年1月11日(月曜日・祝日)」、月曜休館（1月11日は開館）と明記。年末年始は12/28～1/4が休館（公式トップの案内）（2026-12-24照合）。',
  },
  {
    slug: 'nijinogesuidoukan-manabousai-2026',
    title: '東京都虹の下水道館 冬の企画展「もっと！学防災」',
    lede: 'お台場・有明の東京都虹の下水道館で開かれる、防災や自然災害がテーマの企画展。どのような準備や工夫ができるかを考えながら見る展示で、災害時の下水道の取り組みも紹介します。入館無料、予約もいりません。',
    category: 'other',
    startDate: '2026-12-22', endDate: '2027-01-31',
    venue: '東京都虹の下水道館', area: 'tokyo', city: '江東区',
    price: '無料',
    officialUrl: 'https://www.nijinogesuidoukan.jp/event/3070/',
    tags: ['防災', '入館無料', '屋内'],
    note: '公式に「令和8年12月22日(火)～令和9年1月31日(日)」、予約不要と明記。月曜（祝日の場合は翌日）と12/28～1/4は休館（2026-12-24照合）。',
  },
  {
    slug: 'nijinogesuidoukan-mainichi-kousaku-2026-winter',
    title: '東京都虹の下水道館 まいにち工作「ステンドグラス風オーナメント」',
    lede: '有明の東京都虹の下水道館で、開館日にほぼ毎日できる工作コーナー。この冬は、黒い紙と透明なカラーシールで作るステンドグラス風のオーナメントが加わりました。予約不要で、未就学児から大人まで参加できます。1日最大50名、材料がなくなり次第終了です。',
    category: 'workshop',
    startDate: '2026-12-01', endDate: '2027-02-28',
    venue: '東京都虹の下水道館', area: 'tokyo', city: '江東区',
    officialUrl: 'https://www.nijinogesuidoukan.jp/event/3041/',
    tags: ['工作', '予約不要', '屋内'],
    note: '公式に「2026年12月01日(火)～2027年02月28日(日)」、10:00～16:00、各日最大50名、大型イベント実施日を除き毎日実施と明記（2026-12-24照合）。',
  },
  {
    slug: 'tamarokuto-mukashi-asobi-2027-01',
    title: '多摩六都科学館「昔あそび広場」（2027年1月）',
    lede: '多摩六都科学館のイベントホールで、コマやベーゴマ、けん玉、お手玉、かるた、福笑いなどの昔あそびに挑戦できる2日間。名人の技にもチャレンジできます。参加は入館料のみで申し込みもいらず、時間内に直接会場へ。',
    category: 'other',
    startDate: '2027-01-16', endDate: '2027-01-17',
    venue: '多摩六都科学館', area: 'tokyo', city: '西東京市',
    price: '入館料のみ',
    officialUrl: 'https://www.tamarokuto.or.jp/event/index.html?c=event&info=3749&day=2027-01-16',
    tags: ['科学館', '昔あそび', '予約不要', '屋内'],
    note: '公式に「2027年1月16日(土),17日(日)」10:30～12:00・13:30～15:00、対象はどなたでも（未就学児は保護者同伴）、参加費は入館料のみと明記（2026-12-24照合）。',
  },
  {
    slug: 'tamarokuto-puzzle-jima-2027-02',
    title: '多摩六都科学館「冬のパズル島へようこそ」',
    lede: 'ルールはシンプルでも奥が深いパズルを体験できる、多摩六都科学館の催し。最近パズルに興味をもった人や初心者におすすめとされています。対象はどなたでもで、未就学児は保護者と参加。同じ内容が2月11日の祝日にも開かれます。',
    category: 'other',
    startDate: '2027-02-13', endDate: '2027-02-14',
    venue: '多摩六都科学館', area: 'tokyo', city: '西東京市',
    price: '入館料のみ',
    officialUrl: 'https://www.tamarokuto.or.jp/event/index.html?c=event&info=3743&day=2027-02-11',
    tags: ['科学館', 'パズル', '予約不要', '屋内'],
    note: '公式に「2027年2月11日(木),13日(土),14日(日)」10:00～12:30・14:00～16:00、定員48人（随時入れ替え制）、参加費は入館料のみと明記（2026-12-24照合）。',
  },
  {
    slug: 'tamarokuto-robot-programming-2027-02',
    title: '多摩六都科学館「誰でも簡単！ロボットプログラミング体験」',
    lede: '聖望学園の科学部の高校生たちと一緒に、プログラミングで実際のロボットを動かす30分の体験。コースを走らせることに挑戦します。プログラミング初心者におすすめの内容で、小学生が対象。申し込みはウェブの先着順です。',
    category: 'workshop',
    startDate: '2027-02-06', endDate: '2027-02-07',
    venue: '多摩六都科学館', area: 'tokyo', city: '西東京市',
    ageLabel: '小学生',
    price: '入館料のみ',
    officialUrl: 'https://www.tamarokuto.or.jp/event/index.html?c=event&info=3751&day=2027-02-06',
    tags: ['科学館', 'プログラミング', '小学生', '要申込'],
    note: '公式に「2027年2月6日(土)」「2月7日(日)」、対象は小学生、各回5人、12月12日正午からウェブ先着で受付と明記（2026-12-24照合）。',
  },
  {
    slug: 'tachikawa-dezomeshiki',
    title: '立川市消防出初式（国営昭和記念公園・2027年）',
    lede: '国営昭和記念公園の無料エリア「ゆめひろば」で開かれる立川市の出初式。消防団の行進や吹奏楽の演奏、一斉放水のほか、はしご車や白バイ、パトカーの展示と乗車体験があります。はしご車の乗車は、未就学児は写真撮影のみです。',
    category: 'seasonal',
    startDate: '2027-01-10', endDate: '2027-01-10',
    venue: '国営昭和記念公園', area: 'tokyo', city: '立川市',
    price: '観覧無料（駐車料金別）',
    officialUrl: 'https://www.showakinen-koen.jp/event/63526/',
    tags: ['消防車', 'はしご車', '観覧無料', '屋外'],
    recurring: 'annual',
    note: '公園公式に「令和9年1月10日(日)」10:30～12:00（展示・一部乗車体験は9:00～12:00）、みどりの文化ゾーンゆめひろば（無料エリア）、観覧無料と明記（2026-12-24照合）。',
    // 前回の記録（2026-12-31 出典の本文で照合済み）
    pastRecords: [
      {
        edition: '2026年',
        facts: [
          { label: '日時', text: '2026年は1月11日（日）の10時30分から正午まで実施すると発表されました。', sourceUrl: 'https://www.city.tachikawa.lg.jp/shisei/koho/1019945/1005490/1005828/1023043/1023054/1025819.html', sourceLabel: '立川市 報道発表', checkedAt: '2026-12-31' },
          { label: '早く始まる体験', text: '一部の防災体験ゾーンは9時から始まると発表されました。', sourceUrl: 'https://www.city.tachikawa.lg.jp/shisei/koho/1019945/1005490/1005828/1023043/1023054/1025819.html', sourceLabel: '立川市 報道発表', checkedAt: '2026-12-31' },
          { label: '荒天のとき', text: '荒天の場合は、会場が立川市役所の101会議室になると発表されました。', sourceUrl: 'https://www.city.tachikawa.lg.jp/shisei/koho/1019945/1005490/1005828/1023043/1023054/1025819.html', sourceLabel: '立川市 報道発表', checkedAt: '2026-12-31' },
        ],
      },
    ],
  },
  {
    slug: 'suginami-kyodo-hatsuuma',
    title: '杉並区立郷土博物館「初午」の展示（2027年）',
    lede: '2月の最初の午の日に、五穀豊穣を祈ってお稲荷様をまつる「初午」。杉並区立郷土博物館では、古民家の隣にある稲荷社で、区内で行われてきた初午の行事を再現して紹介します。季節の行事を子どもに見せるきっかけに。',
    category: 'seasonal',
    startDate: '2027-02-02', endDate: '2027-02-07',
    venue: '杉並区立郷土博物館', area: 'tokyo', city: '杉並区',
    officialUrl: 'https://www.city.suginami.tokyo.jp/histmus/1092833.html',
    tags: ['初午', '古民家', '伝統行事'],
    recurring: 'annual',
    note: '杉並区公式「博物館の年中行事」に展示期間「令和9年2月2日(火曜日)から2月7日(日曜日)まで」と明記（2026-12-24照合）。',
  },
  {
    slug: 'suginami-kyodo-momonosekku',
    title: '杉並区立郷土博物館「桃の節供」ひな人形の展示（2027年）',
    lede: '杉並区立郷土博物館のロビーや古民家に、ひな人形が飾られます。人形に穢れを移して水に流す風習が形を変え、子どもの健やかな成長を願う行事になったという桃の節供。古い民家の中で見るおひなさまは、季節のお出かけにぴったりです。',
    category: 'seasonal',
    startDate: '2027-02-19', endDate: '2027-03-17',
    venue: '杉並区立郷土博物館', area: 'tokyo', city: '杉並区',
    officialUrl: 'https://www.city.suginami.tokyo.jp/histmus/1092833.html',
    tags: ['ひな祭り', 'ひな人形', '古民家', '伝統行事'],
    recurring: 'annual',
    note: '杉並区公式「博物館の年中行事」に展示期間「令和9年2月19日(金曜日)から3月17日(水曜日)まで」と明記。お箏の演奏会は2月下旬または3月上旬の予定とあり日付は未発表（2026-12-24照合）。',
  },
  {
    slug: 'chihiro-tokyo-ehon-no-jikan-2027-01-23',
    title: 'ちひろ美術館・東京「絵本のじかん」（2027年1月23日）',
    lede: 'ちひろ美術館・東京の「こどものへや」で開かれる絵本の読み聞かせ。季節や展示にあわせ、テーマに沿った絵本を選んで読んでくれます。あかちゃんから大人まで参加自由の30分で、参加は無料（入館料別）。1月9日にも開かれます。',
    category: 'reading',
    startDate: '2027-01-23', endDate: '2027-01-23',
    venue: 'ちひろ美術館・東京', area: 'tokyo', city: '練馬区',
    price: '無料（入館料別）',
    officialUrl: 'https://chihiro.jp/tokyo/events/38252/',
    tags: ['絵本', '読み聞かせ', '美術館', '屋内'],
    note: '公式に「2027年1月9日(土)」「2027年1月23日(土)」11:00～11:30、会場は「こどものへや」、参加費無料（入館料別）と明記（2026-12-24照合）。',
  },
  {
    slug: 'kidzania-tokyo-winter-2026',
    title: 'キッザニア東京「キッザニア ウィンター 2026-2027」',
    lede: 'キッザニア東京の冬のイベント。期間中は、冬限定のアクティビティが楽しめます。一部のパビリオンは実施期間が異なるので、お目当てがあるときは公式ページで日程を確かめてから予約するのがおすすめです。',
    category: 'seasonal',
    startDate: '2026-12-01', endDate: '2027-01-07',
    venue: 'キッザニア東京', area: 'tokyo', city: '江東区',
    officialUrl: 'https://www.kidzania.jp/tokyo/news/18708',
    tags: ['職業体験', '冬休み', '屋内'],
    note: '公式に「期間:2026年12月1日(火)～2027年1月7日(木)」、一部実施期間が異なるパビリオンがあると明記（2026-12-24照合）。',
  },
  {
    slug: 'green-expo-2027-yokohama',
    title: 'GREEN×EXPO 2027（2027年国際園芸博覧会・横浜）',
    lede: '横浜の旧上瀬谷通信施設で半年あまり開かれる国際園芸博覧会。花や緑との関わりを通じて、自然と共生する社会を考える催しです。会場区域は約80haと広く、4歳から小人料金がかかります。来場日時の予約も公式サイトで確認を。',
    category: 'other',
    startDate: '2027-03-19', endDate: '2027-09-26',
    venue: '旧上瀬谷通信施設（GREEN×EXPO 2027会場）', area: 'kanagawa', city: '横浜市',
    price: '1日券の早割価格（3月18日まで）大人4,900円・中人（12〜17歳）3,000円・小人（4〜11歳）1,400円',
    officialUrl: 'https://expo2027yokohama.or.jp/about/overview/',
    tags: ['花', '博覧会', '屋外'],
    note: '公式の開催概要に「2027年3月19日(金)～2027年9月26日(日)」、9時30分～21時30分と明記。料金は公式のチケット案内で確認（2026-12-24照合）。',
  },
  {
    slug: 'kahaku-dino-2027',
    title: '国立科学博物館 特別展「恐竜博2027」',
    lede: '国立科学博物館の開館150周年を記念した特別展。三畳紀に生まれ、白亜紀末まで栄えた恐竜の進化をたどります。全長11mを超えるティラノサウルスの全身復元骨格が日本で初めて公開されるほか、同じ時代を生きたワニ類なども紹介します。',
    category: 'other',
    startDate: '2027-03-13', endDate: '2027-06-13',
    venue: '国立科学博物館', area: 'tokyo', city: '台東区',
    officialUrl: 'https://dino2027.exhibit.jp/',
    tags: ['恐竜', '博物館', '特別展', '屋内'],
    note: '展覧会公式に会期「2027年3月13日(土)～6月13日(日)」と明記。休館日・開館時間は確認時点で未発表、会期は変更の場合ありとの注記あり（2026-12-24照合）。',
  },
  {
    slug: 'miraikan-henshin-2027',
    title: '日本科学未来館 特別展「変身」',
    lede: 'お台場・青海の日本科学未来館で開かれる特別展。テーマは「変身」で、テクノロジーによる変身の体験を通じて、まだ知らない自分の可能性に出会う展覧会とされています。会期は8月31日までで、春の連休にも夏休みにも行けます。',
    category: 'other',
    startDate: '2027-04-23', endDate: '2027-08-31',
    venue: '日本科学未来館', area: 'tokyo', city: '江東区',
    officialUrl: 'https://www.miraikan.jst.go.jp/exhibitions/spexhibition/henshinten.html',
    tags: ['科学館', '体験', '特別展', '屋内'],
    note: '公式に会期「2027年4月23日(金)～8月31日(火)」と明記。料金は確認時点で未定（2026-12-24照合）。',
  },
  {
    slug: 'mori-museum-asobi-2027',
    title: '森美術館「世界はあそびでできている：アート・子ども・社会」',
    lede: '子どもの思考と遊び心を手がかりに、11組のアーティストの作品と出会う展覧会。公園の遊具を再解釈した作品や、来場者が新しい要素を加えて広がっていく空想の世界など、作品の中に入り込み、触れ、手を加える体験があります。',
    category: 'other',
    startDate: '2027-04-29', endDate: '2027-09-23',
    venue: '森美術館', area: 'tokyo', city: '港区',
    officialUrl: 'https://www.mori.art.museum/jp/exhibitions/play/index.html',
    tags: ['美術館', '体験', '屋内'],
    note: '公式に会期「2027.4.29(木)～9.23(木)」と明記（2026-12-24照合）。',
  },
  {
    slug: 'edo-tokyo-museum-welcome-youth-2027',
    title: '江戸東京博物館 18歳以下無料「Welcome Youth 2027」',
    lede: '都立の文化施設に18歳以下を招待するキャンペーンの一つ。期間中、江戸東京博物館の常設展示と特別展「江戸オシャレ」を、18歳以下は無料で見られます。予約は不要で、当日チケット売り場で年齢を証明できるものを見せて観覧券を受け取ります。',
    category: 'other',
    startDate: '2027-03-02', endDate: '2027-04-04',
    venue: '江戸東京博物館', area: 'tokyo', city: '墨田区',
    ageLabel: '18歳以下',
    price: '18歳以下無料',
    officialUrl: 'https://www.edo-tokyo-museum.or.jp/news/welcome-youth-27.html',
    tags: ['博物館', '春休み', '子ども無料', '屋内'],
    note: '公式に対象期間「2027年3月2日(火)～4月4日(日)」、対象は常設展示と特別展「江戸オシャレ」、予約不要、学生証か年齢を証明できるものの提示が必要と明記（2026-12-24照合）。',
  },
  {
    slug: 'chihiro-tokyo-heiwa-no-kakehashi-2027',
    title: 'ちひろ美術館・東京 開館50周年記念展「絵本は平和の架け橋」',
    lede: '世界初の絵本専門美術館として開館した、ちひろ美術館・東京の50周年記念展。これまでのあゆみをふりかえり、交流のあった世界の絵本画家たちの作品とことばを紹介します。同じ会期で、エリック・カール絵本美術館との交換展も開かれます。',
    category: 'other',
    startDate: '2027-03-02', endDate: '2027-05-16',
    venue: 'ちひろ美術館・東京', area: 'tokyo', city: '練馬区',
    officialUrl: 'https://chihiro.jp/tokyo/exhibitions/83477/',
    tags: ['絵本', '美術館', '原画展', '屋内'],
    note: '公式に「2027年3月2日(火)～5月16日(日)」と明記。エリック・カール絵本美術館交換展も同じ会期（公式の展覧会一覧）（2026-12-24照合）。',
  },
  {
    slug: 'harukas-eric-carle-2027',
    title: 'あべのハルカス美術館「エリック・カール展 はじまりは、はらぺこあおむし」',
    lede: '絵本『はらぺこあおむし』日本語版50周年を記念した展覧会。エリック・カールが手がけた27冊の絵本原画をはじめ、構想段階でつくるダミーブックやポスターなど約180点が並びます。会期中は無休で、春休みや大型連休にも行けます。',
    category: 'other',
    startDate: '2027-03-20', endDate: '2027-05-09',
    venue: 'あべのハルカス美術館', area: 'osaka', city: '大阪市',
    officialUrl: 'https://www.aham.jp/exhibition/future/ericcarle/',
    tags: ['絵本', '原画展', '美術館', '屋内'],
    note: '公式に「2027年3月20日(土)～5月9日(日) 会期中無休」と明記（2026-12-24照合）。',
  },
  {
    slug: 'higashihiroshima-kagakui-hiroshi-2027',
    title: '東広島市立美術館「かがくいひろしの世界展」',
    lede: '「だるまさん」シリーズで知られる絵本作家、かがくいひろしの展覧会。特別支援学校の教員として28年間働き、50歳で絵本作家になった人です。高校生以下は無料で、毎週土曜日は高校生以下のこどもと一緒の保護者が2割引になります。',
    category: 'other',
    startDate: '2027-02-04', endDate: '2027-03-28',
    venue: '東広島市立美術館', area: 'hiroshima', city: '東広島市',
    price: '当日券 一般1,000円・大学生700円・高校生以下無料',
    officialUrl: 'https://hhmoa.jp/next-exhibition/15345/',
    tags: ['絵本', 'だるまさん', '美術館', '屋内'],
    note: '公式に会期「令和9(2027)年2月4日(木曜日)～3月28日(日曜日)」、会期中無休と明記。土曜の保護者割引は2名まで（2026-12-24照合）。',
  },
  {
    slug: 'fukuoka-science-museum-mozu-2027',
    title: '福岡市科学館 特別展「Mozuミニチュア展2」',
    lede: 'ミニチュアアーティストMozuの個展。部屋の片隅にこびとが住んでいるような「こびとシリーズ」をはじめ、新作のミニチュアやアニメのメイキング映像が見られます。こびと気分になれるフォトスポットもあり、未就学児は無料です。',
    category: 'other',
    startDate: '2027-03-20', endDate: '2027-05-16',
    venue: '福岡市科学館', area: 'fukuoka', city: '福岡市',
    price: '一般1,600円・小中生900円・未就学児無料',
    officialUrl: 'https://www.fukuokacity-kagakukan.jp/sp_exhibition/2026/11/mozu2.html',
    tags: ['科学館', 'ミニチュア', 'フォトスポット', '屋内'],
    note: '公式に「2027年3月20日(土)～2027年5月16日(日)」、9:30～18:00、火曜休館（3/30・4/6・5/4は開館）と明記（2026-12-24照合）。',
  },
  {
    slug: 'tonami-tulip-fair',
    title: '2027となみチューリップフェア',
    lede: '富山県の砺波チューリップ公園で開かれる、春の大型連休のチューリップの祭典。今回のテーマは「春の扉 花ひらく」です。小学生未満は無料、小・中学生は100円で、5月5日のこどもの日は中学生以下が無料になります。',
    category: 'seasonal',
    startDate: '2027-04-22', endDate: '2027-05-05',
    venue: '砺波チューリップ公園', area: 'toyama', city: '砺波市',
    price: '大人（高校生以上）2,000円・小中学生100円・小学生未満無料',
    officialUrl: 'https://fair.tulipfair.or.jp/',
    tags: ['チューリップ', '花', 'ゴールデンウィーク', '屋外'],
    recurring: 'annual',
    note: '公式に「2027年4月22日(木)～5月5日(水・祝)」、9:00～17:30（最終入場17:00）と明記。前売券は令和9年3月1日から（2026-12-24照合）。',
  },
  {
    slug: 'hirosaki-sakura-matsuri',
    title: '弘前さくらまつり2027',
    lede: '青森県の弘前公園で開かれる春の桜のまつり。会期は4月16日から5月5日までで、大型連休の終わりまで続きます。夜はライトアップも。公式サイトには開花状況と見頃のカレンダーがあるので、日を選ぶときの参考になります。',
    category: 'seasonal',
    startDate: '2027-04-16', endDate: '2027-05-05',
    venue: '弘前公園', area: 'aomori', city: '弘前市',
    officialUrl: 'https://www.hirosakipark.jp/sakura/',
    tags: ['桜', 'お花見', 'ゴールデンウィーク', '屋外'],
    recurring: 'annual',
    note: '公式に「まつり開催期間 2027年4月16日～5月5日」と明記。有料区域があり料金は公式の案内を参照（2026-12-24照合）。',
  },
  {
    slug: 'shingenko-matsuri',
    title: '第53回 信玄公祭り（甲府）',
    lede: '甲府駅の周辺が戦国時代の雰囲気に包まれる、山梨の春の祭り。戦国武者姿の人たちが集まる「甲州軍団出陣」は4月3日の土曜日です。前回は1000人を超える参加者が集まりました。子どもと武者行列を見たいなら3日が目当て。',
    category: 'matsuri',
    startDate: '2027-04-02', endDate: '2027-04-04',
    venue: '甲府駅周辺', area: 'yamanashi', city: '甲府市',
    officialUrl: 'https://www.yamanashi-kankou.jp/shingen/topix/261022.html',
    tags: ['武者行列', '春まつり', '屋外'],
    recurring: 'annual',
    note: '公式に「2027年4月2日(金)～4日(日)」、甲州軍団出陣は4月3日(土)と明記（2026-12-24照合）。',
  },
  {
    slug: 'kobe-matsuri',
    title: '第54回 神戸まつり',
    lede: '神戸の街なかで開かれる市民の祭り。2027年は5月16日の日曜日で、会場は東遊園地と旧居留地周辺の予定です。時間は11時から16時30分まで。参加団体はこれから募集されるため、内容の詳細は今後の発表を確認してください。',
    category: 'matsuri',
    startDate: '2027-05-16', endDate: '2027-05-16',
    venue: '東遊園地・旧居留地周辺', area: 'hyogo', city: '神戸市',
    officialUrl: 'https://www.kobe-matsuri.com/',
    tags: ['市民まつり', '春まつり', '屋外'],
    recurring: 'annual',
    note: '公式に「2027年5月16日(日) 11:00～16:30」、開催場所（予定）は東遊園地・旧居留地周辺と明記（2026-12-24照合）。',
  },
  {
    slug: 'seimeinohoshi-mori-wa-ugoku-2027',
    title: '神奈川県立生命の星・地球博物館 企画展「森は動く」',
    lede: '小田原の博物館で開かれる、森の動きがテーマの企画展。変化がないように見える森の小さな動きから、台風や土砂崩れのあとの大きな動きまでを紹介し、日本各地の森を動画でも見られます。企画展は無料、常設展の入場は観覧券が必要です。',
    category: 'other',
    startDate: '2027-02-20', endDate: '2027-05-09',
    venue: '神奈川県立生命の星・地球博物館', area: 'kanagawa', city: '小田原市',
    price: '企画展は無料（常設展は観覧券が必要）',
    officialUrl: 'https://nh.kanagawa-museum.jp/exhibition/temporary/planned20270220.html',
    tags: ['博物館', '自然', '森', '屋内'],
    note: '公式に「2027年2月20日(土曜)から5月9日(日曜)」、9時～16時30分（入館は16時まで）、企画展の観覧料は無料と明記（2026-12-24照合）。',
  },
  {
    slug: 'gmnh-charlie-collection-2027',
    title: '群馬県立自然史博物館 企画展「チャーリー博士とめぐる自然史博物館コレクション」',
    lede: '開館30周年を迎えた群馬県立自然史博物館の企画展。これまで30年にわたって集めてきた標本の魅力を、さまざまな角度から、標本の知られざるストーリーとともに紹介します。対象はどなたでも。春休みから5月下旬まで開かれます。',
    category: 'other',
    startDate: '2027-03-20', endDate: '2027-05-23',
    venue: '群馬県立自然史博物館', area: 'gunma', city: '富岡市',
    officialUrl: 'https://www.gmnh.pref.gunma.jp/event/id14176/',
    tags: ['博物館', '標本', '自然', '屋内'],
    note: '公式に「2027年3月20日(土)～5月23日(日)」、9:30～17:00（入館は16:30まで）、対象はどなたでもと明記（2026-12-24照合）。',
  },
  {
    slug: 'chiba-chuohaku-donguri-2026',
    title: '千葉県立中央博物館 生態園トピックス展「どんぐりと松ぼっくり」',
    lede: '千葉県立中央博物館の生態園で開かれている、どんぐりと松ぼっくりの展示。意外と知らない花のことや観察のポイント、他の生きものとのかかわりを写真や標本で紹介します。この展示の入場は無料。身近な自然観察のきっかけになります。',
    category: 'other',
    startDate: '2026-10-31', endDate: '2027-05-30',
    venue: '千葉県立中央博物館 生態園', area: 'chiba', city: '千葉市',
    price: '無料（博物館本館は別途入場料）',
    officialUrl: 'https://www.chiba-muse.or.jp/NATURAL/exhibition/events/2026donguri/',
    tags: ['博物館', 'どんぐり', '自然観察', '無料'],
    note: '公式に「令和8年10月31日(土)～令和9年5月30日(日)」、会場は生態園オリエンテーションハウス、月曜（祝日の場合は翌平日）と年末年始は休館と明記（2026-12-24照合）。',
  },
  {
    slug: 'okaasan-to-issho-funfun-fes-2027',
    title: 'おかあさんといっしょ ファンファンフェス2027（池袋・サンシャインシティ）',
    lede: '「ファンターネ！」「ガラピコぷ〜」に、親世代も知る「ポコポッテイト」「ぐ〜チョコランタン」まで、歴代の人形劇の仲間が集まる催し。ステージショーと遊べるエリアがあります。チケットは有料で、2月下旬に発売予定です。',
    category: 'show',
    startDate: '2027-04-29', endDate: '2027-05-09',
    venue: 'サンシャインシティ 文化会館ビル4F 展示ホールB', area: 'tokyo', city: '豊島区',
    price: '有料（金額は未発表）',
    officialUrl: 'https://okaitsu-funfes.com/2027tokyo/',
    tags: ['おかあさんといっしょ', 'キャラクター', 'ゴールデンウィーク', '屋内'],
    note: '公式サイトに「2027年4月29日(木祝)～5月9日(日)」、東池袋駅6・7番出口から地下通路で徒歩約3分と明記。発売時期（2月下旬予定）と有料であることは実行委員会の報道発表で確認（2026-12-24照合）。',
  },
  {
    slug: 'snoopy-artural-nihombashi-2027',
    title: 'SNOOPY ARTURAL（スヌーピー アーチュラル）日本橋髙島屋',
    lede: 'スヌーピーの漫画に描かれた自然をテーマにした展覧会が、日本橋髙島屋から全国巡回を始めます。プロジェクションマッピングの演出や、自然素材・工芸とスヌーピーを組み合わせた作品が並び、会場限定のグッズも。料金などは2月公開予定の公式サイトで発表されます。',
    category: 'other',
    startDate: '2027-04-28', endDate: '2027-05-10',
    venue: '日本橋髙島屋S.C.本館', area: 'tokyo', city: '中央区',
    officialUrl: 'https://prtimes.jp/main/html/rd/p/000000041.000014578.html',
    tags: ['スヌーピー', 'キャラクター', '展覧会', 'ゴールデンウィーク', '屋内'],
    note: '主催の読売新聞社とソニー・クリエイティブプロダクツの報道発表（2026-10-30）に「東京・日本橋髙島屋(2027年4月28日～5月10日)」と明記。料金・開場時間は確認時点で未発表（2026-12-24照合）。',
  },
  {
    slug: 'kurayami-matsuri',
    title: '大國魂神社 くらやみ祭（府中）',
    lede: '毎年4月30日から5月6日に行われる府中の大祭。子連れで見やすいのは5月4日の昼で、正午ごろに子供神輿約20基が大鳥居前に集まり、けやき並木へ練り歩きます。同じ日の18時からは22台の山車行列。8基の神輿が出る5日夜が最大の見どころです。',
    category: 'matsuri',
    startDate: '2027-04-30', endDate: '2027-05-06',
    venue: '大國魂神社', area: 'tokyo', city: '府中市',
    officialUrl: 'https://www.ookunitamajinja.or.jp/matsuri/5-kurayami.php',
    tags: ['お祭り', '神輿', '山車', 'ゴールデンウィーク', '屋外'],
    recurring: 'annual',
    note: '神社公式に「くらやみ祭(4月30日～5月6日)」と毎年固定の日程で案内があり、2027年もこの日付で登録。子供神輿連合渡御は5月4日 正午12時頃、山車行列は同日 午後6時～9時、神輿渡御は5月5日 午後6時～9時。2027年の時刻は直前に公式で確認（2026-12-24照合）。',
  },
  {
    slug: 'ome-taisai',
    title: '青梅大祭',
    lede: '毎年5月2日と3日に開かれる青梅の大きな祭り。会場はJR青梅駅前で、期間中は青梅街道に露店が立ち並びます。2027年は日曜日と憲法記念日にあたり、連休の真ん中。駅を出てすぐなので、電車で行きやすい祭りです。',
    category: 'matsuri',
    startDate: '2027-05-02', endDate: '2027-05-03',
    venue: 'JR青梅駅周辺', area: 'tokyo', city: '青梅市',
    officialUrl: 'https://www.city.ome.tokyo.jp/soshiki/76/13867.html',
    tags: ['お祭り', '露店', 'ゴールデンウィーク', '屋外'],
    recurring: 'annual',
    note: '青梅市公式に「期間:5月2日・3日」と固定の日程で案内があり、2027年もこの日付で登録。時刻・交通規制の詳細は確認時点で未発表（2026-12-24照合）。',
  },
  {
    slug: 'metropolitan-gardens-midorinohi-free',
    title: 'みどりの日は都立の庭園・動物園・水族園が入園無料（5月4日）',
    lede: '5月4日のみどりの日は、六義園や浜離宮など都立庭園と、上野・多摩・井の頭の動物園、葛西臨海水族園、神代植物公園が大人も無料になります。小学生以下はふだんから無料なので、得をするのは親のほう。一般700円の葛西は差が大きい施設です。',
    category: 'other',
    startDate: '2027-05-04', endDate: '2027-05-04',
    venue: '都立庭園・都立動物園・葛西臨海水族園・神代植物公園ほか', area: 'tokyo', city: '東京都内',
    price: '入園無料（5月4日のみ）',
    officialUrl: 'https://www.kensetsu.metro.tokyo.lg.jp/park/kouenannai/muryounyuuen',
    tags: ['無料開園', '動物園', '水族館', '庭園', 'ゴールデンウィーク'],
    recurring: 'annual',
    note: '東京都建設局の「無料入園日のお知らせ」に、みどりの日(5月4日)は毎年の無料日と明記（対象施設と通常料金の一覧あり）。予定は変更の場合ありとの注記あり。5月5日は中学生も無料（2026-12-24照合）。',
  },
  {
    slug: 'tama-zoo-kaien-kinenbi-free',
    title: '多摩動物公園 開園記念日の無料開園（5月5日）',
    lede: 'こどもの日は多摩動物公園の開園記念日で、大人も入園無料です（通常は一般600円）。2027年の5月5日は休園日の水曜ですが、祝日なので開き、翌6日が休みになる決まりです。前日のみどりの日も無料なので、2日続けて無料で入れます。',
    category: 'other',
    startDate: '2027-05-05', endDate: '2027-05-05',
    venue: '多摩動物公園', area: 'tokyo', city: '日野市',
    price: '入園無料（5月5日のみ。通常は一般600円）',
    officialUrl: 'https://www.tokyo-zoo.net/tama/visitor-info/tickets/index.html',
    tags: ['無料開園', '動物園', 'こどもの日', 'ゴールデンウィーク', '屋外'],
    recurring: 'annual',
    note: '園の公式に無料開園日「みどりの日(5月4日)/開園記念日(5月5日)」、休園日は水曜で「国民の祝日や振替休日の場合は、その翌日が休園日」と明記。2027年度の開園日カレンダーは確認時点で未公開（2026-12-24照合）。',
  },
  {
    slug: 'nikufes-tokyo-final-2027',
    title: '肉フェス 2027 TOKYO The FINAL（お台場）',
    lede: '2014年から続いた肉料理の食フェスが、この回で最後になります。お台場の会場で11日間、10時から21時まで開かれ、入場は無料。台場駅から歩いて5分です。これまでの会場には子ども向けの大型遊具がありました。今回も置かれるかは続報で確認を。',
    category: 'market',
    startDate: '2027-04-29', endDate: '2027-05-09',
    venue: 'お台場特設会場 青海地区P区画', area: 'tokyo', city: '江東区',
    price: '入場無料',
    officialUrl: 'https://prtimes.jp/main/html/rd/p/000000275.000007504.html',
    tags: ['食フェス', 'お台場', '入場無料', 'ゴールデンウィーク', '屋外'],
    note: '主催者の報道発表（2026-12-15）に「2027年4月29日(木)～5月9日(日)」10時～21時、入場無料、今回が最後の開催と明記。台場駅より徒歩5分（2026-12-24照合）。',
  },
  {
    slug: 'yomiuriland-pokemon-kanto-2026',
    title: 'カントー地方のポケモン大集合！ in よみうりランド＆HANA・BIYORI',
    lede: '園内6か所に並ぶポケモン151匹のパネルをめぐり、キーワードを集めて「あいことば」を導くとステッカーがもらえます。観覧車はモンスターボール柄になり、夜は音楽に合わせた噴水ショーも。隣の植物園HANA・BIYORIでも催しがあります。',
    category: 'show',
    startDate: '2026-12-28', endDate: '2027-02-27',
    venue: '遊園地よみうりランド', area: 'tokyo', city: '稲城市',
    price: 'よみうりランド／HANA・BIYORIの入園料が必要',
    officialUrl: 'https://www.yomiuriland.com/sp/2026/pokemon-yomiuriland/',
    // 「噴水」の語でプールの写真に自動で割り当たるため、遊園地の場面を指定
    hero: '/img/scenes/park-train-01.webp',
    tags: ['ポケモン', '遊園地', 'ラリー', '噴水ショー'],
    note: '公式に「2026年12月28日（月）〜2027年2月27日（土）」、休園日あり、一部の催しは期間が異なると明記。景品のステッカーはなくなり次第終了。観覧車は5歳未満に中学生以上の付き添いが必要（2026-12-28照合）。',
  },
  {
    slug: 'yomiuriland-oshogatsu',
    title: 'よみうりランドのお正月2027',
    lede: '元日は獅子舞、三が日は和太鼓の生演奏があり、2日・3日は羊とのふれあいやエサやりができます。11日までは、お正月のイラストを探して園内を歩くラリーも。クイズに正解するとお菓子がもらえます。未年生まれの人は三が日の入園が無料です。',
    category: 'seasonal',
    startDate: '2027-01-01', endDate: '2027-01-11',
    venue: '遊園地よみうりランド', area: 'tokyo', city: '稲城市',
    price: '観覧・ラリーは無料（別途、入園料が必要）',
    officialUrl: 'https://www.yomiuriland.com/event/syougatsu2027/',
    tags: ['お正月', '獅子舞', '動物とふれあい', '遊園地'],
    recurring: 'annual',
    note: '公式に獅子舞「2027年1月1日」、太鼓演奏「1月1日〜3日」、羊のふれあい体験「1月2日・3日」（9:30から配る時間指定の整理券が必要）、イラスト探しラリー「1月1日〜11日」と明記。獅子舞と太鼓は雨天・荒天中止（2026-12-28照合）。',
  },
  {
    slug: 'yomiuriland-kamen-rider-55-2026',
    title: '仮面ライダー生誕55周年記念 ゴーゴー・レッツゴー！仮面ライダー展（よみうりランド）',
    lede: '初代の1号から放送中のマイスまで、歴代の仮面ライダー37人が並ぶ展示です。撮影で使われた武器や小道具も見られます。会場は遊園地の中のグッジョバ!!スペース。展示の入場券のほかに遊園地の入園料がかかります。',
    category: 'other',
    startDate: '2026-11-21', endDate: '2027-01-11',
    venue: '遊園地よみうりランド', area: 'tokyo', city: '稲城市',
    price: '中学生以上1,200円・3歳〜小学生800円（別途、遊園地の入園料が必要）',
    officialUrl: 'https://www.yomiuriland.com/event/55letsgo_kamen-rider/',
    tags: ['仮面ライダー', 'ヒーロー', '展示', '遊園地'],
    note: '公式に「2026年11月21日（土）〜2027年1月11日（月祝）」、会場はグッジョバ!!スペース、最終入場20:00と明記。展示物に触れることと場内の動画撮影は不可（2026-12-28照合）。',
  },
  {
    slug: 'cinnamoroll-park-gallery-aamo-2026',
    title: 'ふわふわんだーシナモロールパーク（東京ドームシティ）',
    lede: 'シナモロールの世界で体を動かして遊ぶ「ふわふわ体験」の催し。東京ドームシティのGallery AaMoで開かれています。日時指定のチケット制で、3歳未満は無料。未就学児には中学生以上の保護者の付き添いが必要です。',
    category: 'other',
    startDate: '2026-11-20', endDate: '2027-01-17',
    venue: '東京ドームシティ Gallery AaMo', area: 'tokyo', city: '文京区',
    price: '平日 中学生以上2,200円・3歳〜小学生1,600円／土日祝 2,500円・1,900円（3歳未満は無料）',
    officialUrl: 'https://cinnamorollpark.sanrio.co.jp/',
    tags: ['シナモロール', 'サンリオ', '屋内', '日時指定'],
    note: '公式に「2026年11月20日（金）〜2027年1月17日（日）」、会期中無休、平日11:00〜20:00・土日祝10:00〜19:00（入館は閉館30分前まで）、日時指定制と明記（2026-12-28照合）。',
  },
  {
    slug: 'tokyo-dome-city-oshogatsu',
    title: '東京ドームシティのお正月 2027',
    lede: '毎年恒例の大抽選会に、獅子舞やお笑いのステージが加わる新年の催しです。1月いっぱい、東京ドームシティの各所で日替わりの企画があります。何日に何があるかは、出かける前に公式の案内で確かめてください。',
    category: 'seasonal',
    startDate: '2027-01-01', endDate: '2027-01-31',
    venue: '東京ドームシティ', area: 'tokyo', city: '文京区',
    officialUrl: 'https://www.tokyo-dome.co.jp/newyear',
    tags: ['お正月', '獅子舞', '抽選会', '遊園地'],
    recurring: 'annual',
    note: '公式に「2027年1月1日（金・祝）〜31日（日）」、「毎年恒例の大抽選会をはじめ、獅子舞・お笑いステージなど」と明記。各催しの日時は個別の案内を参照（2026-12-28照合）。',
  },
  {
    slug: 'asobono-oshogatsu-2027',
    title: 'ASOBono! お正月イベント（2027年）',
    lede: '東京ドームシティの屋内キッズ施設アソボーノで、三が日にすごろく遊びができます。帰るときにお年玉がもらえるかもしれない、というお楽しみつき。追加の参加費はなく、入館料だけで遊べます。',
    category: 'seasonal',
    startDate: '2027-01-01', endDate: '2027-01-03',
    venue: 'ASOBono!（東京ドームシティ アソボーノ）', area: 'tokyo', city: '文京区',
    price: '入館料のみ',
    officialUrl: 'https://www.tokyo-dome.co.jp/newyear',
    tags: ['お正月', 'すごろく', '屋内遊び場', '雨でもOK'],
    note: '東京ドームシティ公式の「お正月 2027」に「2027年1月1日（金・祝）〜3日（日）」「入館料のみ」と明記（2026-12-28照合）。',
  },
  {
    slug: 'aquapark-oshogatsu',
    title: 'マクセル アクアパーク品川「アクアパークのお正月」（2027年）',
    lede: 'オットセイが鼻や前脚で札を取る「かるた取り」を、1月7日まで毎日見られます。元日からはカピバラの食事の解説もあり、三が日はおせちを模したエサが出ます。1階のクラゲの水槽は紅白のアマクサクラゲ。どちらの催しも約10分です。',
    category: 'show',
    startDate: '2026-12-26', endDate: '2027-01-07',
    venue: 'マクセル アクアパーク品川', area: 'tokyo', city: '港区',
    officialUrl: 'https://www.aqua-park.jp/aqua/osyougatu2027/index.html',
    tags: ['水族館', 'お正月', 'オットセイ', 'カピバラ'],
    recurring: 'annual',
    note: '公式に「2026年12月26日〜2027年1月7日」、オットセイは平日15:45・土休日16:00、カピバラは1月1日〜7日の14:45（各約10分間）と明記（2026-12-28照合）。',
  },
  {
    slug: 'hokusai-museum-oshogatsu-2027',
    title: 'すみだ北斎美術館 お正月イベント2027「北斎のお正月」',
    lede: '両国の近くのすみだ北斎美術館が、開館10周年のお正月に2日間だけ開く催し。寿獅子舞のほか、箏と尺八の短い演奏会、オリジナルグッズのプレゼントがあります。4階のラウンジでは開運おみくじも引けます。',
    category: 'seasonal',
    startDate: '2027-01-02', endDate: '2027-01-03',
    venue: 'すみだ北斎美術館', area: 'tokyo', city: '墨田区',
    officialUrl: 'https://hokusai-museum.jp/modules/Event/events/view/5233',
    tags: ['お正月', '獅子舞', '美術館', '屋内'],
    note: '公式に「2027年1月2日（土）・3日（日）の2日間」、寿獅子舞・ミニコンサート・開運おみくじと明記。時間は公式のチラシを参照（2026-12-28照合）。',
  },
  {
    slug: 'nijinogesuidoukan-earthkun-seal-2027-01',
    title: '東京都虹の下水道館「アースくん立体シールづくり」',
    lede: '透明なカバーの中でキラキラが揺れる、下水道局のキャラクター「アースくん」の立体シールを作る月1回の工作の日です。未就学児から中学生までが対象で、予約はいりません。材料がなくなると終わるので、早めの時間が安心です。',
    category: 'workshop',
    startDate: '2027-01-30', endDate: '2027-01-30',
    venue: '東京都虹の下水道館', area: 'tokyo', city: '江東区',
    ageLabel: '未就学児〜中学生（小学3年生までは保護者同伴）',
    officialUrl: 'https://www.nijinogesuidoukan.jp/event/3197/',
    tags: ['工作', 'シール', '予約不要', '屋内'],
    note: '公式に「2027年1月30日（土）10:00〜12:00、13:00〜16:00」（受付は各終了の15分前まで）、最大50名・先着順、1日1人1回と明記（2026-12-28照合）。',
  },
  {
    slug: 'suidorekishikan-hyomenchoryoku-2027-01',
    title: '東京都水道歴史館 子どもサイエンスチャレンジ「表面張力を体験しよう！」',
    lede: 'お台場側にある水の科学館のスタッフが、本郷の水道歴史館へ出張して開く実験教室。1月は物を浮かべて、水が小さく丸くなろうとする力を確かめます。小学生以下が対象で、午前と午後に10名ずつ、当日の整理券で参加します。',
    category: 'workshop',
    startDate: '2027-01-17', endDate: '2027-01-17',
    venue: '東京都水道歴史館', area: 'tokyo', city: '文京区',
    ageLabel: '小学生以下（保護者同伴）',
    officialUrl: 'https://www.suidorekishi.jp/event/kodomo_science_fy2026/',
    tags: ['実験', '科学', '水', '屋内'],
    note: '公式に「2027年1月17日（日）」11:00〜11:45／14:30〜15:15（内容は同じ）、定員お子さま10名、開始15分前から会場前で整理券を配布（先着順）と明記（2026-12-28照合）。',
  },
  {
    slug: 'suidorekishikan-suiatsu-2027-02',
    title: '東京都水道歴史館 子どもサイエンスチャレンジ「水圧をまなぼう！」',
    lede: 'ペットボトルを押すと、中の浮きが上下に動く。そんな「浮沈子」などを使って、水にかかる力を学ぶ45分の回です。小学生以下は大人と一緒に参加します。各回10名と少なめなので、整理券の配布が始まる15分前に着くのが目安です。',
    category: 'workshop',
    startDate: '2027-02-06', endDate: '2027-02-06',
    venue: '東京都水道歴史館', area: 'tokyo', city: '文京区',
    ageLabel: '小学生以下（保護者同伴）',
    officialUrl: 'https://www.suidorekishi.jp/event/kodomo_science_fy2026/',
    tags: ['実験', '科学', '水圧', '屋内'],
    note: '公式に「2027年2月6日（土）」11:00〜11:45／14:30〜15:15（内容は同じ）、定員お子さま10名、開始15分前から整理券（先着順）と明記。3月6日（土）は20名のショー形式の回（2026-12-28照合）。',
  },
  {
    slug: 'kagaku-gijutsukan-bunkou-keyholder-2027-01',
    title: '科学技術館 だれでも工作「のぞいてキラキラ★分光シートキーホルダー」',
    lede: 'のぞくと明かりが虹色に広がるキーホルダーを、絵やシールで飾って作ります。整理券はなく、席が空けばすぐ始められて約20分。太陽や強い光を直接のぞかないよう、子どもに先に伝えておきましょう。',
    category: 'workshop',
    startDate: '2027-01-17', endDate: '2027-01-17',
    venue: '科学技術館', area: 'tokyo', city: '千代田区',
    price: '1個1,500円（入館料別・現金のみ）',
    officialUrl: 'https://www.jsf.or.jp/event/chim-don-202701-02.html',
    tags: ['工作', '光', '整理券不要', '屋内'],
    note: '公式に「2027年1月17日（日）」15:30〜16:20、材料がなくなるまで、5階I室「ワークス」、制作は1人1個と明記（2026-12-28照合）。',
  },
  {
    slug: 'minato-kagakukan-hovercraft-2026',
    title: 'みなと科学館「ポンポン！スイーッ！かんたんホバークラフト」',
    lede: '空気の力で机の上をすべる、小さなホバークラフトを作る工作コーナー。開館日の10時から18時まで、予約なしで参加できます。小学3年生以下は18歳以上の保護者が付き添います。冬の企画展「空気のチカラ」と一緒にどうぞ。',
    category: 'workshop',
    startDate: '2026-12-16', endDate: '2027-02-07',
    venue: 'みなと科学館', area: 'tokyo', city: '港区',
    ageLabel: 'どなたでも（小学3年生以下は18歳以上の保護者の付き添いが必要）',
    officialUrl: 'https://minato-kagaku.tokyo/event/ts-2026winter/',
    tags: ['工作', '科学館', '予約不要', '雨でもOK'],
    note: '公式に「2026年12月16日（水）〜2027年2月7日（日）」10:00〜18:00（最終受付17:45）、12/29〜1/3・1/12・1/13は休館、各回5名程度と明記（2026-12-28照合）。',
  },
  {
    slug: 'tabashio-amazon-2027',
    title: 'たばこと塩の博物館 特別展「アマゾン先住民 生活の知恵」',
    lede: 'アマゾン川の流域で暮らす人たちが、身近な植物や動物、鉱物をどう使ってきたかを紹介します。毒のある芋を食べられるようにする道具や、神話を描いた頭飾りが並びます。小中高生は100円、未就学児は無料で入れます。',
    category: 'other',
    startDate: '2027-01-30', endDate: '2027-04-04',
    venue: 'たばこと塩の博物館', area: 'tokyo', city: '墨田区',
    price: '大人・大学生300円、小中高生・65歳以上100円、未就学児無料',
    officialUrl: 'https://www.tabashio.jp/exhibition/2027/2701jan/index.html',
    tags: ['博物館', '世界の暮らし', 'アマゾン', '屋内'],
    note: '公式に「2027年1月30日（土）〜4月4日（日）」10時〜17時（入館は16時30分まで）、毎週月曜（3月22日は開館）と3月23日は休館と明記（2026-12-28照合）。',
  },
  {
    slug: 'tnm-petit-kidsday-2027-01',
    title: '東京国立博物館「トーハクプチキッズデー」（2027年1月）',
    lede: '小さな子連れでも気軽に来られるようにと、東博が月に1度開く日です。1月はぬりえや缶バッジ、紙を重ねて作るおひめさまのペーパークラフトなど。0歳から中学生までが対象で、有料の託児サービスもあります。',
    category: 'workshop',
    startDate: '2027-01-24', endDate: '2027-01-24',
    venue: '東京国立博物館', area: 'tokyo', city: '台東区',
    ageLabel: '0歳〜中学生',
    officialUrl: 'https://www.tnm.jp/modules/r_event/index.php?controller=list&cid=15',
    tags: ['博物館', 'ぬりえ', '缶バッジ', '託児あり'],
    note: '公式の開催日程に「2027年1月24日（日）」、ぬりえとペーパークラフトは10時〜16時、缶バッジは10時〜12時・13時〜16時（いずれも随時参加可、最終受付15時45分）と明記。次回は2月28日（日）（2026-12-28照合）。',
  },
  {
    slug: 'kodomo-library-iro-no-hikizan-2027',
    title: '国際子ども図書館 展示会「色の引き算―白・黒・いろいろ―」（後期）',
    lede: '上野の国際子ども図書館で、色をしぼった表現の絵本に目を向ける展示です。1月からの後期は、前期と資料がすべて入れ替わります。入場は無料。日曜は開きますが、月曜と祝日、毎月第3水曜は休みなので日にちに注意を。',
    category: 'reading',
    startDate: '2027-01-19', endDate: '2027-04-18',
    venue: '国立国会図書館 国際子ども図書館', area: 'tokyo', city: '台東区',
    price: '無料',
    officialUrl: 'https://www.kodomo.go.jp/event/exhibition/tenji2026-02',
    tags: ['絵本', '図書館', '上野', '無料'],
    note: '公式に後期「2027年1月19日（火）〜4月18日（日）」、9時30分〜17時、レンガ棟3階 本のミュージアム、前後期で展示資料は総入れ替えと明記。担当職員のギャラリートーク（約30分・申込不要）が2月7日と3月7日の14時から（2026-12-28照合）。',
  },
  {
    slug: 'minato-rekishikan-mukashi-no-kurashi-2027',
    title: '港区立郷土歴史館「昔のくらし展 ～食の道具～」',
    lede: '台所や食卓で使われた昔の道具を集め、使い方と移り変わりを子どもにも分かるように紹介します。小学3年生の社会で習う「道具とくらしのうつりかわり」の予習復習に。区の新しい文化財と、発掘調査の速報展も同時に見られます。',
    category: 'other',
    startDate: '2027-01-16', endDate: '2027-03-14',
    venue: '港区立郷土歴史館', area: 'tokyo', city: '港区',
    price: '企画展のみ 大人200円・小中高生100円（港区在住・在学の小中高生は無料）',
    officialUrl: 'https://www.minato-rekishi.com/exhibition/minato-isan-r08.html',
    tags: ['昔の道具', '博物館', '小学3年生', '屋内'],
    note: '公式に「令和9（2027）年1月16日（土）〜3月14日（日）」、午前9時〜午後5時（土曜のみ午後8時まで）、1月21日・2月18日は休館と明記。企画展「未来に伝えよう！みなと遺産」の一部（2026-12-28照合）。',
  },
  {
    slug: 'minato-rekishikan-nazotoki-2027',
    title: '港区立郷土歴史館 謎解きラリー「港区、時のしおり」',
    lede: '区の文化財に指定された古い建物の中を歩き、謎を解いて回る探索ラリーです。すべて解くと記念品がもらえます。港区政80周年を記念した企画で、参加には常設展の観覧料がかかります。寒い日の館内の冒険に。',
    category: 'other',
    startDate: '2027-01-16', endDate: '2027-03-14',
    venue: '港区立郷土歴史館', area: 'tokyo', city: '港区',
    price: '常設展の観覧料が必要（大人300円・小中高生100円）',
    officialUrl: 'https://www.minato-rekishi.com/lectures/puzzle-rally.html',
    tags: ['謎解き', 'ラリー', '建物めぐり', '屋内'],
    note: '公式に「2027年1月16日（土）〜3月14日（日）」、会場は常設展示室・館内各所、常設展観覧料が必要と明記。観覧料は同館の企画展ページの表による（2026-12-28照合）。',
  },
  {
    slug: 'city-view-hoshi-no-oujisama-2026',
    title: '東京シティビュー「星の王子さま 大切なものを探しに空の旅へ」',
    lede: '六本木ヒルズ52階の展望台で、街の眺めと『星の王子さま』の世界を一緒に楽しむ催し。作者のドローイングや、世界の国々で出版された本が並び、写真を撮れる場所もあります。22時まで開いていて、チケットは4歳から必要です。',
    category: 'other',
    startDate: '2026-11-13', endDate: '2027-02-14',
    venue: '東京シティビュー（六本木ヒルズ森タワー52階）', area: 'tokyo', city: '港区',
    price: '4歳から有料（券種で料金が異なる）',
    officialUrl: 'https://tcv.roppongihills.com/jp/exhibitions/hoshinooujisama/',
    tags: ['絵本', '展望台', '六本木', '屋内'],
    note: '公式に「2026.11.13（金）〜2027.2.14（日）」10:00〜22:00（最終入館21:30）、4歳からチケットが必要と明記（2026-12-28照合）。',
  },
  // ── 2026-12-31（木）積み上げ: 公式ページの本文と機械で照合済み ──
  {
    slug: 'nakagawa-funabansho-showa-asobi-2026',
    title: '中川船番所資料館 企画展「昭和のこどもたちの遊び」',
    lede: '砂町で育った画家・宮坂榮一さんの生誕100年を記念し、昔の子どもの遊びを描いた「わらべ画」を季節ごとに並べる企画展。おしくらまんじゅうやかごめかごめなど、親子で「これ知ってる？」と話しながら見られます。月曜休館。',
    category: 'other',
    startDate: '2026-12-02', endDate: '2027-02-28',
    venue: '中川船番所資料館', area: 'tokyo', city: '江東区',
    officialUrl: 'https://www.kcf.or.jp/nakagawa/kikaku/detail/?id=162',
    hero: '/img/scenes/craft-02.webp',
    tags: ['昔遊び', '企画展', '資料館', '屋内'],
    note: '公式に「2026年12月2日( 水 ) ~2027年2月28日( 日 )」、「9時30分~17時00分」、「毎週月曜日休館」と記載（2026-12-31照合）。1/11は開館し翌日休館。2/16は臨時休館。',
  },
  {
    slug: 'nakagawa-funabansho-kendama-2027-01',
    title: '中川船番所資料館 昭和の遊び「けん玉」であそぼう',
    lede: 'けん玉の持ち方から初級の技までを、講師に教わりながら試せる2時間。けん玉は貸してもらえ、級の認定会や講師の実演もあります。5歳から大人までの15名で、小学3年生以下は保護者と一緒に。申し込みは先着順です。',
    category: 'workshop',
    startDate: '2027-01-17', endDate: '2027-01-17',
    venue: '中川船番所資料館', area: 'tokyo', city: '江東区',
    ageLabel: '5歳〜大人',
    price: '観覧料のみ（大人200円、小・中・高校生等50円）',
    officialUrl: 'https://www.kcf.or.jp/nakagawa/event/detail/?id=9770',
    tags: ['けん玉', '昔遊び', '体験', '屋内'],
    note: '公式に「2027年1月17日( 日 )」、「10時00分~12時00分」、「けん玉は貸出可」と記載（2026-12-31照合）。',
  },
  {
    slug: 'nakagawa-funabansho-warabeuta-2027-02',
    title: '中川船番所資料館 昭和の遊び「わらべうた」であそぼう',
    lede: 'お手玉をしたり、「はないちもんめ」を歌ったりしながら、わらべうたで一緒に遊ぶ会。講師は亀戸の保育園で働く保育士さんで、3歳から参加できます。天気がよければ外でも遊ぶので、汚れてもよい服で。1月10日から先着順で受付。',
    category: 'workshop',
    startDate: '2027-02-14', endDate: '2027-02-14',
    venue: '中川船番所資料館', area: 'tokyo', city: '江東区',
    ageLabel: '3歳〜大人',
    price: '観覧料のみ（大人200円、小・中・高校生等50円）',
    officialUrl: 'https://www.kcf.or.jp/nakagawa/event/detail/?id=9771',
    tags: ['わらべうた', '昔遊び', '体験'],
    note: '公式に「2027年2月14日( 日 )」、「10時00分~12時00分」、「はないちもんめ」と記載（2026-12-31照合）。外で遊ぶ場合は保険料が1人25円。',
  },
  {
    slug: 'kameido-concert-bambini-2027',
    title: '東京シティ・フィルのコンサートバンビーニ〜0さいからのおんがくかい〜（亀戸）',
    lede: '東京シティ・フィルのメンバーの弦楽四重奏に、東京シティ・バレエ団の踊りが加わる0歳からの音楽会。約60分の公演が午前と午後の2回あります。モーツァルトやバッハのほか、みんなで楽しめる歌も予定されています。',
    category: 'show',
    startDate: '2027-02-23', endDate: '2027-02-23',
    venue: '亀戸文化センター カメリアホール', area: 'tokyo', city: '江東区',
    ageLabel: '0歳から',
    price: '一般1,500円、こども（0歳〜小学生）500円',
    officialUrl: 'https://www.kcf.or.jp/kameido/event/detail/?id=9876',
    hero: '/img/scenes/lesson-02.webp',
    tags: ['0歳から', 'コンサート', 'バレエ', '屋内'],
    note: '公式に「2027年2月23日( 火 )」、「11時30分 開演」、「14時00分 開演」と記載（2026-12-31照合）。',
  },
  {
    slug: 'kameido-heidi-musical-2027',
    title: '劇団東少 ミュージカル「アルプスの少女ハイジ」（亀戸）',
    lede: 'ふれあいこどもまつりの公演として上演される、ハイジとクララの物語のミュージカル。0歳から入場でき、2歳以下は膝の上なら無料です。午前11時からと午後2時30分からの2回で、どちらも2時間の枠が取られています。',
    category: 'show',
    startDate: '2027-03-20', endDate: '2027-03-20',
    venue: '亀戸文化センター カメリアホール', area: 'tokyo', city: '江東区',
    ageLabel: '0歳以上',
    price: '全席指定2,500円（2歳以下は膝上無料）',
    officialUrl: 'https://www.kcf.or.jp/kameido/event/detail/?id=9896',
    hero: '/img/scenes/book-03.webp',
    tags: ['ミュージカル', '0歳から', '観劇', '屋内'],
    note: '公式に「2027年3月20日( 土 )」、「11時00分 ~ 13時00分」、「14時30分 ~ 16時30分」と記載（2026-12-31照合）。当日券は300円増し。',
  },
  {
    slug: 'toyosu-oekaki-hiroba-2027-01',
    title: '豊洲シビックセンター 自由に描けるお絵描きひろば（1月24日）',
    lede: '建物の前に置かれた大きな専用ボードに、描いて消せるクレヨンで思いきりお絵描きができる屋外のひろば。予約はいらず、買い物の途中にも寄れます。雨や強風の日は中止。次の回は3月21日に予定されています。',
    category: 'workshop',
    startDate: '2027-01-24', endDate: '2027-01-24',
    venue: '豊洲シビックセンター', area: 'tokyo', city: '江東区',
    officialUrl: 'https://www.kcf.or.jp/toyosu/event/detail/?id=9417',
    hero: '/img/scenes/craft-01.webp',
    tags: ['お絵かき', '予約不要', '屋外'],
    note: '公式に「2027年1月24日( 日 )」、「2027年3月21日( 日 )」、「10時00分~15時00分」と記載（2026-12-31照合）。料金の記載なし。',
  },
  {
    slug: 'toyosu-dan-dance-2027',
    title: 'TOYOSUインクルーシブステージ「DAN!だん!ダンス」（豊洲）',
    lede: '和太鼓を打ちながら踊る5人組の舞台。障害の有無に関わらず楽しめるバリアフリー公演で、舞台の進行に手話通訳が入ります。開場中は出演者が太鼓を持って出迎えてくれます。年齢制限はなく、2歳以下は膝上無料です。',
    category: 'show',
    startDate: '2027-02-14', endDate: '2027-02-14',
    venue: '豊洲シビックセンターホール', area: 'tokyo', city: '江東区',
    ageLabel: '年齢制限なし',
    price: '一般1,000円（2歳以下は膝上無料）',
    officialUrl: 'https://www.kcf.or.jp/toyosu/event/detail/?id=9812',
    hero: '/img/scenes/lesson-06.webp',
    tags: ['和太鼓', 'ダンス', 'バリアフリー公演', '屋内'],
    note: '公式に「2027年2月14日( 日 )」、「14時00分」、「上演時間約90分(予定)」と記載（2026-12-31照合）。',
  },
  {
    slug: 'persimmon-oyako-fureai-concert',
    title: '親子のためのふれあいコンサート〜0歳からの音楽会（めぐろパーシモンホール・2027年）',
    lede: '東京ユニバーサル・フィルハーモニー管弦楽団が続けている、0歳から入れるオーケストラの音楽会。「美しく青きドナウ」「小さな世界」などの演奏に、指揮者体験のコーナーもあります。3歳未満は膝の上で聴けます。',
    category: 'show',
    startDate: '2027-03-20', endDate: '2027-03-20',
    venue: 'めぐろパーシモンホール 小ホール', area: 'tokyo', city: '目黒区',
    ageLabel: '0歳から',
    price: '2,500円（3歳未満は膝上可、当日券は500円増し）',
    officialUrl: 'https://www.persimmon.or.jp/performance/sponsored/2026122116481773185.html',
    hero: '/img/scenes/lesson-08.webp',
    tags: ['0歳から', 'オーケストラ', 'コンサート', '屋内'],
    recurring: 'annual',
    note: '公式に「2027年3月20日(土)」、「10:30開場/11:00開演」、「14:00開場/14:30開演」と記載（2026-12-31照合）。発売は1/19 10:00から。',
  },
  {
    slug: 'puk-mori-no-henasoru-2027',
    title: '人形劇団プーク「もりのへなそうる／ふしぎな箱」',
    lede: '新宿駅南口から歩いて8分の人形劇場で上演される、渡辺茂男の童話が原作の人形劇。てつたとみつやが、森の大きな卵から生まれた「へなそうる」と出会います。形が次々に変わる「ふしぎな箱」との2本立てで約80分。',
    category: 'show',
    startDate: '2027-02-06', endDate: '2027-02-23',
    venue: 'プーク人形劇場', area: 'tokyo', city: '渋谷区',
    price: '一般4,000円（3歳以上均一）',
    officialUrl: 'https://www.puk.jp/watch/henahako27/',
    tags: ['人形劇', '観劇', '絵本・童話', '屋内'],
    note: '公式に「2027年 2月6日〜2月23日」、「2月23日(火)10:30」、「2月11日(木)10:30/14:00」と記載（2026-12-31照合）。公演日は2/6・7・11・20・21・23。平日の公演はない。',
  },
  {
    slug: 'hokutopia-arashi-no-yoruni-2027',
    title: 'to R mansion「あらしのよるに」（北とぴあ）',
    lede: '絵本『あらしのよるに』を、影や光、サーカスの技で見せる舞台。オオカミのガブとヤギのメイの友情の物語です。11時の回は0歳から入れて、2歳以下は膝上無料。15時の回には有料の託児があり、上の子だけ観る使い方もできます。',
    category: 'show',
    startDate: '2027-02-20', endDate: '2027-02-20',
    venue: '北とぴあ つつじホール', area: 'tokyo', city: '北区',
    ageLabel: '11時の回は0歳から',
    price: '一般3,500円、高校生以下1,500円',
    officialUrl: 'https://www.kitabunka.or.jp/event/27356/',
    tags: ['絵本', '観劇', 'サーカス', '0歳から'],
    note: '公式に「2027年 02月20日(土) 11:00開演」、「2027年 02月20日(土) 15:00開演」、「一般3,500円 高校生以下1,500円」と記載（2026-12-31照合）。',
  },
  {
    slug: 'setagaya-pt-hirake-ehon-2027-02',
    title: '世田谷パブリックシアター 絵本読み聞かせワークショップ「ひらけ！絵本」（2月）',
    lede: '絵本の読み聞かせを聞き、声を出したり体を動かしたりして物語に入っていく参加型の会。0〜2歳向けは午前、3〜6歳向けは午後で、各回10組ほど。終わったあと45分は、おしゃべりや休憩に使える時間も用意されています。',
    category: 'reading',
    startDate: '2027-02-23', endDate: '2027-02-23',
    venue: '世田谷文化生活情報センター ワークショップルームB（キャロットタワー4階）', area: 'tokyo', city: '世田谷区',
    ageLabel: '0〜6歳（未就学児）',
    price: '保護者と2人1組 1,000円',
    officialUrl: 'https://setagaya-pt.jp/programs/37744/',
    tags: ['読み聞かせ', '0歳から', '未就学児', '屋内'],
    note: '公式に「2027/2/23(火・祝)10:30~11:15」、「2027/2/23(火・祝)15:00~15:45」、「A:0~2歳向け」と記載（2026-12-31照合）。受付は1/4から先着順。',
  },
  {
    slug: 'chofu-arashi-no-yoruni-genga-2027',
    title: '原画で楽しむ「新あらしのよるに」（調布市文化会館たづくり）',
    lede: 'オオカミのガブとヤギのメイに、小リスのポイが加わった新シリーズの絵本原画展。入場は無料です。小さな子連れがゆっくり見られる「BABY&KIDS TIME!」や、色紙でガブとメイを立体に作るワークショップの日もあります。',
    category: 'other',
    startDate: '2027-02-04', endDate: '2027-03-22',
    venue: '調布市文化会館たづくり', area: 'tokyo', city: '調布市',
    price: '無料',
    officialUrl: 'https://www.chofu-culture-community.org/events/archives/43355',
    tags: ['絵本', '原画展', '入場無料', '屋内'],
    note: '公式に「2027年2月4日(木) 〜 2027年3月22日(月)」、「2月13日(土)~16日(火)・3月15日(月)、16日(火)」、「10:00~18:00」と記載（2026-12-31照合）。休館日は2/13〜16、3/15・16。工作は小学生以上（大人も可）で参加費100円。',
  },
  {
    slug: 'chofu-otomic-hajimete-concert-2027',
    title: 'はじめてのコンサート「おとみっくと音の旅」（調布市文化会館たづくり）',
    lede: '手をたたいたり踊ったりしながら、アイルランドの曲やタンゴなど世界の音楽を聴く参加型のコンサート。約45分で、演奏中の出入りもできます。ベビーカー置き場、授乳室、おむつ替えコーナーがあると公式に案内されています。',
    category: 'show',
    startDate: '2027-03-20', endDate: '2027-03-20',
    venue: '調布市文化会館たづくり', area: 'tokyo', city: '調布市',
    ageLabel: '0歳から',
    price: '一般2,000円、小学生以下500円（2歳以下は膝上無料）',
    officialUrl: 'https://www.chofu-culture-community.org/events/archives/43486',
    tags: ['0歳から', 'コンサート', '参加型', '屋内'],
    note: '公式に「2027年3月20日(土)」、「開場 10:30 開演 11:00」、「約45分(休憩なし)」と記載（2026-12-31照合）。一般発売は1/15から。',
  },
  {
    slug: 'melolin-winter-concert-sengawa-2027',
    title: 'おやこで楽しむ メロリン ウィンターコンサートin仙川',
    lede: '生演奏と絵本の読み聞かせを組み合わせた、仙川の冬の親子コンサート。クラシックから冬の童謡まで続く60分で、子どもが参加するミニコーナーもあります。朝10時15分の開演なので、お昼前には終わります。',
    category: 'show',
    startDate: '2027-01-09', endDate: '2027-01-09',
    venue: '調布市せんがわ劇場', area: 'tokyo', city: '調布市',
    ageLabel: '0歳から',
    price: '大人 前売2,200円・当日2,500円、3歳〜小学生1,000円、0〜2歳500円',
    officialUrl: 'https://www.chofu-culture-community.org/events/archives/43734',
    tags: ['コンサート', '読み聞かせ', '0歳から', '屋内'],
    note: '公式に「2027年1月9日(土)」、「開演:10:15」、「60分公演」と記載（2026-12-31照合）。',
  },
  {
    slug: 'aprico-hansel-gretel-2027',
    title: 'オペレッタ「ヘンゼルとグレーテル」（大田区民ホール・アプリコ）',
    lede: 'フンパーディンクの歌劇を、小さい子にもわかるように日本語の短い版にした公演。プロのオペラ歌手が歌い、伴奏はピアノにハープと打楽器が加わります。午前と午後の2回。3歳未満は入れないので、下の子の預け先に注意を。',
    category: 'show',
    startDate: '2027-01-17', endDate: '2027-01-17',
    venue: '大田区民ホール・アプリコ 小ホール', area: 'tokyo', city: '大田区',
    ageLabel: '3歳以上',
    price: '全席自由1,500円',
    officialUrl: 'https://www.ota-bunka.or.jp/event/list/detail?115453',
    tags: ['オペラ', '観劇', '屋内'],
    note: '公式に「令和9年1月17日(日)」、「開演/11:30」、「開演/14:30」と記載（2026-12-31照合）。',
  },
  {
    slug: 'hachioji-akachan-chakachaka-concert-2027',
    title: '赤ちゃんチャカチャカコンサート（八王子市南大沢文化会館）',
    lede: '寝ても泣いても、途中で出入りしても大丈夫とうたう、赤ちゃん連れのためのコンサート。「さんぽ」や「白鳥」などをソプラノ、チェロなどの生演奏で聴けます。未就学児は無料で、ベビーカーも預かってもらえます。',
    category: 'show',
    startDate: '2027-02-13', endDate: '2027-02-13',
    venue: '八王子市南大沢文化会館', area: 'tokyo', city: '八王子市',
    ageLabel: '0歳から',
    price: '一般2,000円、小学生500円、未就学児無料',
    officialUrl: 'https://www.hachiojibunka.or.jp/minami/?post_type=eventinfo&p=9735',
    hero: '/img/scenes/lesson-08.webp',
    tags: ['赤ちゃん', 'コンサート', '未就学児無料', '屋内'],
    note: '公式に「2027年 02月13日(土)」、「開演11:00(開場10:30)」、「開演14:00(開場13:30)」と記載（2026-12-31照合）。',
  },
  {
    slug: 'kodaira-kimi-no-asobiba-2027',
    title: 'きみのあそびば〜新春！こだいらで初遊び！〜（小平市）',
    lede: '高校生から社会人までの若者チームが考えた、一日だけの遊び場。ダンボール工作やハイハイレース、おやつ屋台、ミッションつきの鬼ごっこが並びます。赤ちゃんの出番もあるのがうれしいところ。雨の日は屋内だけで開かれます。',
    category: 'other',
    startDate: '2027-01-16', endDate: '2027-01-16',
    venue: '大沼地域センター・大沼地域センター公園', area: 'tokyo', city: '小平市',
    officialUrl: 'https://www.city.kodaira.tokyo.jp/event/131/131192.html',
    tags: ['遊び場', 'ハイハイレース', '工作', '市の行事'],
    note: '公式に「令和9年1月16日(土曜)11時00分~16時30分」、「雨天の場合は大沼地域センターのみ」、「ダンボール工作、ハイハイレース、おやつ屋台」と記載（2026-12-31照合）。料金の記載なし。',
  },
  {
    slug: 'triton-lobby-yochiyochi-concert',
    title: '0〜3歳児のためのロビーでよちよちコンサート（第一生命ホール・2027年2月）',
    lede: '晴海の第一生命ホールのロビーで、ピアノ三重奏とソプラノを間近に聴く45分。50回目の開催で、鈴やタンバリンなど音の鳴るおもちゃを持っていけます。各回25席と少人数。授乳室とおむつ替えのスペースもあります。',
    category: 'show',
    startDate: '2027-02-04', endDate: '2027-02-05',
    venue: '第一生命ホール', area: 'tokyo', city: '中央区',
    ageLabel: '0〜3歳',
    price: '親子席（0〜3歳児1名と大人1名）1,000円',
    officialUrl: 'https://www.triton-arts.net/ja/concert/2027/02/04/4436/',
    hero: '/img/scenes/lesson-05.webp',
    tags: ['0歳から', 'コンサート', '赤ちゃん', '屋内'],
    note: '公式に「第50回 ロビーでよちよちコンサート」、「2027年2月4日(木)」、「2027年2月5日(金)」と記載（2026-12-31照合）。',
  },
  {
    slug: 'triton-velveteen-rabbit-2027',
    title: '「音楽と絵本」コンサート「ビロードのうさぎ」（第一生命ホール）',
    lede: '絵本『ビロードのうさぎ』を大きなスクリーンに映し、中嶋朋子さんの朗読とバイオリン、ピアノの生演奏で味わう公演。前半は「トイ・ストーリー」の曲なども並びます。入場は4歳から。0〜3歳には有料の託児があります。',
    category: 'show',
    startDate: '2027-02-23', endDate: '2027-02-23',
    venue: '第一生命ホール', area: 'tokyo', city: '中央区',
    ageLabel: '4歳以上',
    price: '大人2,500円、小学生と4〜6歳1,500円',
    officialUrl: 'https://www.triton-arts.net/ja/concert/2027/02/23/4439/',
    tags: ['絵本', 'コンサート', '朗読', '屋内'],
    note: '公式に「2027年2月23日(火)」、「14:00開演(13:30開場/15:30終演予定)」、「中嶋朋子(朗読)」と記載（2026-12-31照合）。',
  },
  {
    slug: 'ariake-garden-thanks-mama-forum-2027-02',
    title: '有明ガーデン「Thanksママフォーラム」（2027年2月）',
    lede: '赤ちゃんのいる家庭と妊娠中の家庭に向けた、有明ガーデンの子育てイベント。ハイハイレースやワークショップ、育児用品のブース、スタンプラリーがあります。来場無料ですが、東京ガーデンシアター会場は事前の申し込みが必要です。',
    category: 'other',
    startDate: '2027-02-02', endDate: '2027-02-03',
    venue: '有明ガーデン', area: 'tokyo', city: '江東区',
    price: '来場無料（一部有料の催しあり）',
    officialUrl: 'https://ariake.shopping-sumitomo-rd.com/event/5896/',
    hero: '/img/scenes/indoor-play-06.webp',
    tags: ['赤ちゃん', 'ハイハイレース', '子育てイベント', '屋内'],
    note: '公式に「2027年2月2日(火)・3日(水) 10:00~16:30」、「来場無料」、「ハイハイレース、ワークショップ」と記載（2026-12-31照合）。ハイハイレースの受付は1月中旬開始予定。',
  },
  {
    slug: 'ariake-garden-kodomo-ennichi-2027-01',
    title: '有明ガーデン「冬のこども縁日」（2027年1月）',
    lede: '有明ガーデンの2階広場に、射的や輪投げ、スーパーボールすくい、ヨーヨー釣りが並ぶ屋内の縁日。寒い日や雨の日でも遊べて、わたあめやお面もあります。1回300円からで、支払いは現金だけなので小銭の用意を。',
    category: 'seasonal',
    startDate: '2027-01-08', endDate: '2027-01-15',
    venue: '有明ガーデン', area: 'tokyo', city: '江東区',
    price: '300円〜（現金のみ）',
    officialUrl: 'https://ariake.shopping-sumitomo-rd.com/event/6111/',
    hero: '/img/scenes/indoor-play-02.webp',
    tags: ['縁日', 'ヨーヨー釣り', '屋内', '雨の日'],
    note: '公式に「2027.1.8 (金) 2027.1.15 (金)」、「10:00~21:00 (最終日のみ18:00まで)」、「モール2F 中央吹抜広場」と記載（2026-12-31照合）。',
  },
  {
    slug: 'la-folle-journee-tokyo',
    title: 'ラ・フォル・ジュルネ TOKYO（2027年）',
    lede: '大型連休の3日間、朝から晩までクラシックの公演が続く音楽祭。有料の公演のほか、無料のコンサートやワークショップ、食べ物と買い物のエリアもあり、赤ちゃんからと公式にうたわれています。2027年の題材はベートーヴェンからマーラーへ。',
    category: 'other',
    startDate: '2027-05-02', endDate: '2027-05-04',
    venue: '東京国際フォーラム', area: 'tokyo', city: '千代田区',
    price: '公演により異なる（無料公演あり）',
    officialUrl: 'https://www.lfj.jp/',
    hero: '/img/scenes/lesson-02.webp',
    tags: ['音楽祭', 'クラシック', '大型連休', '無料公演あり'],
    recurring: 'annual',
    note: '公式に「2027年5月2日(日)から5月4日(火・祝)」、「赤ちゃんからクラシック通まで」、「無料コンサート」と記載（2026-12-31照合）。公演プログラムの発表は2027年2月上旬の予定。',
  },
  {
    slug: 'nakazato-kyodonomori-yacho-2026',
    title: '中里郷土の森 企画展「じっくり観察！ねりまの野鳥」',
    lede: '練馬区の緑地にある施設の、参加して楽しむ野鳥の展示。鳥を見つけてカードを集めたり、くちばしや羽根のひみつを遊びながら知ったりできます。解説員と近くの緑地へ鳥を探しに行く日は1月23日、2月6日、2月20日です。',
    category: 'other',
    startDate: '2026-12-02', endDate: '2027-03-01',
    venue: '中里郷土の森', area: 'tokyo', city: '練馬区',
    price: '無料',
    officialUrl: 'https://nakazato.ces-net.jp/pg6414908.html',
    hero: '/img/scenes/seasonal-05.webp',
    tags: ['野鳥', '自然観察', '無料', '企画展'],
    note: '公式に「2026年12月2日(水) ~ 2027年3月1日(月)」、「参加費:無料」、「カードをもらって集めよう」と記載（2026-12-31照合）。観察の会は9:30〜10:30、各回15名の先着順、未就学児は保護者同伴。',
  },
  {
    slug: 'hamura-yutorogi-oshogatsu-2027',
    title: 'ゆとろぎでお正月を遊ぼう！（羽村市・2027年）',
    lede: '羽村市のゆとろぎで、書初めや羽根つき、こま回しを試せる新年の催し。正午からはお囃子と獅子舞、南京玉すだれなどの邦楽サロンコンサートもあります。無料で、有料なのはお茶をいただく初釜（500円）だけです。',
    category: 'seasonal',
    startDate: '2027-01-10', endDate: '2027-01-10',
    venue: 'プリモホールゆとろぎ（羽村市生涯学習センター）', area: 'tokyo', city: '羽村市',
    price: '無料（初釜のみ500円）',
    officialUrl: 'https://www.city.hamura.tokyo.jp/0000021311.html',
    hero: '/img/scenes/seasonal-05.webp',
    tags: ['お正月', '昔遊び', '獅子舞', '無料'],
    note: '公式に「令和9年1月10日(日曜日)午前11時から午後2時」、「正午から午後1時」、「羽根つき・コマまわし」と記載（2026-12-31照合）。',
  },
  {
    slug: 'tobunkaikan-hajimemashite-kinkan-2027-01',
    title: '東京文化会館ミュージック・ワークショップ「はじめましてクラシック〜金管五重奏〜」（台東区）',
    lede: 'テューバやトランペットなど金管五重奏の音を聴きながら、体を動かして楽しむ45分の参加型コンサート。入れるのは生後6か月から6歳の未就学児とその家族で、1人550円です。授乳とおむつ替えの場所も用意されます。',
    category: 'show',
    startDate: '2027-01-23', endDate: '2027-01-23',
    venue: '台東区生涯学習センター ミレニアムホール', area: 'tokyo', city: '台東区',
    ageLabel: '6か月〜6歳（未就学児）',
    price: '1人550円',
    officialUrl: 'https://www.t-bunka.jp/stage/33576/',
    hero: '/img/scenes/lesson-08.webp',
    tags: ['赤ちゃん', 'コンサート', '参加型', '屋内'],
    note: '公式に「2027年1月23日(土)14:30~15:15」、「台東区生涯学習センター ミレニアムホール」、「6か月~6歳[未就学児]」と記載（2026-12-31照合）。',
  },
  {
    slug: 'tobunkaikan-musica-piccola-2027-01',
    title: '東京文化会館ミュージック・ワークショップ「ムジカ・ピッコラ」（葛飾区）',
    lede: 'マエストロと一緒に音楽会を作り上げる、子ども1人と大人1人の組で参加するワークショップ。1回目は3〜4歳、2回目は5歳から小学生と、年齢で回が分かれています。動きやすい服で、受付の時間に余裕をもって。',
    category: 'workshop',
    startDate: '2027-01-17', endDate: '2027-01-17',
    venue: 'かつしかシンフォニーヒルズ アイリスホール', area: 'tokyo', city: '葛飾区',
    ageLabel: '3歳〜小学生（回ごとに対象が違う）',
    price: '2名券（子ども1名と大人1名）1,100円',
    officialUrl: 'https://www.t-bunka.jp/stage/33574/',
    hero: '/img/scenes/lesson-05.webp',
    tags: ['音楽', 'ワークショップ', '親子参加', '屋内'],
    note: '公式に「2027年1月17日(日)」、「10:30~11:15」、「12:00~12:45」と記載（2026-12-31照合）。',
  },
  {
    slug: 'tobunkaikan-tachikawa-workshop-2027-02',
    title: '東京文化会館ミュージック・ワークショップ in 立川 2027',
    lede: '立川の市民会館で2日間開かれる、年齢別の音楽ワークショップ。6日はラテンのリズムで遊ぶ回が6〜18か月、19〜35か月、3〜6歳に分かれ、7日は世界の音楽をめぐる3歳からの回があります。歩く前の赤ちゃんも参加できます。',
    category: 'workshop',
    startDate: '2027-02-06', endDate: '2027-02-07',
    venue: 'たましんRISURUホール', area: 'tokyo', city: '立川市',
    ageLabel: '6か月〜（回ごとに対象が違う）',
    price: '2名券1,100円、3名券1,650円',
    officialUrl: 'https://www.t-bunka.jp/stage/34216/',
    hero: '/img/scenes/lesson-02.webp',
    tags: ['音楽', 'ワークショップ', '赤ちゃん', '屋内'],
    note: '公式に「in 立川 2027」、「2027年2月6日(土)」、「6~18か月」と記載（2026-12-31照合）。7日の回は公式の別ページ（/stage/34218/）で確認。',
  },
  {
    slug: 'tobunkaikan-sound-world-2027-03',
    title: '東京文化会館ミュージック・ワークショップ「サウンドワールド」（文京区）',
    lede: 'ルナとソルという案内役に連れられて「音の世界」へ行く、2歳までの子のための音楽ワークショップ。1回目は6〜18か月、2回目は19〜35か月が対象です。平日の開催で、授乳とおむつ替えの場所も用意されます。',
    category: 'workshop',
    startDate: '2027-03-05', endDate: '2027-03-05',
    venue: '文京シビックホール 小ホール', area: 'tokyo', city: '文京区',
    ageLabel: '6〜35か月',
    price: '2名券1,100円、3名券1,650円',
    officialUrl: 'https://www.t-bunka.jp/stage/33577/',
    hero: '/img/scenes/lesson-05.webp',
    tags: ['音楽', '赤ちゃん', 'ワークショップ', '屋内'],
    note: '公式に「2027年3月5日(金)」、「11:00~11:45」、「12:30~13:15」と記載（2026-12-31照合）。',
  },
  {
    slug: 'showa-kinen-donguri-craft-2027',
    title: '国営昭和記念公園 こどもの森クラフト教室「ドングリクラフト」（1〜3月）',
    lede: '園内で拾ったドングリや木の実を使って、置き物を作る工作教室。開くのは土日祝日だけで、第3土曜と第3日曜は休みです。1回300円で当日先着順、部屋に入れるのは9名まで。作るのは子ども本人で、保護者は外で待ちます。',
    category: 'workshop',
    startDate: '2027-01-09', endDate: '2027-03-28',
    venue: '国営昭和記念公園', area: 'tokyo', city: '立川市',
    price: '300円（入園料別）',
    officialUrl: 'https://www.showakinen-koen.jp/event/45900/',
    tags: ['工作', 'ドングリ', '土日祝', '当日受付'],
    note: '公式に「1月9(土)~3月28日(日)の土日祝日」、「第3土曜日と第3日曜日を除く」、「10:30~11:30」と記載（2026-12-31照合）。ページに年の記載はないが、公式のイベント一覧に令和9年1月の催しと並び、曜日が2027年と合う。',
  },
  {
    slug: 'takahata-fudoson-setsubun',
    title: '高幡不動尊 節分豆撒式・だるま市（2027年）',
    lede: '日野市の高幡不動尊で2月3日に行われる節分の豆まき。同じ日の予定に、だるま市も並んでいます。2027年の節分は水曜日。豆まきの時刻は公式にまだ出ていないため、行く前にお寺の案内を確かめてください。',
    category: 'seasonal',
    startDate: '2027-02-03', endDate: '2027-02-03',
    venue: '高幡不動尊', area: 'tokyo', city: '日野市',
    officialUrl: 'https://www.takahatafudoson.or.jp/',
    hero: '/img/scenes/seasonal-09.webp',
    tags: ['節分', '豆まき', 'お寺', 'だるま市'],
    recurring: 'annual',
    note: '公式に「2027年2月の予定」、「節分豆撒式」、「だるま市」と記載（2026-12-31照合）。',
  },
  {
    slug: 'ikegami-honmonji-setsubun',
    title: '池上本門寺 節分追儺式（2027年）',
    lede: '大田区の池上本門寺で2月3日に行われる節分の法要と豆まき。福男・福女が裃姿で練り歩き、特設の大舞台から豆をまきます。芸能やスポーツの関係者も参列する予定で、安全のため境内に入れない場合があると案内されています。',
    category: 'seasonal',
    startDate: '2027-02-03', endDate: '2027-02-03',
    venue: '池上本門寺', area: 'tokyo', city: '大田区',
    officialUrl: 'https://honmonji.jp/news/schedule.html',
    hero: '/img/scenes/seasonal-09.webp',
    tags: ['節分', '豆まき', 'お寺', '屋外'],
    recurring: 'annual',
    note: '公式に「2月3日(水)」、「節分追儺式」、「特設大舞台より豆をまきます」と記載（2026-12-31照合）。公式の「今後の予定」に令和九年の初詣と並んで「2月3日(水)」と記載。時刻は記載なし。',
  },
  {
    slug: 'daijoin-jingannawa',
    title: '大乗院「じんがんなわ」奉納（足立区・2027年）',
    lede: 'わらで編んだ全長6メートル以上の大蛇を、お寺のイチョウの木に奉納する足立区の行事。前の年の大蛇を燃やし、その灰を新しい大蛇の目に入れて受け継ぎます。500年以上続くとされる行事を、午前中に間近で見られます。',
    category: 'matsuri',
    startDate: '2027-01-11', endDate: '2027-01-11',
    venue: '大乗院', area: 'tokyo', city: '足立区',
    officialUrl: 'https://www.city.adachi.tokyo.jp/hodo/20261225.html',
    hero: '/img/scenes/seasonal-05.webp',
    tags: ['伝統行事', 'お寺', 'お正月', '屋外'],
    recurring: 'annual',
    note: '公式に「1月11日(月曜日・祝日)9時〜12時」、「足立区西保木間2-14-5」、「全長6メートル以上」と記載（2026-12-31照合）。',
  },
  {
    slug: 'futako-tamagawa-winter-birdwatching-2027',
    title: '二子玉川ライズ 多摩川生きもの観察会〜冬のバードウォッチング〜',
    lede: '二子玉川ライズの屋上庭園のスタッフや水辺の楽校の講師と、まわりに飛んでくる冬の鳥を探す2時間。双眼鏡は貸してもらえます。安全のためベビーカーでは参加できません。申し込みは1月4日10時からで、定員になり次第締め切り。',
    category: 'other',
    startDate: '2027-01-23', endDate: '2027-01-23',
    venue: '二子玉川ライズ', area: 'tokyo', city: '世田谷区',
    officialUrl: 'https://www.rise.sc/eventnews/detail/261222_2.html',
    hero: '/img/scenes/seasonal-05.webp',
    tags: ['野鳥', '自然観察', '要予約', '屋外'],
    note: '公式に「2027年1月23日(土) 10時~12時(雨天順延)」、「ベビーカーのお客様はご参加いただけません」、「双眼鏡をお貸しします」と記載（2026-12-31照合）。雨天などの場合は翌1/24に順延。料金の記載なし。',
  },
  {
    slug: 'kagaku-gijutsukan-okinawa-sango-2027-01',
    title: '科学技術館「おきなわサンゴ工作」（2027年1月）',
    lede: 'サンゴや貝がら、琉球ガラスのかけらを好きなだけ使って、フォトフレームなどを飾りつける工作。約30分で、作りながらサンゴの生き方も教わります。1日7回あり各回10名。予約が優先ですが、空きがあれば当日も参加できます。',
    category: 'workshop',
    startDate: '2027-01-10', endDate: '2027-01-11',
    venue: '科学技術館', area: 'tokyo', city: '千代田区',
    price: '2,750円〜（入館料別）',
    officialUrl: 'https://www.jsf.or.jp/event/okinawa-sango-202701.html',
    tags: ['科学館', '工作', '屋内'],
    note: '公式に「2027年1月4日,5日,10日,11日,31日」、「2027年1月10日(日)~1月11日(月・成人の日)」、「約30分」と記載（2026-12-31照合）。1/4・5・31にも開催。',
  },
  {
    slug: 'kagaku-gijutsukan-sango-kaiga-2027-01-31',
    title: '科学技術館 絵画教室体験「きらめくサンゴの世界」（1月31日）',
    lede: '水彩筆ペンで海の生き物を描き、琉球ガラスや貝がらも貼って、木の額に入った小さな作品に仕上げる教室。5歳からで各回6名と少人数です。整理券は当日の朝9時45分から先着順で配られます。汚れてもよい服で。',
    category: 'workshop',
    startDate: '2027-01-31', endDate: '2027-01-31',
    venue: '科学技術館', area: 'tokyo', city: '千代田区',
    ageLabel: '5歳以上',
    price: '3,300円（入館料別）',
    officialUrl: 'https://www.jsf.or.jp/event/okinawa-sangokaiga-202701.html',
    hero: '/img/scenes/craft-01.webp',
    tags: ['科学館', 'お絵かき', '屋内'],
    note: '公式に「2027年01月11日,31日」、「10:15~11:00」、「14:15~15:00」と記載（2026-12-31照合）。1/11にも開催。',
  },
  {
    slug: 'fuchu-kyodonomori-hamaguri-ohinasama-2027',
    title: '府中市郷土の森博物館 梅まつり手作り工房「ハマグリで作るおひなさま」',
    lede: '梅の季節の府中市郷土の森博物館で、ハマグリの貝がらを使ったおひなさまを手作りする日。予約はいらず、当日の先着順で材料がなくなると終わりです。3月7日には、まゆを使った梅のブローチ作りも予定されています。',
    category: 'workshop',
    startDate: '2027-02-21', endDate: '2027-02-21',
    venue: '府中市郷土の森博物館', area: 'tokyo', city: '府中市',
    price: '400円（入場料別）',
    officialUrl: 'https://www.fuchu-cpf.or.jp/museum/event/1000080/1001493.html',
    hero: '/img/scenes/craft-03.webp',
    tags: ['ひなまつり', '工作', '梅', '博物館'],
    note: '公式に「2027年2月21日(日曜日)」、「ハマグリで作るおひなさま」、「マユで作る梅のブローチ」と記載（2026-12-31照合）。',
  },
  {
    slug: 'hamura-zoo-hamuzu-jinja-2027',
    title: '羽村市動物公園「はむずー神社」（2027年）',
    lede: '羽村市動物公園（ヒノトントンZOO）に、ひつじ年の1月だけ現れる小さな神社。スタディールームで1月31日までお参りでき、来園者から集まった写真の展示も予定されています。手作りグッズの社務所は1月3日までです。',
    category: 'seasonal',
    startDate: '2027-01-02', endDate: '2027-01-31',
    venue: '羽村市動物公園', area: 'tokyo', city: '羽村市',
    officialUrl: 'https://www.hamurazoo.jp/event/detail.html?CN=451010',
    hero: '/img/scenes/zoo-01.webp',
    tags: ['動物園', 'お正月', 'ひつじ年'],
    note: '公式に「参拝可能期間・2027年01月02日~31日」、「社務所・2027年01月02日(土)、03日(日)」、「スタディールーム」と記載（2026-12-31照合）。入園料は別。',
  },
  {
    slug: 'machikado-kodomo-bijutsuten-2027',
    title: '第21回まちかどこども美術展 受賞作品展（Echika池袋ギャラリー）',
    lede: '2026年11月の子どもの公募展の受賞作を、副都心線池袋駅の通路にあるギャラリーで見られる展示。絵を手がけた片山なのあさんの、かわいいキャラクターも一緒に並びます。観覧は無料。電車でのお出かけに組み合わせられます。',
    category: 'other',
    startDate: '2026-12-26', endDate: '2027-01-28',
    venue: 'Echika池袋ギャラリー', area: 'tokyo', city: '豊島区',
    price: '無料',
    officialUrl: 'https://www.toshima-mirai.or.jp/tabid216.html?pdid1=3683',
    hero: '/img/scenes/craft-01.webp',
    tags: ['子どもの絵', '無料', '駅', '屋内'],
    note: '公式に「2026年12月26日(土曜)から2027年1月28日(木曜)」、「Echika池袋ギャラリー」、「副都心線池袋駅構内」と記載（2026-12-31照合）。',
  },
  {
    slug: 'tenbou-park-orange-garden-2026',
    title: 'サンシャイン60展望台 てんぼうパーク「オレンジガーデン」',
    lede: '海抜251メートルの展望台が、みかん色の飾りに染まる冬の催し。人工芝の広場にみかんの当たる抽選機が置かれ、こたつでみかんを楽しめる場所もできます。パネルシアターや、みかんの香りの入浴剤作りなどの日もあります。',
    category: 'seasonal',
    startDate: '2026-12-03', endDate: '2027-02-14',
    venue: 'サンシャイン60展望台 てんぼうパーク', area: 'tokyo', city: '豊島区',
    officialUrl: 'https://co.sunshinecity.co.jp/press-room/news-release/2026-11-19-2.html',
    hero: '/img/scenes/observatory-01.webp',
    tags: ['展望台', '人工芝', '屋内', '冬'],
    note: '公式に「12 月 3 日(木)~ 2027 年 2 月 14 日(日)」、「海抜251m」、「人工芝」と記載（2026-12-31照合）。',
  },
];

/**
 * 公開イベント配列 = 手動キュレーション（BASE_EVENTS）＋
 * 管理画面「新規イベント」で作成したイベント（events-extra.json）。
 * slug が重複する場合は BASE_EVENTS（手動キュレーション）を優先する。
 */
export const EVENTS: EventEntry[] = (() => {
  const baseSlugs = new Set(BASE_EVENTS.map((e) => e.slug));
  const extra = (EVENTS_EXTRA as EventEntry[]).filter(
    (e) => e && e.slug && !baseSlugs.has(e.slug),
  );
  return [...BASE_EVENTS, ...extra];
})();

/* ==========================================================================
   ヘルパー関数
   ========================================================================== */

function todayString(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDays(date: string, days: number): string {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * 全イベントに event-overrides.json をマージして返す。
 * 各 helper はこの関数経由でデータを取るので、admin の編集が全画面で反映される。
 *
 * 動的import を使うのは循環依存を避けるため。
 */
function getMergedEvents(ovMap?: EventOverridesMap): EventEntry[] {
  const overrides = ovMap ?? BUNDLED_EVENT_OVERRIDES;
  return EVENTS.map((e) => {
    const ov = overrides[e.slug];
    return ov ? { ...e, ...ov } : e;
  });
}

/** すでに会期が終了したイベントか（endDate < 今日）。 */
export function isEventEnded(e: EventEntry): boolean {
  return e.endDate < todayString();
}

/** 読者の体験の口コミを入れる KV のキー（lib/reviews.ts の spotId 欄に入れる。スポットの slug とぶつからないよう接頭辞を付ける） */
export function eventReviewKey(slug: string): string {
  return `event:${slug}`;
}

/** 運営者の訪問記録で、記録した項目の数（行った年齢を除く。覚えていない項目は数えない） */
function visitedNoteCount(e: EventEntry): number {
  const r = e.kidReport;
  if (!r || r.source !== 'visited') return 0;
  return [r.strollerNote, r.crowdNote, r.diaperNote, r.stayNote, r.cautionNote].filter(
    (v) => typeof v === 'string' && v.trim().length > 0,
  ).length;
}

/** 運営者が子連れで行った記録が、索引に出せるだけある（記録した項目が3つ以上） */
export function hasVisitedReport(e: EventEntry): boolean {
  return visitedNoteCount(e) >= 3;
}

/** 前回までの記録の事実の件数（出典URLと確認日がそろったものだけ数える） */
export function pastRecordFactCount(e: EventEntry): number {
  return (e.pastRecords ?? []).reduce(
    (n, r) => n + r.facts.filter((f) => f.text.trim() && /^https?:\/\//.test(f.sourceUrl) && f.checkedAt).length,
    0,
  );
}

/** 主催者の回答の項目数 */
export function organizerAnswerCount(e: EventEntry): number {
  return (e.organizerAnswers?.items ?? []).filter((i) => i.text.trim()).length;
}

/**
 * 前回の記録で索引に出してよいイベント（段階公開）。前回の記録はすべてのページに表示するが、
 * 索引に出すのはこの一覧にあるものだけ。第1便（2026-12-16 公開）の表示とクリック率を
 * 28日見てから、次の便をここに足す。
 */
export const PAST_RECORD_INDEX_SLUGS: ReadonlySet<string> = new Set([
  // 第1便（2026-12-13 照合）
  'chichibu-sakura-cherry',
  'midtown-ice-rink-2026',
  'futako-tamagawa-rise-skate-garden-2026',
  'yokohama-dezome-2027',
  'kasai-aquarium-oshogatsu-2027',
  'tokyo-zoo-nazomeguri-2027',
  'kodomonokuni-field-game-fuyu-2026',
  'funabashi-andersen-tulip-matsuri-2027',
  'tama-zoo-eto-hitsuji-2027',
  'shonan-no-hoseki-2026',
]);

/** 索引に出すのに要る、承認済みの読者の体験の件数 */
export const EVENT_INDEX_MIN_READER_REPORTS = 2;

/**
 * イベント詳細ページを検索の索引に出すか（2026-12-13）。公式の情報の言い換えだけのページは出さず、
 * 実際に行った記録・主催者の回答・出典つきの前回の記録があるページだけを出す。
 *
 * 二層の設計: 件数は一覧（/events・トップ・スポットの周辺イベント枠）に全部載せて数え、
 * 詳細ページは**ほかに無い一次情報（実際に行った人の体験・主催者の回答・出典つきの前回の記録）があるものだけ**索引に出す。公式の日程・会場・料金の
 * 言い換えだけのページは noindex（ページ自体は残し、一覧と内部リンクからは読める）。
 *
 * - 営業終了（closed）は出さない。
 * - 一次情報 = 次のどれか。運営者の訪問記録（記録した項目が3つ以上）／承認済みの読者の体験が2件以上／
 *   主催者への問い合わせの回答が3項目以上／前回までの記録が出典つきで3件以上（2026-12-13 追加）。
 * - 会期が終わったら出さない。ただし毎年開く行事（recurring: 'annual'）で体験があるものは
 *   体験が次の回にも役立つので、終了後も出し続ける（年をまたいで評価を積む）。
 */
export function isEventIndexable(e: EventEntry, approvedReaderReports = 0): boolean {
  if (e.closed) return false;
  const experienced =
    hasVisitedReport(e) ||
    approvedReaderReports >= EVENT_INDEX_MIN_READER_REPORTS ||
    organizerAnswerCount(e) >= 3 ||
    (pastRecordFactCount(e) >= 3 && PAST_RECORD_INDEX_SLUGS.has(e.slug));
  if (!experienced) return false;
  if (isEventEnded(e) && e.recurring !== 'annual') return false;
  return true;
}

/** 日付を「開催日」として出してよいか（公式で未確認・営業終了のものは出さない）。 */
export function isEventDateReliable(e: EventEntry): boolean {
  return !e.datesUnverified && !e.closed;
}

function junShun(day: number): string {
  if (day <= 10) return '上旬';
  if (day <= 20) return '中旬';
  return '下旬';
}

/** 「8月上旬〜中旬」「6月中旬〜7月上旬」のような、年に依存しない期間表現。 */
export function formatEventSeason(e: EventEntry): string {
  const [, sm, sd] = e.startDate.split('-').map(Number);
  const [, tm, td] = e.endDate.split('-').map(Number);
  if (sm === tm) {
    const a = junShun(sd);
    const b = junShun(td);
    return a === b ? `${sm}月${a}` : `${sm}月${a}〜${b}`;
  }
  return `${sm}月${junShun(sd)}〜${tm}月${junShun(td)}`;
}

/** 全イベント（overrides マージ済） */
export function getAllEvents(ovMap?: EventOverridesMap): EventEntry[] {
  return getMergedEvents(ovMap);
}

/**
 * 現在開催中のイベント（startDate <= today <= endDate）。
 *
 * ovMap: 実行時の上書き（`getRuntimeEventOverrides()`＝KV）。省略するとバンドルの
 * event-overrides.json だけがマージされ、**管理画面で保存した画像・会期は反映されない**
 * （2026-10-03: トップ「今週末のイベント」の画像差し替えが出なかった原因）。
 * ページから呼ぶときは必ず渡すこと。
 */
export function getOngoingEvents(ovMap?: EventOverridesMap): EventEntry[] {
  const today = todayString();
  return getMergedEvents(ovMap).filter(
    (e) => isEventDateReliable(e) && e.startDate <= today && today <= e.endDate,
  );
}

/** 今週開催中 or 開催予定のイベント（今日から 7 日以内に始まる or 開催中）。ovMap は getOngoingEvents と同じ */
export function getThisWeekEvents(ovMap?: EventOverridesMap): EventEntry[] {
  const today = todayString();
  const weekLater = addDays(today, 7);
  return getMergedEvents(ovMap)
    .filter((e) => isEventDateReliable(e) && e.endDate >= today && e.startDate <= weekLater)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
}

/** 今月開催のイベント。ovMap は getOngoingEvents と同じ */
export function getThisMonthEvents(ovMap?: EventOverridesMap): EventEntry[] {
  const today = todayString();
  const monthLater = addDays(today, 30);
  return getMergedEvents(ovMap)
    .filter((e) => isEventDateReliable(e) && e.endDate >= today && e.startDate <= monthLater)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
}

/** エリア別のイベント */
export function getEventsByArea(area: AreaSlug): EventEntry[] {
  return getMergedEvents().filter((e) => e.area === area);
}

/**
 * 指定エリアで「開催中・これから」のイベント（終了済みは自動で消える）。
 * cityLike（市区町村名）があれば一致するものを先頭に寄せる。
 * /spot/[slug] の「近くで開催中のイベント」用 — イベントを既存ページの鮮度部品として使う。
 */
export function getUpcomingEventsNear(
  area: AreaSlug | string,
  cityLike?: string,
  limit = 3,
  ovMap?: EventOverridesMap,
): { events: EventEntry[]; cityMatched: boolean } {
  const today = todayString();
  const alive = getMergedEvents(ovMap)
    .filter((e) => e.area === area && isEventDateReliable(e) && e.endDate >= today)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  if (!cityLike) return { events: alive.slice(0, limit), cityMatched: false };
  const cityMatch = alive.filter(
    (e) => !!e.city && ((e.city as string).includes(cityLike) || cityLike.includes(e.city as string)),
  );
  // 市区町村一致があるときは一致分だけを返す（「○○周辺」の見出しにエリア補完を混ぜない）。
  if (cityMatch.length > 0) return { events: cityMatch.slice(0, limit), cityMatched: true };
  return { events: alive.slice(0, limit), cityMatched: false };
}

/** slug から1件取得 */
export function getEventBySlug(slug: string, ovMap?: EventOverridesMap): EventEntry | undefined {
  return getMergedEvents(ovMap).find((e) => e.slug === slug);
}

/** カテゴリ別 */
export function getEventsByCategory(cat: EventCategory): EventEntry[] {
  return getMergedEvents().filter((e) => e.category === cat);
}

/** カテゴリの日本語表示ラベル（一覧カード・フィルタUIで使用） */
export const EVENT_CATEGORY_LABELS: Record<EventCategory, string> = {
  matsuri: '祭り・縁日',
  illumination: 'イルミネーション',
  workshop: 'ワークショップ',
  rinyushoku: '離乳食教室',
  rhythm: 'リトミック',
  reading: '読み聞かせ',
  sport: 'スポーツ',
  seasonal: '季節の催し',
  market: 'マルシェ',
  show: '展示・ショー',
  other: 'その他',
};

/** 無料で参加できるイベントか（タグ「無料」か、料金欄が「（入場）無料」のみ） */
export function isFreeEvent(e: EventEntry): boolean {
  if (e.tags?.includes('無料')) return true;
  const p = (e.price || '').replace(/\s/g, '');
  return /^(入場|入園|観覧|参加|見学)?無料$/.test(p);
}

/** 0歳の赤ちゃん連れでも対象になるイベントか（ageLabel ベースの簡易判定） */
export function isBabyFriendlyEvent(e: EventEntry): boolean {
  const a = e.ageLabel || '';
  return /0[歳〜]/.test(a) || /0〜/.test(a) || a.includes('全年齢') || a.includes('未就学');
}

export type EventFilter = {
  /** エリア（都道府県 slug）。未指定なら全エリア */
  area?: AreaSlug;
  /** カテゴリ。未指定なら全カテゴリ */
  category?: EventCategory;
  /** 無料イベントのみ */
  free?: boolean;
  /** 今週末・まもなく（今日から7日以内に始まる or 開催中）のみ */
  soon?: boolean;
  /** 0歳の赤ちゃん連れOKのみ */
  baby?: boolean;
};

/**
 * 複合条件でイベントを絞り込む。終了済みは常に除外し、開始日昇順で返す。
 * /events のフィルタUIから呼び出す。
 */
export function filterEvents(f: EventFilter): EventEntry[] {
  const today = todayString();
  const weekLater = addDays(today, 7);
  return getMergedEvents()
    .filter((e) => e.endDate >= today) // 終了済みを除外
    .filter((e) => (f.area ? e.area === f.area : true))
    .filter((e) => (f.category ? e.category === f.category : true))
    .filter((e) => (f.free ? isFreeEvent(e) : true))
    .filter((e) => (f.soon ? isEventDateReliable(e) && e.startDate <= weekLater : true))
    .filter((e) => (f.baby ? isBabyFriendlyEvent(e) : true))
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
}

/** 現在掲載中（終了前）のイベントに実在するエリア slug 一覧（フィルタUI用） */
export function getActiveEventAreas(): AreaSlug[] {
  const today = todayString();
  const set = new Set<AreaSlug>();
  for (const e of getMergedEvents()) {
    if (e.endDate >= today) set.add(e.area);
  }
  // AREAS の定義順（北→南の地理順）に並べる
  return AREAS.map((a) => a.slug).filter((slug): slug is AreaSlug => set.has(slug as AreaSlug));
}

/** 現在掲載中（終了前）のイベントに実在するカテゴリ一覧（フィルタUI用） */
export function getActiveEventCategories(): EventCategory[] {
  const today = todayString();
  const set = new Set<EventCategory>();
  for (const e of getMergedEvents()) {
    if (e.endDate >= today) set.add(e.category);
  }
  return [...set];
}

/** イベント開始までの残り日数を返す（既に開始済みなら 0 以下） */
export function daysUntilStart(e: EventEntry): number {
  const today = todayString();
  const start = new Date(e.startDate);
  const now = new Date(today);
  const diff = Math.round((start.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  return diff;
}

/** 残り日数バッジ表記（"あと3日" / "今週末" / "本日最終" / "開催中" 等） */
export function deadlineBadge(e: EventEntry): { text: string; level: 'urgent' | 'soon' | 'week' | 'normal' | 'live' } {
  // 開催日が公式で未確認の回に「開催中」「あと◯日」を付けない（2026-09-26）
  if (e.datesUnverified) return { text: '日程未確認', level: 'normal' };
  if (e.closed) return { text: '営業終了', level: 'normal' };
  const today = todayString();
  if (e.startDate <= today && today <= e.endDate) {
    // 開催中。終了までの日数を出す
    const end = new Date(e.endDate);
    const now = new Date(today);
    const left = Math.round((end.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    if (left <= 0) return { text: '本日最終', level: 'urgent' };
    if (left <= 3) return { text: `あと${left}日`, level: 'soon' };
    return { text: '開催中', level: 'live' };
  }
  const dl = daysUntilStart(e);
  if (dl === 0) return { text: '本日開始', level: 'urgent' };
  if (dl === 1) return { text: '明日から', level: 'urgent' };
  if (dl <= 3) return { text: `あと${dl}日`, level: 'soon' };
  if (dl <= 7) return { text: '今週末', level: 'week' };
  return { text: `あと${dl}日`, level: 'normal' };
}

/** 子連れOK度（◎○△）を返す簡易ロジック */
export function kidFriendliness(e: EventEntry): { mark: '◎' | '○' | '△'; label: string } {
  // ageLabel に「0〜」または「0歳」が含まれる → ◎
  // 「3歳〜」「5歳〜」 → ○
  // それ以外 → △
  const a = e.ageLabel || '';
  if (/0[歳〜]|0〜/.test(a) || /全年齢/.test(a) || a.includes('未就学')) {
    return { mark: '◎', label: 'とても向いてる' };
  }
  if (/[1-3][歳〜]|[1-3]〜/.test(a)) {
    return { mark: '◎', label: 'とても向いてる' };
  }
  if (/[4-6][歳〜]|[4-6]〜/.test(a)) {
    return { mark: '○', label: '向いてる' };
  }
  return { mark: '△', label: 'やや注意' };
}

/** カテゴリ → 支給 D系 ヒーロー画像（hero未指定時のフォールバック用）。 */
const CATEGORY_HERO: Record<EventCategory, string> = {
  show:         '/v2/events/show-character-v2.webp',
  workshop:     '/v2/events/workshop-craft.webp',
  market:       '/v2/events/market-outdoor.webp',
  rhythm:       '/v2/events/rhythmic-class.webp',
  rinyushoku:   '/v2/events/rhythmic-class.webp',
  reading:      '/v2/events/workshop-craft.webp',
  matsuri:      '/v2/events/seasonal-summer-v2.webp',
  illumination: '/v2/events/seasonal-winter.webp',
  seasonal:     '/v2/events/seasonal-summer-v2.webp',
  sport:        '/v2/events/market-outdoor.webp',
  other:        '/v2/events/show-museum.webp',
};
/** イベントヒーロー画像（hero優先、なければカテゴリ別フォールバック）
 *
 * 注意: lib/events.ts の hero フィールドの一部は `/hero-ai/cat-kid-03.webp` 等を
 * 指しているが、対応するファイルが存在しない場合が多い（100件中45件が不在）。
 * そのため:
 *   1. hero が /v2/events/ または /hero-ai/cat-summer-* など信頼できるD系/支給系
 *      → そのまま使う
 *   2. それ以外 → KK pool (45枚, /v2/articles/kk-NN.webp) からハッシュで選択
 *      → 確実に存在する画像で表示崩れを防止
 *
 * 管理画面で画像差し替えを実装する場合は、microCMS や Vercel KV に画像URL を
 * 保存し、このロジックの先頭で「DB値があれば優先」とすればよい。
 */
const TRUSTED_HERO_PREFIXES = ['/v2/events/', '/v2/articles/', '/v2/spots/', '/photos/', '/img/scenes/', '/img/facilities/', '/img/kk/'];

/**
 * 公共施設のキーワードマッチ（v7, 2026-06-13）。Wikimedia CC 実写画像。
 * クレジット表示: public/img/facilities/_credits.json 参照。
 */
const EVENT_FACILITY_MAP: Array<[RegExp, string]> = [
  [/サンシャイン水族館|sunshine.*aquarium/i, '/img/facilities/sunshine-aquarium.webp'],
  [/サンシャイン/, '/img/facilities/sunshine-aquarium.webp'],
  [/葛西.*(水族|aquarium)/i, '/img/facilities/kasai-aquarium.webp'],
  [/葛西臨海公園/, '/img/facilities/kasai-park.webp'],
  [/葛西/, '/img/facilities/kasai-aquarium.webp'],
  [/美ら海|churaumi/i, '/img/facilities/churaumi-aquarium.webp'],
  [/イケ・?サンパーク|としまみどり/, '/img/facilities/ikebukuro-sunpark.webp'],
];

/**
 * v6（2026-06-13）: 信頼パス対象外（/hero-ai/cat-*）でも、カテゴリ＋タイトルから
 *   実写シーン画像（/img/scenes/）が当たる場合はそれを優先。シーン無マッチのみ KK プールに落とす。
 *   "イベントだけ管理画面でイラストのまま" だった問題を解消。
 */
function pickEventSceneByCategoryAndTitle(e: EventEntry): string | undefined {
  const t = `${e.title} ${e.venue ?? ''} ${e.lede ?? ''}`;
  // 2026-10-26: イベント用の季節・施設シーン14枚を追加。説明文の言葉で外れた絵が出ないよう、
  //   ここの判定はタイトル＋会場だけを見る（例: 歯の企画展の説明文にある「標本」で昆虫の絵が出る）。
  const tv = `${e.title} ${e.venue ?? ''}`;
  const night = /ライトアップ|イルミ|夜|ナイト|灯/.test(tv) || e.category === 'illumination';
  if (/クラゲ|くらげ/.test(tv)) return scenePickFrom('jellyfish', e.slug);
  if (/プラネタリウム|星空|天体|観望/.test(tv)) return scenePickFrom('planetarium', e.slug);
  if (/昆虫|カブトムシ|クワガタ|蝶|ちょうちょ|虫展|むし展/.test(tv)) return scenePickFrom('insect', e.slug);
  if (/城/.test(tv) && (night || /紅葉/.test(tv))) return scenePickFrom('castle-night', e.slug);
  if (/紅葉|もみじ|モミジ|秋/.test(tv) && /ライトアップ|夜|ナイト|灯/.test(tv)) return scenePickFrom('autumn-night', e.slug);
  if (/紅葉|もみじ|モミジ/.test(tv) && /山|高原|ロープウェイ|渓谷|峡/.test(tv)) return scenePickFrom('momiji-mountain', e.slug);
  // 2026-10-26 冬・クリスマスの8枚。水族館・動物園の冬企画は施設の絵のまま
  const facility = /水族館|アクアリウム|アクアマリン|シーワールド|海遊館|動物園|動物公園|ZOO|zoo/.test(tv);
  if (/プロジェクションマッピング/.test(tv)) return scenePickFrom('projection', e.slug);
  if (/雪あかり|雪明かり|雪灯|かまくら|スノーキャンドル/.test(tv)) return scenePickFrom('snow-lantern', e.slug);
  if (/雪遊び|そり|ソリ|スノーパーク|スノーランド|雪まつり/.test(tv)) return scenePickFrom('snow-play', e.slug);
  if (/クリスマス|christmas|x'mas|サンタ/i.test(tv) && !facility) {
    if (/マーケット|market/i.test(tv) || e.category === 'market') return scenePickFrom('christmas-market', e.slug);
    if (/工作|ワークショップ|クラフト/.test(tv) || e.category === 'workshop') return scenePickFrom('christmas-craft', e.slug);
    if (!/イルミ/.test(tv)) return scenePickFrom('christmas-tree', e.slug);
  }
  if (/イルミ/.test(tv) || e.category === 'illumination') return scenePickFrom('illumination', e.slug);
  if (/展望|天望/.test(tv) || e.venue === '東京スカイツリー') return scenePickFrom('observatory', e.slug);
  // 水族館・動物園のハロウィンは施設の絵のほうが合うので下の判定に任せる
  if (/ハロウィ/.test(tv) && !/水族館|アクアリウム|アクアマリン|シーワールド|海遊館|動物園|動物公園|ZOO|zoo/.test(tv)) {
    if (/工作|ワークショップ|クラフト/.test(tv) || e.category === 'workshop') return scenePickFrom('halloween', e.slug);
    if (/牧場|農園|公園|ガーデン|フラワー|ファーム|丘/.test(tv)) return scenePickFrom('autumn-field', e.slug);
    return hashEventSlug(e.slug) % 2 ? scenePickFrom('halloween', e.slug) : '/img/scenes/seasonal-07.webp';
  }
  if (/かぼちゃ|カボチャ|コスモス/.test(tv)) return scenePickFrom('autumn-field', e.slug);
  if (/ちびっ子新幹線|ミニSL|豆汽車|のりもの|乗り物/.test(tv)) return scenePickFrom('park-train', e.slug);
  if (/科学館|科学博物館|サイエンス|実験/.test(tv)) return scenePickFrom('science', e.slug);
  // タイトル・会場文字列ベースで具体スポット推定
  if (/水族館|アクアリウム|クラゲ/.test(t)) return scenePickFrom('aquarium', e.slug);
  if (/動物園|サファリ|牧場|ふれあい/.test(t)) return scenePickFrom('zoo', e.slug);
  if (/花火/.test(t)) return scenePickFrom('seasonal', e.slug, 'park');
  if (/プール|水遊び|噴水/.test(t)) return scenePickFrom('pool-water', e.slug);
  if (/絵本|おはなし|読み聞かせ/.test(t)) return scenePickFrom('book', e.slug);
  if (/離乳食|赤ちゃん教室|ベビーマッサージ/.test(t)) return scenePickFrom('baby-food', e.slug, 'nursery');
  if (/マルシェ|物販|ショッピング/.test(t)) return scenePickFrom('shopping', e.slug);
  if (/工作|ワークショップ|ものづくり|お絵かき|折り紙|粘土/.test(t)) return scenePickFrom('craft', e.slug, 'indoor-play');
  if (/ピアノ|音楽|リトミック|スイミング|体操|英語|習い事/.test(t)) return scenePickFrom('lesson', e.slug);
  if (/科学|博物館/.test(t)) return scenePickFrom('indoor-play', e.slug);
  if (/まつり|お祭り|縁日|盆踊り/.test(t)) return scenePickFrom('seasonal', e.slug, 'park');
  if (/夏休み|夏祭り|プール開き/.test(t)) return scenePickFrom('pool-water', e.slug);
  if (/桜|花見|お花見|ひな祭り|端午/.test(t)) return scenePickFrom('seasonal', e.slug);
  if (/紅葉|秋|どんぐり|落ち葉|七五三/.test(t)) return scenePickFrom('seasonal', e.slug, 'park');
  if (/雪|スキー|そり|クリスマス|節分|ハロウィン|halloween|christmas/i.test(t)) return scenePickFrom('seasonal', e.slug);
  if (/公園|広場|遊具|滑り台|アスレチック/.test(t)) return scenePickFrom('park', e.slug);
  if (/料理|キッチン|cooking|食べ放題|レストラン/.test(t)) return scenePickFrom('meal', e.slug);
  if (/お弁当|キャラ弁|ベントー/.test(t)) return scenePickFrom('bento', e.slug);
  // カテゴリベース（タイトル文字列でヒットしなかった残り）
  switch (e.category) {
    case 'reading': return scenePickFrom('book', e.slug);
    case 'rinyushoku': return scenePickFrom('baby-food', e.slug, 'nursery');
    case 'rhythm': return scenePickFrom('indoor-play', e.slug);
    case 'matsuri': return scenePickFrom('seasonal', e.slug, 'park');
    case 'market': return scenePickFrom('shopping', e.slug);
    case 'workshop': return scenePickFrom('indoor-play', e.slug);
    case 'sport': return scenePickFrom('park', e.slug);
    case 'seasonal': return scenePickFrom('seasonal', e.slug, 'park');
    case 'show': return scenePickFrom('indoor-play', e.slug);
    default: return undefined;
  }
}

/** 指定シーン（+任意のフォールバックシーン）からハッシュで決定的に1枚選ぶ */
function scenePickFrom(scene: string, slug: string, fallback?: string): string {
  // 2026-06-13: 追加51枚で seasonal/bento/shopping/sleep/book を増量、
  //   新シーン 5種（lesson/craft/screen-time/bath/medical）を追加。
  const counts: Record<string, number> = {
    'meal': 41, 'home-play': 25, 'pool-water': 20, 'park': 16, 'outing-general': 16,
    'screen-time': 10, 'seasonal': 10, 'lesson': 10,
    'book': 7, 'stroller': 7, 'medical': 7,
    'indoor-play': 6,
    'bento': 5, 'shopping': 5, 'sleep': 5, 'zoo': 5, 'baby-food': 5, 'aquarium': 5,
    'bath': 4, 'nursery': 4, 'cooking': 4, 'airplane': 4, 'craft': 4,
    'train': 3, 'toy': 3, 'rain': 3, 'car': 3, 'camp': 3,
    // 2026-10-26 イベント用の追加
    'science': 2, 'jellyfish': 1, 'planetarium': 1, 'insect': 1, 'observatory': 1,
    'castle-night': 1, 'autumn-night': 1, 'momiji-mountain': 1, 'illumination': 3,
    'halloween': 1, 'autumn-field': 1, 'park-train': 1,
    'christmas-tree': 1, 'christmas-market': 1, 'christmas-craft': 1, 'projection': 1,
    'snow-lantern': 1, 'snow-play': 1,
  };
  const h = hashEventSlug(slug);
  const c = counts[scene] ?? 0;
  if (c > 0) {
    const n = (h % c) + 1;
    return `/img/scenes/${scene}-${String(n).padStart(2, '0')}.webp`;
  }
  if (fallback && counts[fallback]) {
    const n = (h % counts[fallback]) + 1;
    return `/img/scenes/${fallback}-${String(n).padStart(2, '0')}.webp`;
  }
  // フォールバック失敗時は outing-general
  const n = (h % 16) + 1;
  return `/img/scenes/outing-general-${String(n).padStart(2, '0')}.webp`;
}

export function eventHeroImage(e: EventEntry): string {
  // 1) hero が信頼できるパス（v2/ 配下や photos/ 等 ＝ /img/scenes/, /img/facilities/ もここ）ならそのまま使用
  //    管理画面からアップロードした Vercel Blob のURL（KV override 経由で e.hero に載る）もここで通す。
  //    2026-10-03: 以前はバンドルの event-overrides.json を先に見ていたため、KV（実行時）の上書きが
  //    バンドルに同じ slug の古い hero があると負けていた（すみだ水族館の差し替え画像が出なかった）。
  //    実行時マージ済みの e.hero を先に採用し、バンドルは e.hero が信頼できないときの保険に下げる。
  if (
    e.hero &&
    (TRUSTED_HERO_PREFIXES.some((p) => e.hero!.startsWith(p)) ||
      /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//.test(e.hero))
  ) {
    return e.hero;
  }

  // 2) /admin/event-images 経由の上書き（lib/event-overrides.json・バンドル）
  // 動的import で循環依存を避ける
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const overrides = (require('./event-overrides.json') as Record<string, { hero?: string }>);
  const ov = overrides[e.slug];
  if (ov?.hero) return ov.hero;

  // 2.5) 公共施設キーワード（葛西水族館・美ら海・サンシャイン水族館 等）→ /img/facilities/ の実写
  const searchStr = `${e.title} ${e.venue ?? ''}`;
  for (const [re, img] of EVENT_FACILITY_MAP) {
    if (re.test(searchStr)) return img;
  }

  // 3) /hero-ai/ ... → タイトル・カテゴリから実写シーンへ自動マップ（v6, 2026-06-13）
  //    一意の施設イラスト（/hero-ai/anpanman-vs-kidzania.webp 等）は KK プールに落とす前に
  //    まずシーン推定を試みる。
  const scene = pickEventSceneByCategoryAndTitle(e);
  if (scene) return scene;

  // 4) シーン無マッチ → KK プール（45枚, /img/kk/kk-NN.webp）から決定的に選択
  const h = hashEventSlug(e.slug);
  const n = (h % 45) + 1;
  return `/img/kk/kk-${String(n).padStart(2, '0')}.webp`;
}

/** ハッシュ計算（lib/v2-adapters.ts の hashName と同等） */
function hashEventSlug(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

/** 開催期間を「3/15(土)」「3/20〜4/7」のような表示文字列に */
export function formatEventPeriod(e: EventEntry): string {
  // 公式で開催日を確認できていない回は、具体的な日付・曜日を出さない（2026-09-26）
  if (e.datesUnverified) return `例年${formatEventSeason(e)}ごろ（開催日は公式で未確認）`;
  const fmt = (d: string) => {
    const dt = new Date(d);
    const m = dt.getMonth() + 1;
    const day = dt.getDate();
    const w = ['日', '月', '火', '水', '木', '金', '土'][dt.getDay()];
    return `${m}/${day}(${w})`;
  };
  if (e.startDate === e.endDate) return fmt(e.startDate);
  return `${fmt(e.startDate)}〜${fmt(e.endDate)}`;
}
