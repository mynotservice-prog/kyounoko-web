/**
 * 約束できる事実が1つも無い駅×条件ページを、索引から外す条件（2026-12-25）。
 *
 * 条件に合うと確かめられた店が0のページ。ページは配信を続け（リンクは切れない）、
 * noindex にしてサイトマップから外すだけ。台帳の作り直しで店が1つでも確かめられたら自動で戻る。
 * 条件はこのファイルだけで決める（page.tsx と sitemap.ts の両方が呼ぶ）。
 */
import { getConditionStores } from './station-cond-stores';

export function isStationConditionWithoutFacts(slug: string, condition: string): boolean {
  return getConditionStores(slug, condition)?.within1000 === 0;
}
