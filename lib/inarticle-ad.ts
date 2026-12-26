/**
 * 記事中の手動の広告枠1つ（実験49・2026-11-30 作成・変更案の段階では本番に出ていない）。
 *
 * - 出すのは、試しの処置の記事（lib/inarticle-ad-pilot.ts）と、判定の合格後に広げる記事。広げる対象は indexable で、
 *   凍結 slug・タイアップ記事・lib/inarticle-ad-rollout-excluded.ts（ほかの実験の処置・対照など）でない記事。
 *   試しの対照の記事も広げる対象に入る。割り付けの表（lib/inarticle-ad-pilot.ts）は判定の記録として書き換えない。
 * - 55か所の AdSlot を一括でオンにする環境変数（NEXT_PUBLIC_ADSENSE_ENABLED）は使わない。この枠はその変数と無関係に、
 *   lib/adsense.ts の ADSENSE_SLOT_IN_ARTICLE_EXP49 が入っているときだけ出る（空なら1枠も出ない）。
 * - 位置: 本文の文字量で 40〜65% の範囲で最初に始まる H2 の直前。ただし実験48「次に読む」の位置
 *   （本文 HTML の長さの 1/3 を過ぎた最初の H2）と同じ H2 は使わない。アフィリのリンク（rel="sponsored"）から
 *   本文の文字で 250 字以内の H2 も使わない（AdSense の広告とアフィリを隣り合わせにしない・8/24 の運用）。
 * - 枠の高さは CSS で先に確保する（app/globals.css の .inad-exp49 の min-height）。広告が入らなかったときは、
 *   枠が画面の外にあるときだけ畳む（components/ads/InArticleAd.tsx）。
 */
import { ADSENSE_SLOT_IN_ARTICLE_EXP49 } from './adsense';
import { getAllFileArticles } from './articles';
import { FROZEN_TARGET_SLUGS } from './auto-internal-links';
import { INARTICLE_AD_CONTROL, INARTICLE_AD_TREATED } from './inarticle-ad-pilot';
import { INARTICLE_AD_ROLLOUT_EXCLUDED } from './inarticle-ad-rollout-excluded';
import { isTieupArticle } from './reservation-cta';

const TREATED = new Set(INARTICLE_AD_TREATED);
const CONTROL = new Set(INARTICLE_AD_CONTROL);

/** 実験49 の群（CLS の計器 components/ads/Exp49Cls.tsx 用）。処置 't'・対照 'c'・それ以外 null。ユニットの ID が空なら null。 */
export function exp49Group(slug: string): 't' | 'c' | null {
  if (!ADSENSE_SLOT_IN_ARTICLE_EXP49 || FROZEN_TARGET_SLUGS.has(slug)) return null;
  return TREATED.has(slug) ? 't' : CONTROL.has(slug) ? 'c' : null;
}

/**
 * この記事に記事中の手動の枠を出すか。ユニットの ID が入っていて、凍結 slug でないことが前提。
 * 試しの処置の記事は今までどおり出す。それ以外は、indexable で、タイアップでも除外の一覧でもない記事に出す。
 */
export function isInArticleAdTarget(slug: string): boolean {
  if (!ADSENSE_SLOT_IN_ARTICLE_EXP49 || FROZEN_TARGET_SLUGS.has(slug)) return false;
  if (TREATED.has(slug)) return true;
  if (isTieupArticle(slug) || INARTICLE_AD_ROLLOUT_EXCLUDED.has(slug)) return false;
  const meta = getAllFileArticles().find((x) => x.slug === slug);
  return Boolean(meta) && !meta!.noindex;
}

const RELATED_HEADING = /^(関連記事|関連する記事|あわせて読みたい|合わせて読みたい|こちらもおすすめ|次に読みたい|次に読む|よくある質問|まとめ)/;
const START = 0.4;
const END = 0.65;
const AFFILIATE_GAP = 250;

const textLength = (html: string): number => html.replace(/<[^>]+>/g, '').replace(/\s+/g, '').length;

/**
 * 本文 HTML を記事中の広告枠の位置で2つに分ける。条件を満たす H2 が無ければ null（枠を出さない）。
 * nextReadIndex は「次に読む」を実際に出す位置（本文 HTML の添字）。そこからも本文の文字で 250 字は離す。
 */
export function splitBodyForInArticleAd(bodyHtml: string, nextReadIndex?: number): [string, string] | null {
  if (!bodyHtml) return null;
  const total = textLength(bodyHtml);
  if (total === 0) return null;

  // 実験48 の差し込み位置（lib/next-read.ts の splitBodyForNextRead と同じ決め方）。この H2 は使わない。
  const third = bodyHtml.length / 3;
  let nextReadAt = -1;

  // アフィリのリンクの位置（本文の文字の位置）。
  const sponsored: number[] = [];
  const aRe = /<a\b[^>]*rel="[^"]*sponsored[^"]*"[^>]*>/gi;
  let a: RegExpExecArray | null;
  while ((a = aRe.exec(bodyHtml)) !== null) sponsored.push(textLength(bodyHtml.slice(0, a.index)));

  // 「次に読む」のリンクの列と広告を隣り合わせにしない（アフィリのリンクと同じ間隔）。
  if (nextReadIndex !== undefined) sponsored.push(textLength(bodyHtml.slice(0, nextReadIndex)));

  const h2Re = /<h2\b[^>]*>([\s\S]*?)<\/h2>/gi;
  let m: RegExpExecArray | null;
  let seen = 0;
  while ((m = h2Re.exec(bodyHtml)) !== null) {
    seen += 1;
    const heading = m[1].replace(/<[^>]+>/g, '').trim();
    if (RELATED_HEADING.test(heading)) return null;
    if (nextReadAt === -1 && m.index >= third) nextReadAt = m.index;
    if (seen === 1 || m.index === nextReadAt) continue;
    const pos = textLength(bodyHtml.slice(0, m.index));
    const ratio = pos / total;
    if (ratio < START) continue;
    if (ratio > END) return null;
    if (sponsored.some((p) => Math.abs(p - pos) < AFFILIATE_GAP)) continue;
    return [bodyHtml.slice(0, m.index), bodyHtml.slice(m.index)];
  }
  return null;
}
