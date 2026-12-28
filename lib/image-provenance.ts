/**
 * 画像の出どころ（生成画像かどうか）の判定。
 *
 * きょうのこの記事・イベント・スポットの画像の多くは、生成AIで作った写真風のイメージ画像
 * （/img/scenes/ ほか。2026-06〜10 に ChatGPT で作成）で、実在の施設・店舗・イベントを写したものではない。
 * それを施設名の alt で出したり、注記なしで大きく出したりすると、読者が実物の写真と取り違える。
 * そこで、イメージ画像と分かっているものは
 *   - alt を施設名ではなく「イメージ画像（…実際の施設・店舗の写真ではありません）」にし、
 *   - 大きく出す場所（記事・イベント・スポットのメイン画像）には「※イメージ（AIで作成）」か「※イメージ」を表示する。
 *
 * 判定は2通り:
 *   1. 生成画像だけを置いている静的なフォルダ（下の GENERATED_PREFIXES）
 *   2. 管理画面からのアップロード（Vercel Blob）のうち、生成AIの来歴情報（C2PA）が入っていたもの
 *      （lib/generated-image-uploads.json。2026-12-01 の機械判定）
 * どちらでもない画像（運営者の撮影・公式や施設の提供・Wikimedia の実写など）は従来どおり扱う。
 *
 * 一覧は 2026-12-25 に本番の記事・イベント・スポットのページに出ている画像（管理画面アップロード）を
 * 1枚ずつ全体読んで作り直した。来歴情報が残っていない画像（保存時に消えるものがある）は判定できないので、
 * 注記も alt の置き換えもしない。新しいアップロードは自動では足されない。
 *
 * クライアントの画像部品（V2Img）からも使うので、fs などサーバー専用のものは読まない。
 */
import generatedUploads from './generated-image-uploads.json';

/**
 * generated    = 生成AIで作ったと記録で確かめた画像
 * illustrative = 実在の施設を写したものではない汎用のイメージ画像だが、生成かどうかは確かめていないもの（KK プール）
 */
export type ImageProvenance = 'generated' | 'illustrative';

/** 生成画像だけを置いている静的フォルダ */
const GENERATED_PREFIXES = [
  '/img/scenes/', // 2026-06〜10 に ChatGPT で作成した写真風のシーン画像（コミット a0e14209）
  '/hero/', // 月見などの生成画像（記事本文では「生成画像・実際の商品ではありません」と注記済み）
];

/** /v2/ の下は Pexels の実写（.jpg・public/v2/_credits.json に出典あり）と生成画像（.webp）が混在する */
/**
 * 施設ごとの写真ではない汎用のイメージ画像（KK プール 45枚。lib/v2-adapters.ts の「支給 KK プール」）。
 * 多くは生成調だが、実写らしいもの（kk-43〜45 など）が混ざり、元ファイルの来歴が残っていない。
 * 生成とは断定せず「イメージ」とだけ表示する。
 */
const ILLUSTRATIVE_PREFIXES = ['/img/kk/', '/v2/articles/kk-'];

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
  if (ILLUSTRATIVE_PREFIXES.some((p) => path.startsWith(p))) return 'illustrative';
  return null;
}

/** イメージ画像に付ける alt（施設名・イベント名は付けない） */
const IMAGE_ALT: Record<ImageProvenance, string> = {
  generated: 'イメージ画像（AIで作成。実際の施設・店舗の写真ではありません）',
  illustrative: 'イメージ画像（実際の施設・店舗の写真ではありません）',
};

/** メイン画像に重ねる短い注記 */
const IMAGE_NOTE: Record<ImageProvenance, string> = {
  generated: '※イメージ（AIで作成）',
  illustrative: '※イメージ',
};

/** イメージ画像なら決まった alt に置き換え、そうでなければ渡された alt を返す */
export function altForImage(src: string | null | undefined, alt: string): string {
  // 空の alt（飾りのサムネイル）は空のままにする
  if (!alt) return alt;
  const p = imageProvenance(src);
  return p ? IMAGE_ALT[p] : alt;
}

/** og:image の alt。イメージ画像のときだけ付ける（実写の指定は変えない） */
export function ogImageAlt(src: string | null | undefined): { alt?: string } {
  const p = imageProvenance(src);
  return p ? { alt: IMAGE_ALT[p] } : {};
}

/**
 * 構造化データの image。イメージ画像のときは、画面の注記と食い違わないように
 * 説明（caption）を付けた ImageObject にする。それ以外は URL の文字列のまま。
 */
export function ldImage<T extends string | undefined>(url: T) {
  const p = imageProvenance(url?.replace(/^https:\/\/kyounoko\.jp/, ''));
  return p ? { '@type': 'ImageObject', url, contentUrl: url, caption: IMAGE_ALT[p] } : url;
}

/** イメージ画像なら注記の文字を、そうでなければ null を返す */
export function imageNote(src: string | null | undefined): string | null {
  const p = imageProvenance(src);
  return p ? IMAGE_NOTE[p] : null;
}
