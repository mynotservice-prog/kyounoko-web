import { KkSectionTitle } from '@/components/kk/KkSectionTitle';
import { SPOT_BABY_ROOMS } from '@/lib/spot-baby-rooms';

const cell = { padding: '6px 4px', textAlign: 'center' as const, verticalAlign: 'top' as const };
const head = { padding: '6px 8px', textAlign: 'left' as const, verticalAlign: 'top' as const, fontWeight: 400 };

export function SpotBabyRoomTable({ slug }: { slug: string }) {
  const data = SPOT_BABY_ROOMS[slug];
  if (!data) return null;
  return (
    <div className="kk-sec sv3-sec">
      <KkSectionTitle as="h2" title={data.title} />
      <div className="sv3-measure">
        <div style={{ overflowX: 'auto' }}>
          <table className="kk-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr>
                <th style={head}>設備</th>
                {data.rooms.map((r) => (
                  <th key={r} style={cell}>{r}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row) => (
                <tr key={row.label}>
                  <th scope="row" style={head}>{row.label}</th>
                  {row.has.map((h, i) => (
                    <td key={data.rooms[i]} style={cell}>{h ? '○' : '－'}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {data.wagon && (
          <p style={{ margin: '10px 0 0' }}>
            <strong>乳幼児用ショッピングワゴン</strong>：{data.wagon.condition}設置場所は{data.wagon.places}です。
          </p>
        )}
        <p style={{ margin: '8px 0 0', fontSize: 12, color: 'var(--ink-mute)' }}>
          出典: <a href={data.sourceUrl} target="_blank" rel="noopener noreferrer">公式サイトのサービス案内</a>（{data.confirmedAt} 確認）。最新は公式でご確認ください。
        </p>
      </div>
    </div>
  );
}
