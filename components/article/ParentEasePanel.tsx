import Link from 'next/link';
import { KID_REPORTS } from '@/lib/kid-reports';
import { PARENT_EASE_ITEM_LABELS, type ParentEaseEntry, type ParentEaseSource } from '@/lib/parent-ease';

/**
 * 「親のラクさ」早見表（lib/parent-ease.ts のデータから描画）。
 *
 * 6項目は公式で確かめたことだけを出典・確認日つきで出し、確かめられない項目は「未確認」と出す。
 * 7項目目の「行ってみた記録」は lib/kid-reports.ts に運営者の訪問記録がある施設だけリンクを出し、
 * 無い施設は「運営者はまだ行っていない」と書く（体験を新しく書かない）。
 * 外部リンク（公式の出典）だけで、ほかの記事への内部リンクは張らない（凍結面の描画を変えないため）。
 */
function formatDate(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  return `${y}年${m}月${d}日`;
}

function Sources({ sources }: { sources: ParentEaseSource[] }) {
  return (
    <>
      {sources.map((s, i) => (
        <span key={s.url}>
          {i > 0 && '・'}
          <a href={s.url} target="_blank" rel="noopener noreferrer">
            {s.label}
          </a>
        </span>
      ))}
    </>
  );
}

export function ParentEasePanel({ entry }: { entry: ParentEaseEntry }) {
  const date = formatDate(entry.confirmedAt);
  const visited = entry.visit && KID_REPORTS[entry.visit.kidReportKey]?.source === 'visited' ? entry.visit : null;
  return (
    <section className="prose parent-ease" aria-labelledby="parent-ease" style={{ marginBottom: 32 }}>
      <h2 id="parent-ease">{entry.facility}の親のラクさ早見表</h2>
      <p>
        子連れで行く前に知りたい段取りを、公式に書いてあることだけでまとめました（{date}に公式で確認）。公式で確かめられなかった項目は「未確認」としています。
      </p>
      {entry.notices?.map((n) => (
        <p key={n.text}>
          <strong>お知らせ：</strong>
          {n.text}（出典：<Sources sources={n.sources} />）
        </p>
      ))}
      <div className="av3-tbl">
        <table>
          <thead>
            <tr>
              <th scope="col">項目</th>
              <th scope="col">公式で確かめたこと</th>
              <th scope="col">出典</th>
            </tr>
          </thead>
          <tbody>
            {PARENT_EASE_ITEM_LABELS.map(({ key, label }) => {
              const item = entry[key];
              return (
                <tr key={key}>
                  <th scope="row">{label}</th>
                  {item.status === 'confirmed' ? (
                    <>
                      <td>{item.text}</td>
                      <td>
                        <Sources sources={item.sources} />（{date}確認）
                      </td>
                    </>
                  ) : (
                    <>
                      <td>未確認{item.note ? `（${item.note}）` : '（公式に記載が見つかりませんでした）'}</td>
                      <td>—</td>
                    </>
                  )}
                </tr>
              );
            })}
            <tr>
              <th scope="row">行ってみた記録</th>
              {visited ? (
                <>
                  <td>
                    {visited.label ? `${visited.label}に、` : ''}運営者が子連れで行った記録があります（
                    {visited.covers ?? 'ベビーカーでの動き方・混み具合・授乳とおむつ替えの実際'}）。
                  </td>
                  <td>
                    <Link href={`/spot/${visited.spotSlug}`}>施設ページの「運営者が子連れで行ってきました」</Link>
                  </td>
                </>
              ) : (
                <>
                  <td>運営者の訪問記録はまだありません。</td>
                  <td>—</td>
                </>
              )}
            </tr>
          </tbody>
        </table>
      </div>
      <p style={{ fontSize: 13 }}>
        営業時間・料金・設備は変わることがあります。お出かけの前に、出典の公式ページで最新の情報を確かめてください。
      </p>
    </section>
  );
}
