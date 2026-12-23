/**
 * 楽天の商品カードの横に Amazon の検索リンクを並べてよい記事かどうか。
 *
 * 出さない記事（効果測定中の面に触れないため）:
 *  - 凍結 slug 全件（lib/auto-internal-links.ts の FROZEN_TARGET_SLUGS。台帳の機械可読ブロックと一致を check-frozen が見る）
 *  - 実験40 の処置（lib/apply-offers.ts の APPLY_PLACEMENTS）
 *  - 実験48 の処置・対照（lib/next-read-pilot.ts）
 *  - 実験49 の処置・対照（lib/inarticle-ad-pilot.ts）
 *  - 実験50 の処置39・対照39（下の写し）
 *  - 実験59 の入口の記事（変更案 #646 の lib/store-answer-pilot.ts と同じ23本。#646 が入る前でも外すため、ここに写している）
 * 実験を立てたら、この一覧にその処置・対照を足す。
 */
import { FROZEN_TARGET_SLUGS } from './auto-internal-links';
import { INARTICLE_AD_CONTROL, INARTICLE_AD_TREATED } from './inarticle-ad-pilot';
import { APPLY_PLACEMENTS } from './apply-offers';
import { NEXT_READ_CONTROL, NEXT_READ_TREATED } from './next-read-pilot';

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

/**
 * 実験50「本文の文脈リンク」の処置39本・対照39本。lib に一覧が無いので、docs/experiments-active.md の
 * 「実験50」の節（処置・対照）から写した（2026-12-22）。判定後は外してよい。
 */
const EXP50_SLUGS: readonly string[] = [
  'capricciosa-kodzure-koryaku',
  'coffeekan-kodzure-koryaku',
  'daiki-suisan-kodzure-koryaku',
  'furaibou-kodzure-koryaku',
  'gyoza-no-mansyu-kodzure-koryaku',
  'hama-sushi-kodzure-koryaku',
  'hamakatsu-kodzure-koryaku',
  'hanamarudon-kids-menu',
  'ikinari-steak-kodzure-koryaku',
  'joyfull-kodzure-koryaku',
  'kamakura-pasta-kodzure-koryaku',
  'kourakuen-rinyushoku-mochikomi',
  'kurasushi-omutsu',
  'machikadoya-kodzure-koryaku',
  'marugenramen-rinyushoku-mochikomi',
  'matsunoya-kodzure-koryaku',
  'motomachi-coffee-kodzure-koryaku',
  'my-curry-shokudo-kodzure-koryaku',
  'ohsho-kodzure-koryaku',
  'ohsho-stroller',
  'one-karubi-kodomo-ryokin',
  'osaka-ohsho-kodzure-koryaku',
  'pietro-kodzure-koryaku',
  'royal-host-kodzure-koryaku',
  'shabusai-kodomo-ryokin',
  'shabusai-kodzure-koryaku',
  'shinjuku-saboten-kodzure-koryaku',
  'shitsunai-asobi-edogawa-tokyo',
  'steak-miya-kodomo-ryokin',
  'sutamina-taro-kodomo-ryokin',
  'tokyo-ogata-yugu-koen-30',
  'torimero-kodzure-koryaku',
  'toriton-kodzure-koryaku',
  'udon-west-kodzure-koryaku',
  'yakiniku-watami-kodzure-koryaku',
  'yoshinoya-kodzure-koryaku',
  'yumemigasaki-zoo-kosodate',
  'zoorasia-kosodate',
  'zundouya-kodzure-koryaku',
  'adventure-world-kosodate',
  'aiya-kodzure-koryaku',
  'akiyoshi-kodzure-koryaku',
  'aw-okinawa-kodzure-koryaku',
  'benitora-gyozabo-kodzure-koryaku',
  'dennys-baby-chair',
  'dohtonbori-kodzure-koryaku',
  'domdom-hamburger-kodzure-koryaku',
  'gusto-kids-menu',
  'higashiyama-zoo-kosodate',
  'ichihara-zounokuni-kosodate',
  'jujukarubi-kodomo-ryokin',
  'jukusei-yakiniku-ichiban-kodomo-ryokin',
  'kaitenzushi-kids-menu',
  'kaitenzushi-misaki-kodzure-koryaku',
  'kanazawa-maimon-sushi-kodzure-koryaku',
  'kappa-sushi-kids-menu',
  'kineya-kodzure-koryaku',
  'krispy-kreme-kodzure-koryaku',
  'kurashiki-coffee-kodzure-koryaku',
  'kushiya-monogatari-kodomo-ryokin',
  'lucky-pierrot-kodzure-koryaku',
  'marugen-ramen-kodzure-koryaku',
  'mos-burger-kids-menu',
  'nemuro-hanamaru-kodzure-koryaku',
  'nogeyama-zoo-kosodate',
  'pronto-kodzure-koryaku',
  'ringerhut-kids-menu',
  'saizeriya-rinyushoku-mochikomi',
  'shabuyou-rinyushoku-mochikomi',
  'sugakiya-kodzure-koryaku',
  'sweets-paradise-kodomo-ryokin',
  'sweets-paradise-kodzure-koryaku',
  'takakuramachi-coffee-kodzure-koryaku',
  'tempura-makino-kodzure-koryaku',
  'totomaru-kodzure-koryaku',
  'wendys-first-kitchen-kodzure-koryaku',
  'yudetaro-kodzure-koryaku',
  'yuzuan-rinyushoku-mochikomi',
];

const EXCLUDED = new Set<string>([
  ...FROZEN_TARGET_SLUGS,
  ...INARTICLE_AD_TREATED,
  ...INARTICLE_AD_CONTROL,
  ...EXP59_ENTRY_SLUGS,
  ...Object.keys(APPLY_PLACEMENTS),
  ...Object.keys(NEXT_READ_TREATED),
  ...NEXT_READ_CONTROL,
  ...EXP50_SLUGS,
]);

export function allowAmazonAlt(articleSlug: string): boolean {
  return !EXCLUDED.has(articleSlug);
}
