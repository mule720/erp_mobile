import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../store/AuthContext';
import { COLORS, FONT, RADIUS, SHADOW } from '../theme';

/** For people whose only role is Employee: their own leave, payslips and details, as on the website. */
export default function SelfServiceScreen({ onOpenWeb }: { onOpenWeb?: (path: string, title: string) => void }) {
  const { user } = useAuth();
  const open = () => {
    if (Platform.OS === 'web') { window.open('https://netonerppro.com/hr/self-service', '_blank'); return; }
    onOpenWeb?.('/hr/self-service', 'My Self-Service');
  };
  return (
    <View style={s.root}>
      <View style={s.card}>
        <Ionicons name="person-circle-outline" size={44} color={COLORS.primary} />
        <Text style={s.title}>Hello{user?.firstName ? `, ${user.firstName}` : ''}</Text>
        <Text style={s.text}>Your leave, payslips, attendance and personal details are here.</Text>
        <TouchableOpacity style={s.btn} onPress={open} accessibilityRole="button">
          <Text style={s.btnText}>Open My Self-Service</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, padding: 16 },
  card: { backgroundColor: COLORS.surface, borderRadius: RADIUS.lg, padding: 20, alignItems: 'center', gap: 10, ...SHADOW.card },
  title: { fontSize: 18, fontFamily: FONT.heading, color: COLORS.ink },
  text: { fontSize: 13, color: COLORS.subtle, textAlign: 'center', lineHeight: 19, fontFamily: FONT.bodyRegular },
  btn: { backgroundColor: COLORS.primary, borderRadius: RADIUS.md, paddingHorizontal: 20, paddingVertical: 12, marginTop: 6 },
  btnText: { color: '#fff', fontSize: 14, fontFamily: FONT.heading },
});
