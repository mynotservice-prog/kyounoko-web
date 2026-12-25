/**
 * サイトマップの駅ページの更新日（2026-12-25）。
 *
 * 以前は全件が STATION_CHAIN_DATA_UPDATED の1日で固定だった。駅ごとの台帳の確認日が
 * その日より新しいときだけ、確認日にする。根拠の日付が無い駅は、渡された今の値のまま。
 * 公開日の当日の日付を一律に入れない（中身が変わっていないページの日付は動かさない）。
 */
import { getVerifiedStores } from './station-verified-stores';
import { getConditionStores } from './station-cond-stores';
import { HOTPEPPER_GENERATED_AT } from './indie-restaurants';
import { isStationAsobibaLive } from './station-asobiba';
import RAINY_BUILDINGS from './station-rainy-buildings.json';

const BUILDINGS = Object.values(
  RAINY_BUILDINGS.buildings as Record<string, { stations: string[]; checkedAt: string }>,
);

function latest(current: Date, dates: (string | undefined)[]): Date {
  return dates.reduce((max, d) => (d && new Date(d) > max ? new Date(d) : max), current);
}

/** 駅トップ。子供の遊び場の台帳がある駅は、測定が終わるまで今の値のまま（実験47） */
export function stationTopLastmod(slug: string, current: Date): Date {
  if (isStationAsobibaLive(slug)) return current;
  return latest(current, [getVerifiedStores(slug)?.verifiedAt]);
}

/** 駅×条件ページ。そのページの一覧を作っている台帳の確認日 */
export function stationConditionLastmod(slug: string, condition: string, current: Date): Date {
  if (condition === 'asobiba') return current;
  if (condition === 'indie') return latest(current, [HOTPEPPER_GENERATED_AT]);
  if (!getConditionStores(slug, condition)) return current;
  const buildings = condition === 'rainy' ? BUILDINGS.filter((b) => b.stations.includes(slug)).map((b) => b.checkedAt) : [];
  return latest(current, [getVerifiedStores(slug)?.verifiedAt, ...buildings]);
}
