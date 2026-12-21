/**
 * 楽天の商品カードの横に Amazon の検索リンクを並べてよい記事かどうか。
 *
 * 出さない記事（実験の測定を汚さないため）:
 *  - 凍結 slug 全件（lib/auto-internal-links.ts の FROZEN_TARGET_SLUGS）
 *  - 実験49 の処置・対照（lib/inarticle-ad-pilot.ts）
 *  - 実験59 の入口の記事（変更案 #646 の lib/store-answer-pilot.ts と同じ23本。#646 が入る前でも外すため、ここに写している）
 * 実験を立てたら、この一覧にその処置・対照を足す。
 */
import { FROZEN_TARGET_SLUGS } from './auto-internal-links';
import { INARTICLE_AD_CONTROL, INARTICLE_AD_TREATED } from './inarticle-ad-pilot';

const EXP59_ENTRY_SLUGS: readonly string[] = [
  'sukesan-udon-kodzure-koryaku',
  'yomenya-goemon-kodzure-koryaku',
  'burger-king-kids-menu',
  'burger-king-kodzure-koryaku',
  'tenya-kids-menu',
  'hidakaya-kodzure-koryaku',
  'jojoen-kodzure-koryaku',
  'karayama-kodzure-koryaku',
  'kappa-sushi-kodzure-koryaku',
  'choushimaru-kodzure-koryaku',
  'broncobilly-kodomo-ryokin',
  'matsuya-kodzure-koryaku',
  'heijoen-kodzure-koryaku',
  'yakiniku-nabeshima-kodzure-koryaku',
  'starbucks-kodzure-koryaku',
  'gatten-sushi-kodzure-koryaku',
  'flying-garden-kodzure-koryaku',
  'yappari-steak-kodzure-koryaku',
  'nikusho-sakai-kodzure-koryaku',
  'tonkatsu-wako-kodzure-koryaku',
  'jukusei-yakiniku-ichiban-kodzure-koryaku',
  'steak-miya-kodzure-koryaku',
  'bandotaro-kodzure-koryaku',
];

const EXCLUDED = new Set<string>([
  ...FROZEN_TARGET_SLUGS,
  ...INARTICLE_AD_TREATED,
  ...INARTICLE_AD_CONTROL,
  ...EXP59_ENTRY_SLUGS,
]);

export function allowAmazonAlt(articleSlug: string): boolean {
  return !EXCLUDED.has(articleSlug);
}
