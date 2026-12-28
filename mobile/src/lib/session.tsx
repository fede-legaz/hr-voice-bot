import NetInfo from '@react-native-community/netinfo';
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { ApiError, DEMO, api, whenSignedOut } from './api';
import { setBadges } from './badges';
import { resetView } from './filter';
import { unregisterPush } from './push';
import { clearCache, leaving, readJson, token, writeJson } from './store';
import type { Me } from './types';
import { forgetData } from './useData';

type Session = {
  /** undefined = todavía no se sabe; null = afuera. */
  me: Me | null | undefined;
  enter: (token: string, me: Me) => Promise<void>;
  leave: () => Promise<void>;
  reload: () => Promise<void>;
};

/** Reintenta las salidas que se hicieron sin señal. */
let telling = false;
async function tellLeaving() {
  if (telling) return;
  telling = true;
  try {
    for (const old of await leaving.get()) {
      const done = await api('/app/logout', { method: 'POST', bearer: old, timeoutMs: 10_000 }).then(() => true, (e) => e instanceof ApiError && e.status === 401);
      if (done) await leaving.set((await leaving.get()).filter((t) => t !== old));
    }
  } catch {
    // Se vuelve a probar la próxima vez.
  } finally {
    telling = false;
  }
}

const Ctx = createContext<Session | null>(null);
const ME = 'cache:me';

export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null | undefined>(undefined);

  const forget = useCallback(async () => {
    forgetData();
    setBadges({ mensajes: 0 });
    resetView();
    // Pase lo que pase con el llavero, en pantalla se sale.
    await Promise.allSettled([token.clear(), clearCache()]);
    setMe(null);
  }, []);

  const reload = useCallback(async () => {
    try {
      const fresh = await api<Me>('/app/me');
      setMe(fresh);
      await writeJson(ME, fresh);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) await forget();
    }
  }, [forget]);

  useEffect(() => {
    whenSignedOut(() => void forget());
    let ready = false;
    const start = async () => {
      if (DEMO) return setMe(null);
      const saved = await token.get();
      ready = true;
      if (!saved) {
        await clearCache();
        return setMe(null);
      }
      await token.share(saved).catch((error) => console.warn('[sesión]', error));
      // Entra al toque con lo último que se sabía; los permisos se refrescan enseguida.
      const last = await readJson<Me>(ME);
      if (last) setMe(last);
      await reload();
      setMe((now) => (now === undefined ? null : now));
    };
    // Llavero ilegible: que no quede colgada; al volver a la app se prueba otra vez.
    const go = () => void start().catch(() => setMe((now) => now ?? null));
    go();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active' && !ready && !DEMO) go(); });
    return () => sub.remove();
  }, [forget, reload]);

  useEffect(() => {
    if (DEMO) return;
    return NetInfo.addEventListener((s) => { if (s.isConnected) void tellLeaving(); });
  }, []);

  const value = useMemo<Session>(() => ({
    me,
    reload,
    async enter(newToken, fresh) {
      await clearCache();
      await token.set(newToken);
      await writeJson(ME, fresh);
      setMe(fresh);
    },
    async leave() {
      // Primero se avisa al servidor (corta los avisos); si no hay señal, igual se sale de este teléfono.
      const mine = await token.get().catch(() => null);
      const told = await api('/app/logout', { method: 'POST', timeoutMs: 6_000 }).then(() => true, (e) => e instanceof ApiError && e.status === 401);
      if (!told && mine) await leaving.get().then((all) => leaving.set([...all, mine])).catch(() => {});
      await unregisterPush();
      await forget();
    },
  }), [me, reload, forget]);

  return <Ctx value={value}>{children}</Ctx>;
}

export function useSession() {
  const s = use(Ctx);
  if (!s) throw new Error('Falta SessionProvider');
  return s;
}
/** Adentro de la app siempre hay alguien. */
export function useMe(): Me {
  const { me } = useSession();
  if (!me) throw new Error('Falta la sesión');
  return me;
}
