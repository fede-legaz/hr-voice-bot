import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { api, errorText } from './api';

/** Lo último de cada pantalla, solo en memoria: son datos de personas y no se guardan en el teléfono. */
const memory = new Map<string, unknown>();
let changedAt = 0;
/** Se decidió, llamó o escribió algo: las demás pantallas se refrescan al mostrarse. */
export const touch = () => void (changedAt = Date.now());
export const forgetData = () => { memory.clear(); touch(); };

/** Trae datos de HRBOT y los refresca al volver a la pantalla. */
export function useData<T>(path: string | null, { everyMs }: { everyMs?: number } = {}) {
  const [state, setState] = useState<{ path: string | null; data: T | null; error: string | null }>({ path, data: null, error: null });
  const [loading, setLoading] = useState(!!path);
  const turn = useRef(0);
  // Al cambiar de pedido (otro filtro) se muestra lo que ya se sabía de ese, no lo del anterior.
  const mine = state.path === path;
  const data = (mine ? state.data : null) ?? ((path ? memory.get(path) : null) as T | undefined) ?? null;

  const refresh = useCallback(async () => {
    if (!path) return;
    const now = ++turn.current;
    setLoading(true);
    try {
      const fresh = await api<T>(path);
      if (now !== turn.current) return;
      memory.set(path, fresh);
      setState({ path, data: fresh, error: null });
    } catch (e) {
      if (now === turn.current) setState((s) => ({ path, data: s.path === path ? s.data : null, error: errorText(e) }));
    } finally {
      if (now === turn.current) setLoading(false);
    }
  }, [path]);

  // Carga al abrirse y mientras está a la vista. No depende solo del foco: la primera
  // pantalla después de entrar puede no recibir ese aviso y quedaría cargando para siempre.
  const visible = useRef(true);
  const last = useRef(0);
  const auto = useCallback(() => {
    if (!visible.current || (Date.now() - last.current < 2_000 && changedAt < last.current)) return;
    last.current = Date.now();
    void refresh();
  }, [refresh]);
  useEffect(() => {
    last.current = 0;
    auto();
    const timer = everyMs ? setInterval(() => AppState.currentState === 'active' && auto(), everyMs) : null;
    const sub = AppState.addEventListener('change', (s) => s === 'active' && auto());
    return () => {
      if (timer) clearInterval(timer);
      sub.remove();
    };
  }, [auto, everyMs]);
  useFocusEffect(
    useCallback(() => {
      visible.current = true;
      auto();
      return () => {
        visible.current = false;
      };
    }, [auto])
  );

  return { data, error: mine ? state.error : null, loading, refresh };
}
