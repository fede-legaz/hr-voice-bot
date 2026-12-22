import * as Device from 'expo-device';
import { Image } from 'expo-image';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DEMO, api, errorText } from '@/lib/api';
import { useSession } from '@/lib/session';
import type { Me } from '@/lib/types';
import { Button, Field, Notice, Txt, buzz } from '@/ui/kit';
import { Screen, YesMark } from '@/ui/Screen';
import { night, radius, space } from '@/ui/theme';

export default function Login() {
  const { enter } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function go(body: object) {
    setBusy(true);
    setError('');
    try {
      const { token, ...me } = await api<Me & { token: string }>('/app/login', { body: { ...body, device_name: Device.modelName || Device.deviceName || 'iPhone', platform: Platform.OS === 'android' ? 'android' : 'ios' }, anonymous: true });
      await enter(token, me);
    } catch (e) {
      setError(errorText(e));
      buzz(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <SafeAreaView style={{ flex: 1 }}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-between', padding: space.lg, gap: space.xl }}>
            <View style={{ gap: space.lg, paddingTop: space.lg, paddingHorizontal: space.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <YesMark width={92} />
                <Image source={require('../../assets/marca.png')} contentFit="contain" style={{ width: 104, height: 104 }} accessible={false} />
              </View>
              <Txt kind="huge" style={{ fontSize: 44, lineHeight: 48 }}>Tu próximo equipo,{'\n'}a un toque.</Txt>
              <Txt color="muted">Postulantes, entrevistas y mensajes de todos tus locales.</Txt>
            </View>
            <View style={{ backgroundColor: night.sunk, borderRadius: radius.lg, padding: space.xl, gap: space.lg }}>
              <Field label="Correo" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} textContentType="username" autoComplete="email" returnKeyType="next" />
              <Field label="Contraseña" value={password} onChangeText={setPassword} secureTextEntry textContentType="password" autoComplete="current-password" returnKeyType="go" onSubmitEditing={() => email.trim() && password && void go({ email: email.trim(), password })} />
              {error ? <Notice tone="bad" text={error} /> : null}
              <Button label="Entrar" busy={busy} disabled={!email.trim() || !password} onPress={() => void go({ email: email.trim(), password })} />
              {DEMO ? <Button look="soft" label="Ver la demostración" onPress={() => void go({ email: 'demo', password: 'demo' })} /> : <Txt kind="small" color="muted" style={{ textAlign: 'center' }}>Los mismos datos con los que entrás al panel de HRBOT.</Txt>}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Screen>
  );
}
