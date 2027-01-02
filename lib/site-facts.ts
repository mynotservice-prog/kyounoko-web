/**
 * 媒体データの正本（/about・/business・その他の対外ページで共有）。
 *
 * 運用ルール:
 * - ここに書く数字は「実測値」だけ。盛らない。広告主に出す数字なので、
 *   聞かれたら根拠（GA4のスクリーンショット等）を出せる状態を保つ。
 * - サイト上（/business・/about）では正確な値を出さず、切り捨てで丸めた「◯万超」表記にする
 *   （2026-10-03 社長指示）。正確な値は媒体資料（問い合わせ時に送付）でのみ提示する。
 *   丸めは approxOver() を通す（切り捨てなので「超」が常に成り立つ）。
 * - 更新は月次。手順は下記コメントのコマンドをそのまま実行して差し替える。
 * - 更新したら asOfLabel / updatedAtLabel / updatedAtIso も必ず同時に直す。
 *   updatedAtLabel は「媒体データの更新日」。/about・/business の文面の最終更新日は各ページの
 *   PAGE_UPDATED_LABEL で別に持つ（2026-11-14 から。文面だけ直したときにデータの日付を動かさないため）。
 * - 記事・スポット・駅・実訪問レポートの件数は手で書いた値で、自動では数えていない（月次更新で一緒に直す）。
 *
 * 更新コマンド:
 *   アクセス数        : node scripts/ga4-report.mjs --property=533628127（前月1日〜末日の確定値）
 *                       自動的なアクセスとみられる訪問を除いて取る（2026年12月分から）
 *   検索クリック等    : node scripts/gsc-report.mjs（日付単位の集計を使う。クエリ単位は上位打ち切りで総数にならない）
 *   記事・スポット・駅: 本番 https://kyounoko.jp/sitemap.xml の /article/・/spot/・/station/<slug>（line除く）の件数
 *   公開記事数        : grep -L "noindex: true" content/articles/* | wc -l
 *   実訪問レポート数  : /kid-reports の件数（lib/kid-reports.ts + lib/spots.ts のインライン分）
 */

export const CONTACT_EMAIL = 'service@remegift.jp';
export const INSTAGRAM_HANDLE = '@kyounoko_family_plan';
export const INSTAGRAM_URL = 'https://www.instagram.com/kyounoko_family_plan/';

export const SITE_FACTS = {
  /** 数字の基準時点（アクセス系は前月の確定値を載せる。直近28日は連休等で振れるため看板にしない） */
  asOfLabel: '2027年1月',
  updatedAtLabel: '2027年1月2日',
  updatedAtIso: '2027-01-02',

  /** アクセス（GA4 プロパティ 533628127 実測・2026-12-01〜12-31。自動的なアクセスとみられる分を除いた値） */
  monthlyPv: 101130,
  monthlyPvLabel: '2026年12月',
  monthlySessions: 87656,
  monthlyUsers: 74655,
  /** 検索エンジン経由セッションの比率（%・12月: Organic Search 80,412 / 87,656） */
  organicShare: 91.7,
  /** GA4 エンゲージメント率（%・12月） */
  engagementRate: 72.7,

  /** Google 検索（Search Console sc-domain:kyounoko.jp・12月・ウェブ検索・デバイス別合計） */
  searchClicks: 55330,
  searchImpressions: 1332904,
  searchAvgPosition: 7.6,

  /** 読者（%・12月セッション比。端末は全体比、地域は国=日本のうち地域が判明した71,718セッション比） */
  mobileShare: 88.5,
  tokyoShare: 50.1,
  /** 1都6県 */
  kantoShare: 65.3,
  /** 2府4県 */
  kansaiShare: 12.0,

  /** コンテンツ規模（本番 sitemap 実数・2027-01-02。駅は /station/line を除く駅ページ） */
  articles: 1197,
  spots: 948,
  kidReports: 57,
  stations: 629,
  stationsTokyo: 484,
  stationsKanagawa: 49,
  stationsSaitamaChiba: 48,
  stationsKansai: 37,
  /** 名古屋・福岡・仙台 */
  stationsRegional: 11,
} as const;

/**
 * サイト表示用の丸め（切り捨て）。「10万」「130万」を返し、表示側で「10万PV超」のように単位＋「超」を付ける。
 * unit は 10000（万）か 100000（十万）。切り捨てなので「超」が常に成り立つ。
 */
export function approxOver(n: number, unit: 10000 | 100000 = 10000): string {
  const floored = Math.floor(n / unit) * unit;
  return `${(floored / 10000).toLocaleString('ja-JP')}万`;
}

/** サイト表示用の丸めた値（/business・/about 共通） */
export const SITE_FACTS_APPROX = {
  monthlyPv: approxOver(SITE_FACTS.monthlyPv), // 10万 → 「10万PV超」
  monthlySessions: approxOver(SITE_FACTS.monthlySessions), // 8万
  monthlyUsers: approxOver(SITE_FACTS.monthlyUsers), // 7万
  searchClicks: approxOver(SITE_FACTS.searchClicks), // 5万
  searchImpressions: approxOver(SITE_FACTS.searchImpressions, 100000), // 130万
  mobileShare: Math.floor(SITE_FACTS.mobileShare), // 88
  organicShare: Math.floor(SITE_FACTS.organicShare), // 91
  engagementRate: Math.floor(SITE_FACTS.engagementRate), // 72
  kantoShare: Math.floor(SITE_FACTS.kantoShare), // 65
  tokyoShare: Math.floor(SITE_FACTS.tokyoShare), // 50
  kansaiShare: Math.floor(SITE_FACTS.kansaiShare), // 12
} as const;
