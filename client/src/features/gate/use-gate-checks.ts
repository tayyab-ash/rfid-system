import { useEffect, useRef, useState } from 'react';
import { toApiError } from '@/lib/api/client';
import { checkCard, type GateCheck } from './api';
import { playResultSound } from './result-sound';

export type GateState =
  | { step: 'ready' }
  | { step: 'checking' }
  | { step: 'checked'; check: GateCheck }
  /** The card could not be checked, which says nothing about the card. */
  | { step: 'failed'; message: string };

const READY: GateState = { step: 'ready' };
/** A result left on screen could be taken for the next person's. */
const SHOW_RESULT_MS = 8000;
/** Readers often send a card twice while it is held to them. */
const REPEAT_MS = 1500;
const RECENT_LENGTH = 5;

/** Checks scanned numbers and keeps what the gate screen shows. */
export function useGateChecks(hasSound: boolean) {
  const [state, setState] = useState<GateState>(READY);
  const [recent, setRecent] = useState<GateCheck[]>([]);
  const latest = useRef({ turn: 0, number: '', at: 0 });

  useEffect(() => {
    if (state.step !== 'checked' && state.step !== 'failed') return;
    const timer = setTimeout(() => setState(READY), SHOW_RESULT_MS);
    return () => clearTimeout(timer);
  }, [state]);

  const check = async (number: string) => {
    const now = Date.now();
    const { turn: lastTurn, number: lastNumber, at } = latest.current;
    if (number === lastNumber && now - at < REPEAT_MS) return;
    const turn = lastTurn + 1;
    latest.current = { turn, number, at: now };

    setState({ step: 'checking' });
    let next: GateState;
    try {
      const result = await checkCard(number);
      setRecent((checks) => [result, ...checks].slice(0, RECENT_LENGTH));
      next = { step: 'checked', check: result };
    } catch (cause) {
      next = { step: 'failed', message: toApiError(cause).message };
    }
    // A slow answer must not cover the result of the next person
    if (latest.current.turn !== turn) return;
    if (hasSound) playResultSound(next.step === 'checked' && next.check.result === 'VALID' ? 'allowed' : 'refused');
    setState(next);
  };

  return { state, recent, check };
}
