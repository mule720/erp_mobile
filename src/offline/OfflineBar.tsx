// The strip that says when the phone is offline or sales are waiting, keeps trying to send them, and lists them.
import { getCurrency } from '../lib/region';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, AppState, Modal, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { gql } from '../api/graphql';
import { useAuth } from '../store/AuthContext';
import { NetState, netState, subscribeNet } from './net';
import { PendingSale, pendingSales, removeSale, retrySale, subscribeOutbox, sync } from './outbox';

const RETRY_MS = 20_000;
const money = (v: string) => `${getCurrency()} ${Number(v).toFixed(2)}`;
const when = (v: string | number) => new Date(v).toLocaleString([], { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

export default function OfflineBar() {
  const { user, tenant } = useAuth();
  const [net, setNet] = useState<NetState>(netState());
  const [sales, setSales] = useState<PendingSale[]>([]);
  const [open, setOpen] = useState(false);
  const [broken, setBroken] = useState('');
  const tenantId = tenant?.id;
  const userId = user?.id;

  const refresh = useCallback(async () => {
    if (!tenantId || !userId) { setSales([]); return; }
    try { setSales(await pendingSales({ tenantId, userId })); setBroken(''); }
    catch { setBroken('Saved sales on this phone could not be read. Do not clear the app. Contact support.'); }
  }, [tenantId, userId]);

  // Look for the server again, and send what is waiting. A tiny request tells us whether we are back.
  const poke = useCallback(async () => {
    if (!tenantId || !userId) return;
    try {
      if (!netState().online) await gql('{ __typename }');
      await sync({ tenantId, userId });
    } catch { /* still offline */ }
    refresh();
  }, [tenantId, userId, refresh]);

  useEffect(() => subscribeNet(setNet), []);
  useEffect(() => { refresh(); return subscribeOutbox(refresh); }, [refresh]);
  useEffect(() => {
    poke();
    const timer = setInterval(() => {
      if (!netState().online || sales.some((s) => s.status === 'waiting')) poke();
    }, RETRY_MS);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') poke(); });
    const web = Platform.OS === 'web' && typeof window !== 'undefined';
    if (web) window.addEventListener('online', poke);
    return () => { clearInterval(timer); sub.remove(); if (web) window.removeEventListener('online', poke); };
  }, [poke, sales.length]);

  if (!tenantId || !userId) return null;
  const waiting = sales.filter((s) => s.status === 'waiting').length;
  const attention = sales.length - waiting;
  if (net.online && !sales.length && !broken) return null;

  const parts: string[] = [];
  if (!net.online) parts.push(net.savedFrom ? `Offline · showing data saved ${when(net.savedFrom)}` : 'Offline');
  if (waiting) parts.push(`${waiting} sale${waiting > 1 ? 's' : ''} waiting to send`);
  if (attention) parts.push(`${attention} need${attention > 1 ? '' : 's'} attention`);
  const colour = broken || attention ? '#B91C1C' : net.online ? '#0B3C7E' : '#B45309';

  const owner = { tenantId, userId };
  const confirmRemove = (sale: PendingSale) => {
    const title = 'Remove this sale?';
    const text = `It will NOT be recorded in your books. You took ${money(sale.total)} in cash for it, so only remove it if you have recorded it another way or gave the money back.`;
    if (Platform.OS === 'web') { if (window.confirm(`${title}\n\n${text}`)) removeSale(owner, sale.clientId); return; }
    Alert.alert(title, text, [{ text: 'Keep', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => { removeSale(owner, sale.clientId); } }]);
  };

  return (
    <>
      <SafeAreaView edges={['top']} style={{ backgroundColor: colour }}>
        <TouchableOpacity style={s.bar} onPress={() => setOpen(true)} accessibilityRole="button">
          <Text style={s.barTxt} numberOfLines={2}>{broken || parts.join(' · ') || 'Connected'}</Text>
          {sales.length > 0 && <Text style={s.barLink}>View</Text>}
        </TouchableOpacity>
      </SafeAreaView>
      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: '#F1F5F9' }}>
          <View style={s.head}>
            <Text style={s.title}>Offline and sync</Text>
            <TouchableOpacity onPress={() => setOpen(false)}><Text style={s.close}>✕</Text></TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={{ padding: 16 }}>
            <Text style={s.help}>
              {net.online ? 'Connected.' : 'No connection to the server.'} Cash sales are kept on this phone and sent by themselves when the connection returns. Card, mobile money and other changes need internet. Do not uninstall the app or clear its data while sales are waiting.
            </Text>
            {sales.length === 0 && <Text style={s.help}>No sales are waiting.</Text>}
            {sales.map((sale) => (
              <View key={sale.clientId} style={s.card}>
                <Text style={s.amount}>{money(sale.total)}</Text>
                <Text style={s.sub}>{when(sale.soldAt)} · {sale.lines.map((l) => `${l.description} × ${l.quantity}`).join(', ')}</Text>
                <Text style={[s.state, sale.status === 'attention' && { color: '#B91C1C' }]}>
                  {sale.status === 'attention' ? 'Needs attention' : 'Waiting to send'}{sale.error ? `: ${sale.error}` : ''}
                </Text>
                {sale.status === 'attention' && (
                  <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
                    <TouchableOpacity style={s.btn} onPress={async () => { await retrySale(owner, sale.clientId); poke(); }}><Text style={s.btnTxt}>Try again</Text></TouchableOpacity>
                    <TouchableOpacity style={s.ghost} onPress={() => confirmRemove(sale)}><Text style={s.ghostTxt}>Remove</Text></TouchableOpacity>
                  </View>
                )}
              </View>
            ))}
            <TouchableOpacity style={[s.btn, { alignSelf: 'flex-start', marginTop: 8 }]} onPress={poke}><Text style={s.btnTxt}>Send now</Text></TouchableOpacity>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 7, gap: 10 },
  barTxt: { flex: 1, color: '#fff', fontSize: 12, fontWeight: '700' },
  barLink: { color: '#fff', fontSize: 12, fontWeight: '800', textDecorationLine: 'underline' },
  head: { flexDirection: 'row', alignItems: 'center', padding: 16, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  title: { flex: 1, fontSize: 18, fontWeight: '800', color: '#17243B' },
  close: { fontSize: 20, color: '#64748B', padding: 4 },
  help: { fontSize: 13, color: '#334155', lineHeight: 19, marginBottom: 14 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 10 },
  amount: { fontSize: 16, fontWeight: '800', color: '#17243B' },
  sub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  state: { fontSize: 12, color: '#B45309', marginTop: 6, fontWeight: '600' },
  btn: { backgroundColor: '#1565C0', borderRadius: 8, paddingHorizontal: 16, paddingVertical: 10 },
  btnTxt: { color: '#fff', fontWeight: '700', fontSize: 13 },
  ghost: { borderRadius: 8, borderWidth: 1, borderColor: '#CBD5E1', paddingHorizontal: 16, paddingVertical: 10 },
  ghostTxt: { color: '#B91C1C', fontWeight: '700', fontSize: 13 },
});
