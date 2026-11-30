// The setup assistant for a business that already subscribes: it suggests only what is missing, and adds it after
// the person authorises. The server checks that they may change billing.
import React, { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { gql } from '../api/graphql';
import { useAuth } from '../store/AuthContext';
import { COLORS, FONT, RADIUS } from '../theme';
import { PlanOption, Recommendation } from '../lib/setupGuide';
import SetupGuide from './SetupGuide';

const list = (x: any): string[] => { if (Array.isArray(x)) return x; try { return JSON.parse(x || '[]'); } catch { return []; } };

export default function UpgradeGuide() {
  const { tenant } = useAuth();
  const [open, setOpen] = useState(false);
  const [starting, setStarting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [have, setHave] = useState<string[]>([]);
  const [limits, setLimits] = useState<PlanOption[]>([]);

  const start = async () => {
    setStarting(true); setMessage('');
    try {
      const d = await gql<any>('query($t:UUID!){ tenantSubscription(tenantId:$t){ plan { includedModules maxUsers maxBranches } moduleSubscriptions { isActive module { code } } } }', { t: tenant!.id });
      const sub = d?.tenantSubscription;
      if (!sub) throw new Error('Your subscription could not be read.');
      setHave([...new Set([...list(sub.plan?.includedModules), ...(sub.moduleSubscriptions || []).filter((m: any) => m.isActive).map((m: any) => m.module.code)])]);
      // only used for the notes about how many people and places the present subscription allows
      setLimits([{ code: '', name: 'current', modules: [], monthly: 0, yearly: 0, users: sub.plan?.maxUsers || 0, branches: sub.plan?.maxBranches || 0 }]);
      setOpen(true);
    } catch (e: any) { Alert.alert('The assistant could not start', e?.message || 'Try again.'); }
    finally { setStarting(false); }
  };

  const apply = async (result: Recommendation, cycle: 'monthly' | 'yearly') => {
    setBusy(true); setMessage('');
    const got = new Set(have);
    const done: string[] = [];
    try {
      for (const code of result.needed) {
        if (got.has(code)) continue;
        const d = await gql<any>('mutation($t:UUID!,$m:String!,$c:String){ addModule(tenantId:$t, moduleCode:$m, billingCycle:$c){ ok error addedModules } }', { t: tenant!.id, m: code, c: cycle });
        const r = d?.addModule;
        if (!r?.ok) throw new Error(r?.error || 'It could not be added. Ask an administrator.');
        [code, ...(r.addedModules || [])].forEach((c: string) => got.add(c));
        done.push(result.items.find((i) => i.code === code)?.name || code);
      }
      setHave([...got]);
      setOpen(false);
      Alert.alert('Switched on', `${done.join(', ')}. It will appear on your next invoice. Sign out and in again to see the new menus.`);
    } catch (e: any) {
      setHave([...got]);
      setMessage(`${e?.message || 'Something went wrong.'}${done.length ? ` Already switched on: ${done.join(', ')}.` : ' Nothing was changed.'}`);
    } finally { setBusy(false); }
  };

  return (
    <View style={s.card}>
      <Text style={s.title}>Not sure what to add?</Text>
      <Text style={s.text}>Answer a few questions about the work your people do. Nothing changes until you authorise it.</Text>
      <TouchableOpacity style={s.gold} onPress={start} disabled={starting} activeOpacity={0.85} accessibilityRole="button">
        {starting ? <ActivityIndicator color={COLORS.goldInk} /> : (<><Ionicons name="sparkles" size={16} color={COLORS.goldInk} /><Text style={s.goldText}>Answer a few questions</Text></>)}
      </TouchableOpacity>
      <SetupGuide visible={open} mode="upgrade" plans={limits} have={have} busy={busy} message={message} onApply={apply} onClose={() => setOpen(false)} />
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: COLORS.surface, borderRadius: RADIUS.xl, borderWidth: 1, borderColor: COLORS.border, padding: 14, marginBottom: 12 },
  title: { fontSize: 16, color: COLORS.ink, fontFamily: FONT.displaySemibold },
  text: { fontSize: 13, color: COLORS.subtle, marginTop: 4, marginBottom: 12, lineHeight: 19, fontFamily: FONT.bodyRegular },
  gold: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.gold, borderRadius: RADIUS.pill, minHeight: 48 },
  goldText: { color: COLORS.goldInk, fontSize: 14.5, fontFamily: FONT.displaySemibold },
});
