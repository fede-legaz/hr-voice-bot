import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View, type LayoutChangeEvent } from 'react-native';
import { errorText } from '@/lib/api';
import { dropAudio, fetchAudio } from '@/lib/audio';
import { lasted } from '@/lib/format';
import { Icon, Notice, Txt, tap } from './kit';
import { paper, space } from './theme';

const SPEEDS = [1, 1.5, 2];

/** Escuchar la entrevista. Se baja recién al tocar y se borra del teléfono al salir. */
export function Player({ callId, seconds }: { callId: string; seconds: number | null }) {
  const player = useAudioPlayer(null, { updateInterval: 250 });
  const status = useAudioPlayerStatus(player);
  const [state, setState] = useState<'idle' | 'loading' | 'ready'>('idle');
  const [error, setError] = useState('');
  const [speed, setSpeed] = useState(1);
  const [width, setWidth] = useState(1);
  useEffect(() => dropAudio, []);

  async function press() {
    tap();
    if (state === 'ready') {
      if (status.playing) return player.pause();
      if (status.didJustFinish || (status.duration > 0 && status.currentTime >= status.duration - 0.3)) await player.seekTo(0);
      return player.play();
    }
    if (state === 'loading') return;
    setState('loading');
    setError('');
    try {
      // Que se escuche aunque el iPhone esté en silencio.
      await setAudioModeAsync({ playsInSilentMode: true });
      player.replace(await fetchAudio(callId));
      player.play();
      setState('ready');
    } catch (e) {
      setState('idle');
      setError(errorText(e));
    }
  }
  const total = status.duration || seconds || 0;
  const part = total ? Math.min(1, status.currentTime / total) : 0;
  const jump = (x: number) => { if (state === 'ready' && total) void player.seekTo(Math.max(0, Math.min(1, x / width)) * total); };
  const faster = () => {
    const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    tap();
    setSpeed(next);
    player.setPlaybackRate(next, 'high');
  };
  return (
    <View style={{ gap: space.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: 20, backgroundColor: paper.sunk }}>
        <Pressable accessibilityRole="button" accessibilityLabel={status.playing ? 'Pausar la entrevista' : 'Escuchar la entrevista'} accessibilityState={{ busy: state === 'loading' }} onPress={() => void press()}
          style={({ pressed }) => ({ width: 50, height: 50, borderRadius: 25, backgroundColor: paper.main, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.94 : 1 }] })}>
          {state === 'loading' ? <ActivityIndicator color="#fff" /> : <Icon name={status.playing ? 'pause' : 'play'} size={24} color="#fff" style={{ marginLeft: status.playing ? 0 : 3 }} />}
        </Pressable>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Txt kind="small" style={{ fontWeight: '700' }}>{state === 'ready' ? lasted(status.currentTime) || '0:00' : 'Escuchar la entrevista'}</Txt>
            <Txt kind="small" color="muted" num>{lasted(total)}</Txt>
          </View>
          <Pressable accessible={false} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width || 1)} onPress={(e) => jump(e.nativeEvent.locationX)} style={{ height: 22, justifyContent: 'center' }}>
            <View pointerEvents="none" style={{ height: 6, borderRadius: 3, backgroundColor: paper.ghost }}><View style={{ height: 6, borderRadius: 3, backgroundColor: paper.main, width: `${part * 100}%` }} /></View>
          </Pressable>
        </View>
        {state === 'ready' ? <Pressable accessibilityRole="button" accessibilityLabel={`Velocidad ${speed}`} onPress={faster} hitSlop={8} style={{ minWidth: 44, height: 34, borderRadius: 17, backgroundColor: paper.ghost, alignItems: 'center', justifyContent: 'center' }}><Txt kind="small" num style={{ fontWeight: '800' }}>{speed}×</Txt></Pressable> : null}
      </View>
      {error ? <Notice tone="bad" text={error} /> : null}
    </View>
  );
}
