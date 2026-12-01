/**
 * 画像の出どころ（生成画像かどうか）の判定。
 *
 * きょうのこの記事・イベント・スポットの画像の多くは、生成AIで作った写真風のイメージ画像
 * （/img/scenes/ ほか。2026-06 に ChatGPT で作成）で、実在の施設・店舗・イベントを写したものではない。
 * それを施設名の alt で出したり、注記なしで大きく出したりすると、読者が実物の写真と取り違える。
 * そこで、生成画像と分かっているものは
 *   - alt を施設名ではなく「イメージ画像（生成AIで作成…）」にし、
 *   - 大きく出す場所（記事・イベント・スポットのメイン画像）には「※イメージ（生成画像）」を表示する。
 *
 * 判定は2通り:
 *   1. 生成画像だけを置いている静的なフォルダ（下の GENERATED_PREFIXES）
 *   2. 管理画面からのアップロード（Vercel Blob）のうち、生成AIの来歴情報（C2PA）が入っていたもの
 *      （lib/generated-image-uploads.json。2026-12-01 の機械判定）
 * どちらでもない画像（運営者の撮影・公式や施設の提供・Wikimedia の実写など）は従来どおり扱う。
 *
 * クライアントの画像部品（V2Img）からも使うので、fs などサーバー専用のものは読まない。
 */
import generatedUploads from './generated-image-uploads.json';

export type ImageProvenance = 'generated';

/** 生成画像だけを置いている静的フォルダ */
const GENERATED_PREFIXES = [
  '/img/scenes/', // 2026-06 ChatGPT で作成した写真風のシーン画像（コミット a0e14209）
  '/img/kk/', // 汎用の写真風イメージ（KK プール 45枚）
  '/v2/articles/kk-', // 同じ KK プールの旧パス
  '/hero/', // 月見などの生成画像（記事本文では「生成画像・実際の商品ではありません」と注記済み）
];

/** /v2/ の下は Pexels の実写（.jpg・public/v2/_credits.json に出典あり）と生成画像（.webp）が混在する */
const GENERATED_V2_PREFIXES = ['/v2/events/', '/v2/hero/'];

const BLOB_HOST_RE = /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//;
const GENERATED_UPLOAD_PATHS = new Set<string>((generatedUploads as { paths: string[] }).paths);

/** 画像のパスから出どころを判定する。生成画像なら 'generated'、分からない・実写なら null */
export function imageProvenance(src?: string | null): ImageProvenance | null {
  if (!src) return null;
  // /_next/image?url=... で包まれた形でも元のパスで判定する
  let path = src;
  if (path.startsWith('/_next/image')) {
    const m = /[?&]url=([^&]+)/.exec(path);
    if (m) path = decodeURIComponent(m[1]);
  }
  path = path.split('?')[0];
  if (GENERATED_PREFIXES.some((p) => path.startsWith(p))) return 'generated';
  if (GENERATED_V2_PREFIXES.some((p) => path.startsWith(p)) && path.endsWith('.webp')) return 'generated';
  if (BLOB_HOST_RE.test(path) && GENERATED_UPLOAD_PATHS.has(path.replace(BLOB_HOST_RE, ''))) return 'generated';
  return null;
}

/** 生成画像に付ける alt（施設名・イベント名は付けない） */
export const GENERATED_IMAGE_ALT = 'イメージ画像（生成AIで作成。実際の施設・店舗の写真ではありません）';

/** メイン画像の上や下に出す短い注記 */
export const GENERATED_IMAGE_NOTE = '※イメージ（生成画像）';

/** 生成画像なら決まった alt に置き換え、そうでなければ渡された alt を返す */
export function altForImage(src: string | null | undefined, alt: string): string {
  return imageProvenance(src) === 'generated' ? GENERATED_IMAGE_ALT : alt;
}
