'use client';

import { useCallback, useEffect, useState } from 'react';

/**
 * 「やってみた」の記録（この端末の localStorage だけ）。
 *
 * 押した本人の記録であり、サーバーには送らない。利用者全体の集計は持っていないので、
 * 人数のような数は画面に出さない。
 *
 * 保存キー: "kyounoko.tried.v1" — { [kind:id]: number }
 */

const STORAGE_KEY = 'kyounoko.tried.v1';

export type TriedKind = 'plan' | 'article';

type TriedMap = Record<string, number>;

function readTried(): TriedMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeTried(map: TriedMap) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    /* quota 無視 */
  }
}

export function useTriedCounter(kind: TriedKind, id: string) {
  const key = `${kind}:${id}`;
  const [myCount, setMyCount] = useState(0);

  useEffect(() => {
    const map = readTried();
    setMyCount(map[key] ?? 0);
  }, [key]);

  const increment = useCallback(() => {
    const map = readTried();
    const next = (map[key] ?? 0) + 1;
    map[key] = next;
    writeTried(map);
    setMyCount(next);
  }, [key]);

  return { myCount, increment };
}
