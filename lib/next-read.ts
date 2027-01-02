/**
 * 記事の途中に出す「次に読む」（実験48・2026-11-30）。
 *
 * 背景（GA4 2026-11-01〜11-28・記事ページの internal_link_click）: 記事から記事へのクリックの約7割は
 * 本文中に手で書いたリンクで、記事の最下部の「関連する記事」は約1.4%、下部のカードは1%未満。
 * 本文中のリンクも、前半に置いたものほど押されている（参照元で読める移動の約半分が本文の前半）。
 * 読者の多くは最下部まで届かないので、各記事の「関連記事」の節に手で書いてあるリンクのうち
 * 同じ地域・同じ型のものを、本文の 1/3 を過ぎた最初の H2 の直前にも出す。
 *
 * - 出すのは、試しの処置の記事（lib/next-read-pilot.ts・リンク先は表のとおり）と、判定の合格後に広げる記事。
 *   広げる記事のリンク先は、描画のたびに「関連記事」の節から割り付けと同じ決め方で選ぶ（試しの対照の記事も含む）。
 *   除くのは、noindex・凍結 slug・タイアップ記事・lib/next-read-rollout-excluded.ts（ほかの実験の処置・対照など）。
 *   割り付けの表は判定の記録として書き換えない。
 * - リンク先は、その記事の本文に既にあるリンクだけ（リンクの組み合わせは増えない）。凍結の記事と noindex は出さない。
 * - サーバーで描画する文字のリンクだけ。画像・クライアントの取得は足さない。先読み（prefetch）もしない。
 */
import type { FileArticleMeta } from './articles';
import { FROZEN_TARGET_SLUGS } from './auto-internal-links';
import { NEXT_READ_TREATED } from './next-read-pilot';
import { NEXT_READ_ROLLOUT_EXCLUDED } from './next-read-rollout-excluded';
import { isTieupArticle } from './reservation-cta';

export type NextReadLink = { href: string; title: string };

export function getNextRead(slug: string, all: FileArticleMeta[], bodyHtml: string): NextReadLink[] | null {
  if (FROZEN_TARGET_SLUGS.has(slug)) return null;
  const bySlug = new Map(all.map((a) => [a.slug, a]));
  const targets = NEXT_READ_TREATED[slug] ?? pickRolloutTargets(slug, bySlug, bodyHtml);
  if (!targets) return null;
  const items: NextReadLink[] = [];
  for (const t of targets) {
    const a = bySlug.get(t);
    if (!a || a.noindex || FROZEN_TARGET_SLUGS.has(t) || t === slug) continue;
    items.push({ href: `/article/${t}`, title: a.title });
  }
  return items.length >= 2 ? items : null;
}

const RELATED_HEADING = /^(関連記事|関連する記事|あわせて読みたい|合わせて読みたい|こちらもおすすめ|次に読みたい|次に読む)/;

// 季節の型（題に含まれる語）。上から順に当てる（「梅雨」は「梅」より先）。
const SEASONS: readonly (readonly [string, RegExp])[] = [
  ['夏', /夏|水遊び|プール|熱中症|梅雨|かき氷|お盆/],
  ['秋', /秋|紅葉|きのこ/],
  ['冬', /冬|おせち|お年玉|クリスマス|初詣|正月/],
  ['春', /春|梅|桜|花見/],
  ['行事', /ハロウィン|いも掘り|芋掘り|運動会|七夕|母の日|父の日|こどもの日/],
];
const seasonOf = (title: string): string => SEASONS.find(([, re]) => re.test(title))?.[0] ?? '';
const slugType = (slug: string): string => slug.split('-').slice(0, 2).join('-');
const MAX_LINKS = 3;
const MIN_H2_BEFORE_RELATED = 3;

/** 本文 HTML の「関連記事」の節にある記事リンクの slug（出てくる順・重複なし）。節より前の H2 が足りなければ空。 */
function relatedSectionSlugs(bodyHtml: string): string[] {
  const h2Re = /<h2\b[^>]*>([\s\S]*?)<\/h2>/gi;
  let h2Before = 0;
  let m: RegExpExecArray | null;
  while ((m = h2Re.exec(bodyHtml)) !== null) {
    if (!RELATED_HEADING.test(m[1].replace(/<[^>]+>/g, '').trim())) {
      h2Before += 1;
      continue;
    }
    if (h2Before < MIN_H2_BEFORE_RELATED) return [];
    const rest = bodyHtml.slice(h2Re.lastIndex);
    const end = rest.search(/<h2\b/i);
    const section = end >= 0 ? rest.slice(0, end) : rest;
    const links = section.matchAll(/href="(?:https:\/\/kyounoko\.jp)?\/article\/([a-z0-9-]+)\/?(?:[#?][^"]*)?"/g);
    return [...new Set([...links].map((l) => l[1]))];
  }
  return [];
}

/**
 * 広げる記事のリンク先。割り付け（lib/next-read-pilot.ts）と同じ決め方: 「関連記事」の節のリンクから、
 * 凍結・除外の一覧・noindex と、季節の型が元の記事と違うものを外し、同じ地域・同じ slug の型を先に最大3本。
 */
function pickRolloutTargets(slug: string, bySlug: Map<string, FileArticleMeta>, bodyHtml: string): string[] | null {
  const self = bySlug.get(slug);
  if (!self || self.noindex || isTieupArticle(slug) || NEXT_READ_ROLLOUT_EXCLUDED.has(slug)) return null;
  const season = seasonOf(self.title);
  const score = (a: FileArticleMeta) =>
    (a.area === self.area ? 1 : 0) + (slugType(a.slug) === slugType(slug) ? 1 : 0);
  const candidates = relatedSectionSlugs(bodyHtml)
    .map((t) => bySlug.get(t))
    .filter((a): a is FileArticleMeta => {
      if (!a || a.noindex || a.slug === slug) return false;
      if (FROZEN_TARGET_SLUGS.has(a.slug) || NEXT_READ_ROLLOUT_EXCLUDED.has(a.slug)) return false;
      const s = seasonOf(a.title);
      return s === '' || s === season;
    })
    .sort((x, y) => score(y) - score(x));
  return candidates.slice(0, MAX_LINKS).map((a) => a.slug);
}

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
