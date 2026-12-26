/**
 * 掲載する施設を1施設1ファイルで置く場所（2つ目）。施設ごとの変更案が同じ行を触らないよう、読み込みは先に全部書いておく。
 * 中身が空（{}）のファイルは、ページを作らない。
 */
import type { AreaSlug } from '../../area';
import type { Spot } from '../../spots';
import { YAMAGUCHI_PAM } from './yamaguchi-pam';
import { BUNSHOKAN } from './bunshokan';
import { GUNMA_SHIZENSHI } from './gunma-shizenshi';
import { TOCHIGI_BOUSAI } from './tochigi-bousai';
import { SAGAMIHARA } from './sagamihara';
import { ONOMICHI } from './onomichi';
import { OSHIMA_EHONKAN } from './oshima-ehonkan';
import { KIKUCHIJO } from './kikuchijo';
import { CUPNOODLES_IKEDA } from './cupnoodles-ikeda';
import { NUMAZU } from './numazu';
import { TORO } from './toro';
import { KURASHIKI_BIJUTSUKAN } from './kurashiki-bijutsukan';
import { TAKASAKI } from './takasaki';

export const SPOTS_EXTRA_OUTREACH_2027_01B: Partial<Record<AreaSlug, Spot[]>>[] = [
  YAMAGUCHI_PAM,
  BUNSHOKAN,
  GUNMA_SHIZENSHI,
  TOCHIGI_BOUSAI,
  SAGAMIHARA,
  ONOMICHI,
  OSHIMA_EHONKAN,
  KIKUCHIJO,
  CUPNOODLES_IKEDA,
  NUMAZU,
  TORO,
  KURASHIKI_BIJUTSUKAN,
  TAKASAKI,
];
