import { useCallback, useEffect, useRef, useState } from 'react';
import { buzz } from '@/ui/kit';
import { errorText } from './api';

/** Salió, pero con un detalle que la persona tiene que saber. */
export type Warning = { warning: string };
type Done = { text: string; tone: 'good' | 'warn' };

/** Un botón que hace algo en el servidor: cuál está trabajando, si falló, y un solo toque a la vez. */
export function useAction() {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const working = useRef(false);
  // La confirmación se va sola: si quedara, más tarde diría algo que ya pasó.
  useEffect(() => {
    if (!done || done.tone === 'warn') return;
    const timer = setTimeout(() => setDone(null), 7_000);
    return () => clearTimeout(timer);
  }, [done]);
  const run = useCallback(async (name: string, work: () => Promise<unknown>, said?: string): Promise<boolean> => {
    if (working.current) return false;
    working.current = true;
    setBusy(name);
    setError(null);
    setDone(null);
    try {
      const result = await work();
      const warning = (result as Partial<Warning> | null | undefined)?.warning;
      buzz(!warning);
      if (warning) setDone({ text: warning, tone: 'warn' });
      else if (said) setDone({ text: said, tone: 'good' });
      return true;
    } catch (e) {
      buzz(false);
      setError(errorText(e));
      return false;
    } finally {
      working.current = false;
      setBusy(null);
    }
  }, []);
  const clear = useCallback(() => { setError(null); setDone(null); }, []);
  return { busy, error, done, run, clear };
}
