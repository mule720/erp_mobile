// A heading that starts below the phone's clock, notch and camera. Use it for the top of every full-screen pop-up:
// a pop-up covers the whole screen, on iPhone and on Android, so nothing else keeps it clear.
import React from 'react';
import { Platform, StatusBar, StyleProp, StyleSheet, View, ViewProps, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** The height of the strip at the top that the phone itself uses. */
export function useTopInset() {
  const insets = useSafeAreaInsets();
  return Math.max(insets.top, Platform.OS === 'android' ? StatusBar.currentHeight || 0 : 0);
}

/** A View whose own top padding is added below that strip. */
export default function SafeHeader({ style, ...rest }: ViewProps & { style?: StyleProp<ViewStyle> }) {
  const top = useTopInset();
  const flat = StyleSheet.flatten(style) || {};
  const own = Number(flat.paddingTop ?? flat.paddingVertical ?? flat.padding ?? 0);
  return <View {...rest} style={[style, { paddingTop: top + own }]} />;
}
