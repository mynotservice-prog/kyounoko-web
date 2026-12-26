/**
 * 雨の日の駅ページで、店が0の駅について「調べたが確認できない」と「まだ調べていない」を分ける（2026-12-25）。
 * 調べた駅＝駅直結の建物の台帳（scripts/station-verify/building-access.json の nearStations と、
 * lib/station-rainy-buildings.json の stations）に出てくる駅。
 */
import ACCESS from '@/scripts/station-verify/building-access.json';
import RAINY_BUILDINGS from './station-rainy-buildings.json';

/**
 * nearStations は建物から直線1km以内の駅の一覧なので、隣の駅の建物しか調べていない駅も入る。
 * 自分の駅の建物を1棟も調べていない駅はここで外す（station-rainy-buildings.json に建物を足せば調べた駅になる）。
 */
const NO_OWN_BUILDING = new Set(['otemachi', 'kayabacho', 'kasumigaseki', 'higashi-shinjuku', 'nishi-shinjuku']);

const SURVEYED = new Set<string>([
  ...Object.values(ACCESS as Record<string, { nearStations?: string[] }>)
    .flatMap((b) => b.nearStations ?? [])
    .filter((s) => !NO_OWN_BUILDING.has(s)),
  ...Object.values(RAINY_BUILDINGS.buildings as Record<string, { stations: string[] }>).flatMap((b) => b.stations),
]);

export const RAINY_NOT_SURVEYED_TEXT = '直結の建物の店は、まだ調べられていません';

export function isRainyStationSurveyed(stationSlug: string): boolean {
  return SURVEYED.has(stationSlug);
}
