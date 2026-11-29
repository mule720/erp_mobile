// Asks for the phone's own lock before the signed-in app is shown: when the app is opened, and when it comes back
// after more than a minute away. It protects what is on the screen; the sign-in to the server is separate.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Image, Modal, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../store/AuthContext';
import { useConfirm } from '../store/ConfirmContext';
import { COLORS, FONT, RADIUS } from '../theme';
import { askPhoneUnlock, isAsking, lockChoice, phoneHasLock, saveLockChoice } from './prefs';

const AWAY_MS = 60_000;
let appJustOpened = true; // stays false when the screens restart because the sign-in was swapped

export default function AppLock() {
  const { token, ready, signOut } = useAuth();
  const confirm = useConfirm();
  // 'checking' covers the screen so nothing shows before we know whether to lock
  const [state, setState] = useState<'checking' | 'locked' | 'open'>(Platform.OS !== 'web' && appJustOpened ? 'checking' : 'open');
  const leftAt = useRef(0);
  const offered = useRef(false);

  const unlock = useCallback(async () => {
    if (await askPhoneUnlock('Unlock NetOn ERP Pro')) setState('open');
  }, []);

  const lockIfChosen = useCallback(async () => {
    if ((await lockChoice()) === 'on' && (await phoneHasLock())) { setState('locked'); unlock(); return true; }
    setState('open');
    return false;
  }, [unlock]);

  useEffect(() => {
    if (!ready || !appJustOpened) return;
    appJustOpened = false;
    if (Platform.OS === 'web') return;
    if (token) lockIfChosen().catch(() => setState('open'));
    else setState('open');
  }, [ready, token, lockIfChosen]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = AppState.addEventListener('change', (s) => {
      if (isAsking()) return;
      if (s === 'background') leftAt.current = Date.now();
      else if (s === 'active' && leftAt.current) {
        const away = Date.now() - leftAt.current;
        leftAt.current = 0;
        if (token && away > AWAY_MS) lockIfChosen();
      }
    });
    return () => sub.remove();
  }, [token, lockIfChosen]);

  // Offer the lock once, after the first sign-in on a phone that has one.
  useEffect(() => {
    if (!token || state !== 'open' || offered.current) return;
    const timer = setTimeout(async () => {
      if (offered.current) return;
      offered.current = true;
      if ((await lockChoice()) !== null || !(await phoneHasLock())) return;
      const yes = await confirm({
        title: 'Lock the app?',
        message: "Open NetOn ERP Pro with your phone's fingerprint, face, PIN or pattern. You can change this in Settings.",
        confirmLabel: 'Turn on',
      });
      await saveLockChoice(yes && (await askPhoneUnlock('Confirm to turn on the app lock')));
    }, 1500);
    return () => clearTimeout(timer);
  }, [token, state, confirm]);

  if (!token || state === 'open') return null;

  return (
    <Modal visible animationType="none" onRequestClose={() => {}} statusBarTranslucent>
      <View style={s.root}>
        <Image source={require('../../assets/logo.png')} style={s.logo} resizeMode="contain" accessibilityLabel="Neton ERP Pro" />
        {state === 'locked' && (
          <>
            <Text style={s.title}>NetOn ERP Pro is locked</Text>
            <TouchableOpacity style={s.btn} onPress={unlock} accessibilityRole="button">
              <Ionicons name="lock-open-outline" size={18} color="#fff" />
              <Text style={s.btnText}>Unlock</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={async () => { await signOut(); setState('open'); }} accessibilityRole="button" style={s.link}>
              <Text style={s.linkText}>Sign out and use a password</Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 },
  logo: { width: 84, height: 84 },
  title: { fontSize: 17, fontFamily: FONT.heading, color: COLORS.ink },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: COLORS.primary, borderRadius: RADIUS.md, paddingHorizontal: 32, paddingVertical: 14, marginTop: 8 },
  btnText: { color: '#fff', fontSize: 15, fontFamily: FONT.heading },
  link: { padding: 10 },
  linkText: { color: COLORS.subtle, fontSize: 13, fontFamily: FONT.body },
});
