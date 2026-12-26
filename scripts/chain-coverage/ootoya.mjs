/**
 * 大戸屋: 公式店舗検索（store.ootoya.com、MEO Cloud製）。詳細は _canly.mjs。
 * 絞り込み条件「サービス・施設」（駐車場／ドリンクバー／コーヒードリンクバーのみ／禁煙／2階以上店舗／地下店舗／
 * エレベーターあり／無料Wi-Fiあり／タッチパネル注文／スマホ注文／セルフレジ／フードコート型店舗／朝食あり）のうち、
 * 家族向け設備キーに対応するのは「駐車場」のみ（「エレベーターあり」は対応キーが無いため数えない）。
 */
import { runAdapter } from './_lib.mjs';
import { crawlCanly } from './_canly.mjs';

// 公式の店舗一覧には海外の店（台湾・タイなど）も入るため、住所が都道府県名で始まる国内の店だけを数える。
const PREFECTURES = '北海道 青森県 岩手県 宮城県 秋田県 山形県 福島県 茨城県 栃木県 群馬県 埼玉県 千葉県 東京都 神奈川県 新潟県 富山県 石川県 福井県 山梨県 長野県 岐阜県 静岡県 愛知県 三重県 滋賀県 京都府 大阪府 兵庫県 奈良県 和歌山県 鳥取県 島根県 岡山県 広島県 山口県 徳島県 香川県 愛媛県 高知県 福岡県 佐賀県 長崎県 熊本県 大分県 宮崎県 鹿児島県 沖縄県'.split(' ');
export const isDomestic = (s) => PREFECTURES.some((p) => (s.address || '').trim().startsWith(p));

export async function crawl() {
  return crawlCanly({
    chain: 'ootoya',
    name: '大戸屋',
    source: 'https://store.ootoya.com/',
    companyId: 522,
    categoryId: 1044,
    categoryTitle: 'サービス・施設',
    labels: { parking: '駐車場' },
    include: isDomestic,
    note: '海外の店は数えていない（住所が都道府県名で始まる国内の店だけ）。家族向け設備に対応する項目は駐車場のみ。「エレベーターあり」「2階以上店舗」「地下店舗」は対応する設備キーが無いため数えていない',
  });
}

if (import.meta.url === `file://${process.argv[1]}`) await runAdapter(crawl);
