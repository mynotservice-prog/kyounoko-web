/**
 * 掲載する施設を1施設1ファイルで置く場所。施設ごとの変更案が同じ行を触らないよう、読み込みは先に全部書いておく。
 * 中身が空（{}）のファイルは、ページを作らない。
 */
import type { AreaSlug } from '../../area';
import type { Spot } from '../../spots';
import { SPOTS_EXTRA_OUTREACH_2026_12_NOGATA } from '../outreach-2026-12-nogata';
import { KOFUNKAN } from './kofunkan';
import { KUMAMOTO_BIJUTSUKAN } from './kumamoto-bijutsukan';
import { MIMOCA } from './mimoca';
import { UMIKAJI } from './umikaji';
import { ASHIBINAA } from './ashibinaa';
import { TOYOHASHI } from './toyohashi';
import { SAGAJO } from './sagajo';
import { SAITAMA_SUIZOKUKAN } from './saitama-suizokukan';
import { SPOTS_EXTRA_OUTREACH_2026_12_OSASA } from '../outreach-2026-12-osasa';

export const SPOTS_EXTRA_OUTREACH_2027_01: Partial<Record<AreaSlug, Spot[]>>[] = [
  SPOTS_EXTRA_OUTREACH_2026_12_NOGATA,
  KOFUNKAN,
  KUMAMOTO_BIJUTSUKAN,
  MIMOCA,
  UMIKAJI,
  ASHIBINAA,
  TOYOHASHI,
  SAGAJO,
  SAITAMA_SUIZOKUKAN,
  SPOTS_EXTRA_OUTREACH_2026_12_OSASA,
];
