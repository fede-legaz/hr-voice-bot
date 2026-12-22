import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, Txt, type IconName } from './kit';
import { Surface, paper, space } from './theme';

/** Hoja que sube desde abajo: todo queda a la altura del pulgar. */
export function Sheet({ open, onClose, title, text, icon, children, foot }: { open: boolean; onClose: () => void; title: string; text?: string; icon?: IconName; children?: ReactNode; /** Lo que tiene que estar siempre a la vista, aunque haya que deslizar. */ foot?: ReactNode }) {
  const { bottom } = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar" onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(2,20,15,0.66)' }]} />
        <Surface value={paper}>
          <View accessibilityViewIsModal style={{ maxHeight: '88%', backgroundColor: paper.card, borderTopLeftRadius: 30, borderTopRightRadius: 30 }}>
            <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: paper.ghost, marginTop: 10 }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.xl, paddingTop: space.lg, paddingBottom: 6 }}>
              {icon ? <Icon name={icon} size={24} color="accent" /> : null}
              <Txt kind="heading" accessibilityRole="header" style={{ flex: 1 }}>{title}</Txt>
              <Pressable accessibilityRole="button" accessibilityLabel="Cerrar" onPress={onClose} hitSlop={10} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: paper.sunk, alignItems: 'center', justifyContent: 'center' }}><Icon name="close" size={20} color="muted" /></Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: space.xl, paddingBottom: foot ? space.lg : Math.max(bottom, space.xl), gap: space.lg }}>
              {text ? <Txt color="muted">{text}</Txt> : null}
              {children}
            </ScrollView>
            {foot ? <View style={{ paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: Math.max(bottom, space.lg), gap: space.md, borderTopWidth: 1, borderTopColor: paper.line }}>{foot}</View> : null}
          </View>
        </Surface>
      </KeyboardAvoidingView>
    </Modal>
  );
}
