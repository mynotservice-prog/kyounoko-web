// ベビールームの階ごとの設備表。公式ページの表を照合して載せる（事実はこのファイルだけに書く）。
export type SpotBabyRooms = {
  title: string;
  rooms: string[];
  /** 設備名と、rooms と同じ順の有無 */
  rows: { label: string; has: boolean[] }[];
  wagon?: { condition: string; places: string };
  sourceUrl: string;
  confirmedAt: string;
};

export const SPOT_BABY_ROOMS: Record<string, SpotBabyRooms> = {
  // 東京ソラマチ
  '-5rxm': {
    title: 'ベビールームの階ごとの設備',
    rooms: ['1F 7番地', '3F 3番地', '4F 7番地', '6F 9番地'],
    rows: [
      { label: 'おむつ交換台', has: [true, true, true, true] },
      { label: '洗面台', has: [true, true, true, true] },
      { label: 'ゴミ箱', has: [true, true, true, true] },
      { label: '調乳専用の浄水給湯器', has: [true, true, true, true] },
      { label: '個室（コンセント1・イス1・小テーブル1）', has: [true, true, true, true] },
      { label: '電子レンジ', has: [true, true, true, true] },
      { label: 'イス（2人掛け）', has: [true, true, false, true] },
      { label: 'ベビーシート', has: [false, true, false, true] },
      { label: '交換シート', has: [false, true, false, true] },
    ],
    wagon: {
      condition:
        '生後2か月〜4才（48カ月）まで、身長103cmまで（体重18kg以下）の子どもが使える、100円硬貨返却式のショッピングワゴンです。',
      places:
        '1F 3番地エレベーター前、1F 12番地エスカレーター前、2F 2番地出入口付近、2F 3番地エスカレーター横、3F 5番地インフォメーション横',
    },
    sourceUrl: 'https://www.tokyo-solamachi.jp/information/service/',
    confirmedAt: '2026年12月25日',
  },
};
