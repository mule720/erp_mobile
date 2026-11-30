import 'react-native-gesture-handler';
import RegionBoot from './src/components/RegionBoot';
import React, { useCallback, useEffect } from 'react';
import { View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
} from '@expo-google-fonts/inter';
import { Manrope_700Bold, Manrope_800ExtraBold } from '@expo-google-fonts/manrope';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from './src/store/AuthContext';
import { RoleProvider } from './src/store/RoleContext';
import { ThemeProvider, useThemeMode } from './src/store/ThemeContext';
import { ConfirmProvider } from './src/store/ConfirmContext';
import AppNavigator from './src/navigation/AppNavigator';
import OfflineBar from './src/offline/OfflineBar';
import AppLock from './src/lock/AppLock';
import { COLORS } from './src/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

/** Everything under it starts again whenever the sign-in is swapped (an accounting firm person going into, or back out of, a client company). */
function SessionBoundary({ children }: { children: React.ReactNode }) {
  const { sessionKey } = useAuth();
  return <React.Fragment key={sessionKey}>{children}</React.Fragment>;
}

function ThemedStatusBar() {
  const { dark } = useThemeMode();
  return <StatusBar style={dark ? 'light' : 'dark'} />;
}

export default function App() {
  // Inter - the same face erp_frontend uses - loaded
  // once here so every screen can reference it by name via src/theme.ts's
  // FONT tokens. Held behind the splash screen rather than flashing the
  // system font first and swapping mid-render.
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  });

  const onLayout = useCallback(async () => {
    if (fontsLoaded) await SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded]);

  useEffect(() => { onLayout(); }, [onLayout]);

  if (!fontsLoaded) return <View style={{ flex: 1, backgroundColor: COLORS.navy }} />;

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <SessionBoundary>
            <RoleProvider>
              <RegionBoot>
              <ConfirmProvider>
                <OfflineBar />
                <View style={{ flex: 1 }}>
                  <AppNavigator />
                </View>
                <ThemedStatusBar />
                <AppLock />
              </ConfirmProvider>
              </RegionBoot>
            </RoleProvider>
          </SessionBoundary>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
