import { File, Paths } from 'expo-file-system';
import { download } from './api';

/** Baja la entrevista a un archivo temporal. El iPhone no reproduce directo de HRBOT: pide el audio por pedacitos y ese camino no lo da. */
export async function fetchAudio(callId: string): Promise<string> {
  const { type, bytes } = await download(`/admin/calls/${encodeURIComponent(callId)}/audio`);
  const file = new File(Paths.cache, `entrevista.${type.includes('wav') ? 'wav' : 'mp3'}`);
  if (file.exists) file.delete();
  file.create();
  file.write(bytes);
  return file.uri;
}

/** Es la voz de una persona: no queda guardada en el teléfono. */
export function dropAudio() {
  for (const ext of ['mp3', 'wav']) {
    const file = new File(Paths.cache, `entrevista.${ext}`);
    if (file.exists) file.delete();
  }
}
