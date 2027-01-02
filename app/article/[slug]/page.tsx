import '@/app/styles/article-v3.css';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { V2Frame } from '@/components/v2/V2Frame';
import { getArticle, getArticleIds } from '@/lib/microcms';
import {
  getAllFileArticles,
  getAllFileArticleSlugs,
  getFileArticle,
  getKvOnlyArticleMetas,
  getRelatedFileArticles,
  type FileArticle,
  type FileArticleMeta,
} from '@/lib/articles';
import { displayDescription, displayTitle } from '@/lib/display-title';
import { ShareBar } from '@/components/article/ShareBar';
import { TableOfContents } from '@/components/article/TableOfContents';
import { ArticleAccordionAnchors } from '@/components/article/ArticleAccordionAnchors';
import { PRBadge, ProvidedBadge } from '@/components/affiliate/PRBadge';
import { AffiliateLinkGroup } from '@/components/affiliate/AffiliateLinkGroup';
import { RelatedItemsCTA } from '@/components/article/RelatedItemsCTA';
import { NextPlanCTA } from '@/components/article/NextPlanCTA';
import { InlineItemCTA } from '@/components/article/InlineItemCTA';
import { getAffiliateProducts } from '@/lib/affiliate-products';
import { pinImageUrl, pinImagePath } from '@/lib/pin-images';
import { altForImage, imageNote, ldImage, ogImageAlt } from '@/lib/image-provenance';
import {
  getRelatedItemsForArticle,
  getRestaurantBridgeOffer,
  getRestaurantFoodHubLinks,
  getChainCrossLinks,
  getGenreRivalLinks,
  getDayPlanCta,
  extractChecklistSection,
  allowsFoodBridgeAlongsideCoop,
  splitBodyAtSection,
} from '@/lib/article-product-hints';
import { getClusterNav } from '@/lib/article-cluster-links';
import { ClusterNav } from '@/components/article/ClusterNav';
import { NextRead } from '@/components/article/NextRead';
import { getNextRead, splitBodyForNextRead } from '@/lib/next-read';
import { getChainFacilitiesForArticle, FACILITY_LABELS, type FacilityKey } from '@/lib/chain-facilities';
import { ChainFacilitiesBox } from '@/components/article/ChainFacilitiesBox';
import { HomePlayCards } from '@/components/article/HomePlayCards';
import { getHomePlays } from '@/lib/home-play';
import { ChainComparisonTable } from '@/components/article/ChainComparisonTable';
import { ParentEasePanel } from '@/components/article/ParentEasePanel';
import { getParentEaseForArticle } from '@/lib/parent-ease';
import {
  getRestaurantReservationOffer,
  getCoopOffer,
  getTravelOffer,
  getLeisureBridgeOffer,
  getArticleFacilityTicketOffer,
  isTieupArticle,
} from '@/lib/reservation-cta';
import { ReservationCTA } from '@/components/article/ReservationCTA';
import { getApplyOffer } from '@/lib/apply-offers';
import { getSupervisor } from '@/lib/supervisors';
import { SupervisorLabel } from '@/components/article/SupervisorLabel';
import { AdSlot } from '@/components/ads/AdSlot';
import { InArticleAd } from '@/components/ads/InArticleAd';
import { Exp49Cls } from '@/components/ads/Exp49Cls';
import { exp49Group, isInArticleAdTarget, splitBodyForInArticleAd } from '@/lib/inarticle-ad';
import { getTagsForArticle } from '@/lib/tags';
import { FavoriteButton } from '@/components/ui/FavoriteButton';
import { TriedButton } from '@/components/ui/TriedButton';
import { EditorialDisclosure } from '@/components/article/EditorialDisclosure';
import { getExtraSchemasForArticle } from '@/lib/article-schema-enhancers';
import { buildStationLinkForArticle } from '@/lib/article-station-link';
import { getRelatedPlansForArticle } from '@/lib/cross-links';
import { CrossLinkCards } from '@/components/article/CrossLinkCards';
import { SituationFallback } from '@/components/article/SituationFallback';
import { YouTubeEmbed } from '@/components/article/YouTubeEmbed';
import { YouTubeSearchLink } from '@/components/article/YouTubeSearchLink';
import { PersonalizedHint } from '@/components/common/PersonalizedHint';
import { AgeMonthCalculator } from '@/components/interactive/AgeMonthCalculator';
import { BabyCarRouteEstimator } from '@/components/interactive/BabyCarRouteEstimator';
import { NaptimeFitFinder } from '@/components/interactive/NaptimeFitFinder';
import { LineCta } from '@/components/common/LineCta';
import { articleCategoryLabel } from '@/lib/article-categories';
import { ArticleRowList } from '@/components/article/ArticleRowList';
import { KkSectionTitle } from '@/components/kk/KkSectionTitle';
import { KkIcon } from '@/components/kk/KkIcon';
import { KkAddToHomeCard } from '@/components/kk/KkAddToHomeCard';
import { KkFooter } from '@/components/kk/KkFooter';
import { KkGoogleFavorite } from '@/components/kk/KkGoogleFavorite';
import { allowAmazonAlt } from '@/lib/amazon-alt';
import { KkFacilityInquiryLink } from '@/components/kk/KkFacilityInquiryLink';
import { getArticlePr } from '@/lib/pr-placements';
import { PrCard } from '@/components/pr/PrCard';
import { optimizedImgAttrs } from '@/lib/img-optimize';

// 記事ヒーロー（.container-article 最大760px・左右余白込み）の表示幅。先読みと <img> で同じ値を使う
const HERO_IMG_SIZES = '(max-width: 760px) 100vw, 720px';

/**
 * 本文HTML内の <table> を横スクロール用ラッパで包む（2026-09 リニューアル）。
 * テーブル自体は width:100% のまま角丸枠で描画し、狭い画面ではラッパ側がスクロールする。
 * テキスト・リンク・見出しには一切触れない（見た目のみ）。
 */
function wrapTables(html: string): string {
  return html.replace(/<table\b/g, '<div class="av3-tbl"><table').replace(/<\/table>/g, '</table></div>');
}

/**
 * 本文の定型セクション（H2 の文言で識別）を <section class="..."> で包む（2026-09 §3-2）。
 * 役割ごとに見せ方を変えるための「入れ物」を足すだけで、
 * 見出しタグ・見出し文言・本文テキスト・リンク・画像には一切触れない。
 *   - 我が家のリアル      → 小さなラベル＋本文（編集部コメント風）
 *   - ここまで読んだ人が…  → 次の疑問を選ぶテキスト中心のリスト
 *   - 出典                → 末尾に静かに置く注記
 */
const BODY_SECTION_CLASSES: ReadonlyArray<readonly [RegExp, string]> = [
  [/^我が家のリアル/, 'av3-mylife'],
  [/^ここまで読んだ人/, 'av3-nextq'],
  [/^出典/, 'av3-sources'],
];

function wrapNamedSections(html: string): string {
  const heads: { at: number; cls: string | null }[] = [];
  const re = /<h2\b[^>]*>([\s\S]*?)<\/h2>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const text = m[1].replace(/<[^>]+>/g, '').trim();
    const hit = BODY_SECTION_CLASSES.find(([pattern]) => pattern.test(text));
    heads.push({ at: m.index, cls: hit ? hit[1] : null });
  }
  let out = html;
  // 後ろから挿入して、前方のインデックスをずらさない
  for (let i = heads.length - 1; i >= 0; i--) {
    const cls = heads[i].cls;
    if (!cls) continue;
    const start = heads[i].at;
    const end = i + 1 < heads.length ? heads[i + 1].at : out.length;
    out = out.slice(0, start) + `<section class="${cls}">` + out.slice(start, end) + '</section>' + out.slice(end);
  }
  return out;
}

/**
 * 長い段落を句点で分割して読みやすくする（2026-09-09 社長指示）。
 *
 * スポットページと同じ考え方。**文字は1字も足し引きしない**（`。` の位置で `</p><p>` を挟むだけ）。
 * リンクや強調の途中で切らないよう、タグの外・インライン要素の外にある `。` でだけ分ける。
 * 3文以上ある長い段落だけが対象で、2文ずつにまとめる。
 */
function splitLongParagraphs(html: string): string {
  return html.replace(/<p>([\s\S]*?)<\/p>/g, (whole, inner: string) => {
    const plain = inner.replace(/<[^>]+>/g, '');
    if (plain.length < 90) return whole;

    // タグの外にある `。` の位置（inner 内のインデックス）を集める
    const cuts: number[] = [];
    let inTag = false;
    let depth = 0;
    for (let i = 0; i < inner.length; i++) {
      const c = inner[i];
      if (c === '<') {
        inTag = true;
        if (inner[i + 1] === '/') depth--;
        else if (!/^<(br|img|hr|wbr)\b/i.test(inner.slice(i))) depth++;
        continue;
      }
      if (c === '>') {
        inTag = false;
        continue;
      }
      if (!inTag && depth === 0 && c === '。') cuts.push(i + 1);
    }
    // 末尾の `。` は分割点にしない
    const points = cuts.filter((at) => at < inner.length);
    if (points.length < 2) return whole;

    // 2文ごとに区切る
    const chunks: string[] = [];
    let prev = 0;
    for (let k = 1; k < points.length; k += 2) {
      chunks.push(inner.slice(prev, points[k]));
      prev = points[k];
    }
    if (prev < inner.length) {
      const tail = inner.slice(prev);
      if (tail.replace(/<[^>]+>/g, '').trim().length > 0) chunks.push(tail);
      else if (chunks.length) chunks[chunks.length - 1] += tail;
    }
    if (chunks.length < 2) return whole;
    return chunks.map((c) => `<p>${c}</p>`).join('');
  });
}

/** 本文HTMLの共通整形（段落分け＋表の横スクロールラッパ＋定型セクションの入れ物）。 */
function prepareBody(html: string): string {
  return wrapNamedSections(wrapTables(splitLongParagraphs(html)));
}

// パーソナライズ枠を出すカテゴリ（今日の◯◯系のみ）
const PERSONALIZED_HINT_CATEGORIES = new Set(['today-doko', 'today-nani', 'today-taberu']);

/** 要約ボックス内の h3〜h6 は段落にする（本文の最初の h2 より前に見出しを置かない）。見た目は .tldr-sub で保つ。 */
function demoteHeadings(html: string): string {
  return html.replace(/<h[3-6]([^>]*)>/g, '<p class="tldr-sub"$1>').replace(/<\/h[3-6]>/g, '</p>');
}

export const revalidate = 86400; // 24hごとに再生成（編集は on-demand revalidation で即時反映）
// 未知 slug（KVのみ存在する新規記事など）は初回アクセス時にオンデマンド生成する
export const dynamicParams = true;

type Props = {
  params: Promise<{ slug: string }>;
};

// MicroCMS のカテゴリslug→日本語名フォールバック（ファイルベース記事用）

// 静的生成：MicroCMSとファイルベース、両方のパスを事前生成
export async function generateStaticParams() {
  const slugs = new Set<string>();

  try {
    const articles = await getArticleIds();
    for (const a of articles) slugs.add(a.slug);
  } catch {
    // ignore - MicroCMS未整備
  }

  for (const s of getAllFileArticleSlugs()) slugs.add(s);

  // KVにのみ存在する新規記事も静的生成対象に含める（次ビルド以降で静的化）
  try {
    for (const a of await getKvOnlyArticleMetas()) slugs.add(a.slug);
  } catch {
    // ignore
  }

  return Array.from(slugs).map((slug) => ({ slug }));
}

// MicroCMS -> なければファイルベースからメタ取得
async function resolveArticle(slug: string): Promise<
  | { kind: 'microcms'; data: NonNullable<Awaited<ReturnType<typeof getArticle>>> }
  | { kind: 'file'; data: FileArticle }
  | null
> {
  try {
    const microCms = await getArticle(slug);
    if (microCms) return { kind: 'microcms', data: microCms };
  } catch {
    // ignore - fall through to file-based
  }

  const file = await getFileArticle(slug);
  if (file) return { kind: 'file', data: file };

  return null;
}

// メタデータ動的生成
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const resolved = await resolveArticle(slug);
  if (!resolved) return { title: '記事が見つかりません' };

  if (resolved.kind === 'microcms') {
    const article = resolved.data;
    const description = article.metaDescription ?? article.lede?.substring(0, 120);
    // hero がある記事は記事画像優先、無ければ /api/og で動的生成。
    // /api/og は queryString からタイトルとカテゴリを受けて 1200x630 の OGP を返す。
    const dynamicOg = `/api/og?title=${encodeURIComponent(article.title)}&cat=${encodeURIComponent(article.category?.slug ?? '')}`;
    const ogImages = article.hero
      ? [{ url: article.hero.url, width: 1600, height: 900 }]
      : [{ url: dynamicOg, width: 1200, height: 630 }];
    return {
      title: article.title,
      description,
      openGraph: {
        title: article.title,
        description,
        url: `https://kyounoko.jp/article/${slug}`,
        type: 'article',
        publishedTime: article.publishedAt,
        modifiedTime: article.updatedAtManual ?? article.updatedAt,
        images: ogImages,
      },
      twitter: {
        card: 'summary_large_image',
        title: article.title,
        description,
        images: ogImages.map((i) => i.url),
      },
      alternates: { canonical: `/article/${slug}` },
      robots: article.noindex
        ? { index: false }
        : // generateMetadata が robots を返すと layout の設定を継承しないため、
          // Discover 前提の max-image-preview:large をここで明示する。
          {
            index: true,
            follow: true,
            googleBot: {
              index: true,
              follow: true,
              'max-image-preview': 'large' as const,
              'max-snippet': -1,
              'max-video-preview': -1,
            },
          },
    };
  }

  // file-based
  const article = resolved.data;
  const description = displayDescription(article.metaDescription ?? article.lede?.substring(0, 120) ?? '');
  // hero がある記事は記事画像優先、無ければ /api/og で動的生成。
  const dynamicOg = `/api/og?title=${encodeURIComponent(displayTitle(article.title, article.slug))}&cat=${encodeURIComponent(article.category)}`;
  const heroAbsolute = article.hero
    ? (article.hero.startsWith('http') ? article.hero : `https://kyounoko.jp${article.hero}`)
    : `https://kyounoko.jp${dynamicOg}`;
  const ogImages = article.hero
    ? [{ url: article.hero, width: 1600, height: 900, ...ogImageAlt(article.hero) }]
    : [{ url: dynamicOg, width: 1200, height: 630 }];
  // Pinterest 用の縦長(2:3)Pin画像。横長の「後」に og:image として追加で露出する。
  // 他SNSは1枚目(横長)を使うので共有カードは不変。Pinterestのピッカーで縦長が選べる。
  const pinImg = pinImageUrl(slug);
  const ogImagesWithPin = pinImg
    ? [...ogImages, { url: pinImg, width: 1000, height: 1500 }]
    : ogImages;
  return {
    // seoTitle は <title> だけに効かせる（H1・OG・JSON-LD は title のまま）。実験11（docs/experiments-active.md §11）
    title: displayTitle(article.seoTitle ?? article.title, article.slug),
    description,
    openGraph: {
      title: displayTitle(article.title, article.slug),
      description,
      url: `https://kyounoko.jp/article/${slug}`,
      type: 'article',
      publishedTime: article.publishedAt,
      modifiedTime: article.updatedAt,
      images: ogImagesWithPin,
    },
    twitter: {
      card: 'summary_large_image',
      title: displayTitle(article.title, article.slug),
      description,
      images: ogImages.map((i) => i.url),
    },
    // Pinterest Rich Pins 対応：縦長Pin画像があればそれ、無ければ hero をピン素材に
    other: {
      'pinterest-rich-pin': 'true',
      'pinterest:image': pinImg ?? heroAbsolute,
      'pinterest:description': description ?? '',
      'pinterest:title': displayTitle(article.title, article.slug),
    },
    alternates: { canonical: `/article/${slug}` },
    robots: article.noindex
      ? { index: false }
      : // generateMetadata が robots を返すと layout の設定を継承しないため、
        // Discover 前提の max-image-preview:large をここで明示する。
        {
          index: true,
          follow: true,
          googleBot: {
            index: true,
            follow: true,
            'max-image-preview': 'large' as const,
            'max-snippet': -1,
            'max-video-preview': -1,
          },
        },
  };
}

export default async function ArticlePage({ params }: Props) {
  const { slug } = await params;
  const resolved = await resolveArticle(slug);
  if (!resolved) notFound();

  if (resolved.kind === 'file') {
    return <FileArticleView article={resolved.data} />;
  }

  // ===== 以降、既存の MicroCMS 版レンダリング =====
  const article = resolved.data;

  // JSON-LD
  const articleUrl = `https://kyounoko.jp/article/${slug}`;
  const jsonLdArticle = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    '@id': `${articleUrl}#article`,
    inLanguage: 'ja',
    headline: article.title,
    description: article.metaDescription,
    datePublished: article.publishedAt,
    dateModified: article.updatedAtManual ?? article.updatedAt,
    author: {
      '@type': 'Person',
      '@id': 'https://kyounoko.jp/about#author',
      name: article.author?.name ?? 'ながみー',
      url: 'https://kyounoko.jp/about',
    },
    publisher: {
      '@type': 'Organization',
      '@id': 'https://kyounoko.jp/#organization',
      name: 'きょうのこ',
      url: 'https://kyounoko.jp',
      logo: { '@type': 'ImageObject', url: 'https://kyounoko.jp/icons/icon-512.png', width: 512, height: 512 },
    },
    image: article.hero?.url,
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': articleUrl,
      url: articleUrl,
    },
    speakable: {
      '@type': 'SpeakableSpecification',
      cssSelector: ['.page-head .lead'],
    },
  };

  const jsonLdBreadcrumb = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'HOME', item: 'https://kyounoko.jp/' },
      { '@type': 'ListItem', position: 2, name: article.category?.name ?? '', item: `https://kyounoko.jp/category/${article.category?.slug}` },
      { '@type': 'ListItem', position: 3, name: article.title },
    ],
  };

  // 2026-05 FAQ schema 無効対策: markdown/HTML を plain text 化＋空/短すぎる Q/A を除外
  const stripFaqMd = (text: string): string =>
    text
      .replace(/<[^>]+>/g, '')
      .replace(/\*\*(.+?)\*\*/g, '$1')
      .replace(/\*(.+?)\*/g, '$1')
      .replace(/__(.+?)__/g, '$1')
      .replace(/\[(.+?)\]\([^)]+\)/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/^[-*•]\s+/gm, '')
      .replace(/^>\s+/gm, '')
      .replace(/\n{2,}/g, ' ')
      .replace(/\n/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();

  const jsonLdFaq = article.faq?.length
    ? {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: article.faq
          .map(q => ({ question: stripFaqMd(q.question), answer: stripFaqMd(q.answer) }))
          .filter(q => q.question.length >= 5 && q.answer.length >= 20)
          .map(q => ({
            '@type': 'Question',
            name: q.question,
            acceptedAnswer: { '@type': 'Answer', text: q.answer },
          })),
      }
    : null;

  return (
    <>
      {/* LCP 改善: MicroCMS 記事の hero 画像を最優先で先読み */}
      {article.hero?.url && (
        <link rel="preload" as="image" href={`${article.hero.url}?w=1600`} fetchPriority="high" />
      )}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdArticle) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdBreadcrumb) }} />
      {jsonLdFaq && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdFaq) }} />}

      <V2Frame header="sub" active="home" backHref={article.category?.slug ? `/category/${article.category.slug}` : '/'}>

      {/* Breadcrumb */}
      <div className="container-article">
        <nav className="breadcrumb" aria-label="パンくず">
          <Link href="/">HOME</Link>
          <span className="sep">/</span>
          <Link href={`/category/${article.category?.slug}`}>{article.category?.name}</Link>
          <span className="sep">/</span>
          <span>{article.title}</span>
        </nav>
      </div>

      {/* Article hero image */}
      {article.hero && (
        <div className="article-hero" style={{ maxWidth: 920, margin: '8px auto 32px', padding: '0 var(--pad)' }}>
          <div
            className="article-hero-img"
            style={{
              width: '100%',
              aspectRatio: '16/9',
              borderRadius: 'var(--radius-lg)',
              backgroundImage: `url(${article.hero.url}?w=1600)`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
            role="img"
            aria-label={article.title}
          />
        </div>
      )}

      <article className="container-article">
        <header className="page-head">
          <Link href={`/category/${article.category?.slug}`} className="eyebrow" style={{ textDecoration: 'none' }}>
            Category · {article.category?.name}
          </Link>
          <h1>{article.title}</h1>
          <p className="lead">{article.lede}</p>
        </header>

        {/* パーソナライズ枠: 今日◯◯系カテゴリのみ表示。クライアントオンリー。 */}
        {article.category?.slug && PERSONALIZED_HINT_CATEGORIES.has(article.category.slug) && (
          <PersonalizedHint context="article" fallback="cta" />
        )}

        {/* 記事メタ: E-E-A-T のため著者・公開日・更新日を明示。
            ファイル版(FileArticleView)と表示構造を揃えている。 */}
        <div className="article-meta">
          <span className="article-meta-item">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <circle cx="12" cy="9" r="4" />
              <path d="M5 21c0-3.866 3.134-7 7-7s7 3.134 7 7" />
            </svg>
            <Link href="/authors/nagamy" style={{ color: 'inherit', textDecoration: 'none' }}>
              著者: <strong>ながみー</strong>
            </Link>
          </span>
          {article.publishedAt && (
            <>
              <span className="article-meta-sep" aria-hidden="true">·</span>
              <span className="article-meta-item">
                公開: {new Date(article.publishedAt).toLocaleDateString('ja-JP')}
              </span>
            </>
          )}
          {article.updatedAt && article.updatedAt !== article.publishedAt && (
            <>
              <span className="article-meta-sep" aria-hidden="true">·</span>
              <span className="article-meta-item">
                更新: {new Date(article.updatedAt).toLocaleDateString('ja-JP')}
              </span>
            </>
          )}
        </div>

        {/* Quick Info */}
        {(article.quickInfo_ageRanges || article.quickInfo_durationMin) && (
          <section
            style={{
              background: 'var(--paper-card)',
              border: '1px solid var(--line)',
              borderRadius: 'var(--radius-lg)',
              padding: '20px 22px',
              margin: '32px 0 40px',
            }}
            aria-label="この記事のクイック情報"
          >
            <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))' }}>
              {article.quickInfo_ageRanges?.length && (
                <QuickItem label="年齢" value={ageLabel(article.quickInfo_ageRanges)} />
              )}
              {article.quickInfo_durationMin && (
                <QuickItem label="所要時間" value={`${article.quickInfo_durationMin}分`} />
              )}
              {article.quickInfo_budget && (
                <QuickItem label="予算" value={budgetLabel(article.quickInfo_budget)} />
              )}
              {article.quickInfo_weather?.length && (
                <QuickItem label="天気" value={weatherJaList(article.quickInfo_weather)} />
              )}
            </div>
          </section>
        )}

        {/* Conclusion */}
        {article.conclusion && (
          <section
            style={{
              background:
                'radial-gradient(circle at 85% 20%, rgba(244,183,135,0.35) 0%, transparent 55%), radial-gradient(circle at 15% 85%, rgba(235,192,106,0.25) 0%, transparent 55%), linear-gradient(135deg, #FFFBF3 0%, #FBE8D8 60%, #F8ECCB 100%)',
              border: '1px solid rgba(201, 96, 62, 0.18)',
              borderRadius: 'var(--radius-lg)',
              padding: '28px 26px',
              margin: '40px 0',
            }}
          >
            <span style={{ fontFamily: 'var(--font-inter), Inter', fontSize: 10, letterSpacing: '.24em', textTransform: 'uppercase', color: 'var(--clay)', fontWeight: 600, marginBottom: 14, display: 'block' }}>
              Conclusion · 先に知りたい人へ
            </span>
            <div className="prose" dangerouslySetInnerHTML={{ __html: article.conclusion }} />
          </section>
        )}

        {/* Body */}
        <div className="prose" dangerouslySetInnerHTML={{ __html: article.body }} />

        {/* FAQ */}
        {article.faq && article.faq.length > 0 && (
          <section style={{ margin: '56px 0 24px' }}>
            <h2 style={{ fontFamily: 'var(--font-mincho)', fontWeight: 600, fontSize: 22, margin: '0 0 16px' }}>
              よくある質問
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {article.faq.map((q, i) => (
                <details
                  key={i}
                  className="faq-item"
                  style={{
                    background: 'var(--paper-card)',
                    border: '1px solid var(--line)',
                    borderRadius: 'var(--radius-md)',
                    overflow: 'hidden',
                  }}
                >
                  <summary
                    style={{
                      padding: '16px 20px',
                      fontWeight: 600,
                      fontSize: '14.5px',
                      cursor: 'pointer',
                      fontFamily: 'var(--font-mincho)',
                    }}
                  >
                    {q.question}
                  </summary>
                  <div
                    style={{
                      padding: '0 20px 18px',
                      fontSize: 14,
                      color: 'var(--ink-sub)',
                      borderTop: '1px solid var(--line)',
                    }}
                  >
                    <p style={{ margin: '14px 0 0' }}>{q.answer}</p>
                  </div>
                </details>
              ))}
            </div>
          </section>
        )}

        {/* 困った別解（回遊強化＋未登録記事への内部リンク獲得） */}
        <SituationFallback />

        {/* Author box */}
        {article.author && (
          <section
            style={{
              background: 'var(--paper-card)',
              border: '1px solid var(--line)',
              borderRadius: 'var(--radius-lg)',
              padding: 24,
              margin: '56px 0 0',
              display: 'grid',
              gridTemplateColumns: '64px 1fr',
              gap: 20,
            }}
          >
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: 999,
                background: 'var(--clay-soft)',
                color: 'var(--clay-deep)',
                display: 'grid',
                placeItems: 'center',
                fontWeight: 700,
                fontSize: 22,
                fontFamily: 'var(--font-mincho)',
              }}
            >
              こ
            </div>
            <div>
              <p style={{ fontFamily: 'var(--font-mincho)', fontSize: 15, fontWeight: 600, margin: '0 0 6px' }}>
                {article.author.name}
              </p>
              <p style={{ fontSize: 13, color: 'var(--ink-sub)', margin: '0 0 8px', lineHeight: 1.85 }}>
                {article.author.bio}
              </p>
              {article.author.credentials && (
                <div style={{ fontFamily: 'var(--font-inter)', fontSize: 10, color: 'var(--ink-mute)', letterSpacing: '.1em', textTransform: 'uppercase' }}>
                  {article.author.credentials}
                </div>
              )}
            </div>
          </section>
        )}

        {/* Related */}
        {article.relatedArticles && article.relatedArticles.length > 0 && (
          <section style={{ marginTop: 56 }}>
            <h2 style={{ fontFamily: 'var(--font-mincho)', fontWeight: 600, fontSize: 22, margin: '0 0 20px' }}>
              関連する記事
            </h2>
            <div
              style={{
                display: 'grid',
                gap: 20,
                gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
              }}
            >
              {article.relatedArticles.map(a => (
                <Link
                  key={a.id}
                  href={`/article/${a.slug}`}
                  style={{
                    background: 'var(--paper-card)',
                    border: '1px solid var(--line)',
                    borderRadius: 'var(--radius-lg)',
                    overflow: 'hidden',
                    textDecoration: 'none',
                    color: 'inherit',
                  }}
                >
                  <div
                    style={{
                      aspectRatio: '16/10',
                      backgroundColor: 'var(--peach-soft)',
                      overflow: 'hidden',
                    }}
                  >
                    {a.hero && (
                      <img
                        src={`${a.hero.url}?w=800`}
                        alt={a.title}
                        loading="lazy"
                        decoding="async"
                        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                      />
                    )}
                  </div>
                  <div style={{ padding: '16px 18px 20px' }}>
                    <div style={{ fontFamily: 'var(--font-mincho)', fontSize: 15, fontWeight: 600, margin: 0, lineHeight: 1.55 }}>
                      {a.title}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        <ShareBar url={articleUrl} title={article.title} label="記事をシェアする" />
      </article>

      </V2Frame>
    </>
  );
}

// ==========================================================================
// File-based article view
// ==========================================================================

function FileArticleView({ article }: { article: FileArticle }) {
  // 表示名は frontmatter ではなく正本の表から引く（表記揺れが構造化データに漏れるのを防ぐ）
  const categoryName = articleCategoryLabel(article.category, article.categoryName);
  const heroUrlAbsolute = article.hero
    ? article.hero.startsWith('http')
      ? article.hero
      : `https://kyounoko.jp${article.hero}`
    : undefined;
  const articleUrl = `https://kyounoko.jp/article/${article.slug}`;
  const relatedArticles: FileArticleMeta[] = getRelatedFileArticles(
    article.slug,
    article.category,
    3,
  );
  // 記事 → プラン（クロスリンク）。記事の category / area / 年齢で最大3件
  const relatedPlans = getRelatedPlansForArticle(article, { limit: 3 });
  // 画面・構造化データに出す題。採点や商品枠の判定には article.title をそのまま使う
  const shownTitle = displayTitle(article.title, article.slug);
  const publishedLabel = formatJaDate(article.publishedAt);
  const updatedLabel = formatJaDate(article.updatedAt);
  const showUpdated = publishedLabel !== updatedLabel;
  const affiliateProducts = getAffiliateProducts(article.slug);
  // hasAffiliate は次のいずれかで true:
  //   1. affiliate-products.ts に登録された記事（カード表示あり）
  //   2. 記事本文に楽天/Amazon/もしも/A8/バリュコマ等のアフィリエイト系URLが含まれる
  // これにより、affiliate-products.ts に未登録だが本文に楽天URLを含む記事
  // （楽天ランキング系の記事など）でも PRBadge を強制表示する → ステマ規制・AdSense ポリシー対応。
  const bodyHasAffiliateUrl =
    /(?:amzn\.to|amazon\.co\.jp\/[^\s"<]*tag=|item\.rakuten\.co\.jp|search\.rakuten\.co\.jp|hb\.afl\.rakuten|afl\.moshimo\.com|a8\.net|valuecommerce\.ne\.jp|px\.a8\.net|tg\.socdm\.com|booking\.com)/i.test(
      article.body || ''
    );
  const hasAffiliate = affiliateProducts.length > 0 || bodyHasAffiliateUrl;

  // 記事内インライン CTA 用：
  //   - 手作り商品カードがあれば先頭商品を使う。
  //   - 無ければ（本文リンク型の収益記事・通常記事とも）キーワード推定の先頭商品を1点だけ使う。
  //   - インラインは本文を遮る位置なので、カテゴリ単位の広いフォールバックは使わず
  //     キーワードが的確にマッチした記事のみに絞る（allowCategoryFallback: false）。
  //   - どちらも該当しない記事では出さない（null）。
  const keywordRelatedItems = getRelatedItemsForArticle(
    article.slug,
    article.category,
    article.title,
    { allowCategoryFallback: false },
  );
  const inlineCtaItem = affiliateProducts[0] ?? keywordRelatedItems[0];

  // 外食文脈の記事には高単価ブリッジ（幼児食宅配）を末尾に1点だけ添える。
  // 低単価グッズCTAとは別枠で、外食トラフィックを¥1,000〜/件のアフィへ橋渡しする。
  const restaurantBridge = getRestaurantBridgeOffer(
    article.slug,
    article.category,
    article.title,
  );

  // 外食記事向けネット予約CTA（ホットペッパー/VC）。env 未設定なら null（描画されない）。
  const reservationOffer = getRestaurantReservationOffer(
    article.slug,
    article.category,
    article.title,
  );

  // 食文脈（外食/離乳食/宅食）向け生協資料請求CTA（A8・高単価）。env 未設定なら null。
  const coopOffer = getCoopOffer(article.slug, article.category, article.title);

  // 旅行・おでかけ文脈向け子連れ宿予約CTA（じゃらん/A8）。env 未設定なら null。
  // area を渡すのは、水遊び面のアソビュー着地を都道府県一覧に深リンクするため。
  const travelOffer = getTravelOffer(
    article.slug,
    article.category,
    article.title,
    article.area,
  );

  // 外食・室内あそび場などの面向け「近くでおでかけ」レジャー予約CTA。
  // 日帰り意図に合わせアソビュー優先・未提携時はじゃらん宿泊に暫定フォールバック（lib側で出し分け）。
  // endOffer/ブリッジとは独立した専用枠のため、冷凍宅配ブリッジを奪わずに1枠だけ純加算する。
  // 両env未設定なら null（=非表示）。
  const leisureBridgeOfferRaw = getLeisureBridgeOffer(
    article.slug,
    article.category,
    article.title,
    article.area,
  );

  // 申込型（撮影の予約・習い事の体験）の導線。明示の一覧（lib/apply-offers.ts の APPLY_PLACEMENTS）に
  // 載った記事で、リンクと公式で確かめた文言の両方がある案件だけ。無ければ null（描画されない）。
  // noindex の記事とタイアップ記事には出さない。
  const applyOffer =
    article.noindex || isTieupArticle(article.slug) ? null : getApplyOffer(article.slug);

  // 読了後の高単価CTAは1枚だけ（UX/AdSense対策: PRブロック過密の解消）。
  // 優先度: 申込型(明示の一覧) > 施設のチケット(明示の一覧) > 生協(資料請求) > 宿予約 > 幼児食宅配ブリッジ。
  // 申込型は新しい枠を足さず、この1枚の枠に入る（ページあたりの上限は変えない）。
  // 1施設だけを扱う記事（lib/asoview-facilities.ts の一覧）は、その施設の販売ページへの導線を出す。
  const facilityTicketOffer =
    article.noindex || isTieupArticle(article.slug) ? null : getArticleFacilityTicketOffer(article.slug);
  const endOffer = applyOffer ?? facilityTicketOffer ?? coopOffer ?? travelOffer ?? null;
  // 通常は末尾の高単価CTAは1枚に絞る(endOffer優先)。ただし離乳食/幼児食の濃い意図面
  // (GSC実流入あり・明示allowlist)では、生協(資料請求)と冷凍宅配ブリッジ(高EPC・年齢一致で
  // ファーストスプーン/mogumo)は補完関係のため両方を1枠ずつ併載する。allowlist外は従来どおり。
  const showBridge =
    !!restaurantBridge &&
    (!endOffer || (!!coopOffer && allowsFoodBridgeAlongsideCoop(article.slug)));

  // レジャー枠は「末尾スロットが空いているページ」にだけ出す（枠数を増やさないための条件）。
  // 理由は2つ:
  //  1. 水遊び面は travelOffer 側で既にアソビューが出るため、重ねるとアソビュー枠が2つになる。
  //  2. AdSense: 記事末尾は AdSlot(article-end) の直上。ここにPRブロックを積み増すと
  //     広告の視認可能率（実測 92.5%→65.7% に低下済）をさらに押し下げ、
  //     「価値の低い広告枠／広告過多」のポリシーリスクにも近づく。
  //     本変更は生協枠を外食面から外した分の“置き換え”に留め、ページあたりのPR枠数は
  //     どの面でも増やさない（純増ゼロ）。
  const leisureBridgeOffer = endOffer ? null : leisureBridgeOfferRaw;

  // 判定ボックス前出し(戦略§7): 本文中の「子連れチェックリスト」H2セクションを
  // 抽出してヒーロー直下(クイック情報の隣)へ移動。無い記事は従来どおり。
  const checklistSplit = extractChecklistSection(article.body);

  // 本文HTML（チェックリスト前出し時は抽出後の残り）。
  // レバー1（2026-08-04 PR#149）の治療群8本だけ本文中へ InlineItemCTA を1枚差し込む配線は、
  // 本判定（2026-09-15・PV比0.411%＜1.2%で収益不合格）の事前凍結どおり撤去した（2026-10-10）。
  const renderBodyHtml = checklistSplit ? checklistSplit.rest : article.body;

  // おうち遊び記事: frontmatter homePlays の遊びを、本文の「遊び方カード」H2セクション末尾に
  // DB駆動カード(lib/home-play.ts)として差し込む。該当H2が無ければ本文末尾に出す。
  const homePlays = article.homePlays?.length ? getHomePlays(article.homePlays) : [];
  const homePlaySplit = homePlays.length
    ? splitBodyAtSection(renderBodyHtml, /遊び方カード|遊びカード/) ?? [renderBodyHtml, '']
    : null;

  // 有償PR枠（lib/pr-placements.ts）: 指定H2セクションの直後に1枠。該当H2が無ければ本文末尾。
  const articlePr = homePlaySplit ? null : getArticlePr(article.slug);
  const prSplit = articlePr
    ? splitBodyAtSection(renderBodyHtml, articlePr.afterHeading) ?? [renderBodyHtml, '']
    : null;

  // 「次に読む」（実験48 の型）: 対象の記事（lib/next-read.ts）の、本文の 1/3 を過ぎた最初の H2 の直前に1枠。
  // おうち遊びのカード・有償PR枠で本文を分けている記事には出さない（差し込みを重ねない）。
  const nextReadItems = homePlaySplit || prSplit ? null : getNextRead(article.slug, getAllFileArticles(), renderBodyHtml);
  const nextReadSplit = nextReadItems ? splitBodyForNextRead(renderBodyHtml) : null;

  // 記事中の手動の広告枠（実験49 の型）: 対象の記事（lib/inarticle-ad.ts）の、本文の文字量で 40〜65% の H2 の直前に1枠。
  // 本文をおうち遊びのカード・有償PR枠で分ける記事では使わない（下の描画で、その2つが無いときだけ出す）。
  const inArticleAdSplit = isInArticleAdTarget(article.slug)
    ? splitBodyForInArticleAd(renderBodyHtml, nextReadSplit?.[0].length)
    : null;

  // 「次に読む」と記事中の広告枠の両方が出る記事は、本文を位置の順に3つに分ける（2つは別の H2 の直前）。
  const twoInserts = nextReadSplit && nextReadItems && inArticleAdSplit
    ? [
        { at: nextReadSplit[0].length, node: <NextRead key="next-read" items={nextReadItems} /> },
        { at: inArticleAdSplit[0].length, node: <InArticleAd key="in-article-ad" /> },
      ].sort((a, b) => a.at - b.at)
    : null;

  // 末尾CTA用の関連商品（3点）。
  const endRelatedItems = getRelatedItemsForArticle(
    article.slug,
    article.category,
    article.title,
  );

  // チェーンDB(lib/chain-facilities.ts)に載っている攻略記事は、md手書き表の
  // 代わりにDB駆動の判定ボックスを描画する(単一データソース化)。
  const chainFacilities = getChainFacilitiesForArticle(article.slug);

  // 比較ハブ記事: frontmatter chainComparison が有効なキーならDB駆動の早見表を冒頭に描画。
  const comparisonKey =
    article.chainComparison && article.chainComparison in FACILITY_LABELS
      ? (article.chainComparison as FacilityKey)
      : null;
  // 置き換え時も目次アンカーを生かすため、元のmd見出しのidを引き継ぐ。
  const checklistAnchorId = checklistSplit?.checklist.match(/<h2[^>]*\bid="([^"]+)"/)?.[1];

  // 概算 wordCount（HTMLタグ除去後の文字数）。Google Article リッチリザルトの
  // 推奨フィールド。日本語は文字数 = ほぼ語数として扱う。
  const articleWordCount = (() => {
    const stripped = article.body.replace(/<[^>]+>/g, '').replace(/\s+/g, '');
    return stripped.length;
  })();

  // クロスリンクされたプランを mentions に積む（AEO 強化：エンティティ関係をクローラに明示）
  const mentions = relatedPlans.map((p) => ({
    '@type': 'HowTo' as const,
    name: p.title,
    description: p.shortAnswer,
    url: `https://kyounoko.jp/plan/${p.id}`,
  }));

  const supForJsonLd = getSupervisor(article.supervisor);
  const jsonLdArticle = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    '@id': `${articleUrl}#article`,
    inLanguage: 'ja',
    headline: shownTitle,
    description: article.tldr ?? article.metaDescription,
    abstract: article.tldr ?? undefined,
    datePublished: article.publishedAt,
    dateModified: article.updatedAt,
    wordCount: articleWordCount,
    timeRequired: `PT${article.readingTimeMin}M`,
    ...(mentions.length > 0 ? { mentions } : {}),
    ...(supForJsonLd
      ? {
          reviewedBy: {
            '@type': 'Person',
            name: supForJsonLd.name,
            jobTitle: supForJsonLd.qualification,
            affiliation: supForJsonLd.affiliation,
            url: supForJsonLd.url,
          },
        }
      : {}),
    author: {
      '@type': 'Person',
      '@id': 'https://kyounoko.jp/about#author',
      name: 'ながみー',
      url: 'https://kyounoko.jp/about',
    },
    publisher: {
      '@type': 'Organization',
      '@id': 'https://kyounoko.jp/#organization',
      name: 'きょうのこ',
      url: 'https://kyounoko.jp',
      logo: { '@type': 'ImageObject', url: 'https://kyounoko.jp/icons/icon-512.png', width: 512, height: 512 },
    },
    image: ldImage(heroUrlAbsolute),
    // canonical URL と一致した @id を持つ WebPage を mainEntityOfPage として参照
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': articleUrl,
      url: articleUrl,
    },
    // AI読み上げ / 音声アシスタント向け：TL;DR と lede を音声候補として指定
    speakable: {
      '@type': 'SpeakableSpecification',
      cssSelector: ['.tldr-text', '.page-head .lead'],
    },
  };

  const jsonLdBreadcrumb = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'HOME', item: 'https://kyounoko.jp/' },
      {
        '@type': 'ListItem',
        position: 2,
        name: categoryName,
        item: `https://kyounoko.jp/category/${article.category}`,
      },
      { '@type': 'ListItem', position: 3, name: shownTitle },
    ],
  };

  // FAQ schema: Google の Rich Results 仕様では Answer text に markdown 記号や
  // 過度な HTML が残るとエラー扱いになるため、plain text 化する。
  // 2026-05: Search Console「無効2件」対策。
  const stripFaqMarkdown = (text: string): string =>
    text
      .replace(/\*\*(.+?)\*\*/g, '$1')          // **太字**
      .replace(/\*(.+?)\*/g, '$1')              // *italic*
      .replace(/__(.+?)__/g, '$1')              // __bold__
      .replace(/\[(.+?)\]\([^)]+\)/g, '$1')     // [text](url)
      .replace(/`([^`]+)`/g, '$1')              // `code`
      .replace(/^[-*•]\s+/gm, '')               // bullet
      .replace(/^>\s+/gm, '')                   // quote
      .replace(/\n{2,}/g, ' ')                  // multi newlines → space
      .replace(/\n/g, ' ')                      // 残った newline → space
      .replace(/\s{2,}/g, ' ')                  // 連続空白
      .trim();

  const jsonLdFaq = article.faqItems.length
    ? {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: article.faqItems
          .map((q) => ({
            question: stripFaqMarkdown(q.question),
            answer: stripFaqMarkdown(q.answer),
          }))
          // Google 仕様: 空 or 短すぎる Q/A は除外（無効判定回避）
          .filter((q) => q.question.length >= 5 && q.answer.length >= 20)
          .map((q) => ({
            '@type': 'Question',
            name: q.question,
            acceptedAnswer: { '@type': 'Answer', text: q.answer },
          })),
      }
    : null;

  const jsonLdHowTo =
    article.howto && article.howto.length >= 3
      ? {
          '@context': 'https://schema.org',
          '@type': 'HowTo',
          name: shownTitle,
          description: article.tldr ?? article.metaDescription,
          image: ldImage(heroUrlAbsolute),
          totalTime: article.quickInfo?.durationMin
            ? `PT${article.quickInfo.durationMin}M`
            : undefined,
          step: article.howto.map((s, i) => ({
            '@type': 'HowToStep',
            position: i + 1,
            name: s.name,
            text: s.text,
          })),
        }
      : null;

  const jsonLdItemList =
    article.itemList && article.itemList.length >= 3
      ? {
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          name: shownTitle,
          description: article.tldr ?? article.metaDescription,
          numberOfItems: article.itemList.length,
          itemListOrder: 'https://schema.org/ItemListOrderAscending',
          itemListElement: article.itemList.map((it) => ({
            '@type': 'ListItem',
            position: it.position,
            name: it.name,
            description: it.description,
          })),
        }
      : null;

  // 記事タイプ別の追加スキーマ（Recipe / Course / Event）
  const extraSchemas = getExtraSchemasForArticle(article, articleUrl, heroUrlAbsolute ?? '');

  const mobileActive =
    article.category === 'today-doko' ||
    article.category === 'today-nani' ||
    article.category === 'today-taberu'
      ? (article.category as 'today-doko' | 'today-nani' | 'today-taberu')
      : undefined;

  // 記事から関連する東京23区内の駅を推定し、駅ページへのCTAを生成
  const stationLink = article.noStationLink ? undefined : buildStationLinkForArticle({
    title: article.title,
    metaDescription: article.metaDescription,
    body: article.body,
    quickInfo: article.quickInfo,
  });

  return (
    <>
      {/* LCP 改善: hero 画像を最優先で先読み。下の <img> と同じ候補（Blob 画像は /_next/image の srcset・sizes）を読む。
          2026-11-30 まで href に Blob の原寸（約1MB）を直接入れていて、<img> を縮小版にしても原寸を取りに行っていた。 */}
      {article.hero && (() => {
        const hero = optimizedImgAttrs(article.hero, HERO_IMG_SIZES);
        return (
          <link
            rel="preload"
            as="image"
            href={hero.src}
            imageSrcSet={hero.srcSet}
            imageSizes={hero.sizes}
            fetchPriority="high"
          />
        );
      })()}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdArticle) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdBreadcrumb) }}
      />
      {jsonLdFaq && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdFaq) }}
        />
      )}
      {jsonLdHowTo && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdHowTo) }}
        />
      )}
      {jsonLdItemList && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdItemList) }}
        />
      )}
      {/* 記事タイプ別の追加スキーマ: Recipe / Course / Event */}
      {extraSchemas.map((s, i) => (
        <script
          key={`extra-schema-${i}`}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(s) }}
        />
      ))}

      <V2Frame header="sub" active="home" backHref={article.category ? `/category/${article.category}` : '/'}>
      <div className="article-v3">

      {/* Breadcrumb */}
      <div className="container-article">
        <nav className="breadcrumb" aria-label="パンくず">
          <Link href="/">HOME</Link>
          <span className="sep">/</span>
          <Link href={`/category/${article.category}`}>{categoryName}</Link>
          <span className="sep">/</span>
          <span>{shownTitle}</span>
        </nav>
      </div>

      <article className="article-layout">
        <div className="article-main">
          <header className="page-head">
            <Link
              href={`/category/${article.category}`}
              className="eyebrow"
              style={{ textDecoration: 'none' }}
            >
              Category · {categoryName}
            </Link>

            {/* PR/提供 開示: ヘッダ最上部に配置してファーストビューで表示（ステマ規制対応・編集方針5-4） */}
            {(article.sponsor || hasAffiliate || (article.photoProviders && article.photoProviders.length > 0)) && (
              <div style={{ margin: '12px 0 16px' }}>
                {article.sponsor && (
                  <PRBadge
                    text={
                      article.sponsorDisclosure ??
                      `この記事は${article.sponsor}から対価を受けて制作したタイアップ記事（広告）です。`
                    }
                  />
                )}
                {hasAffiliate && <PRBadge />}
                {article.photoProviders && article.photoProviders.length > 0 && (
                  <ProvidedBadge providers={article.photoProviders} />
                )}
              </div>
            )}

            <h1>{shownTitle}</h1>

            {/* 記事メタ（著者・読了時間・公開日・更新日）
                E-E-A-T 強化: 著者表示を最前面に置き、誰が書いた記事かを明示する。 */}
            <div className="article-meta">
              <span className="article-meta-item">
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 12l3 3" />
                  <path d="M8 12a4 4 0 1 1 8 0a4 4 0 0 1-8 0" />
                </svg>
                <Link href="/authors/nagamy" style={{ color: 'inherit', textDecoration: 'none' }}>
                  著者: <strong>ながみー</strong>
                </Link>
              </span>
              <span className="article-meta-sep" aria-hidden="true">·</span>
              <span className="article-meta-item">
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 7v5l3 2" />
                </svg>
                約{article.readingTimeMin}分で読める
              </span>
              <span className="article-meta-sep" aria-hidden="true">·</span>
              <span className="article-meta-item">
                <time dateTime={article.publishedAt}>公開 {publishedLabel}</time>
              </span>
              {showUpdated && (
                <>
                  <span className="article-meta-sep" aria-hidden="true">·</span>
                  <span className="article-meta-item">
                    <time dateTime={article.updatedAt}>更新 {updatedLabel}</time>
                  </span>
                </>
              )}
              {article.verifiedAt && (
                <>
                  <span className="article-meta-sep" aria-hidden="true">·</span>
                  <span className="article-meta-item">
                    <time dateTime={article.verifiedAt}>
                      情報確認 {formatJaDate(article.verifiedAt)}
                    </time>
                  </span>
                </>
              )}
              <span className="article-meta-sep" aria-hidden="true">·</span>
              <span className="article-meta-item">
                <Link href="/contact" style={{ color: 'inherit', textDecoration: 'underline' }}>
                  情報の修正依頼
                </Link>
              </span>
            </div>

            {/* タグ（トピッククラスター導線）。2026-09 リニューアルで末尾からヘッダーへ移動
                （リンク先は同じ /tag/ 。末尾の重複は削除） */}
            {(() => {
              const tags = getTagsForArticle(article);
              if (tags.length === 0) return null;
              return (
                <div className="kk-chips av3-tags" aria-label="トピックで探す">
                  {tags.slice(0, 8).map((t) => (
                    <Link key={t.slug} href={`/tag/${t.slug}`} className="kk-chip">
                      {t.name}
                    </Link>
                  ))}
                </div>
              );
            })()}

            {/* Article hero image（角丸・16:9）。
                2026-11-30: CSS 背景から <img> に変更（LCP 対策）。背景画像は CSS を読むまでブラウザが見つけられず、
                Blob の原寸（記事によって約1MBの JPEG）がそのまま届いていた。<img fetchpriority="high"> で早く見つけさせ、
                Blob 画像は optimizedImgAttrs で /_next/image（表示幅に縮小＋AVIF/WebP）を通す。/public の画像は既に軽い webp なのでそのまま。
                切り抜きは従来の background-size: cover / center と同じ（object-fit: cover）。 */}
            {article.hero && (
              <div className="article-hero av3-hero">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  {...optimizedImgAttrs(article.hero, HERO_IMG_SIZES)}
                  className="av3-hero-img"
                  alt={altForImage(article.hero, shownTitle)}
                  width={1600}
                  height={900}
                  fetchPriority="high"
                  loading="eager"
                  decoding="async"
                />
                {/* 提供写真のクレジット（編集方針 5-5: 提供を受けた写真には提供元名を明記） */}
                {article.heroCredit && <p className="av3-hero-credit">{article.heroCredit}</p>}
                {/* イメージ画像は実物の写真と取り違えないよう注記する（lib/image-provenance.ts） */}
                {!article.heroCredit && imageNote(article.hero) && (
                  <p className="av3-hero-credit">{imageNote(article.hero)}</p>
                )}
              </div>
            )}

            {/* lede は markdown（太字等）をインライン描画。生テキストだと **太字** が
                そのまま表示されてしまうため ledeHtml を使う。 */}
            <p className="lead" dangerouslySetInnerHTML={{ __html: article.ledeHtml }} />

            {/* お気に入り + やってみた */}
            <div className="av3-actions">
              <FavoriteButton kind="article" id={article.slug} size="md" />
              <TriedButton kind="article" id={article.slug} />
            </div>
          </header>

          {/* パーソナライズ枠: 今日◯◯系カテゴリのみ表示。クライアントオンリー。 */}
          {PERSONALIZED_HINT_CATEGORIES.has(article.category) && (
            <PersonalizedHint context="article" fallback="cta" className="av3-phint" />
          )}

          {/* 「今日選ぶなら、これ。」— ランキング/N選/比較記事の断定ブロック */}
          {article.itemList && article.itemList.length > 0 && (
            <aside className="top-pick-box" aria-label="今日選ぶなら、これ">
              <span className="top-pick-eyebrow">Today&apos;s pick — 迷ったらこれ</span>
              <h2 className="top-pick-title">今日選ぶなら、これ。</h2>
              <div className="top-pick-name">{article.itemList[0].name}</div>
              {article.itemList[0].description && (
                <p className="top-pick-desc">{article.itemList[0].description}</p>
              )}
              <p className="top-pick-note">
                他の選択肢も比較したい方は、このまま本編をどうぞ。
              </p>
            </aside>
          )}

          {/* 監修者ラベル（E-E-A-T強化）。frontmatter の `supervisor: id` で表示 */}
          {(() => {
            const sup = getSupervisor(article.supervisor);
            return sup ? <SupervisorLabel supervisor={sup} /> : null;
          })()}

          {/* 記事の要約（AI Overview 抽出を意識）。
              本文からは同じ結論セクションを取り除いてあるので、ここが唯一の掲載箇所。
              箇条書き・太字・表を保つため tldrHtml（無ければプレーンテキスト）を描画する。 */}
          {(article.tldrHtml || article.tldr) && (
            <aside className="tldr-box" aria-label="この記事のまとめ">
              <span className="tldr-eyebrow">{article.tldrHeading || 'まとめ'}</span>
              {article.tldrHtml ? (
                <div
                  className="tldr-text prose"
                  dangerouslySetInnerHTML={{ __html: wrapTables(demoteHeadings(article.tldrHtml)) }}
                />
              ) : (
                <p className="tldr-text">{article.tldr}</p>
              )}
            </aside>
          )}

          {/* 同じお店／同じ区の姉妹記事チップ（結論を読み終えた直後の回遊。lib/article-cluster-links.ts） */}
          {(() => {
            const nav = getClusterNav(article.slug, getAllFileArticles());
            return nav ? <ClusterNav nav={nav} /> : null;
          })()}

          {/* 旧: TL;DR直後のインライン商品CTAはPRブロック過密(1記事9枚)の一因だった
              ため削除。物販は末尾のAffiliateLinkGroup/RelatedItemsCTAの1枠に集約。 */}

          {/* 外食記事向けネット予約CTA（高インテント位置：結論直後）。env未設定なら非表示。 */}
          {reservationOffer && <ReservationCTA offer={reservationOffer} placement="article-top-reservation" />}

          {/* インタラクティブ図解（frontmatter `interactive:` で指定された記事のみ） */}
          {article.interactive === 'AgeMonthCalculator' && <AgeMonthCalculator />}
          {article.interactive === 'BabyCarRouteEstimator' && <BabyCarRouteEstimator />}
          {article.interactive === 'NaptimeFitFinder' && <NaptimeFitFinder />}

          {/* Quick Info */}
          {article.quickInfo && (article.quickInfo.ageRanges?.length || article.quickInfo.durationMin) && (
            <section className="av3-quick" aria-label="この記事のクイック情報">
              <div className="av3-quick-grid">
                {article.quickInfo.ageRanges?.length ? (
                  <QuickItem label="年齢" value={ageLabel(article.quickInfo.ageRanges)} />
                ) : null}
                {article.quickInfo.durationMin ? (
                  <QuickItem label="所要時間" value={`${article.quickInfo.durationMin}分`} />
                ) : null}
                {article.quickInfo.budget ? (
                  <QuickItem label="予算" value={budgetLabel(article.quickInfo.budget)} />
                ) : null}
                {article.quickInfo.weather?.length ? (
                  <QuickItem label="天気" value={weatherJaList(article.quickInfo.weather)} />
                ) : null}
              </div>
            </section>
          )}

          {/* 折りたたみブロック内の見出しへアンカー遷移したら開く */}
          <ArticleAccordionAnchors />

          {/* Mobile TOC。判定ボックスや早見表より前に置く。目次はナビゲーションなので、
              長い表の下に埋もれていると「どこに何があるか」が分からないまま読み始めることになる。 */}
          <TableOfContents items={article.toc} variant="mobile" />

          {/* 判定ボックス(子連れチェックリスト)の前出し。外出前の GO/NO-GO 判定を
              1画面目で完結させる(戦略§7)。チェーンDB掲載記事はDB駆動ボックス、
              それ以外はmdから抽出した表。該当が無い記事は何も出ない。 */}
          {chainFacilities ? (
            <ChainFacilitiesBox chain={chainFacilities} anchorId={checklistAnchorId} />
          ) : checklistSplit ? (
            <div
              className="prose"
              style={{ marginBottom: 32 }}
              dangerouslySetInnerHTML={{ __html: wrapTables(checklistSplit.checklist) }}
            />
          ) : null}

          {/* 比較ハブ記事: チェーン別早見表(DB駆動)。frontmatter chainComparison 指定時のみ */}
          {comparisonKey && <ChainComparisonTable focus={comparisonKey} />}

          {/* 親のラクさ早見表（lib/parent-ease.ts に載せた施設の記事だけ。公式で確かめた6項目＋行ってみた記録） */}
          {(() => {
            const ease = getParentEaseForArticle(article.slug);
            return ease ? <ParentEasePanel entry={ease} /> : null;
          })()}

          {/* ランキング・比較記事には景表法対応の評価基準開示。
              frontmatter の hideRankingDisclosure: true を付けた記事だけ出さない（順位を外した記事用。既定は出す） */}
          {!article.hideRankingDisclosure && (article.slug.includes('ranking') || article.slug.includes('hikaku') || article.title.includes('ランキング') || article.title.includes('比較')) && (
            <EditorialDisclosure variant="ranking" />
          )}

          {/* 記事中段のLINE小型CTA（2026-09-23 PR#260）は、表示11,948回・クリック0（基準1%）で
              不合格（2026-10-01判定・2026-10-05 D-3=A）につき撤去。末尾の LINE カードは残す。 */}

          {/* Body（チェックリスト前出し時は抽出後の残り本文を描画） */}
          {homePlaySplit ? (
            <>
              <div
                className="prose"
                dangerouslySetInnerHTML={{ __html: prepareBody(homePlaySplit[0]) }}
              />
              <HomePlayCards plays={homePlays} />
              {homePlaySplit[1] && (
                <div
                  className="prose"
                  dangerouslySetInnerHTML={{ __html: prepareBody(homePlaySplit[1]) }}
                />
              )}
            </>
          ) : prSplit && articlePr ? (
            <>
              <div className="prose" dangerouslySetInnerHTML={{ __html: prepareBody(prSplit[0]) }} />
              <PrCard pr={articlePr.pr} pageSlug={article.slug} placement="article-body-pr" />
              {prSplit[1] && (
                <div className="prose" dangerouslySetInnerHTML={{ __html: prepareBody(prSplit[1]) }} />
              )}
            </>
          ) : twoInserts ? (
            <>
              <div className="prose" dangerouslySetInnerHTML={{ __html: prepareBody(renderBodyHtml.slice(0, twoInserts[0].at)) }} />
              {twoInserts[0].node}
              <div className="prose" dangerouslySetInnerHTML={{ __html: prepareBody(renderBodyHtml.slice(twoInserts[0].at, twoInserts[1].at)) }} />
              {twoInserts[1].node}
              <div className="prose" dangerouslySetInnerHTML={{ __html: prepareBody(renderBodyHtml.slice(twoInserts[1].at)) }} />
            </>
          ) : nextReadSplit && nextReadItems ? (
            <>
              <div className="prose" dangerouslySetInnerHTML={{ __html: prepareBody(nextReadSplit[0]) }} />
              <NextRead items={nextReadItems} />
              <div className="prose" dangerouslySetInnerHTML={{ __html: prepareBody(nextReadSplit[1]) }} />
            </>
          ) : (
            inArticleAdSplit ? (
              <>
                <div className="prose" dangerouslySetInnerHTML={{ __html: prepareBody(inArticleAdSplit[0]) }} />
                <InArticleAd />
                <div className="prose" dangerouslySetInnerHTML={{ __html: prepareBody(inArticleAdSplit[1]) }} />
              </>
            ) : (
              <div
                className="prose"
                dangerouslySetInnerHTML={{ __html: prepareBody(renderBodyHtml) }}
              />
            )
          )}
          {/* 実験49 の止める線 G3（実ユーザーの CLS）。処置・対照の300本だけ。画面には何も出さない */}
          {exp49Group(article.slug) && <Exp49Cls group={exp49Group(article.slug)!} />}

          {/* Pinterest 用の縦長Pin画像。本文内の実 <img> として描画し、
              「URLから保存」ピッカーで縦長を選べるようにする（og:imageは拾われないため）。 */}
          {pinImagePath(article.slug) && (
            <div className="av3-pin">
              <p className="av3-pin-note">
                <KkIcon name="save" size={14} />
                Pinterest で保存
              </p>
              <img
                src={pinImagePath(article.slug) as string}
                width={1000}
                height={1500}
                alt={shownTitle}
                loading="lazy"
                style={{ width: 280, maxWidth: '100%', height: 'auto', borderRadius: 'var(--kk-r-img)', display: 'inline-block' }}
              />
            </div>
          )}

          {/* YouTube 埋め込み（frontmatter `youtube:` が指定された記事のみ） */}
          {article.youtube && (
            <YouTubeEmbed videoId={article.youtube} title={shownTitle} />
          )}

          {/* YouTube 検索リンク（frontmatter `youtubeSearch:` が指定された記事のみ） */}
          {article.youtubeSearch && (
            <YouTubeSearchLink query={article.youtubeSearch} />
          )}

          {/* 旧: エリア紐付き記事の末尾に「◯◯県のおすすめスポット」(SpotList) を出していたが、
              記事の話題と無関係な施設が並ぶだけだった（離乳食持ち込みチェーン店の記事に
              上野動物園・葛西臨海水族園が出る等）。読む妨げになるので記事からは撤去。
              エリアで探す導線は /spots・/area 側が担う。SpotList 自体は /plan/[id] で継続使用。 */}

          {/* P1-7: 本体ツール（1日プランナー /today）への明示送客。エリア引き継ぎ。
              全記事末尾に必須（横断ルール §5-3）。 */}
          <NextPlanCTA
            area={article.area}
            age={article.quickInfo?.ageRanges?.[0] as '0-1' | '2-3' | '4-6' | undefined}
          />

          {/* 旧: body 直下の ShareBar はここに置いていたが、末尾(著者ブロック直下)と
              重複していたため削除。離脱ポイントを増やさない方針。 */}

          {/* 末尾CTAは常にどちらか1ブロックを表示：
              - 手作り商品カードがある記事 → AffiliateLinkGroup（画像付き）
              - カードが無い記事（本文リンク型の収益記事・通常記事とも）
                → キーワード/カテゴリ推定の関連商品CTA。
              これにより本文リンク型の収益記事も末尾CTAを取りこぼさない。 */}
          {affiliateProducts.length > 0 ? (
            <AffiliateLinkGroup
              heading="PICK UP"
              title="この記事で紹介したアイテム"
              items={affiliateProducts}
              placement="article-end-picks"
              amazonAlt={allowAmazonAlt(article.slug)}
            />
          ) : (
            <RelatedItemsCTA
              items={getRelatedItemsForArticle(article.slug, article.category, article.title)}
              placement="article-end-related"
              amazonAlt={allowAmazonAlt(article.slug)}
            />
          )}

          {/* 読了後の高単価CTAは1枚だけ（生協 > 宿予約）。ネット予約の再掲は
              結論直後と重複していたため廃止（PRブロック過密の解消）。 */}
          {endOffer && <ReservationCTA offer={endOffer} placement="article-end-offer" />}

          {/* 外食記事向け高単価ブリッジ（幼児食宅配）。endOfferが無い記事のみ1点。 */}
          {showBridge && restaurantBridge && (
            <div style={{ marginTop: 20 }}>
              <p style={{ fontSize: 13, color: 'var(--kk-ink-mute)', margin: '0 0 10px' }}>
                外食が続く週は、家の食事を宅配でラクにするご家庭も増えています。
              </p>
              <InlineItemCTA
                item={{
                  href: restaurantBridge.href,
                  title: restaurantBridge.title,
                  subtitle: restaurantBridge.subtitle,
                  price: restaurantBridge.price,
                  provider: restaurantBridge.provider,
                  pr: true,
                }}
                placement="article-end-bridge"
              />
            </div>
          )}

          {/* kids-menu勝ち型面（王将/スシロー等・明示allowlist）向けの「外食ついでにおでかけ」
              レジャー予約CTA（アソビュー優先・じゃらん宿泊に暫定フォールバック）。endOffer/
              ブリッジとは独立した専用枠で、冷凍宅配ブリッジを奪わずに1枠だけ併載する。
              両env未設定なら非表示。 */}
          {leisureBridgeOffer && <ReservationCTA offer={leisureBridgeOffer} placement="article-end-leisure" />}

          {/* AdSense: 記事末尾（FAQ前） */}
          <AdSlot placement="article-end" />

          {/* FAQ */}
          {article.faqItems.length > 0 && (
            <section className="av3-faq">
              <KkSectionTitle as="h2" title="よくある質問" />
              <div className="av3-faq-list">
                {article.faqItems.map((q, i) => (
                  <details key={i} className="faq-item">
                    <summary>
                      <span className="av3-faq-q">{q.question}</span>
                      <span className="av3-faq-caret" aria-hidden="true">
                        <KkIcon name="chevron-right" size={16} sw={2} />
                      </span>
                    </summary>
                    <div
                      className="prose av3-faq-a"
                      // FAQ回答は markdown 描画（太字/リンク等）。生テキストだと **太字** が
                      // そのまま表示されてしまうため answerHtml を使う。
                      dangerouslySetInnerHTML={{ __html: wrapTables(q.answerHtml) }}
                    />
                  </details>
                ))}
              </div>
            </section>
          )}

          {/* LINE友だち追加CTA（読了直後の一等地=FAQ直下。唯一の再訪装置なので
              末尾のリンク群より前に置く。env未設定時は非表示） */}
          <LineCta variant="article" />

          {/* 駅ページへのCTA（東京23区記事のみ。駅検出できた場合のみ表示） */}
          {stationLink && (
            <section className="av3-station-wrap">
              <Link href={stationLink.href} className="av3-station">
                <span className="av3-station-body">
                  <span className="av3-station-eyebrow">ALSO RECOMMENDED · 駅から探す</span>
                  <span className="av3-station-label">{stationLink.label}</span>
                  <span className="av3-station-sub">
                    ベビーカーOK・キッズメニュー・個室・離乳食持込まで全項目チェック
                  </span>
                </span>
                <span className="av3-station-arrow" aria-hidden="true">
                  <KkIcon name="arrow-right" size={20} />
                </span>
              </Link>
            </section>
          )}

          {/* AdSense Multiplex（関連コンテンツ風 / 回遊喚起） */}
          <AdSlot placement="article-related" style={{ marginTop: 32 }} />

          {/* Author box */}
          <section className="av3-author">
            <div className="av3-author-avatar">こ</div>
            <div>
              <p className="av3-author-name">ながみー（きょうのこ運営）</p>
              <p className="av3-author-bio">
                共働き家庭で子育て中の運営者。「今日どうする？」を決めやすくするためのサイトを運営しています。
              </p>
            </div>
          </section>
          <KkGoogleFavorite />

          {/* Share bar (author 直下) */}
          <ShareBar url={articleUrl} title={shownTitle} label="記事をシェアする" />

          {/* タグはヘッダー（メタ直下）へ移動済み（2026-09 リニューアル） */}

          {/* 末尾の回遊は優先順位をつける（§3-2-7）:
              (1) 同じチェーンの記事 = メイン導線（強く）
              (2) 他チェーン比較 / 子連れ外食の関連記事（静かなリスト）
              (3) 今日のプラン（静かなリスト）
              見出し文言・リンク・件数は従来どおりで、並びと視覚の強さだけを変えている。 */}

          {/* (1) チェーン×子連れ記事 → 同チェーン姉妹記事・比較ハブへのクロスリンク（勝ちクラスタの内部リンク強化） */}
          {(() => {
            const chainLinks = getChainCrossLinks(article.slug);
            return chainLinks.length > 0 ? (
              <CrossLinkCards
                variant="compact"
                tone="primary"
                eyebrow="このお店をもっと知る"
                heading="同じお店・チェーン比較で迷わない"
                items={chainLinks}
              />
            ) : null;
          })()}

          {/* (2) 同ジャンル他チェーン×同条件への回遊（比較検討中の読者向け・PV/クラスタ評価の両取り） */}
          {(() => {
            const indexableSlugs = new Set(
              getAllFileArticles()
                .filter((a) => !a.noindex)
                .map((a) => a.slug),
            );
            const rivalBlock = getGenreRivalLinks(article.slug, indexableSlugs);
            return rivalBlock ? (
              <CrossLinkCards
                variant="compact"
                tone="quiet"
                eyebrow="チェーン比較"
                heading={rivalBlock.heading}
                items={rivalBlock.links}
              />
            ) : null;
          })()}

          {/* (2) 外食記事 → 食事系の高単価ハブ記事への回遊（集客の弱い money ページへ内部リンク） */}
          {(() => {
            const hubLinks = getRestaurantFoodHubLinks(
              article.slug,
              article.category,
              article.title,
            );
            return hubLinks.length > 0 ? (
              <CrossLinkCards
                variant="compact"
                tone="quiet"
                eyebrow="あわせて読みたい"
                heading="子どもの食事の準備に役立つ記事"
                items={hubLinks}
              />
            ) : null;
          })()}

          {/* (3) 外食記事 → 「今日の流れ」ツールへの導線（お店を軸にした1日プラン） */}
          {(() => {
            const dayPlanCta = getDayPlanCta(article.slug, article.category, article.title);
            return dayPlanCta ? (
              <CrossLinkCards
                variant="compact"
                tone="quiet"
                eyebrow="1日プラン"
                heading="お店を決めたら、前後の過ごし方も"
                items={[dayPlanCta]}
              />
            ) : null;
          })()}

          {/* (3) この記事の悩みに使えるプラン（記事 → プランの双方向リンク） */}
          {relatedPlans.length > 0 && (
            <CrossLinkCards
              variant="compact"
              tone="quiet"
              eyebrow="Today's plan · この記事の悩みに使えるプラン"
              heading="今日そのまま試せる行動プラン"
              defaultEyebrow="Plan"
              items={relatedPlans.map((p) => ({
                href: `/plan/${p.id}`,
                title: p.title,
                description: p.shortAnswer,
                hero: p.hero,
                eyebrow: p.kind === 'meal' ? 'Meal plan' : 'Activity plan',
              }))}
            />
          )}

          {/* Related articles（行リスト。hero サムネ・タイトル・カテゴリ名は従来どおり） */}
          {relatedArticles.length > 0 && (
            <section className="cv-auto-section av3-related">
              <KkSectionTitle as="h2" title="関連する記事" />
              <ArticleRowList
                label="関連する記事"
                items={relatedArticles.map((a) => ({
                  href: `/article/${a.slug}`,
                  title: displayTitle(a.title, a.slug),
                  img: a.hero,
                  imgAlt: displayTitle(a.title, a.slug),
                  // カテゴリ名を出して「同ジャンルの深掘り/別軸の発見」を区別させる
                  sub: a.category || a.categoryName ? articleCategoryLabel(a.category, a.categoryName) : undefined,
                }))}
              />
            </section>
          )}

          {/* 施設の運営者向けの1行リンク（11/02 D-1=A の導線実験）。室内遊び場のエリア記事 shitsunai-asobi-*（99本）だけ。
              AdSense 枠（article-related）から著者・シェア・回遊・関連記事を挟んだ位置に置く */}
          {/^shitsunai-asobi-/.test(article.slug) && <KkFacilityInquiryLink placement="article" />}

          {/* ホーム画面に追加（回遊・再訪装置。リンク追加のみ） */}
          <KkAddToHomeCard placement="article" />

        </div>

        {/* Desktop TOC sidebar */}
        <aside className="article-sidebar" aria-label="記事目次">
          <div className="article-sidebar-inner">
            <TableOfContents items={article.toc} variant="desktop" />
          </div>
        </aside>
      </article>

      {/* 共通フッター（2026-09 リニューアル） */}
      <KkFooter />
      </div>
      </V2Frame>
    </>
  );
}

function formatJaDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}

function QuickItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="av3-quick-item">
      <span className="av3-quick-label">{label}</span>
      <span className="av3-quick-val">{value}</span>
    </div>
  );
}

function budgetLabel(b: string) {
  switch (b) {
    case 'free': return '無料';
    case 'low': return '〜2,000円';
    case 'mid': return '〜5,000円';
    case 'high': return '5,000円〜';
    default: return b;
  }
}

/** 天気の英語キーを日本語へ。一覧/カンマ区切りも対応 */
function weatherJaList(values: string[]): string {
  const map: Record<string, string> = {
    sunny: '晴れ',
    rain: '雨',
    cold: '寒い日',
    heat: '暑い日',
    snow: '雪',
    wind: '強風',
    cloudy: '曇り',
    humid: '湿気',
    any: '天気不問',
  };
  return values.map((v) => map[v] ?? v).join(' / ');
}

/** 年齢の表記揺れを抑える（"0-1" → "0-1歳" 等） */
function ageLabel(values: string[]): string {
  return values.map((v) => (v.endsWith('歳') ? v : `${v}歳`)).join(' / ');
}
