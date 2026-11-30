'use client';

import { useEffect, useRef } from 'react';
import { ADSENSE_CLIENT, ADSENSE_SLOT_IN_ARTICLE_EXP49 } from '@/lib/adsense';

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

/**
 * 実験49 の記事中の手動の広告枠（AdSense の記事内広告・in-article）。処置の記事の本文の途中に1つだけ出す。
 * 出す・出さないの判定はサーバー側（lib/inarticle-ad.ts）。ここは枠を描くだけ。
 *
 * - 高さは CSS（app/globals.css の .inad-exp49 の min-height）で先に確保する。.ad-slot の content-visibility は
 *   使わない（画面外で中身の幅が 0 と測られると AdSense が枠を埋めないため）。
 * - 広告が入らなかったとき（AdSense が data-ad-status="unfilled" を付ける）は CSS で枠ごと畳む。
 * - 読み込み後の push は useEffect で1回だけ。ページ内の移動（Next のリンク遷移）でも枠が埋まるようにするため、
 *   AdSlot のような本文中の <script> ではなくクライアントで呼ぶ。
 */
export function InArticleAd() {
  const ref = useRef<HTMLModElement>(null);
  useEffect(() => {
    const ins = ref.current;
    if (!ins || ins.getAttribute('data-adsbygoogle-status')) return;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      // 広告ブロッカーなどで失敗しても本文の表示には影響させない
    }
  }, []);
  if (!ADSENSE_SLOT_IN_ARTICLE_EXP49) return null;
  return (
    <div className="inad-exp49">
      <span className="ad-label" aria-label="広告">広告</span>
      <ins
        ref={ref}
        className="adsbygoogle"
        style={{ display: 'block', textAlign: 'center' }}
        data-ad-client={ADSENSE_CLIENT}
        data-ad-slot={ADSENSE_SLOT_IN_ARTICLE_EXP49}
        data-ad-layout="in-article"
        data-ad-format="fluid"
      />
    </div>
  );
}
