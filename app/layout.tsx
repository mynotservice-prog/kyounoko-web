import type { Metadata, Viewport } from 'next';
import { Zen_Kaku_Gothic_New } from 'next/font/google';
import Script from 'next/script';
import { ADSENSE_SCRIPT_SRC, ADSENSE_CLIENT, ADSENSE_PUB_ID_CONFIGURED } from '@/lib/adsense';
import { PWARegister } from '@/components/common/PWARegister';
import { PWAInstallPrompt } from '@/components/common/PWAInstallPrompt';
import { AnalyticsRouteTracker } from '@/components/common/AnalyticsRouteTracker';
import { HardNavLinks } from '@/components/common/HardNavLinks';
import { ScrollDepthTracker } from '@/components/common/ScrollDepthTracker';
import { ScrollResetOnNavigate } from '@/components/common/ScrollResetOnNavigate';
import { Suspense } from 'react';
import './globals.css';
import './v2/v2.css';
import './styles/kk.css';
// ページ固有のCSS（top/article/spot/today）は各 page.tsx 側で import する。
// ここで読むと全ページに配信されてしまうため（2026-09-08）。

// Next.js 15 では theme-color / viewport は viewport export で指定する
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#FBF5E8',
};

// フォント定義（2026-11-30）
// 配信フォントは見出し用の Zen Kaku Gothic New 700 だけ。本文・UIは端末のゴシック（globals.css の --font-gothic）。
// 日本語の配信フォントは字の範囲ごとに百以上の分割ファイルになる。以前は4太さを preload していて、
// 本番トップの HTML に <link as="font"> が303本並び、実ユーザーの LCP 3.5秒・CLS 0.16（CrUX）の主な原因とみている。
// そこで1書体1太さ・先読みなしにし、ページの読み込みが終わってから html に wf を付けて使い始める
// （それまで見出しは端末のゴシックの太字）。一度読み込んだあとは同じタブの次のページから最初に使う（sessionStorage の印）。
// こよみ図鑑で 2026-11-09 に同じ型で直している。
const zenKaku = Zen_Kaku_Gothic_New({
  weight: '700',
  subsets: ['latin'],
  variable: '--font-zen',
  display: 'swap',
  preload: false,
});

// サイト共通メタデータ
export const metadata: Metadata = {
  metadataBase: new URL('https://kyounoko.jp'),
  title: {
    default: 'きょうのこ｜子育て家庭の「今日どうする？」を3分で決める',
    template: '%s｜きょうのこ',
  },
  description:
    '0〜6歳の子がいる家庭向け。天気・年齢・時間帯・予算から、今日の過ごし方を3分で決める意思決定サイトです。',
  keywords: ['子育て', '子ども', '育児', 'おでかけ', '幼児食', '家遊び', '共働き'],
  authors: [{ name: 'ながみー', url: 'https://kyounoko.jp/about' }],
  creator: 'ながみー',
  publisher: 'きょうのこ',
  formatDetection: { email: false, address: false, telephone: false },
  openGraph: {
    type: 'website',
    locale: 'ja_JP',
    siteName: 'きょうのこ',
    title: 'きょうのこ｜子育て家庭の「今日どうする？」を3分で決める',
    description: '天気・年齢・時間帯・予算から、今日の過ごし方を3分で決める子育て家庭向けサイト。',
    url: 'https://kyounoko.jp',
    images: [
      {
        url: '/img/ogp-default-v2.webp',
        width: 1200,
        height: 630,
        alt: 'きょうのこ',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'きょうのこ',
    description: '子育て家庭の「今日どうする？」を3分で決める。',
    images: ['/img/ogp-default-v2.webp'],
  },
  // Pinterest 連携: 子育て層の主要な視覚SNS流入源
  // pinterest:image / pinterest:description で Pin の見栄えを最適化
  other: {
    'pinterest-rich-pin': 'true',
    // サイト所有権の確認（ドメインクレーム）2026-06-26
    'p:domain_verify': '11e0bf79e24673de1681a0a441015e6a',
    'pinterest:image': 'https://kyounoko.jp/img/ogp-default-v2.webp',
    'pinterest:description': '子育て家庭の「今日どうする？」を3分で決めるサイト。0-6歳の天気・年齢・予算別に決定をサポート',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1,
    },
  },
  icons: {
    icon: [
      { url: '/icons/favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicon.ico', sizes: '32x32' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: [
      { url: '/icons/apple-touch-icon-180.png', sizes: '180x180' },
      { url: '/icons/apple-touch-icon-167.png', sizes: '167x167' },
      { url: '/icons/apple-touch-icon-152.png', sizes: '152x152' },
    ],
  },
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'きょうのこ',
  },
  // alternates.canonical は各ページの generateMetadata で個別指定する。
  // ここで '/' を指定すると上書きしていないページ全てが canonical=TOP になり、
  // Google が「TOP の重複」と判定してインデックスから外す問題が起きる（2026-06-12 GSC通知の主因）。
  // TOP ページは app/page.tsx で明示。
  verification: {
    google: 'NwebBqSUBnmbiHv6kY8lgriTPH3arJQeu4N7_oCxbOY',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const gaId = process.env.NEXT_PUBLIC_GA_ID;
  const clarityId = process.env.NEXT_PUBLIC_CLARITY_ID;

  return (
    <html
      lang="ja"
      className={zenKaku.variable}
      suppressHydrationWarning
    >
      <head>
        {/* 同じタブで配信フォントを読み込み済みなら最初から使う（下の wf の Script と対） */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(sessionStorage.getItem("wf"))document.documentElement.classList.add("wf")}catch(e){}`,
          }}
        />
        {/* Core Web Vitals: 主要サードパーティドメインへの早期接続。
            dns-prefetch + preconnect を併記しておく（preconnect 非対応ブラウザ向けに dns-prefetch がフォールバック）。
            AdSense / GA / Clarity は async でロードされるが、TLS handshake を並行化することで TBT/INP を軽減。 */}
        <link rel="preconnect" href="https://pagead2.googlesyndication.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://pagead2.googlesyndication.com" />
        <link rel="dns-prefetch" href="https://www.googletagmanager.com" />
        <link rel="dns-prefetch" href="https://www.google-analytics.com" />
        <link rel="dns-prefetch" href="https://www.clarity.ms" />
        {/* RSS / Atom フィード discovery（検索エンジンとフィードリーダー両対応） */}
        <link
          rel="alternate"
          type="application/rss+xml"
          title="きょうのこ - 最新記事 (RSS)"
          href="https://kyounoko.jp/feed.xml"
        />
        <link
          rel="alternate"
          type="application/atom+xml"
          title="きょうのこ - 最新記事 (Atom)"
          href="https://kyounoko.jp/atom.xml"
        />
        {/* JSON-LD: WebSite */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'WebSite',
              '@id': 'https://kyounoko.jp/#website',
              name: 'きょうのこ',
              // 望む順。どれも実際に使っている呼び名（URL・公式SNSの表示名）
              alternateName: ['kyounoko', 'きょうのこ｜東京0〜6歳 子連れおでかけ・イベント'],
              url: 'https://kyounoko.jp',
              inLanguage: 'ja',
              description:
                '0〜6歳の子がいる家庭向け。天気・年齢・時間帯・予算から、今日の過ごし方を3分で決める意思決定サイトです。',
              publisher: { '@id': 'https://kyounoko.jp/#organization' },
              // SERP の Sitelinks Search Box 表示要件
              potentialAction: {
                '@type': 'SearchAction',
                target: {
                  '@type': 'EntryPoint',
                  urlTemplate: 'https://kyounoko.jp/search?q={search_term_string}',
                },
                'query-input': 'required name=search_term_string',
              },
            }),
          }}
        />
        {/* JSON-LD: Organization */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'Organization',
              '@id': 'https://kyounoko.jp/#organization',
              name: 'きょうのこ',
              alternateName: ['kyounoko', 'きょうのこ｜子育ての「今日どうする」'],
              url: 'https://kyounoko.jp',
              slogan: '子育て家庭の「今日どうする？」を3分で決める',
              description: '0〜6歳の子を育てる家庭向けの、子連れのおでかけ・外食の情報サイト。年齢・駅・天気を選んで1日の流れを組めるツール、駅ごとの子連れ向けのお店の情報、施設の情報と記事を公開しています。',
              // 公式SNS等 — Google のエンティティ認識（指名検索）を強化する sameAs。
              // note は高ドメイン権威 + プロフィール名「きょうのこ」+ 各記事から本サイトへ
              // バックリンクしており、新規ブランドのエンティティ確立に最も効く信号源。
              sameAs: [
                'https://note.com/kyounoko',
                'https://www.instagram.com/kyounoko_family_plan/',
                'https://x.com/kyounoko_family',
              ],
              logo: {
                '@type': 'ImageObject',
                '@id': 'https://kyounoko.jp/#logo',
                url: 'https://kyounoko.jp/icons/icon-512.png',
                width: 512,
                height: 512,
                caption: 'きょうのこ',
              },
              image: { '@id': 'https://kyounoko.jp/#logo' },
              founder: {
                '@type': 'Person',
                '@id': 'https://kyounoko.jp/about#author',
                name: 'ながみー',
                url: 'https://kyounoko.jp/about',
              },
              foundingDate: '2026-01',
              areaServed: { '@type': 'Country', name: 'Japan' },
              knowsAbout: [
                '子育て', '幼児食', '共働き育児', 'おでかけ',
                '東京23区子連れスポット', 'ベビー用品', '保育園',
              ],
              contactPoint: {
                '@type': 'ContactPoint',
                email: 'service@remegift.jp',
                contactType: 'customer support',
                url: 'https://kyounoko.jp/contact',
                availableLanguage: ['Japanese'],
              },
            }),
          }}
        />
        {/* AdSense 所有権確認メタタグ（審査中も含めて常に配信） */}
        <meta name="google-adsense-account" content={ADSENSE_CLIENT} />
        {/* AdSense スクリプト本体は <body> 下部に next/script で移動した。
            head 内の async <script> は本文 HTML パース前から DNS lookup/接続を始め、
            LCP/TBT を 200ms 級で押し下げていた。<meta google-adsense-account> は
            head に残しているので所有権確認・クロール検出は維持される。 */}
      </head>
      <body className="font-sans">
        {/* キーボード操作者向け: メインコンテンツへ直接ジャンプするスキップリンク。
            通常は画面外、フォーカス時のみ表示される。各ページの <main> もしくは
            主要 <article> に id="main" を付けることで効く。 */}
        <a href="#main" className="skip-link">本文へスキップ</a>
        {/* クリック計測とアフィリエイトのリファラ。page_view は送らない（gtag config と GA4 拡張計測が送る）。 */}
        <Suspense fallback={null}>
          <AnalyticsRouteTracker />
        </Suspense>
        {/* サイト内リンクを画面ごと読み込む遷移にして、移動先にも自動広告を出す（2026-10-25）。 */}
        <HardNavLinks />
        <ScrollDepthTracker />
        {/* 遷移時に先頭へ戻す。入れ子スクロール廃止(PR #150)で App Router 内蔵の
            スクロールリセットが効かなくなったため明示的に行う。詳細はコンポーネント内のコメント。 */}
        <ScrollResetOnNavigate />
        {children}

        {/* Google Analytics 4
            CWV/計測精度対策:
            1. dataLayer と gtag は **beforeInteractive** で同期初期化する。
               これにより、ユーザーがFCP直後にHero CTAをクリックしても
               trackEvent → window.gtag は確実に呼び出せる（取りこぼし防止）。
            2. 本体スクリプト (googletagmanager) は afterInteractive のままに
               しておきLCP/TBTへの影響を最小化。dataLayer に積まれた event は
               スクリプト読み込み後に自動消化される。
            3. 画面を読み直さない遷移の page_view は GA4 の拡張計測「ページの変更」が送る
               （AnalyticsRouteTracker からは送らない。2026-10-25 に二重送信を撤去）。 */}
        {gaId && (
          <>
            <Script id="ga-init" strategy="beforeInteractive">
              {`
                // /admin/* は管理画面なのでGA計測を完全停止する。
                // window.__KYO_NO_GA フラグを立てて、trackEvent / AnalyticsRouteTracker
                // 側のガードと連動。これにより指標がクリーンに保たれる。
                window.__KYO_NO_GA = (typeof location !== 'undefined' && location.pathname && location.pathname.indexOf('/admin') === 0);
                if (!window.__KYO_NO_GA) {
                  window.dataLayer = window.dataLayer || [];
                  window.gtag = window.gtag || function(){dataLayer.push(arguments);};
                  gtag('js', new Date());
                  gtag('config', '${gaId}', { send_page_view: true });
                } else {
                  // adminでも gtag シンボル自体は no-op で定義しておく（参照エラー防止）
                  window.gtag = window.gtag || function(){};
                }
              `}
            </Script>
            {/* GA 本体スクリプト。adminページではフラグで読み込みも止める
                （beforeInteractive で立てた window.__KYO_NO_GA を見て、true なら src を空にして
                 ネットワークリクエスト自体を発生させない）。
                Next.js Script は src 必須なので、ダミー data:URI で no-op にしておく。 */}
            <Script
              id="ga-tag-loader"
              strategy="afterInteractive"
            >{`
              (function(){
                if (window.__KYO_NO_GA) return;
                var s = document.createElement('script');
                s.async = true;
                s.src = 'https://www.googletagmanager.com/gtag/js?id=${gaId}';
                document.head.appendChild(s);
              })();
            `}</Script>
          </>
        )}

        {/* Microsoft Clarity
            CWV対策: lazyOnload に変更（idle中にロード、INP/TBT に効く）。
            Clarity はセッション計測なので afterInteractive → lazyOnload にしてもデータ取得への影響は限定的。 */}
        {clarityId && (
          <Script id="clarity-init" strategy="lazyOnload">
            {`
              if (window.__KYO_NO_GA) {} else
              (function(c,l,a,r,i,t,y){
                c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
                t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
                y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
              })(window, document, "clarity", "script", "${clarityId}");
            `}
          </Script>
        )}

        {/* AdSense スクリプト（adsbygoogle.js）
            head ではなく afterInteractive(=メイン JS の後) で読み込み、LCP/TBT を改善。
            審査クローラは body 内の adsbygoogle.js でも検出するため「準備中」状態には
            影響しない（meta google-adsense-account も head に残している）。
            <ins>(AdSlot) は ADSENSE_ENABLED で別制御。

            data-overlays="bottom" (2026-08-04):
            自動広告のアンカー広告を「下部のみ」に固定する。実測(2026-08-04・本番/375px)では
            position:fixed top:0 の上部アンカーが 248px ＝ モバイル画面(812px)の 30.5% を常時占有し、
            ヘッダー68pxと合わせて第一画面の39%が広告とクロームで埋まっていた。
            アンカーは28日で収益の44.2%(¥4,767)・可視率93.5%を稼ぐ最優秀枠なので枠自体は残し、
            位置だけ下部へ移す。下部でも常時画面内にいるため可視率はほぼ維持される見込み。
            Google は「上部を無効にすると収益が下がる可能性がある」と注意しているため、
            ここは 8月中旬に AdSense のフォーマット別実測で必ず振り返ること(想定リスク 月-¥0〜1,000)。
            なおこの属性は管理画面の「オーバーレイ形式 → アンカー広告の位置」設定を上書きする。
            戻すときはこの属性を消すだけでよい。 */}
        {ADSENSE_PUB_ID_CONFIGURED && (
          <Script
            id="adsense-loader"
            src={ADSENSE_SCRIPT_SRC}
            strategy="afterInteractive"
            crossOrigin="anonymous"
            data-overlays="bottom"
          />
        )}

        {/* 見出しの配信フォントはページの読み込み後に使い始める（LCP・CLS 対策。上のフォント定義を参照） */}
        <Script id="wf" strategy="lazyOnload">
          {`document.documentElement.classList.add("wf");try{sessionStorage.setItem("wf","1")}catch(e){}`}
        </Script>

        {/* PWA: Service Worker 登録（本番のみ）と、2回目以降の訪問者向けインストール促進 */}
        <PWARegister />
        <PWAInstallPrompt />
      </body>
    </html>
  );
}
