'use client';

import { useEffect, useRef, useState } from 'react';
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
 * - 高さは CSS（app/globals.css の .inad-exp49 の min-height・画面幅ごと）で先に確保する。.ad-slot の
 *   content-visibility は使わない（画面外で中身の幅が 0 と測られると AdSense が枠を埋めないため）。
 * - 広告が入らなかったとき（AdSense が ins に data-ad-status="unfilled" を付ける）は、枠が画面の下に外れているときだけ畳む。
 *   画面の中で畳むと約370px が一度に消えて CLS になり、画面の上で畳んでも記事ページでは CLS が出たので、それ以外は高さを残す。
 * - push は useEffect で1回（ページ内の移動でも枠が埋まるように、本文中の <script> ではなくクライアントで呼ぶ）。
 */
export function InArticleAd() {
  const boxRef = useRef<HTMLDivElement>(null);
  const insRef = useRef<HTMLModElement>(null);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    const ins = insRef.current;
    const box = boxRef.current;
    if (!ins || !box) return;
    if (!ins.getAttribute('data-adsbygoogle-status')) {
      try {
        (window.adsbygoogle = window.adsbygoogle || []).push({});
      } catch {
        // 広告ブロッカーなどで失敗しても本文の表示には影響させない
      }
    }
    let io: IntersectionObserver | null = null;
    const watchForCollapse = () => {
      if (io || typeof IntersectionObserver === 'undefined') return;
      io = new IntersectionObserver((entries) => {
        // 画面の下に外れたときだけ畳む。画面の上（読み終えた側）で畳むと記事ページでは CLS 0.393 が出たので、高さを残す。
        const below = entries.some(
          (e) => !e.isIntersecting && e.boundingClientRect.top >= (e.rootBounds?.bottom ?? window.innerHeight),
        );
        if (below) {
          setCollapsed(true);
          io?.disconnect();
        }
      });
      io.observe(box);
    };
    const mo = new MutationObserver(() => {
      if (ins.getAttribute('data-ad-status') === 'unfilled') {
        mo.disconnect();
        watchForCollapse();
      }
    });
    mo.observe(ins, { attributes: true, attributeFilter: ['data-ad-status'] });
    if (ins.getAttribute('data-ad-status') === 'unfilled') watchForCollapse();
    return () => {
      mo.disconnect();
      io?.disconnect();
    };
  }, []);

  if (!ADSENSE_SLOT_IN_ARTICLE_EXP49) return null;
  return (
    <div ref={boxRef} className={collapsed ? 'inad-exp49 is-unfilled' : 'inad-exp49'}>
      <span className="ad-label" aria-label="広告">広告</span>
      <ins
        ref={insRef}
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
