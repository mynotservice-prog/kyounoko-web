import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import { remark } from 'remark';
import remarkGfm from 'remark-gfm';
import remarkHtml from 'remark-html';
import remarkCjkFriendly from 'remark-cjk-friendly';
import { unstable_cache } from 'next/cache';
import { injectInternalLinks } from './auto-internal-links';
import { isKvConfigured, kvGetForCache, kvGetStrict, kvSet } from './kv-store';
import HERO_MANIFEST from './hero-manifest.json';
import CONTENT_DATES from './content-dates.json';
import { pickHeroForSlug } from './hero-photos';
import type { AgeRange, Budget, PlaceType, Weather } from './types';
import { plainLede } from './plain-lede';

// ==========================================================================
// File-based article system (MicroCMS 未整備時のフォールバック兼、軽量ネイティブ記事用)
// ==========================================================================

export type FileArticleQuickInfo = {
  ageRanges?: AgeRange[];
  place?: PlaceType[];
  weather?: Weather[];
  durationMin?: number;
  budget?: Budget;
};

export type FileArticleMeta = {
  slug: string;
  title: string;
  /** <title> タグだけに使う検索向けタイトル（任意）。H1・OG・JSON-LD は title のまま。2026-10-17 実験11 */
  seoTitle?: string;
  /** true のとき、本文の駅名の弱い一致による「◯◯駅の子連れOK店をもっと見る」リンクを出さない（地方チェーンの店名が23区の駅名を含む場合の誤検出よけ）。 */
  noStationLink?: boolean;
  metaDescription: string;
  category: string;
  categoryName?: string;
  publishedAt: string;
  updatedAt: string;
  /**
   * 画面の「更新」・構造化データの dateModified・サイトマップの lastmod に出す日付。
   * 本文へ実際に書き足した最後の日（lib/content-dates.json・git の履歴から出したもの）が
   * updatedAt より新しければそれを、無ければ updatedAt を使う。
   * updatedAt は関連記事の採点と並びにも使われるので、表示のためだけに動かさない。
   */
  contentUpdatedAt: string;
  hero?: string;
  lede: string;
  quickInfo?: FileArticleQuickInfo;
  noindex?: boolean;
  /**
   * 情報の最終確認日(YYYY-MM-DD)。公式サイト照合・実訪問等で内容を確認した日。
   * 更新日(updatedAt)とは別概念: 文面を変えなくても「確認した」事実を記録する。
   * 設定されていれば記事メタ欄に「情報確認 YYYY年M月」を表示する(E-E-A-T)。
   */
  verifiedAt?: string;
  /**
   * チェーン設備DB(lib/chain-facilities.ts)駆動の比較表を差し込むキー
   * (例: babyFoodBringIn / kidsChair / kidsMenu)。比較ハブ記事用。
   * 冒頭(チェックリスト位置)に「チェーン別早見表」が自動描画される。
   */
  chainComparison?: string;
  /**
   * true のとき、題や slug に「比較」「ランキング」を含む記事に自動で出る「評価基準の開示」の注記
   * （「本記事のランキング・No.1等の表記は…主観的に評価した順位です」）を出さない。
   * 順位・採点を本文から外した記事で、注記だけが残るのを防ぐための指定。
   * 未指定（既定）は従来どおり自動で出す。順位や No.1 の表記が残る記事には付けない。
   */
  hideRankingDisclosure?: boolean;
  /**
   * おうち遊びDB(lib/home-play.ts)の遊びID。指定があると本文の「遊び方カード」H2の
   * 直後にDB駆動のカード（月齢・準備/片付け分数・親の姿勢・安全の公式根拠）を描画する。
   */
  homePlays?: string[];
  /** エリア絞り込み用。"all" = エリア非依存、"tokyo" 等 = 地域依存。未指定はallと同等扱い。 */
  area?: string;
  /**
   * YouTube 動画 ID（"abc123XYZ" 形式 / 11文字英数 + `-_`）。
   * 設定されていれば本文末尾に <YouTubeEmbed /> を表示する。
   * 動画 URL は入れず、必ず ID だけを記述する。
   */
  youtube?: string;
  /**
   * YouTube 検索リンク用のクエリ（記事タイトルの主要キーワード推奨）。
   * 設定されていれば本文末尾に <YouTubeSearchLink /> を表示する。
   * 動画 ID 不要なので全記事で安全に利用できる。
   */
  youtubeSearch?: string;
  /**
   * 本文に組み込むインタラクティブ図解コンポーネント名。
   * - AgeMonthCalculator: 月齢計算機
   * - BabyCarRouteEstimator: ベビーカー所要時間
   * - NaptimeFitFinder: お昼寝時刻診断
   * TL;DR と Quick Info の間にレンダーされる。
   */
  interactive?: 'AgeMonthCalculator' | 'BabyCarRouteEstimator' | 'NaptimeFitFinder';
  /**
   * 監修者情報（E-E-A-T強化）。
   * 医療・栄養・教育・金融など専門領域の記事に設定すると、記事冒頭に
   * 「監修：○○（小児科医）」のラベルが表示される。
   * lib/supervisors.ts の id を指定する。
   */
  supervisor?: string;
  /**
   * 写真の無償提供元（施設名・企業名）。編集方針 5-3〜5-5 の「無償提供」区分。
   * 設定すると記事冒頭に「提供」バッジ（提供元名＋金銭授受なしの明示）が表示される。
   * 金銭・対価を受けた記事はこのフィールドではなくタイアップ（PRバッジ）として扱うこと。
   */
  photoProviders?: string[];
  /**
   * ヒーロー画像のクレジット表記（例: "写真提供：神津牧場"）。
   * ヒーロー画像が提供写真の場合に設定し、画像直下にキャプションとして表示される。
   */
  heroCredit?: string;
  /**
   * 有償タイアップ（PR記事）の提供元名（施設名・ブランド名）。編集方針 5-3〜5-5 の「タイアップ（有償PR）」区分。
   * 設定すると記事冒頭に「PR」バッジ（提供元名＋対価を受けた広告である旨）が表示される。
   */
  sponsor?: string;
  /** 提供元の公式サイトURL。本文中の同一ホストへのリンクに rel="sponsored" を付ける。 */
  sponsorUrl?: string;
  /**
   * PRバッジの文面（任意）。対価を受けていない協力型のタイアップなど、既定の文面
   * 「〜から対価を受けて制作したタイアップ記事（広告）です。」が事実と合わないときだけ設定する。
   */
  sponsorDisclosure?: string;
  /**
   * false にすると、H3 が多いセクションの自動の開閉（wrapDenseH3Sections）をこの記事だけ止める。
   * 提供元との確認で「全部開いた状態で見せる」と決めた記事などに使う。
   */
  bodyAccordion?: boolean;
};

export type FileArticleFaq = {
  question: string;
  /** 生Markdownの回答（FAQ schema用に markdown 記号を除去する元テキスト）。 */
  answer: string;
  /** 表示用に markdown→HTML 変換済みの回答。太字/リンク等を描画する。 */
  answerHtml: string;
};

export type FileArticleHowToStep = {
  name: string;
  text: string;
};

export type FileArticleItemListItem = {
  position: number;
  name: string;
  description?: string;
};

export type FileArticle = FileArticleMeta & {
  body: string; // HTML (with id-added h2/h3)
  /** 表示用に markdown（太字等）をインライン描画した lede。生 lede は meta 用に温存。 */
  ledeHtml: string;
  faqItems: FileArticleFaq[];
  toc: TocItem[];
  readingTimeMin: number;
  /** 結論セクション（"## 結論（先に知りたい人へ）" 等）のプレーンテキスト。AIO向けTL;DR抽出。 */
  tldr: string | null;
  /**
   * 同じ結論セクションを、箇条書き・太字・表を保ったまま描画した HTML。
   * 本文からはこのセクションを取り除き、ページ上部の要約ボックスで1回だけ見せる
   * （従来は上部の要約と本文の結論見出しが同じ内容で二重に出ていた）。
   */
  tldrHtml: string | null;
  /** 結論セクションの見出しテキスト（"TL;DR｜30秒でわかる答え" 等）。要約ボックスの見出しに使う。 */
  tldrHeading: string | null;
  /** HowTo 抽出結果。手順形式の記事のみ非null。 */
  howto: FileArticleHowToStep[] | null;
  /** ランキング / N選 / 比較記事の項目リスト。ItemList JSON-LD 用。 */
  itemList: FileArticleItemListItem[] | null;
};

export type TocItem = {
  id: string;
  level: 2 | 3;
  text: string;
};

const ARTICLES_DIR = path.join(process.cwd(), 'content', 'articles');

// ------------------------------------------------------------
// 内部ヘルパ
// ------------------------------------------------------------

function readArticlesDir(): string[] {
  if (!fs.existsSync(ARTICLES_DIR)) return [];
  return fs
    .readdirSync(ARTICLES_DIR)
    .filter((f) => f.endsWith('.md'));
}

function parseFrontmatter(raw: string, fallbackSlug: string): { meta: FileArticleMeta; content: string } {
  const { data, content } = matter(raw);
  const d = data as Record<string, unknown>;

  const meta: FileArticleMeta = {
    slug: typeof d.slug === 'string' ? d.slug : fallbackSlug,
    title: typeof d.title === 'string' ? d.title : '',
    seoTitle: typeof d.seoTitle === 'string' && d.seoTitle.trim() ? d.seoTitle : undefined,
    noStationLink: d.noStationLink === true ? true : undefined,
    metaDescription: typeof d.metaDescription === 'string' ? d.metaDescription : '',
    category: typeof d.category === 'string' ? d.category : '',
    categoryName: typeof d.categoryName === 'string' ? d.categoryName : undefined,
    publishedAt: toIsoDate(d.publishedAt) ?? new Date().toISOString(),
    updatedAt: toIsoDate(d.updatedAt) ?? toIsoDate(d.publishedAt) ?? new Date().toISOString(),
    contentUpdatedAt: resolveContentUpdatedAt(
      typeof d.slug === 'string' ? d.slug : fallbackSlug,
      toIsoDate(d.updatedAt) ?? toIsoDate(d.publishedAt) ?? new Date().toISOString(),
    ),
    verifiedAt: toIsoDate(d.verifiedAt) ?? undefined,
    chainComparison: typeof d.chainComparison === 'string' ? d.chainComparison : undefined,
    hideRankingDisclosure: d.hideRankingDisclosure === true ? true : undefined,
    homePlays: Array.isArray(d.homePlays)
      ? (d.homePlays as unknown[]).filter((x): x is string => typeof x === 'string')
      : undefined,
    // hero の優先順位（v7: 2026-06-13 完全実写化）:
    //   1. frontmatter が /img/scenes/ /photos/ /v2/ /img/kk/ なら最優先（信頼パス）
    //   2. frontmatter が /hero-ai/* (イラスト) なら pickHeroForSlug でシーン置換
    //   3. frontmatter 無指定なら manifest 経由のslug固有イラストもシーン置換
    //   4. 何もなければ undefined（呼び出し側フォールバック）
    hero: (() => {
      const slug = typeof d.slug === 'string' ? d.slug : fallbackSlug;
      const fmHero = typeof d.hero === 'string' ? d.hero : undefined;
      // .webp 正規化は「同名 .webp が確実に存在する」既知の静的パスにのみ適用する。
      // Blob URL や admin アップロード(/img/articles/ 等)は実ファイルの拡張子を尊重する。
      const isLocalStatic = (u: string) =>
        u.startsWith('/img/scenes/') || u.startsWith('/photos/') ||
        u.startsWith('/v2/') || u.startsWith('/img/kk/');
      if (fmHero) {
        // AI生成イラスト(/hero-ai/*)のみ実写シーン写真へ強制置換（旧世界観の排除）。
        if (fmHero.startsWith('/hero-ai/')) return pickHeroForSlug(slug);
        // それ以外は frontmatter / admin の指定を尊重する:
        //   - admin アップロード(Blob URL: https://... / dev: /img/articles/)
        //   - 既存の信頼パス(/img/scenes/ 等)
        // 既知の静的パスのみ .webp 正規化、外部URL・アップロードはそのまま返す。
        return isLocalStatic(fmHero)
          ? fmHero.replace(/\.(png|jpg|jpeg)$/i, '.webp')
          : fmHero;
      }
      const fromManifest = (HERO_MANIFEST.articleHero as Record<string, string>)[slug];
      if (fromManifest && isLocalStatic(fromManifest)) return fromManifest;
      // manifest も /hero-ai/* のためシーンに置換
      return pickHeroForSlug(slug);
    })(),
    lede: typeof d.lede === 'string' ? d.lede : (typeof d.metaDescription === 'string' ? d.metaDescription : ''),
    quickInfo: parseQuickInfo(d.quickInfo),
    noindex: typeof d.noindex === 'boolean' ? d.noindex : undefined,
    area: typeof d.area === 'string' ? d.area : 'all',
    youtube: parseYouTubeId(d.youtube),
    youtubeSearch:
      typeof d.youtubeSearch === 'string' && d.youtubeSearch.trim()
        ? d.youtubeSearch.trim()
        : undefined,
    interactive:
      d.interactive === 'AgeMonthCalculator' ||
      d.interactive === 'BabyCarRouteEstimator' ||
      d.interactive === 'NaptimeFitFinder'
        ? d.interactive
        : undefined,
    supervisor: typeof d.supervisor === 'string' ? d.supervisor : undefined,
    photoProviders: Array.isArray(d.photoProviders)
      ? d.photoProviders.filter((p): p is string => typeof p === 'string' && p.trim() !== '')
      : typeof d.photoProviders === 'string' && d.photoProviders.trim()
        ? [d.photoProviders.trim()]
        : undefined,
    heroCredit:
      typeof d.heroCredit === 'string' && d.heroCredit.trim() ? d.heroCredit.trim() : undefined,
    sponsor: typeof d.sponsor === 'string' && d.sponsor.trim() ? d.sponsor.trim() : undefined,
    bodyAccordion: d.bodyAccordion === false ? false : undefined,
    sponsorUrl:
      typeof d.sponsorUrl === 'string' && /^https?:\/\//.test(d.sponsorUrl.trim())
        ? d.sponsorUrl.trim()
        : undefined,
    sponsorDisclosure:
      typeof d.sponsorDisclosure === 'string' && d.sponsorDisclosure.trim()
        ? d.sponsorDisclosure.trim()
        : undefined,
  };

  return { meta, content };
}

/**
 * frontmatter の `youtube` フィールドから動画 ID を抽出する。
 * - "abc123XYZ_-" のような素の 11 文字 ID をそのまま受ける
 * - "https://youtu.be/<id>" や "https://www.youtube.com/watch?v=<id>" もパース
 * - "https://www.youtube.com/embed/<id>" もパース
 * - 不正値は undefined（埋め込みは表示されない）
 */
function parseYouTubeId(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined;
  const raw = v.trim();
  if (!raw) return undefined;

  // URL の場合は ID 部分を抜き出す
  const patterns = [
    /(?:youtu\.be\/)([A-Za-z0-9_-]{6,20})/,
    /(?:youtube\.com\/watch\?[^\s]*[?&]v=)([A-Za-z0-9_-]{6,20})/,
    /(?:youtube(?:-nocookie)?\.com\/embed\/)([A-Za-z0-9_-]{6,20})/,
    /(?:youtube\.com\/shorts\/)([A-Za-z0-9_-]{6,20})/,
  ];
  for (const re of patterns) {
    const m = raw.match(re);
    if (m) return m[1];
  }

  // 素のIDか
  if (/^[A-Za-z0-9_-]{6,20}$/.test(raw)) return raw;
  return undefined;
}

/** 本文へ書き足した最後の日（content-dates.json）と updatedAt の新しい方。updatedAt を後から上げれば自然に updatedAt が勝つ。 */
function resolveContentUpdatedAt(slug: string, updatedAt: string): string {
  const edited = toIsoDate((CONTENT_DATES as Record<string, string>)[slug]);
  return edited && edited > updatedAt ? edited : updatedAt;
}

function toIsoDate(v: unknown): string | null {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'string') {
    const d = new Date(v);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
    return v;
  }
  return null;
}

function parseQuickInfo(v: unknown): FileArticleQuickInfo | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const q = v as Record<string, unknown>;
  const result: FileArticleQuickInfo = {};
  if (Array.isArray(q.ageRanges)) {
    result.ageRanges = q.ageRanges.filter((x): x is string => typeof x === 'string') as AgeRange[];
  }
  if (Array.isArray(q.place)) {
    result.place = q.place.filter((x): x is string => typeof x === 'string') as PlaceType[];
  }
  if (Array.isArray(q.weather)) {
    result.weather = q.weather.filter((x): x is string => typeof x === 'string') as Weather[];
  }
  if (typeof q.durationMin === 'number') result.durationMin = q.durationMin;
  if (typeof q.budget === 'string') result.budget = q.budget as Budget;
  return result;
}

async function renderMarkdownToHtml(md: string): Promise<string> {
  const file = await remark()
    .use(remarkGfm)
    // 日本語の約物（「」（）＃等）に隣接した **強調** を CommonMark の flanking 規則が
    // 認識せず、`**` が地の文のまま残る問題を解消する（1,400箇所超で発生していた）。
    .use(remarkCjkFriendly)
    .use(remarkHtml, { sanitize: false })
    .process(md);
  let html = String(file);
  // 本文 markdown 内に裸で書かれた楽天/Amazon URLを、env 設定があれば
  // 自動でアフィリエイト経由URLに変換する。これにより、AffiliateLink コンポーネントを
  // 使わずに記事に直接埋め込まれた商品リンクも収益化される（楽天31本など）。
  html = wrapAffiliateLinksInHtml(html);
  return html;
}

/**
 * 1行テキスト（lede 等）を markdown インライン描画する。
 * renderMarkdownToHtml は段落を <p> で包むため、外側の <p> だけ剥がして
 * <strong>/<a> 等のインライン要素を残す。<p className="lead"> 内に差し込む用途。
 */
async function renderInlineMarkdownToHtml(md: string): Promise<string> {
  if (!md) return '';
  const html = (await renderMarkdownToHtml(md)).trim();
  // 単一段落なら外側 <p>…</p> を除去。複数ブロックはそのまま返す（想定外だが安全側）。
  const m = html.match(/^<p>([\s\S]*)<\/p>$/);
  return m ? m[1] : html;
}

/**
 * HTML 文字列内の `<a href="...">` を走査し、楽天/Amazon ドメインを
 * 自動的にアフィリエイト経由URLに変換する。env 未設定なら元のまま。
 *
 * 対応:
 *  - https://item.rakuten.co.jp/... / https://search.rakuten.co.jp/...
 *    → もしも経由（NEXT_PUBLIC_MOSHIMO_* env が必要）
 *  - https://www.amazon.co.jp/... / https://amzn.to/... / amzn.asia
 *    → もしも経由優先（NEXT_PUBLIC_MOSHIMO_AMAZON_PC_ID + PL_ID + 共通A_ID）
 *    → なければ直接タグ付与（NEXT_PUBLIC_AMAZON_ASSOCIATE_TAG）
 *  - 既に moshimo / af.moshimo を経由しているURLは触らない
 *  - 既に tag= が付いている Amazon URLも触らない
 *
 * セキュリティ: アフィリエイトドメイン外への遷移には触らない（誤改ざん防止）。
 */
function wrapAffiliateLinksInHtml(html: string): string {
  return html.replace(
    /(<a\s[^>]*?href=)(["'])([^"']+)(["'])([^>]*>)/gi,
    (match, prefix, q1, href, q2, suffix) => {
      const trimmed = href.trim();
      // もしも経由URLはURLは触らず、rel/target のみ付与（アフィ表示・SEO対応）
      if (/^https?:\/\/af\.moshimo\.com\//i.test(trimmed)) {
        return ensureRelAndTarget(prefix + q1 + href + q2 + suffix);
      }
      // 楽天
      if (/^https?:\/\/([^/]*\.)?rakuten\.co\.jp\//i.test(trimmed)) {
        const wrapped = wrapMoshimoRakutenInline(trimmed);
        if (wrapped !== trimmed) {
          // rel と target を付与（既存があれば置換、なければ追加）
          return ensureRelAndTarget(prefix + q1 + wrapped + q2 + suffix);
        }
        return match;
      }
      // Amazon
      if (/^https?:\/\/([^/]*\.)?(amazon\.co\.jp|amazon\.com|amzn\.to|amzn\.asia)\//i.test(trimmed)) {
        const wrapped = wrapAmazonAssociateInline(trimmed);
        if (wrapped !== trimmed) {
          return ensureRelAndTarget(prefix + q1 + wrapped + q2 + suffix);
        }
        return match;
      }
      // A8.net（px.a8.net 等のアフィリンク）はURLは変えず rel/target のみ付与
      if (/^https?:\/\/([^/]*\.)?a8\.net\//i.test(trimmed)) {
        return ensureRelAndTarget(prefix + q1 + href + q2 + suffix);
      }
      return match;
    }
  );
}

/** 楽天URL → もしも経由URL（lib/moshimo.ts と同等ロジック、インライン化） */
function wrapMoshimoRakutenInline(productUrl: string): string {
  const a_id = process.env.NEXT_PUBLIC_MOSHIMO_A_ID?.trim();
  const p_id = process.env.NEXT_PUBLIC_MOSHIMO_RAKUTEN_P_ID?.trim() ?? '54';
  const pc_id = process.env.NEXT_PUBLIC_MOSHIMO_RAKUTEN_PC_ID?.trim();
  const pl_id = process.env.NEXT_PUBLIC_MOSHIMO_RAKUTEN_PL_ID?.trim();
  if (!a_id || !pc_id || !pl_id) return productUrl;
  const params = new URLSearchParams({ a_id, p_id, pc_id, pl_id, url: productUrl });
  return `https://af.moshimo.com/af/c/click?${params.toString()}`;
}

/**
 * Amazon URL のラッピング（lib/amazon.ts と同等ロジック、インライン化）
 * 優先順位:
 *   1. もしも経由Amazon（NEXT_PUBLIC_MOSHIMO_AMAZON_PC_ID + PL_ID + 共通A_ID）
 *   2. Amazonアソシエイト直接タグ（NEXT_PUBLIC_AMAZON_ASSOCIATE_TAG）
 *   3. どちらも未設定なら素通し
 */
function wrapAmazonAssociateInline(productUrl: string): string {
  // 1. もしも経由Amazon優先
  const m_a_id = process.env.NEXT_PUBLIC_MOSHIMO_A_ID?.trim();
  const m_p_id = process.env.NEXT_PUBLIC_MOSHIMO_AMAZON_P_ID?.trim() ?? '170';
  const m_pc_id = process.env.NEXT_PUBLIC_MOSHIMO_AMAZON_PC_ID?.trim();
  const m_pl_id = process.env.NEXT_PUBLIC_MOSHIMO_AMAZON_PL_ID?.trim();
  if (m_a_id && m_pc_id && m_pl_id) {
    const params = new URLSearchParams({
      a_id: m_a_id,
      p_id: m_p_id,
      pc_id: m_pc_id,
      pl_id: m_pl_id,
      url: productUrl,
    });
    return `https://af.moshimo.com/af/c/click?${params.toString()}`;
  }
  // 2. 直接タグ
  const tag = process.env.NEXT_PUBLIC_AMAZON_ASSOCIATE_TAG?.trim();
  if (!tag) return productUrl;
  try {
    const url = new URL(productUrl);
    if (url.searchParams.has('tag')) return productUrl;
    url.searchParams.set('tag', tag);
    return url.toString();
  } catch {
    return productUrl;
  }
}

/** アフィリエイトリンクには rel="sponsored nofollow noopener" と target="_blank" を強制 */
function ensureRelAndTarget(aTagOpen: string): string {
  let s = aTagOpen;
  if (/\srel\s*=/.test(s)) {
    s = s.replace(/\srel\s*=\s*["'][^"']*["']/i, ' rel="sponsored nofollow noopener"');
  } else {
    s = s.replace(/<a\s/i, '<a rel="sponsored nofollow noopener" ');
  }
  if (!/\starget\s*=/.test(s)) {
    s = s.replace(/<a\s/i, '<a target="_blank" ');
  }
  return s;
}

/** タイアップ記事: 提供元サイト（同一ホスト）へのリンクに rel="sponsored" を付ける。 */
function markSponsorLinks(html: string, sponsorUrl: string | undefined): string {
  if (!sponsorUrl) return html;
  let host: string;
  try {
    host = new URL(sponsorUrl).host;
  } catch {
    return html;
  }
  return html.replace(/<a\s[^>]*href=["']https?:\/\/([^"'/]+)[^>]*>/gi, (tag, h: string) =>
    h === host ? ensureRelAndTarget(tag) : tag,
  );
}

// 見出しテキストから URL 安全な id を生成する軽量 slugify。
// 日本語はそのまま保持（日本語 URL fragment は主要ブラウザで機能する）。
function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/<[^>]+>/g, '')
    .replace(/&[a-z]+;/g, '') // &amp; など
    .replace(/[\s\u3000]+/g, '-')
    .replace(/[!"#$%&'()*+,./:;<=>?@[\\\]^`{|}~。、，．・「」『』（）［］【】]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

// レンダー済み HTML の <h2>/<h3> に id を付与し、抽出した TOC 配列を返す。
function injectHeadingIdsAndExtractToc(html: string): { html: string; toc: TocItem[] } {
  const toc: TocItem[] = [];
  const usedIds = new Set<string>();

  // 既存 id は温存。無い場合のみ付与。
  const result = html.replace(
    /<h([23])(\s[^>]*)?>([\s\S]*?)<\/h\1>/g,
    (match, levelStr: string, attrs: string | undefined, inner: string) => {
      const level = Number(levelStr) as 2 | 3;
      const attrString = attrs ?? '';
      const existingIdMatch = attrString.match(/\sid\s*=\s*["']([^"']+)["']/);
      let id: string;
      if (existingIdMatch) {
        id = existingIdMatch[1];
      } else {
        const base = slugifyHeading(inner) || `section-${toc.length + 1}`;
        id = base;
        let n = 2;
        while (usedIds.has(id)) {
          id = `${base}-${n++}`;
        }
      }
      usedIds.add(id);

      // タグ内テキスト（HTMLタグ除去）
      const text = inner.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
      toc.push({ id, level, text });

      if (existingIdMatch) {
        return match;
      }
      return `<h${level}${attrString} id="${id}">${inner}</h${level}>`;
    },
  );

  return { html: result, toc };
}

/**
 * H3 がずらりと並ぶ「引くための」セクションを、H3 単位の開閉ブロックにする。
 *
 * 対象は「同じ H2 の下に H3 が minH3 個以上ぶら下がっているセクション」だけ。
 * 読む順が決まっている地の文（H3 が数個しかないセクション）は畳まない。
 * FAQ 見出し配下は 3 個から畳む（Q&A はもともと引く用途のため）。
 *
 * SEO: 中身は HTML にそのまま出したうえで CSS で隠す（クリック後に取りに行かない）。
 * `<summary>` の中に `<h3 id="...">` を素で残すので、見出し階層も目次リンクも壊れない。
 * 折りたたまれた H3 へアンカー遷移したときは ArticleAccordionAnchors が開く。
 */
function wrapDenseH3Sections(html: string, minH3 = 5, minH3Faq = 3): string {
  const headingRe = /<h([23])(\s[^>]*)?>([\s\S]*?)<\/h\1>/g;
  type Mark = { level: 2 | 3; start: number; end: number; full: string; inner: string };
  const marks: Mark[] = [];
  for (const m of html.matchAll(headingRe)) {
    marks.push({
      level: Number(m[1]) as 2 | 3,
      start: m.index,
      end: m.index + m[0].length,
      full: m[0],
      inner: m[3],
    });
  }
  if (marks.length === 0) return html;

  const isFaqHeading = (inner: string) =>
    /(よくある質問|FAQ|Q&amp;A|Q&A|質問)/i.test(inner.replace(/<[^>]+>/g, ''));

  // 各 H3 が「畳む対象か」を先に決める（H2 グループ単位で判定）
  const wrap = new Set<number>();
  const firstOfGroup = new Set<number>();
  let groupIsFaq = false;
  let group: number[] = [];
  const flush = () => {
    const threshold = groupIsFaq ? minH3Faq : minH3;
    if (group.length >= threshold) {
      group.forEach((i) => wrap.add(i));
      firstOfGroup.add(group[0]);
    }
    group = [];
  };
  for (let i = 0; i < marks.length; i++) {
    if (marks[i].level === 2) {
      flush();
      groupIsFaq = isFaqHeading(marks[i].inner);
    } else {
      group.push(i);
    }
  }
  flush();
  if (wrap.size === 0) return html;

  // 出力を組み立てる。H3 の本文は「次の見出しの直前まで」。
  let out = '';
  let cursor = 0;
  for (let i = 0; i < marks.length; i++) {
    const mk = marks[i];
    if (!wrap.has(i)) continue;
    const contentEnd = i + 1 < marks.length ? marks[i + 1].start : html.length;
    out += html.slice(cursor, mk.start);
    const openAttr = firstOfGroup.has(i) ? ' open' : '';
    out +=
      `<details class="body-acc"${openAttr}>` +
      `<summary class="body-acc-head">${mk.full}</summary>` +
      `<div class="body-acc-body">${html.slice(mk.end, contentEnd)}</div>` +
      `</details>`;
    cursor = contentEnd;
  }
  out += html.slice(cursor);
  return out;
}

/**
 * 日本語テキストの概算読了時間（分）。
 * ベース 600 文字/分。最低 1 分。
 */
export function estimateReadingTime(text: string): number {
  if (!text) return 1;
  // HTML タグを除去し、空白を正規化
  const stripped = text.replace(/<[^>]+>/g, '').replace(/\s+/g, '');
  const chars = stripped.length;
  const minutes = Math.max(1, Math.round(chars / 600));
  return minutes;
}

// 結論セクション（## 結論...）のプレーンテキストを抽出する。
// AIO（AI Overview）向けの短い要約として schema.org の `description` や
// ページトップの "要約" ブロックで利用する。
type TldrExtract = {
  /** AIO / schema.org 用のプレーンテキスト */
  plain: string | null;
  /** 要約ボックスに描画するための markdown（書式そのまま） */
  sectionMd: string | null;
  /** 見出しテキスト */
  heading: string | null;
  /** 結論セクションを取り除いた本文 markdown */
  body: string;
};

function extractTldr(markdown: string): TldrExtract {
  const lines = markdown.split('\n');
  const headingRegex = /^##\s+(結論|要約|この記事の結論|先に結論|TL;DR)/i;

  // 結論見出しは1記事に複数あることがある（46本が「## TL;DR…」と「## 結論（先に知りたい人へ）」を
  // 両方持っている）。全部拾って要約ボックスにまとめ、本文からは全部取り除く。
  const ranges: Array<{ start: number; end: number }> = [];
  for (let i = 0; i < lines.length; i++) {
    if (!headingRegex.test(lines[i])) continue;
    let end = lines.length;
    for (let j = i + 1; j < lines.length; j++) {
      if (/^##\s+/.test(lines[j])) {
        end = j;
        break;
      }
    }
    ranges.push({ start: i, end });
    i = end - 1;
  }
  if (ranges.length === 0) return { plain: null, sectionMd: null, heading: null, body: markdown };

  const heading = lines[ranges[0].start].replace(/^##\s+/, '').trim();
  // 2つ目以降は見出しごと残す（別の切り口の結論なので、どれがどれか分かるようにする）。
  const sectionMd = ranges
    .map((r, idx) => {
      const inner = lines.slice(r.start + 1, r.end).join('\n').trim();
      if (idx === 0) return inner;
      const h = lines[r.start].replace(/^##\s+/, '').trim();
      return `### ${h}\n\n${inner}`;
    })
    .filter(Boolean)
    .join('\n\n')
    .trim();

  // 本文からは結論セクションを丸ごと削る。要約ボックス側で書式つきで1回だけ見せる。
  const kept: string[] = [];
  let cursor = 0;
  for (const r of ranges) {
    kept.push(lines.slice(cursor, r.start).join('\n'));
    cursor = r.end;
  }
  kept.push(lines.slice(cursor).join('\n'));
  const bodyWithoutTldr = kept.join('\n\n').trim() + '\n';

  // プレーンテキスト（AIO/schema用）は先頭セクションだけを素材にする
  const start = ranges[0].start;
  const end = ranges[0].end;

  // 結論セクション内のマークダウン表は、tldr（speakable / まとめ / AI Overview抽出源）に
  // 「| --- | --- |」のようなノイズとして混入するため、表の行を丸ごと除去する。
  // 表はそもそも音声要約・AI即答の素材に向かず、前後の地の文だけ残すのが正解。
  const body = lines
    .slice(start + 1, end)
    .filter((l) => !/^\s*\|/.test(l))
    .join('\n');
  // マークダウン記号を軽量除去
  const plain = body
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`[^`]+`/g, '')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^[-*+]\s+/gm, '・')
    .replace(/^\d+\.\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/#+\s*/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    // 長すぎる場合は 240 文字で切る（AIO抽出向け：100〜200字が理想、余裕込みで240）
    plain: !plain ? null : plain.length > 240 ? plain.slice(0, 240) + '…' : plain,
    sectionMd: sectionMd || null,
    heading: heading || null,
    body: bodyWithoutTldr,
  };
}

// ランキング・N選・比較記事の項目リストを抽出する。ItemList JSON-LD 用。
// 対象：記事タイトルに「ランキング」「N選」「比較」を含む記事のみ。
// 抽出パターン：
//   A) "## 1位：..." "## 2位：..."（最優先）
//   B) "## 1. ..." "## 2. ..." 数字開始の H2
// 3件以上抽出できない場合は null。
/** 本文から抜いた文を文字だけで出すために、リンク・太字・HTML の記法を外す。 */
function stripInlineMarkup(text: string): string {
  return text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/<[^>]+>/g, '');
}

/** 長い文は、上限より前の最後の「。」で切る（無ければ上限で切る）。 */
function cutAtSentence(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max);
  // かっこの中の「。」では切らない
  let depth = 0;
  let end = -1;
  for (let i = 0; i < head.length; i++) {
    if ('（(「『'.includes(head[i])) depth++;
    else if ('）)」』'.includes(head[i])) depth = Math.max(0, depth - 1);
    else if (head[i] === '。' && depth === 0) end = i;
  }
  return end >= 40 ? head.slice(0, end + 1) : head;
}

function extractItemList(
  title: string,
  markdown: string,
): FileArticleItemListItem[] | null {
  // タイトル条件：ランキング / N選 / 比較 / 徹底比較 / TOPn / ベスト
  // ※「選び方」等の誤検知を避けるため、単独「選」は数字＋選パターンのみに限定
  const isListCandidate =
    /ランキング|比較|徹底比較|[0-9０-９]+選|[0-9０-９]+パターン|ベスト[0-9０-９]+|TOP\s*[0-9０-９]+/i.test(
      title,
    );
  if (!isListCandidate) return null;

  const lines = markdown.split('\n');
  const items: FileArticleItemListItem[] = [];

  // パターンA: "## 1位：..." / "## 第1位 ..." / "## No.1 ..."
  const rankRegex =
    /^##\s+(?:第)?\s*(?:No\.?\s*)?([0-9０-９]+)\s*位[:：]?\s*(.+?)\s*$/i;
  // パターンB: "## 1. ..." / "## 1．..."（別途、但し意味的にランキング全体でのみ）
  const numberDotRegex = /^##\s+([0-9０-９]+)\s*[.．]\s*(.+?)\s*$/;

  let pattern: 'rank' | 'numberDot' | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let m = line.match(rankRegex);
    let matchedPattern: 'rank' | 'numberDot' | null = null;
    if (m) {
      matchedPattern = 'rank';
    } else {
      m = line.match(numberDotRegex);
      if (m) matchedPattern = 'numberDot';
    }
    if (!m || !matchedPattern) continue;

    // 一貫性：最初に検出したパターンで揃える
    if (pattern === null) pattern = matchedPattern;
    if (pattern !== matchedPattern) continue;

    const position = Number(
      String(m[1]).replace(/[０-９]/g, (c) =>
        String.fromCharCode(c.charCodeAt(0) - 0xfee0),
      ),
    );
    const name = stripInlineMarkup(m[2])
      .replace(/^[｜|\s]+/, '')
      .replace(/\s+/g, ' ')
      .trim();

    // 直下の本文（次の ## または ### まで）から短い説明を抽出
    const descLines: string[] = [];
    for (let j = i + 1; j < lines.length; j++) {
      if (/^##\s+/.test(lines[j])) break;
      if (/^###\s+/.test(lines[j])) break;
      // 表や画像行はスキップ
      if (/^\s*\|/.test(lines[j])) continue;
      if (/^!\[/.test(lines[j])) continue;
      const t = lines[j].trim();
      if (!t) continue;
      if (t.startsWith('-') || t.startsWith('*')) continue;
      const plain = stripInlineMarkup(t).trim();
      if (!plain) continue;
      descLines.push(plain);
      if (descLines.join(' ').length >= 120) break;
    }
    const description = cutAtSentence(descLines.join(' ').replace(/\s+/g, ' ').trim(), 160);

    if (Number.isFinite(position) && position > 0 && name) {
      items.push({
        position,
        name,
        description: description || undefined,
      });
    }
  }

  if (items.length < 3) return null;
  // position で昇順ソート・重複除去（同 position の2件目以降は捨てる）
  const seen = new Set<number>();
  const sorted = items
    .sort((a, b) => a.position - b.position)
    .filter((it) => {
      if (seen.has(it.position)) return false;
      seen.add(it.position);
      return true;
    });
  return sorted.length >= 3 ? sorted : null;
}

// 本文中の "## 手順" "## やり方" "## ステップ" 等のセクションから番号付きリスト/H3ステップを
// HowTo JSON-LD 用のステップ配列に変換。見つからない場合は null。
//
// 2026-06: 手順を示すヘッダ語彙を拡張し HowTo schema 対象記事を拡大。
// 追加: タイムライン/スケジュール/当日の流れ/始め方/ルーティン/段取り/順番/(時系列の)流れ
// 注意: 「準備」「チェックリスト」は単なる物リストになりがちなので含めない。
// ※ どのみち内部に H3 ステップ or 番号リストが無ければ steps.length===0 で null を返すため、
//   見出しを多めに拾っても安全（誤検出は HowTo を出さない）。
function extractHowTo(markdown: string): FileArticleHowToStep[] | null {
  const lines = markdown.split('\n');
  const headingRegex =
    /^##\s+(.*(手順|やり方|ステップ|作り方|進め方|回し方|乗り切り方|タイムライン|スケジュール|当日の流れ|始め方|ルーティン|段取り|順番|時間の流れ|1日の流れ).*)$/;

  let start = -1;
  for (let i = 0; i < lines.length; i++) {
    if (headingRegex.test(lines[i])) {
      start = i;
      break;
    }
  }
  if (start === -1) return null;

  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    if (/^##\s+/.test(lines[i])) {
      end = i;
      break;
    }
  }

  const section = lines.slice(start + 1, end);
  const steps: FileArticleHowToStep[] = [];

  // ### 形式のステップ見出し "### ステップ1: ..." を優先的に拾う
  const h3Step = /^###\s+(?:ステップ\s*)?\d+\s*[:：.．]\s*(.+)$/;
  const h3Simple = /^###\s+(.+)$/;
  const orderedItem = /^\s*\d+\.\s+(.+)$/;

  // まず H3 ステップ
  for (let i = 0; i < section.length; i++) {
    const line = section[i];
    const m = line.match(h3Step) || line.match(h3Simple);
    if (m) {
      const name = m[1]
        .replace(/\*\*/g, '')
        .replace(/^[:：.．]\s*/, '')
        .trim();
      const textLines: string[] = [];
      for (let j = i + 1; j < section.length; j++) {
        if (/^###\s+/.test(section[j])) break;
        textLines.push(section[j]);
      }
      const text = textLines
        .join(' ')
        .replace(/[*_`>#]/g, '')
        .replace(/^\s*[-*]\s+/gm, '')
        .replace(/^\s*\d+\.\s+/gm, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (name && text) steps.push({ name, text });
    }
  }

  // H3 で拾えない場合は番号付きリストをステップ扱い
  if (steps.length === 0) {
    for (const line of section) {
      const m = line.match(orderedItem);
      if (m) {
        const raw = m[1]
          .replace(/\*\*([^*]+)\*\*/g, '$1')
          .replace(/\s+/g, ' ')
          .trim();
        // 先頭「タイトル：説明」パターンを分解
        const parts = raw.split(/[：:]/);
        if (parts.length >= 2) {
          const name = parts[0].trim();
          const text = parts.slice(1).join('：').trim();
          if (name && text) steps.push({ name, text });
        } else {
          steps.push({ name: raw.slice(0, 40), text: raw });
        }
      }
    }
  }

  return steps.length >= 3 ? steps : null;
}

// FAQ セクション（"## よくある質問" または "## FAQ"）を本文から抜き出して
// { question, answer } の配列に変換。FAQ セクションは本文側からは取り除く。
function extractFaq(
  markdown: string,
): { body: string; faq: Array<{ question: string; answer: string }> } {
  const lines = markdown.split('\n');

  // FAQ セクションの開始行を検出
  // 「## よくある質問」「## FAQ」「## Q&A」「## FAQ｜よくある質問」「## よくある質問 (FAQ)」など
  // 区切り（｜・|・/ ・空白＋カッコ）を許容する。
  const faqHeadingRegex = /^##\s+(?:よくある質問|FAQ|Q&A|Q ?and ?A)(?:\s*[｜|/／・\-–—()（）\s].*)?$/i;
  let faqStart = -1;
  for (let i = 0; i < lines.length; i++) {
    if (faqHeadingRegex.test(lines[i])) {
      faqStart = i;
      break;
    }
  }

  if (faqStart === -1) {
    return { body: markdown, faq: [] };
  }

  // 次の H2 を終端とする
  let faqEnd = lines.length;
  for (let i = faqStart + 1; i < lines.length; i++) {
    if (/^##\s+/.test(lines[i])) {
      faqEnd = i;
      break;
    }
  }

  const faqLines = lines.slice(faqStart + 1, faqEnd);
  const faq: Array<{ question: string; answer: string }> = [];

  // 2つの形式に対応:
  // 形式A: ### Q: question / ### Q. question / ### Q1. question / ### Q：question
  //       以降の段落が answer
  // 形式B: **Q. question** \n **A.** answer
  // Q の直後に番号 (Q1, Q2, ..., Q99) を許容する。
  const h3QRegex = /^###\s+(?:Q\d*[\s.:：]?\s*)?(.+?)\s*$/i;

  let i = 0;
  while (i < faqLines.length) {
    const line = faqLines[i];
    const m = line.match(h3QRegex);
    if (m && (line.includes('Q:') || line.includes('Q：') || /Q\d*\./i.test(line) || /^###\s+Q\d*/i.test(line))) {
      const question = m[1].replace(/^Q\d*[\s.:：]?\s*/i, '').trim();
      // 以降の行を次の ### or 末尾まで集める
      const answerLines: string[] = [];
      i++;
      while (i < faqLines.length && !/^###\s+/.test(faqLines[i])) {
        answerLines.push(faqLines[i]);
        i++;
      }
      const answer = answerLines.join('\n').trim();
      if (question && answer) faq.push({ question, answer });
      continue;
    }

    // 形式B: **Q. ...**
    const qBold = line.match(/^\*\*Q[\s.:：]?\s*(.+?)\*\*\s*$/i);
    if (qBold) {
      const question = qBold[1].trim();
      const answerLines: string[] = [];
      i++;
      while (
        i < faqLines.length &&
        !/^\*\*Q[\s.:：]/.test(faqLines[i]) &&
        !/^###\s+/.test(faqLines[i])
      ) {
        answerLines.push(faqLines[i]);
        i++;
      }
      const answerRaw = answerLines.join('\n').trim();
      // 先頭の **A.** や **A：** を取り除く
      const answer = answerRaw.replace(/^\*\*A[\s.:：]?\*\*\s*/i, '').trim();
      if (question && answer) faq.push({ question, answer });
      continue;
    }

    i++;
  }

  // 本文から FAQ セクション以降を削除（関連記事などもあるので FAQ 部分だけ除去）
  const bodyBefore = lines.slice(0, faqStart).join('\n');
  const bodyAfter = lines.slice(faqEnd).join('\n');
  const body = (bodyBefore + '\n\n' + bodyAfter).trim() + '\n';

  return { body, faq };
}

// ------------------------------------------------------------
// 公開 API
// ------------------------------------------------------------

/** getAllFileArticles() の結果（本番ビルド・本番実行時のみ保持）。 */
let allFileArticlesCache: FileArticleMeta[] | null = null;

/**
 * コンテンツディレクトリの全記事メタ情報を返す（本文は含まない）。
 * publishedAt 降順でソート。
 *
 * 本番ビルド・本番実行時は content/articles が変わらないので、1プロセスで1回だけ読む。
 * 記事ページ1枚の描画で何度も呼ばれ、毎回全mdを読み直すと記事数の二乗でビルドが遅くなり、
 * Vercel のビルド上限45分を超えた（2026-10-23・reports/build-time-diagnosis-2026-10-23.md）。
 * 呼び出し側が並べ替えても保持分が崩れないよう、毎回配列の複製を返す。dev は毎回読む（md編集を即反映）。
 */
export function getAllFileArticles(): FileArticleMeta[] {
  const memo = process.env.NODE_ENV === 'production';
  if (memo && allFileArticlesCache) return allFileArticlesCache.slice();
  const files = readArticlesDir();
  const metas: FileArticleMeta[] = files.map((filename) => {
    const filePath = path.join(ARTICLES_DIR, filename);
    const raw = fs.readFileSync(filePath, 'utf8');
    const fallbackSlug = filename.replace(/\.md$/, '');
    const { meta } = parseFrontmatter(raw, fallbackSlug);
    return meta;
  });
  const sorted = metas.sort((a, b) => (a.publishedAt < b.publishedAt ? 1 : -1));
  if (memo) allFileArticlesCache = sorted;
  return sorted.slice();
}

/** 記事本文の上書き（KV）。slug → 編集後の生Markdown（frontmatter込み）。 */
export const ARTICLE_OVERRIDES_KV_KEY = 'article:overrides';
export const ARTICLE_OVERRIDES_TAG = 'article-overrides';

/** 実行時の記事上書きマップ（KV設定時のみ。未設定なら空）。読み込み失敗はキャッシュの外で空に落とす。 */
const getCachedArticleOverrides = unstable_cache(
  async (): Promise<Record<string, string>> => {
    if (isKvConfigured()) {
      const fromKv = await kvGetForCache<Record<string, string>>(ARTICLE_OVERRIDES_KV_KEY);
      if (fromKv) return fromKv;
    }
    return {};
  },
  // キー名を v2 に更新（2026-09-19）: 旧キーのキャッシュが KV から消えた上書きを保持し続け、
  // md 更新が本番に出なかったため。新キーは初回アクセスで KV を読み直す。
  ['runtime-article-overrides-v2'],
  { tags: [ARTICLE_OVERRIDES_TAG] },
);

export async function getRuntimeArticleOverrides(): Promise<Record<string, string>> {
  try {
    return await getCachedArticleOverrides();
  } catch (e) {
    console.error('[article-overrides] fallback to md:', e instanceof Error ? e.message : e);
    return {};
  }
}

/**
 * getAllFileArticles() に KV 上書き（article:overrides）をマージしたメタ一覧。
 *
 * getAllFileArticles() はファイルの frontmatter だけを読むため、admin で差し替えた
 * hero（KV に保存される）が反映されない。記事ページ本体は getFileArticle() が KV を
 * 優先マージするので新 hero が出るが、トップページの「人気の記事」「新着記事」カードは
 * getAllFileArticles() 由来のため旧 hero（例: /img/scenes/meal-*.webp）のまま出てしまう。
 * この関数を使うと、カード側も編集後の hero / title / lede を反映する。
 * KV 未設定・上書き無し・パース失敗時は getAllFileArticles() と同じ結果に安全にフォールバック。
 */
export async function getAllFileArticlesWithOverrides(): Promise<FileArticleMeta[]> {
  const fileMetas = getAllFileArticles();
  if (!isKvConfigured()) return fileMetas;
  let overrides: Record<string, string>;
  try {
    overrides = await getRuntimeArticleOverrides();
  } catch {
    return fileMetas;
  }
  if (!overrides || Object.keys(overrides).length === 0) return fileMetas;
  return fileMetas.map((m) => {
    const raw = overrides[m.slug];
    if (!raw) return m;
    try {
      const { meta } = parseFrontmatter(raw, m.slug);
      return meta;
    } catch {
      return m;
    }
  });
}

/** 記事上書きマップを直読み（キャッシュ非経由・保存用）。 */
export async function readArticleOverridesMap(): Promise<Record<string, string>> {
  if (isKvConfigured()) {
    // 読み込み失敗を空扱いにすると、保存で他記事の上書きが全部消える。例外にして保存を止める。
    const r = await kvGetStrict<Record<string, string>>(ARTICLE_OVERRIDES_KV_KEY);
    if (!r.ok) throw new Error(`KV read failed: ${r.error}`);
    return r.value ?? {};
  }
  return {};
}

/**
 * 1記事の編集後生Markdown（frontmatter込み）を KV に保存。
 * knownMap は、呼び出し側が同じリクエストの中で直前に readArticleOverridesMap() で読んだ結果。
 * 渡すと読み直さない（保存前の検査で 1 回読むので、KV の読み取りを 2 回にしないため）。
 */
export async function writeArticleOverride(
  slug: string,
  rawMd: string,
  knownMap?: Record<string, string>,
): Promise<boolean> {
  const map = knownMap ?? (await readArticleOverridesMap());
  map[slug] = rawMd;
  return kvSet(ARTICLE_OVERRIDES_KV_KEY, map);
}

/**
 * 1記事の KV 上書きを削除する（md を正に戻す）。
 * ※ 画像などの編集内容も消えるため、呼び出し側は事前に KV 版を md へ書き戻すこと。
 * override が元々無ければ true（冪等）。
 */
export async function deleteArticleOverride(slug: string): Promise<boolean> {
  const map = await readArticleOverridesMap();
  if (!(slug in map)) return true;
  delete map[slug];
  return kvSet(ARTICLE_OVERRIDES_KV_KEY, map);
}

/** 生Markdown（frontmatter込み）→ FileArticle（本文HTML + FAQ等）を構築。 */
async function buildArticleFromRaw(raw: string, fallbackSlug: string): Promise<FileArticle> {
  const { meta, content } = parseFrontmatter(raw, fallbackSlug);
  const { body: bodyMd, faq } = extractFaq(content);
  const tldr = extractTldr(bodyMd);
  // howto / itemList は結論セクションを抜く前の本文から拾う（抽出元を減らさない）。
  const howto = extractHowTo(bodyMd);
  const itemList = extractItemList(meta.title, bodyMd);
  const rawHtml = await renderMarkdownToHtml(tldr.body);
  const htmlWithLinks = injectInternalLinks(rawHtml, meta.slug, { publishedAt: meta.publishedAt });
  const { html: bodyWithIds, toc } = injectHeadingIdsAndExtractToc(htmlWithLinks);
  const bodyHtml = markSponsorLinks(
    meta.bodyAccordion === false ? bodyWithIds : wrapDenseH3Sections(bodyWithIds),
    meta.sponsorUrl,
  );
  const tldrHtml = tldr.sectionMd ? await renderMarkdownToHtml(tldr.sectionMd) : null;
  const readingTimeMin = estimateReadingTime(bodyMd);
  // FAQ回答はプレーンテキストではなく markdown として描画する（太字/リンク等）。
  // schema用の生 answer は残しつつ、表示用 answerHtml を付与する。
  const faqItems = await Promise.all(
    faq.map(async (q) => ({
      ...q,
      answerHtml: await renderMarkdownToHtml(q.answer),
    })),
  );
  const ledeHtml = await renderInlineMarkdownToHtml(meta.lede);
  return {
    ...meta,
    body: bodyHtml,
    ledeHtml,
    faqItems,
    toc,
    readingTimeMin,
    tldr: tldr.plain,
    tldrHtml,
    tldrHeading: tldr.heading,
    howto,
    itemList,
  };
}

/**
 * 指定 slug の記事を返す（本文HTML + FAQを含む）。存在しない場合は null。
 * - ファイルがあり KV 上書きもある: KV を優先描画（デプロイ不要編集）
 * - ファイルが無く KV にのみ存在: KV を正に描画（デプロイ不要で新規作成された記事）
 */
export async function getFileArticle(slug: string): Promise<FileArticle | null> {
  const overrides = await getRuntimeArticleOverrides();
  const overrideRaw = overrides[slug];
  const files = readArticlesDir();
  for (const filename of files) {
    const filePath = path.join(ARTICLES_DIR, filename);
    const fileRaw = fs.readFileSync(filePath, 'utf8');
    const fallbackSlug = filename.replace(/\.md$/, '');
    const { meta: fileMeta } = parseFrontmatter(fileRaw, fallbackSlug);
    if (fileMeta.slug !== slug) continue;
    const article = await buildArticleFromRaw(overrideRaw ?? fileRaw, fallbackSlug);
    // ファイルの noindex:true は KV 上書きより優先する（OR 判定）。
    // 管理画面編集で KV `article:overrides` に上書きが残っていると、その上書き frontmatter に
    // noindex が無い場合にファイル側の noindex:true が握り潰され、検索から外したい記事が
    // index され続ける不具合が起きる（例: sukiya-kids-menu / hamasushi-kids-menu）。
    // noindex は「検索に出さない」安全側フラグなので、ファイルで立っていたら必ず尊重する。
    if (fileMeta.noindex === true && !article.noindex) {
      return { ...article, noindex: true };
    }
    return article;
  }
  // ファイル無し: KV にのみ存在する新規記事
  if (overrideRaw) return buildArticleFromRaw(overrideRaw, slug);
  return null;
}

/**
 * KV にのみ存在する（＝ファイルが無い）新規記事のメタ一覧。
 * 一覧・サイトマップ・generateStaticParams に新記事を載せるために使う。
 */
export async function getKvOnlyArticleMetas(): Promise<FileArticleMeta[]> {
  if (!isKvConfigured()) return [];
  const overrides = await getRuntimeArticleOverrides();
  const fileSlugs = new Set(getAllFileArticleSlugs());
  const out: FileArticleMeta[] = [];
  for (const [slug, raw] of Object.entries(overrides)) {
    if (fileSlugs.has(slug)) continue; // 既存ファイルの編集はここでは対象外
    try {
      const { meta } = parseFrontmatter(raw, slug);
      out.push(meta);
    } catch {
      /* 壊れたエントリはスキップ */
    }
  }
  return out;
}

/**
 * 指定カテゴリに属する記事一覧（メタ情報のみ）を返す。
 * publishedAt 降順。
 */
export function getFileArticlesByCategory(categorySlug: string): FileArticleMeta[] {
  return getAllFileArticles().filter((a) => a.category === categorySlug);
}

/**
 * 全記事の slug 一覧（generateStaticParams 用）。
 */
export function getAllFileArticleSlugs(): string[] {
  return getAllFileArticles().map((a) => a.slug);
}

// ==========================================================================
// 条件検索アルゴリズム（TodayFinder → /today）
// ==========================================================================

/** TodayFinder から渡される検索条件。すべてオプション。 */
export type TodayQuery = {
  age?: string; // "0-1" | "2-3" | "4-6"
  weather?: string; // "sunny" | "rain" | "heat" | "cold" | "any"
  place?: string; // "home" | "outside" | "any"
  day?: string; // "weekday" | "holiday" | "any"
  duration?: string; // "15" | "60" | "120" | "240"
  budget?: string; // "free" | "low" | "mid" | "any"
  area?: string; // AreaSlug — "all" or 都道府県 / 地方ブロック
  /** Finder モード。'go'(どこ行く)/'do'(何する)/'eat'(何食べる)/'home'(家で過ごす) */
  mode?: 'go' | 'do' | 'eat' | 'home';
  /** 'eat' モード時の食事時間帯。 */
  mealTime?: 'breakfast' | 'lunch' | 'dinner' | 'snack';
};

/** スコアと一致理由（人間向け自然文）を同時に返す内部結果 */
export type ArticleMatchDetail = {
  article: FileArticleMeta;
  score: number;
  reasons: string[];
};

/**
 * エリアマッチ判定。記事 area と user area の一致・包含を軽量に判定。
 * - 記事側 "all" or undefined → 常にマッチ
 * - ユーザー側 "all" or undefined → 常にマッチ
 * - 都道府県完全一致
 * - ブロック（kanto 等）と配下都道府県の相互一致（articles.ts 内の定数で解決）
 */
const BLOCK_MEMBERS: Record<string, string[]> = {
  'hokkaido-tohoku': ['hokkaido','aomori','iwate','miyagi','akita','yamagata','fukushima'],
  'kanto': ['ibaraki','tochigi','gunma','saitama','chiba','tokyo','kanagawa'],
  'chubu': ['niigata','toyama','ishikawa','fukui','yamanashi','nagano','gifu','shizuoka','aichi'],
  'kansai': ['mie','shiga','kyoto','osaka','hyogo','nara','wakayama'],
  'chugoku-shikoku': ['tottori','shimane','okayama','hiroshima','yamaguchi','tokushima','kagawa','ehime','kochi'],
  'kyushu-okinawa': ['fukuoka','saga','nagasaki','kumamoto','oita','miyazaki','kagoshima','okinawa'],
};
const PREF_TO_BLOCK: Record<string, string> = Object.fromEntries(
  Object.entries(BLOCK_MEMBERS).flatMap(([b, prefs]) => prefs.map((p) => [p, b] as [string, string]))
);

function areaMatch(articleArea: string | undefined, userArea: string | undefined): 'exact' | 'block' | 'any' | 'none' {
  const aa = articleArea ?? 'all';
  const ua = userArea ?? 'all';
  if (aa === 'all' || ua === 'all') return 'any';
  if (aa === ua) return 'exact';
  if (BLOCK_MEMBERS[aa]?.includes(ua)) return 'block';
  if (BLOCK_MEMBERS[ua]?.includes(aa)) return 'block';
  if (PREF_TO_BLOCK[aa] && PREF_TO_BLOCK[aa] === PREF_TO_BLOCK[ua]) return 'block';
  return 'none';
}

/** 記事スコア+理由。高いほど該当。 */
function scoreArticleForQuery(a: FileArticleMeta, q: TodayQuery): { score: number; reasons: string[] } {
  let score = 0;
  const reasons: string[] = [];
  const qi = a.quickInfo;

  // エリア（最優先・符号を大きく）
  if (q.area && q.area !== 'all') {
    const m = areaMatch(a.area, q.area);
    if (m === 'exact') { score += 30; reasons.push('エリア一致'); }
    else if (m === 'block') { score += 12; reasons.push('エリア近接'); }
    else if (m === 'any') { score += 2; /* area 非依存 */ }
    else { score -= 50; } // エリアミスマッチは強く除外
  }

  if (!qi) return { score, reasons };

  // 年齢
  if (q.age && qi.ageRanges?.length) {
    if (qi.ageRanges.includes(q.age as never)) { score += 10; reasons.push(`${q.age}歳向け`); }
    else score -= 2;
  }

  // 家 / 外
  if (q.place && q.place !== 'any' && qi.place?.length) {
    if (q.place === 'home') {
      if (qi.place.includes('home' as never)) { score += 8; reasons.push('家でできる'); }
      else if (qi.place.includes('indoor' as never)) { score += 4; reasons.push('屋内で過ごせる'); }
      else score -= 2;
    } else if (q.place === 'outside') {
      if (qi.place.includes('outdoor' as never)) { score += 8; reasons.push('外に出かける'); }
      else if (qi.place.includes('indoor' as never)) { score += 5; reasons.push('屋内スポット'); }
      else score -= 2;
    }
  }

  // 天気
  if (q.weather && q.weather !== 'any') {
    if (qi.weather?.length && qi.weather.includes(q.weather as never)) {
      const labels: Record<string, string> = { rain: '雨でもOK', heat: '猛暑日OK', cold: '寒い日OK', sunny: '晴れ向き' };
      score += 6;
      reasons.push(labels[q.weather] ?? q.weather);
    } else if (!qi.weather || qi.weather.length === 0) {
      score += 1;
    }
  }

  // 時間
  if (q.duration && qi.durationMin) {
    const userMin = Number(q.duration);
    if (Number.isFinite(userMin)) {
      if (qi.durationMin <= userMin) { score += 6; reasons.push(`${qi.durationMin}分で完結`); }
      else if (qi.durationMin <= userMin * 1.5) score += 2;
      else score -= 2;
    }
  }

  // 予算
  if (q.budget && q.budget !== 'any' && qi.budget) {
    const rank: Record<string, number> = { free: 0, low: 1, mid: 2, high: 3 };
    const u = rank[q.budget] ?? 3;
    const ar = rank[qi.budget] ?? 3;
    if (ar <= u) {
      const labels: Record<string, string> = { free: '無料', low: '〜2,000円', mid: '〜5,000円', high: '5,000円〜' };
      score += 4;
      reasons.push(`予算 ${labels[qi.budget] ?? qi.budget}`);
    } else score -= 2;
  }

  // 平日 / 休日
  if (q.day === 'weekday') {
    if (a.category === 'today-mawasu' || a.category === 'heijitsu-yoru') { score += 2; reasons.push('平日夜向き'); }
  } else if (q.day === 'holiday') {
    if (a.category === 'today-doko' || a.category === 'gyouji') { score += 2; reasons.push('休日向き'); }
  }

  return { score, reasons };
}

/**
 * TodayFinder 条件にマッチする記事をスコア降順で返す（従来API）。
 * スコアが0以下の記事は除外。最大 limit 件。
 */
export function getMatchedFileArticles(q: TodayQuery, limit = 24): FileArticleMeta[] {
  return getAllFileArticles()
    .map((a) => ({ a, r: scoreArticleForQuery(a, q) }))
    .filter((x) => x.r.score > 0)
    .sort((x, y) => {
      if (y.r.score !== x.r.score) return y.r.score - x.r.score;
      // 同点は updatedAt 新しい順
      return (x.a.updatedAt < y.a.updatedAt ? 1 : -1);
    })
    .slice(0, limit)
    .map((x) => x.a);
}

/**
 * Plan または Article を指す統合結果型。
 * ファインダーは Plan 優先で返し、Plan がなければ Article フォールバック。
 */
export type TodayAnswerResult = {
  kind: 'plan' | 'article';
  // Plan の場合
  plan?: import('./plans').PlanMatch;
  // Article フォールバックの場合
  article?: ArticleMatchDetail;
  // 画面表示用の共通情報
  title: string;
  shortAnswer: string;
  reasons: string[];
  hero?: string;
  href: string;
  score: number;
};

function planMatchToAnswer(pm: import('./plans').PlanMatch, heroFromArticle?: string): TodayAnswerResult {
  return {
    kind: 'plan',
    plan: pm,
    title: pm.plan.title,
    shortAnswer: pm.plan.shortAnswer,
    reasons: pm.reasons,
    hero: pm.plan.hero ?? heroFromArticle,
    href: `/plan/${pm.plan.id}`,
    score: pm.score,
  };
}

function articleToAnswer(amd: ArticleMatchDetail): TodayAnswerResult {
  return {
    kind: 'article',
    article: amd,
    title: amd.article.title,
    shortAnswer: plainLede(amd.article.lede ?? amd.article.metaDescription).slice(0, 120),
    reasons: amd.reasons,
    hero: amd.article.hero,
    href: `/article/${amd.article.slug}`,
    score: amd.score,
  };
}

/**
 * 条件から「答えを1つに決める」ためのトップピック取得。
 *  - Plan（content/plans/）から優先的に1件選ぶ
 *  - Plan がなければ既存記事（content/articles/）からフォールバック
 *  - 代替候補はプランから最大2件、なければ記事から補充
 */
export function getTodayAnswer(q: TodayQuery): {
  top: TodayAnswerResult | null;
  alternatives: TodayAnswerResult[];
  hasQuery: boolean;
  fallbackUsed: boolean;
} {
  const hasQuery = Object.values(q).some((v) => v && v !== 'any' && v !== 'all');

  if (!hasQuery) {
    return { top: null, alternatives: [], hasQuery: false, fallbackUsed: false };
  }

  // --- 1) Plan 優先 ---
  // 動的 import を使わない（Node ESM の挙動が不安定なため require 的に相対 import）
  // 本ファイルは server-only なので同期 import で OK
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { pickTopPlan, getAlternativePlans } = require('./plans') as typeof import('./plans');

  const topPlan = pickTopPlan(q);
  if (topPlan) {
    const altPlans = getAlternativePlans(q, topPlan.plan.id, 2);
    return {
      top: planMatchToAnswer(topPlan),
      alternatives: altPlans.map((p) => planMatchToAnswer(p)),
      hasQuery,
      fallbackUsed: false,
    };
  }

  // --- 2) Article フォールバック ---
  const scored = getAllFileArticles()
    .map((article) => {
      const { score, reasons } = scoreArticleForQuery(article, q);
      return { article, score, reasons } as ArticleMatchDetail;
    })
    .sort((x, y) => {
      if (y.score !== x.score) return y.score - x.score;
      return (x.article.updatedAt < y.article.updatedAt ? 1 : -1);
    });

  const positives = scored.filter((x) => x.score > 0);

  if (positives.length > 0) {
    return {
      top: articleToAnswer(positives[0]),
      alternatives: positives.slice(1, 3).map(articleToAnswer),
      hasQuery,
      fallbackUsed: false,
    };
  }

  // --- 3) 最終フォールバック：エリア非依存の家遊び or 段取り ---
  const fallbackCandidates = getAllFileArticles().filter((a) => {
    const area = a.area ?? 'all';
    return area === 'all' && (a.category === 'today-nani' || a.category === 'today-mawasu');
  });
  fallbackCandidates.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  const fb = fallbackCandidates[0];

  if (!fb) return { top: null, alternatives: [], hasQuery, fallbackUsed: true };

  return {
    top: articleToAnswer({ article: fb, score: 0, reasons: ['エリアに関係なく今日できる候補'] }),
    alternatives: [],
    hasQuery,
    fallbackUsed: true,
  };
}

/**
 * 同カテゴリの関連記事を最大 `limit` 件返す。
 * 同カテゴリで足りない場合は他カテゴリの最新で埋める。
 * 現在の記事は除外する。
 */
export function getRelatedFileArticles(
  currentSlug: string,
  category: string,
  limit = 6,
): FileArticleMeta[] {
  const all = getAllFileArticles().filter(
    (a) => a.slug !== currentSlug && !a.noindex, // noindex記事を関連から除外（SEO悪化防止）
  );

  // 自身の情報を取得して類似スコアを計算
  const current = getAllFileArticles().find((a) => a.slug === currentSlug);
  const currentQuick = current?.quickInfo;
  // 自身の seoRelated を取得（明示的な関連指定）
  const currentSeoRelated = (current as { seoRelated?: string } | undefined)?.seoRelated;
  // タイトルからキーワード抽出（2文字以上の連続漢字/カナを取り出す簡易版）
  const titleKeywords = current
    ? Array.from(current.title.match(/[一-龯]{2,}|[゠-ヿ]{2,}/g) ?? []).filter(
        (w) => !['とは', '記事', 'おすすめ', '完全', 'ガイド', 'まとめ'].includes(w),
      )
    : [];

  function scoreRelated(a: FileArticleMeta): number {
    let score = 0;
    // 1) 明示的な seoRelated 互参照は最大スコア
    const aSeoRelated = (a as { seoRelated?: string }).seoRelated;
    if (aSeoRelated === currentSlug) score += 100;
    if (currentSeoRelated === a.slug) score += 100;
    // 2) 同じカテゴリは強い相関
    if (a.category === category) score += 20;
    // 3) quickInfo の重複（年齢・シーン・天気・予算）
    const q = a.quickInfo;
    if (currentQuick && q) {
      // 年齢の重複数
      const ageOverlap = (currentQuick.ageRanges ?? []).filter((r) =>
        (q.ageRanges ?? []).includes(r),
      ).length;
      score += ageOverlap * 5;
      // 場所の重複
      const placeOverlap = (currentQuick.place ?? []).filter((p) =>
        (q.place ?? []).includes(p),
      ).length;
      score += placeOverlap * 4;
      // 天気の重複（"any"だけ一致は無視）
      const weatherOverlap = (currentQuick.weather ?? []).filter(
        (w) => w !== 'any' && (q.weather ?? []).includes(w),
      ).length;
      score += weatherOverlap * 4;
      // 予算が同じ
      if (currentQuick.budget && q.budget && currentQuick.budget === q.budget) score += 2;
    }
    // 4) タイトルキーワードの重複
    const titleOverlap = titleKeywords.filter((kw) => a.title.includes(kw)).length;
    score += titleOverlap * 8;
    // 5) 新しさボーナス（同じ日でも更新が新しい方を優先）
    const daysOld = (Date.now() - new Date(a.updatedAt).getTime()) / (1000 * 60 * 60 * 24);
    if (daysOld < 30) score += 2;
    if (daysOld < 7) score += 2;
    return score;
  }

  const scored = all
    .map((a) => ({ article: a, score: scoreRelated(a) }))
    .sort((x, y) => {
      if (y.score !== x.score) return y.score - x.score;
      return x.article.updatedAt < y.article.updatedAt ? 1 : -1;
    });

  // スコアつき上位を返す
  const positives = scored.filter((x) => x.score > 0).map((x) => x.article);
  if (positives.length >= limit) return positives.slice(0, limit);
  // 不足は同カテゴリ・最新で補充
  const sameCat = all
    .filter((a) => a.category === category && !positives.find((p) => p.slug === a.slug))
    .sort((x, y) => (x.updatedAt < y.updatedAt ? 1 : -1));
  return [...positives, ...sameCat].slice(0, limit);
}

/**
 * TodayFinder の条件結果ページ用：top answer に関連する記事を
 * スコア順に最大 `limit` 件返す。
 *
 * - excludeSlug があれば除外（articleフォールバック時の本人除外）
 * - excludeRelatedSlug があれば除外（プランの seoRelated と被らない）
 * - スコア > 0 のみ。条件が緩い場合は最新記事で補充して必ず limit 件返す。
 */
export function getRelatedArticlesForQuery(
  q: TodayQuery,
  options?: {
    excludeSlugs?: string[];
    limit?: number;
  },
): FileArticleMeta[] {
  const limit = options?.limit ?? 4;
  const exclude = new Set(options?.excludeSlugs ?? []);

  const scored = getAllFileArticles()
    .filter((a) => !exclude.has(a.slug))
    .map((article) => {
      const { score } = scoreArticleForQuery(article, q);
      return { article, score };
    })
    .sort((x, y) => {
      if (y.score !== x.score) return y.score - x.score;
      return x.article.updatedAt < y.article.updatedAt ? 1 : -1;
    });

  const positives = scored.filter((x) => x.score > 0).map((x) => x.article);
  if (positives.length >= limit) return positives.slice(0, limit);

  // 不足分は最新で補充
  const filler = scored
    .filter((x) => x.score <= 0)
    .map((x) => x.article)
    .filter((a) => !positives.find((p) => p.slug === a.slug));

  return [...positives, ...filler].slice(0, limit);
}
