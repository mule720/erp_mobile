// Two sign-in choices kept on this phone: "remember me" and the screen lock. The password is never kept by the app.
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LocalAuthentication from 'expo-local-authentication';

const REMEMBER = 'erp_remember';
const EMAIL = 'erp_remember_email';
const LOCK = 'erp_app_lock';

export const remembersMe = async () => (await AsyncStorage.getItem(REMEMBER)) !== '0';
export const rememberedEmail = async () => ((await remembersMe()) ? (await AsyncStorage.getItem(EMAIL)) || '' : '');

export async function setRemember(on: boolean, email?: string) {
  await AsyncStorage.setItem(REMEMBER, on ? '1' : '0');
  if (!on) await AsyncStorage.removeItem(EMAIL);
  else if (email) await AsyncStorage.setItem(EMAIL, email);
}

/** 'on', 'off', or null when the person has not been asked yet. */
export const lockChoice = async (): Promise<'on' | 'off' | null> => {
  const v = await AsyncStorage.getItem(LOCK);
  return v === '1' ? 'on' : v === '0' ? 'off' : null;
};
export const saveLockChoice = (on: boolean) => AsyncStorage.setItem(LOCK, on ? '1' : '0');

/** True when this phone has a fingerprint, face, PIN, pattern or password to unlock with. */
export async function phoneHasLock(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try { return (await LocalAuthentication.getEnrolledLevelAsync()) !== LocalAuthentication.SecurityLevel.NONE; } catch { return false; }
}

let asking = false;
export const isAsking = () => asking;

/** Shows the phone's own unlock prompt. Fingerprint or face, with the phone's PIN, pattern or password as the way back. */
export async function askPhoneUnlock(promptMessage: string): Promise<boolean> {
  if (asking) return false;
  asking = true;
  try {
    const r = await LocalAuthentication.authenticateAsync({ promptMessage, cancelLabel: 'Cancel', disableDeviceFallback: false });
    return r.success;
  } catch {
    return false;
  } finally {
    // the PIN screen sends the app to the background; give it a moment before background time counts again
    setTimeout(() => { asking = false; }, 500);
  }
}
