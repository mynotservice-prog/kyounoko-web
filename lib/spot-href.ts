import { CHAIN_SPOT_REDIRECTS } from './chain-spot-redirects';

const REDIRECT_TO = new Map(CHAIN_SPOT_REDIRECTS.map((r) => [r.from, r.to]));

/** スポットへのリンク先。記事へ転送しているチェーンのスポットは、転送先を直接指す。 */
export function spotHref(slug: string): string {
  return REDIRECT_TO.get(slug) ?? `/spot/${slug}`;
}
