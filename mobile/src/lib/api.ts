import { fetch as expoFetch } from 'expo/fetch';
import { token } from './store';
import { errorFor } from './words';

export const DEMO = process.env.EXPO_PUBLIC_DEMO === '1';
export const BASE = (process.env.EXPO_PUBLIC_API_URL || 'https://yesjobs.us').replace(/\/+$/, '');

export class ApiError extends Error {
  constructor(message: string, readonly code: string, readonly status: number) {
    super(message);
  }
}

let onSignedOut: () => void = () => {};
/** La sesión avisa acá qué hacer cuando el servidor dice que ya no vale. */
export function whenSignedOut(fn: () => void) {
  onSignedOut = fn;
}

type Options = { method?: string; body?: unknown; timeoutMs?: number; anonymous?: boolean; /** Usar esta llave en vez de la guardada. */ bearer?: string };

async function send(path: string, options: Options, signal: AbortSignal) {
  const session = options.anonymous ? null : options.bearer ?? await token.get().catch(() => {
    // Con el iPhone bloqueado el llavero no se puede leer: se espera, no se pierde la sesión.
    throw new ApiError('Desbloqueá el teléfono y probá de nuevo.', 'LOCKED', 0);
  });
  const response = await expoFetch(`${BASE}${path}`, {
    method: options.method || (options.body ? 'POST' : 'GET'),
    headers: {
      ...(session ? { Authorization: `Bearer ${session}` } : {}),
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
    signal,
    credentials: 'omit',
  });
  if (response.ok) return response;
  const data: any = await response.json().catch(() => null);
  // Solo cierra la sesión si el servidor rechazó ESTA llave (no una que ya cambió).
  if (response.status === 401 && session && (await token.get()) === session) onSignedOut();
  const code = String(data?.error || (response.status >= 500 ? 'db_unavailable' : 'ERROR'));
  throw new ApiError(errorFor(code), code, response.status);
}

async function timed<T>(options: Options, work: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), options.timeoutMs ?? 25_000);
  try {
    return await work(abort.signal);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError('Sin conexión con HRBOT. Revisá la señal.', 'NETWORK', 0);
  } finally {
    clearTimeout(timer);
  }
}

export async function api<T>(path: string, options: Options = {}): Promise<T> {
  if (DEMO) return (await import('./demo')).demo(path, options) as Promise<T>;
  return timed(options, async (signal) => {
    const data: any = await (await send(path, options, signal)).json().catch(() => null);
    if (!data?.ok) throw new ApiError(errorFor('db_unavailable'), 'BAD', 0);
    return data as T;
  });
}

/** Un archivo entero (el audio de una entrevista), con la sesión en el encabezado y nunca en la dirección. */
export const download = (path: string) => timed({ timeoutMs: 90_000 }, async (signal) => {
  const response = await send(path, {}, signal);
  return { type: response.headers.get('content-type') || '', bytes: new Uint8Array(await response.arrayBuffer()) };
});

export const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Algo salió mal. Probá de nuevo.');
