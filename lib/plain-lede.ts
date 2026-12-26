/**
 * 記事の紹介文（lede）を一覧カードなどに文字だけで出すための整形。
 * 紹介文には太字（**…**）やリンクの記法が入っているので、短く切る前に取り除く。
 */
export function plainLede(lede: string | null | undefined): string {
  return (lede ?? '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*/g, '');
}
