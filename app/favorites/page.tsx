import type { Metadata } from 'next';
import { V2Frame } from '@/components/v2/V2Frame';
import { getAllPlanMetas } from '@/lib/plans';
import { getAllFileArticles } from '@/lib/articles';
import { getAllSpotsWithSlug } from '@/lib/spots';
import { getRuntimeSpotOverrides } from '@/lib/spot-overrides';
import { spotToV2 } from '@/lib/v2-adapters';
import { FavoritesClient } from './FavoritesClient';
import { articleCategoryLabel } from '@/lib/article-categories';
import { plainLede } from '@/lib/plain-lede';
import { displayTitle } from '@/lib/display-title';

export const revalidate = 3600;

export const metadata: Metadata = {
  title: '保存したもの｜きょうのこ',
  description: '保存したスポット・プラン・記事の一覧。ログイン不要、このブラウザに保存されています。',
  robots: { index: false, follow: true },
  alternates: { canonical: '/favorites' },
};

export default async function FavoritesPage() {
  // サーバ側で全プラン/記事/スポットのメタを取得、クライアント側で localStorage と突合
  const allPlans = getAllPlanMetas().map((p) => ({
    id: p.id,
    title: p.title,
    shortAnswer: p.shortAnswer,
    hero: p.hero,
    ageRanges: p.ageRanges,
    durationMin: p.durationMin,
  }));
  const allArticles = getAllFileArticles().map((a) => ({
    slug: a.slug,
    title: displayTitle(a.title, a.slug),
    lede: plainLede(a.lede),
    hero: a.hero,
    categoryName: articleCategoryLabel(a.category, a.categoryName),
  }));
  // スポット（V2SaveButton で kk_saved_v2 に保存される）
  const allSpots = getAllSpotsWithSlug(await getRuntimeSpotOverrides()).map((x) => {
    const v = spotToV2(x.spot);
    return {
      slug: x.slug,
      // 2026-07-31 以前は一覧カードがこの id（spotIdFromName＝日本語名そのまま）で
      // 保存していたため、既に保存済みのユーザーを救済するために一緒に渡す。
      legacyId: v.id,
      name: x.spot.name,
      cat: v.cat,
      area: v.area,
      station: v.station,
      img: v.img,
      note: x.spot.note,
    };
  });

  return (
    <V2Frame header="saved" active="saved">
      <FavoritesClient
        allPlans={allPlans}
        allArticles={allArticles}
        allSpots={allSpots}
      />
    </V2Frame>
  );
}
