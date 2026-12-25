/**
 * 雨の日の駅ページで、店が0の駅について「調べたが確認できない」と「まだ調べていない」を分ける（2026-12-25）。
 * 調べた駅＝駅直結の建物の台帳（scripts/station-verify/building-access.json の nearStations と、
 * lib/station-rainy-buildings.json の stations）に出てくる駅。
 */
import ACCESS from '@/scripts/station-verify/building-access.json';
import RAINY_BUILDINGS from './station-rainy-buildings.json';

const SURVEYED = new Set<string>([
  ...Object.values(ACCESS as Record<string, { nearStations?: string[] }>).flatMap((b) => b.nearStations ?? []),
  ...Object.values(RAINY_BUILDINGS.buildings as Record<string, { stations: string[] }>).flatMap((b) => b.stations),
]);

export const RAINY_NOT_SURVEYED_TEXT = '直結の建物の店は、まだ調べられていません';

export function isRainyStationSurveyed(stationSlug: string): boolean {
  return SURVEYED.has(stationSlug);
}
