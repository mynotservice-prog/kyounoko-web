'use client';

import { useEffect, useRef, useState } from 'react';
import { trackEvent } from '@/lib/analytics';
import {
  PREFECTURES,
  STORE_ANSWER_CHOICES,
  STORE_ANSWER_CHOICE_LABELS,
  STORE_ANSWER_LABELS,
  STORE_ANSWER_QUESTIONS,
  STORE_NAME_MAX,
  type StoreAnswerChoice,
  type StoreAnswerQuestion,
} from '@/lib/store-answer-pilot';

/**
 * 実験59「読者の1タップ回答」（lib/store-answer-pilot.ts の入口の記事だけに出る）。
 *
 * 流れ: 1問目（子ども椅子）を1タップ → どの店舗か（任意・飛ばせる）→ 残りの3問（1問ずつ・途中でやめられる）。
 * 会員登録・文章・写真は無い。回答は集計の材料として保存し、この部品の中には他の人の回答を出さない
 * （公式の事実と読者の回答を混ぜないため。出し方は判定の後に決める）。
 *
 * 計測（GA4）: store_answer_view（画面に入った）／store_answer_tap（問いに答えた）／
 * store_answer_store（店舗を答えた・飛ばした）／store_answer_done（最後まで進んだ）。
 */
type Step = { kind: 'question'; index: number } | { kind: 'store' } | { kind: 'done' };

function newSid(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function StoreAnswerBox({ slug, chainName }: { slug: string; chainName: string }) {
  const [step, setStep] = useState<Step>({ kind: 'question', index: 0 });
  const [count, setCount] = useState<number | null>(null);
  const [answered, setAnswered] = useState(0);
  const [pref, setPref] = useState('');
  const [store, setStore] = useState('');
  // 段が変わった直後の0.6秒はボタンを止める（同じ位置に次の問いのボタンが出るので、二度押しで次の問いに答えてしまうのを防ぐ）
  const [locked, setLocked] = useState(false);
  const sidRef = useRef<string>('');
  const boxRef = useRef<HTMLElement>(null);

  // 画面に入ったら1回だけ数える（回答率の分母）
  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          trackEvent('store_answer_view', { slug });
          io.disconnect();
        }
      },
      { threshold: 0.5 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [slug]);

  function lockBriefly() {
    setLocked(true);
    window.setTimeout(() => setLocked(false), 600);
  }

  function post(body: Record<string, unknown>): Promise<{ count?: number | null } | null> {
    if (!sidRef.current) sidRef.current = newSid();
    return fetch('/api/store-answers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, slug, sid: sidRef.current }),
      keepalive: true,
    })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
  }

  function answer(q: StoreAnswerQuestion, a: StoreAnswerChoice, index: number) {
    trackEvent('store_answer_tap', { slug, question: q, answer: a, order: index + 1 });
    setAnswered((n) => n + 1);
    lockBriefly();
    const req = post({ kind: 'answer', q, a });
    if (index === 0) {
      // 1問目のあとは「どの店舗か」。人数は届いたら出す（待たせない）。
      req.then((r) => {
        if (r && typeof r.count === 'number') setCount(r.count);
      });
      setStep({ kind: 'store' });
      return;
    }
    if (index + 1 < STORE_ANSWER_QUESTIONS.length) {
      setStep({ kind: 'question', index: index + 1 });
    } else {
      trackEvent('store_answer_done', { slug });
      setStep({ kind: 'done' });
    }
  }

  function submitStore(skip: boolean) {
    const name = store.trim();
    const given = !skip && (pref !== '' || name !== '');
    trackEvent('store_answer_store', { slug, given: given ? 'yes' : 'no', has_name: given && name ? 'yes' : 'no' });
    if (given) post({ kind: 'store', pref, store: name });
    lockBriefly();
    setStep({ kind: 'question', index: 1 });
  }

  function stop() {
    trackEvent('store_answer_done', { slug, stopped: 'yes' });
    setStep({ kind: 'done' });
  }

  return (
    <aside ref={boxRef} className="store-answer" aria-label={`${chainName}に行った方への質問`}>
      <p className="store-answer-eyebrow">行った方に1つだけ教えてください（登録なし・1タップ）</p>

      {step.kind === 'question' && (
        <div className="store-answer-body">
          <p className="store-answer-q">
            {step.index === 0 ? `最近行った${chainName}の店舗に、` : 'その店舗では、'}
            {STORE_ANSWER_LABELS[STORE_ANSWER_QUESTIONS[step.index]]}
          </p>
          <div className="store-answer-choices">
            {STORE_ANSWER_CHOICES.map((a) => (
              <button
                key={a}
                type="button"
                className="store-answer-btn"
                disabled={locked}
                onClick={() => answer(STORE_ANSWER_QUESTIONS[step.index], a, step.index)}
              >
                {STORE_ANSWER_CHOICE_LABELS[a]}
              </button>
            ))}
          </div>
          {step.index > 0 && (
            <p className="store-answer-sub">
              あと{STORE_ANSWER_QUESTIONS.length - step.index}問です。
              <button type="button" className="store-answer-link" onClick={stop}>
                ここでやめる
              </button>
            </p>
          )}
        </div>
      )}

      {step.kind === 'store' && (
        <div className="store-answer-body">
          <p className="store-answer-thanks">
            ありがとうございます。
            {count === 1 && 'この問いへの最初の回答です。'}
            {count !== null && count > 1 && `この問いへの${count}人目の回答です。`}
          </p>
          <p className="store-answer-q">どの店舗でしたか？（分かる範囲で・飛ばしてもかまいません）</p>
          <div className="store-answer-store">
            <select
              className="store-answer-input"
              aria-label="都道府県"
              value={pref}
              onChange={(e) => setPref(e.target.value)}
            >
              <option value="">都道府県を選ぶ</option>
              {PREFECTURES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <input
              className="store-answer-input"
              type="text"
              aria-label="店舗名"
              placeholder="店舗名（例: ○○駅前店）"
              maxLength={STORE_NAME_MAX}
              value={store}
              onChange={(e) => setStore(e.target.value)}
            />
          </div>
          <div className="store-answer-choices">
            <button type="button" className="store-answer-btn" disabled={locked} onClick={() => submitStore(false)}>
              次へ
            </button>
            <button type="button" className="store-answer-link" onClick={() => submitStore(true)}>
              飛ばす
            </button>
          </div>
          <p className="store-answer-sub">店舗名はサイトに表示しません。集計にだけ使います。</p>
        </div>
      )}

      {step.kind === 'done' && (
        <div className="store-answer-body">
          <p className="store-answer-thanks">
            ありがとうございました。{answered}問の回答を受け取りました。集計して、店舗ごとの情報づくりに使います。
          </p>
        </div>
      )}
    </aside>
  );
}
