/**
 * 記事の途中に出す「次に読む」（実験48・2026-11-30）。
 *
 * 背景（GA4 2026-11-01〜11-28・記事ページの internal_link_click）: 記事から記事へのクリックの約7割は
 * 本文中に手で書いたリンクで、記事の最下部の「関連する記事」は約1.4%、下部のカードは1%未満。
 * 本文中のリンクも、前半に置いたものほど押されている（参照元で読める移動の約半分が本文の前半）。
 * 読者の多くは最下部まで届かないので、各記事の「関連記事」の節に手で書いてあるリンクのうち
 * 同じ地域・同じ型のものを、本文の 1/3 を過ぎた最初の H2 の直前にも出す。
 *
 * - 出すのは lib/next-read-pilot.ts の処置の記事だけ（対照つきの試し）。
 * - リンク先は、その記事の本文に既にあるリンクだけ（リンクの組み合わせは増えない）。凍結の記事と noindex は出さない。
 * - サーバーで描画する文字のリンクだけ。画像・クライアントの取得は足さない。先読み（prefetch）もしない。
 */
import type { FileArticleMeta } from './articles';
import { FROZEN_TARGET_SLUGS } from './auto-internal-links';
import { NEXT_READ_TREATED } from './next-read-pilot';

export type NextReadLink = { href: string; title: string };

export function getNextRead(slug: string, all: FileArticleMeta[]): NextReadLink[] | null {
  const targets = NEXT_READ_TREATED[slug];
  if (!targets || FROZEN_TARGET_SLUGS.has(slug)) return null;
  const bySlug = new Map(all.map((a) => [a.slug, a]));
  const items: NextReadLink[] = [];
  for (const t of targets) {
    const a = bySlug.get(t);
    if (!a || a.noindex || FROZEN_TARGET_SLUGS.has(t) || t === slug) continue;
    items.push({ href: `/article/${t}`, title: a.title });
  }
  return items.length >= 2 ? items : null;
}

const RELATED_HEADING = /^(関連記事|関連する記事|あわせて読みたい|合わせて読みたい|こちらもおすすめ|次に読みたい|次に読む)/;

/**
 * 本文 HTML を「本文の 1/3 を過ぎて最初に始まる H2」の直前で2つに分ける。
 * その H2 が「関連記事」の節かそれより後なら分けない（null）。
 */
export function splitBodyForNextRead(bodyHtml: string): [string, string] | null {
  if (!bodyHtml) return null;
  const h2Re = /<h2\b[^>]*>([\s\S]*?)<\/h2>/gi;
  const third = bodyHtml.length / 3;
  let splitAt = -1;
  let m: RegExpExecArray | null;
  while ((m = h2Re.exec(bodyHtml)) !== null) {
    const text = m[1].replace(/<[^>]+>/g, '').trim();
    if (RELATED_HEADING.test(text)) return null;
    if (m.index >= third) {
      splitAt = m.index;
      break;
    }
  }
  if (splitAt <= 0) return null;
  return [bodyHtml.slice(0, splitAt), bodyHtml.slice(splitAt)];
}
