/**
 * スポット拡充バッチ（batch-1〜7）の統合エントリ。
 *
 * 全国47都道府県の「子連れおでかけスポット」DBを底上げするための追加データ。
 * 各バッチは Web 調査で実在を確認した実名スポットのみ（創作なし）。
 * spots.ts 側でモジュール読み込み時に SPOTS へ name 重複を除いてマージされる。
 *
 * batch-7: じゃぶじゃぶ池・無料水遊び場・噴水広場 30件（東京20+神奈川3+千葉4+埼玉3）
 * batch-8: 全国カバレッジ底上げ +160件（37都道府県を各10施設以上に）
 */
import type { AreaSlug } from '../area';
import { SPOTS_EXTRA_OUTREACH_2026_12_KYOTOMM } from './outreach-2026-12-kyotomm';
import type { Spot } from '../spots';
import { SPOTS_EXTRA_OUTREACH_2026_12_ARIMAFUJI } from './outreach-2026-12-arimafuji';
import { SPOTS_EXTRA_1 } from './batch-1';
import { SPOTS_EXTRA_OUTREACH_2026_12_KUMAMON } from './outreach-2026-12-kumamon';
import { SPOTS_EXTRA_2 } from './batch-2';
import { SPOTS_EXTRA_OUTREACH_2026_12_TSUCHIYA_BUNMEI } from './outreach-2026-12-tsuchiya-bunmei';
import { SPOTS_EXTRA_3 } from './batch-3';
import { SPOTS_EXTRA_OUTREACH_2026_12_OMACHI } from './outreach-2026-12-omachi';
import { SPOTS_EXTRA_4 } from './batch-4';
import { SPOTS_EXTRA_OUTREACH_2026_12_KAWARA } from './outreach-2026-12-kawara';
import { SPOTS_EXTRA_5 } from './batch-5';
// 2026-12 掲載依頼に応じた施設（シリウスの屋内こども広場）
import { SPOTS_EXTRA_OUTREACH_2026_12_SIRIUS } from './outreach-2026-12-sirius';
import { SPOTS_EXTRA_6 } from './batch-6';
// 2026-12 掲載依頼に応じた施設（阿南市科学センター）
import { SPOTS_EXTRA_OUTREACH_2026_12_ANAN } from './outreach-2026-12-anan';
import { SPOTS_EXTRA_7 } from './batch-7';
// 2026-12 掲載依頼に応じた施設（刈谷ハイウェイオアシス）
import { SPOTS_EXTRA_8 } from './batch-8';
// 2026-12 掲載依頼に応じた施設（京都文化博物館）
import { SPOTS_EXTRA_OUTREACH_2026_12_KYOTO_BUNPAKU } from './outreach-2026-12-kyoto-bunpaku';
import { SPOTS_EXTRA_10 } from './batch-10-shinagawa';
import { SPOTS_EXTRA_OUTREACH_2026_12_KARIYA } from './outreach-2026-12-kariya';
// 2026-11-27 関東のいちご狩り農園5件（定期便 12/04 第1便）
import { SPOTS_EXTRA_ICHIGO_2026 } from './batch-11-ichigo';
import { SPOTS_EXTRA_OUTREACH_2026_12_KAWAGUCHIKO_MUSIC } from './outreach-2026-12-kawaguchiko-music';
import { SPOTS_EXTRA_OUTREACH_2026_12_A } from './outreach-2026-12-a';
import { SPOTS_EXTRA_OUTREACH_2026_12_YOGI } from './outreach-2026-12-yogi';
import { SPOTS_EXTRA_OUTREACH_2026_12_C } from './outreach-2026-12-c';
import { SPOTS_EXTRA_OUTREACH_2027_01 } from './outreach-2027-01';
import { SPOTS_EXTRA_OUTREACH_2026_12_E } from './outreach-2026-12-e';
import { SPOTS_EXTRA_OUTREACH_2026_12_MIBU } from './outreach-2026-12-mibu';
import { SPOTS_EXTRA_OUTREACH_2026_12_B } from './outreach-2026-12-b';
import { SPOTS_EXTRA_OUTREACH_2026_12_WAKAYAMA } from './outreach-2026-12-wakayama';
import { SPOTS_EXTRA_OUTREACH_2026_12_GORYOKAKU } from './outreach-2026-12-goryokaku';
import { SPOTS_EXTRA_OUTREACH_2026_12_NASU } from './outreach-2026-12-nasu';
import { SPOTS_EXTRA_OUTREACH_2026_12_H1 } from './outreach-2026-12-h1';
import { SPOTS_EXTRA_OUTREACH_2026_12_KURAGAIKE } from './outreach-2026-12-kuragaike';
import { SPOTS_EXTRA_OUTREACH_2026_12_K } from './outreach-2026-12-k';
import { SPOTS_EXTRA_OUTREACH_2026_12_SAITAMA_SHIZEN } from './outreach-2026-12-saitama-shizen';
import { SPOTS_EXTRA_OUTREACH_2026_12_M } from './outreach-2026-12-m';
import { SPOTS_EXTRA_OUTREACH_2026_12_JUNGLIA } from './outreach-2026-12-junglia';
import { SPOTS_EXTRA_OUTREACH_2026_12_BUSENA } from './outreach-2026-12-busena';
import { SPOTS_EXTRA_OUTREACH_2026_12_CHIKATSU_ASUKA } from './outreach-2026-12-chikatsu-asuka';
import { SPOTS_EXTRA_OUTREACH_2026_12_NIIGATA_REKISHI } from './outreach-2026-12-niigata-rekishi';
import { SPOTS_EXTRA_OUTREACH_2026_12_CONFIRMED } from './outreach-2026-12-confirmed';
// 管理画面「新規スポット」で作成したスポット（/api/admin/spot-create が GitHub commit で追記）。
// エリア(都道府県slug) → Spot[] の形。デプロイで本番反映される。
import ADMIN_CREATED from './admin-created.json';
import { SPOTS_EXTRA_OUTREACH_2026_12_HANEGI } from './outreach-2026-12-hanegi';

const BATCHES: Partial<Record<AreaSlug, Spot[]>>[] = [
  SPOTS_EXTRA_OUTREACH_2026_12_ARIMAFUJI,
  SPOTS_EXTRA_1,
  SPOTS_EXTRA_OUTREACH_2026_12_KUMAMON,
  SPOTS_EXTRA_2,
  SPOTS_EXTRA_OUTREACH_2026_12_TSUCHIYA_BUNMEI,
  SPOTS_EXTRA_3,
  SPOTS_EXTRA_OUTREACH_2026_12_OMACHI,
  SPOTS_EXTRA_4,
  SPOTS_EXTRA_OUTREACH_2026_12_KAWARA,
  SPOTS_EXTRA_5,
  SPOTS_EXTRA_OUTREACH_2026_12_SIRIUS,
  SPOTS_EXTRA_6,
  SPOTS_EXTRA_OUTREACH_2026_12_ANAN,
  SPOTS_EXTRA_7,
  SPOTS_EXTRA_8,
  SPOTS_EXTRA_OUTREACH_2026_12_KYOTO_BUNPAKU,
  SPOTS_EXTRA_10,
  SPOTS_EXTRA_OUTREACH_2026_12_KARIYA,
  SPOTS_EXTRA_ICHIGO_2026,
  SPOTS_EXTRA_OUTREACH_2026_12_KAWAGUCHIKO_MUSIC,
  SPOTS_EXTRA_OUTREACH_2026_12_A,
  SPOTS_EXTRA_OUTREACH_2026_12_YOGI,
  SPOTS_EXTRA_OUTREACH_2026_12_C,
  ...SPOTS_EXTRA_OUTREACH_2027_01,
  SPOTS_EXTRA_OUTREACH_2026_12_E,
  SPOTS_EXTRA_OUTREACH_2026_12_MIBU,
  SPOTS_EXTRA_OUTREACH_2026_12_B,
  SPOTS_EXTRA_OUTREACH_2026_12_WAKAYAMA,
  SPOTS_EXTRA_OUTREACH_2026_12_GORYOKAKU,
  SPOTS_EXTRA_OUTREACH_2026_12_NASU,
  SPOTS_EXTRA_OUTREACH_2026_12_H1,
  SPOTS_EXTRA_OUTREACH_2026_12_KURAGAIKE,
  SPOTS_EXTRA_OUTREACH_2026_12_K,
  SPOTS_EXTRA_OUTREACH_2026_12_SAITAMA_SHIZEN,
  SPOTS_EXTRA_OUTREACH_2026_12_M,
  SPOTS_EXTRA_OUTREACH_2026_12_JUNGLIA,
  SPOTS_EXTRA_OUTREACH_2026_12_BUSENA,
  SPOTS_EXTRA_OUTREACH_2026_12_CHIKATSU_ASUKA,
  SPOTS_EXTRA_OUTREACH_2026_12_NIIGATA_REKISHI,
  SPOTS_EXTRA_OUTREACH_2026_12_CONFIRMED,
  ADMIN_CREATED as Partial<Record<AreaSlug, Spot[]>>,
  SPOTS_EXTRA_OUTREACH_2026_12_KYOTOMM,
];

/** 都道府県 slug → 追加スポット配列。全バッチを結合したもの。 */
export const SPOTS_EXTRA: Partial<Record<AreaSlug, Spot[]>> = (() => {
  BATCHES.push(SPOTS_EXTRA_OUTREACH_2026_12_HANEGI); // 一覧の行が他の追加とぶつからない位置で登録する
  const merged: Partial<Record<AreaSlug, Spot[]>> = {};
  for (const batch of [...BATCHES, ...SPOTS_EXTRA_OUTREACH_2027_01B]) {
    for (const [area, list] of Object.entries(batch) as [AreaSlug, Spot[]][]) {
      if (!list) continue;
      merged[area] = [...(merged[area] ?? []), ...list];
    }
  }
  return merged;
})();

// 1施設1ファイルの置き場所（2つ目）。ほかの変更案と同じ行を触らないよう、読み込みはファイルの末尾に置く。
import { SPOTS_EXTRA_OUTREACH_2027_01B } from './outreach-2027-01b';
