import SafeHeader from '../components/SafeHeader';
// The annual statements on the phone, from the same server figures as the website: income statement, balance sheet and
// cash flow with only what is present, the line each account goes on, and the Excel file to share or save.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { gql } from '../api/graphql';
import { COLORS, FONT, RADIUS } from '../theme';
import { getCurrency } from '../lib/region';
import { plainLabel, lineName } from '../lib/statementLabel';

interface RowAccount { id: string; code: string; name: string; percent: number; amounts: number[] }
interface Row { kind: string; id?: string; label: string; indent: number; strong: boolean; values?: number[]; accounts: RowAccount[]; applies: boolean }
interface Report { official: boolean; periods: { start: string; end: string }[]; income: Row[]; position: Row[]; cashflow: Row[]; balanced: boolean[]; cashAgrees: boolean[]; unassigned: { id: string }[]; accounts: number }
interface Split { line: string; percent: number | string }
interface Listed { id: string; code: string; name: string; type: string; suggested: string; matched: boolean; saved: Split[] }
interface AccountList { businessType: string; businessTypes: { key: string; label: string }[]; lines: { key: string; label: string; section: string; type: string }[]; accounts: Listed[] }
type Tab = 'income' | 'position' | 'cashflow' | 'accounts';

const money = (n: number) => {
  if (Math.abs(n) < 0.005) return '–';
  const text = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return n < 0 ? `(${text})` : text;
};

function Chips<T extends string | number>({ items, value, onPick }: { items: { key: T; label: string }[]; value: T; onPick: (k: T) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {items.map((i) => (
        <TouchableOpacity key={String(i.key)} onPress={() => onPick(i.key)} style={[s.chip, value === i.key && s.chipOn]} accessibilityRole="button" accessibilityState={{ selected: value === i.key }}>
          <Text style={[s.chipText, value === i.key && s.chipTextOn]}>{i.label}</Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}

/** Choose the line an account goes on, or share it between two lines. */
function LineEditor({ tenantId, account, lines, onDone, onClose }: { tenantId: string; account: Listed; lines: AccountList['lines']; onDone: () => void; onClose: () => void }) {
  const start: Split[] = account.saved.length ? account.saved : [{ line: account.suggested, percent: 100 }];
  const [splits, setSplits] = useState<Split[]>(start);
  const [picking, setPicking] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const mine = lines.filter((l) => l.type === account.type);
  const name = (key: string) => lineName(mine.find((l) => l.key === key)?.label || '') || 'Choose a line';
  const sum = splits.reduce((n, x) => n + (Number(x.percent) || 0), 0);
  const valid = splits.every((x) => x.line && Number(x.percent) > 0) && Math.abs(sum - 100) < 0.001;

  const save = async (value: Split[]) => {
    setBusy(true);
    try {
      const d = await gql<any>('mutation($t:UUID!,$a:UUID!,$s:GenericScalar!){ saveStatementLines(tenantId:$t, accountId:$a, splits:$s){ ok error } }',
        { t: tenantId, a: account.id, s: value.map((x) => ({ line: x.line, percent: Number(x.percent) })) });
      if (!d?.saveStatementLines?.ok) throw new Error(d?.saveStatementLines?.error || 'It could not be saved.');
      onDone();
    } catch (e: any) { Alert.alert('Not saved', e?.message || 'Try again.'); }
    finally { setBusy(false); }
  };

  return (
    <Modal visible animationType="slide" onRequestClose={picking === null ? onClose : () => setPicking(null)}>
      <View style={s.modal}>
        <SafeHeader style={s.modalTop}>
          <Text style={s.modalTitle} numberOfLines={2}>{picking === null ? `${account.code} ${account.name}` : 'Choose a line'}</Text>
          <TouchableOpacity onPress={picking === null ? onClose : () => setPicking(null)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close"><Ionicons name="close" size={22} color="#FFFFFF" /></TouchableOpacity>
        </SafeHeader>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          {picking !== null ? mine.map((l, i) => (
            <View key={l.key}>
              {(i === 0 || mine[i - 1].section !== l.section) && <Text style={s.section}>{lineName(l.section)}</Text>}
              <TouchableOpacity style={s.option} onPress={() => { setSplits((o) => o.map((x, n) => (n === picking ? { ...x, line: l.key } : x))); setPicking(null); }}>
                <Text style={s.optionText}>{lineName(l.label)}</Text>
              </TouchableOpacity>
            </View>
          )) : (<>
            {splits.map((x, i) => (
              <View key={i} style={s.row}>
                <TouchableOpacity style={[s.option, { flex: 1 }]} onPress={() => setPicking(i)} accessibilityRole="button"><Text style={s.optionText}>{name(x.line)}</Text></TouchableOpacity>
                {splits.length > 1 && (<>
                  <TextInput style={s.share} value={String(x.percent)} keyboardType="decimal-pad" accessibilityLabel="Share in percent" onChangeText={(v) => setSplits((o) => o.map((y, n) => (n === i ? { ...y, percent: v } : y)))} />
                  <Text style={s.optionText}>%</Text>
                </>)}
              </View>
            ))}
            {splits.length === 1
              ? <TouchableOpacity onPress={() => setSplits([{ ...splits[0], percent: 70 }, { line: '', percent: 30 }])}><Text style={s.link}>Split this cost between two lines</Text></TouchableOpacity>
              : <TouchableOpacity onPress={() => setSplits([{ ...splits[0], percent: 100 }])}><Text style={s.link}>Use one line only</Text></TouchableOpacity>}
            {!valid && <Text style={s.warn}>Choose each line. The shares must add up to 100% (now {Math.round(sum * 100) / 100}%).</Text>}
            <TouchableOpacity style={[s.gold, (!valid || busy) && { opacity: 0.55 }]} disabled={!valid || busy} onPress={() => save(splits)}><Text style={s.goldText}>{busy ? 'Saving…' : 'Save'}</Text></TouchableOpacity>
            {account.saved.length > 0 && <TouchableOpacity onPress={() => save([])} disabled={busy}><Text style={s.link}>Use the suggestion again</Text></TouchableOpacity>}
          </>)}
        </ScrollView>
      </View>
    </Modal>
  );
}

export default function StatementsView({ tenantId }: { tenantId: string }) {
  const thisYear = new Date().getFullYear();
  const [yearEnd, setYearEnd] = useState(`${thisYear}-12-31`);
  const [years, setYears] = useState(1);
  const [tab, setTab] = useState<Tab>('income');
  const [report, setReport] = useState<Report | null>(null);
  const [accounts, setAccounts] = useState<AccountList | null>(null);
  const [editing, setEditing] = useState<Listed | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sharing, setSharing] = useState(false);
  const goodDate = /^\d{4}-\d{2}-\d{2}$/.test(yearEnd) && !Number.isNaN(Date.parse(yearEnd));

  const load = useCallback(async () => {
    if (!goodDate) return;
    setLoading(true); setError('');
    try {
      const d = await gql<any>('query($t:UUID!,$y:Date!,$n:Int){ statementReport(tenantId:$t, yearEnd:$y, years:$n) }', { t: tenantId, y: yearEnd, n: years });
      setReport(d?.statementReport || null);
    } catch (e: any) { setReport(null); setError(e?.message || 'The statements could not be prepared.'); }
    finally { setLoading(false); }
  }, [tenantId, yearEnd, years, goodDate]);
  useEffect(() => { load(); }, [load]);

  const loadAccounts = useCallback(async () => {
    try {
      const d = await gql<any>('query($t:UUID!){ statementAccounts(tenantId:$t) }', { t: tenantId });
      setAccounts(d?.statementAccounts || null);
    } catch (e: any) { Alert.alert('Could not read the accounts', e?.message || 'Try again.'); }
  }, [tenantId]);
  useEffect(() => { if (tab === 'accounts') loadAccounts(); }, [tab, loadAccounts]);

  const setBusinessType = async (value: string) => {
    try {
      const d = await gql<any>('mutation($t:UUID!,$b:String!){ saveStatementBusinessType(tenantId:$t, businessType:$b){ ok error } }', { t: tenantId, b: value });
      if (!d?.saveStatementBusinessType?.ok) throw new Error(d?.saveStatementBusinessType?.error || 'It could not be saved.');
      await loadAccounts(); load();
    } catch (e: any) { Alert.alert('Not saved', e?.message || 'Try again.'); }
  };

  const shareExcel = async () => {
    setSharing(true);
    try {
      const d = await gql<any>('query($t:UUID!,$y:Date!,$n:Int){ annualReturn(tenantId:$t, yearEnd:$y, years:$n) }', { t: tenantId, y: yearEnd, n: years });
      const r = d?.annualReturn;
      if (!r?.content) throw new Error('The file could not be prepared.');
      if (Platform.OS === 'web') {
        const a = (globalThis as any).document.createElement('a');
        a.href = `data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,${r.content}`;
        a.download = r.fileName; a.click();
      } else {
        const file = new File(Paths.cache, r.fileName);
        if (file.exists) file.delete();
        file.create();
        file.write(r.content, { encoding: 'base64' });
        await Sharing.shareAsync(file.uri, { mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', dialogTitle: 'Annual statements' });
      }
    } catch (e: any) { Alert.alert('Could not share the file', e?.message || 'Try again.'); }
    finally { setSharing(false); }
  };

  // only what is present: lines and totals that are nil in every year are left out
  const rows = useMemo(() => (!report || tab === 'accounts' ? [] : report[tab].filter((r) => r.applies && (r.kind === 'head' || (r.values || []).some((v) => Math.abs(v) >= 0.005)))), [report, tab]);
  const labels = report?.periods.map((p) => p.end.slice(0, 4)) || [];
  const wrong = report ? report.periods.filter((_, i) => !report.balanced[i] || !report.cashAgrees[i]).map((p) => p.end.slice(0, 4)) : [];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: COLORS.background }} contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
      <View style={s.card}>
        <Text style={s.label}>Year ends (year-month-day)</Text>
        <TextInput style={s.input} value={yearEnd} onChangeText={setYearEnd} autoCapitalize="none" accessibilityLabel="Year end date" />
        <View style={[s.row, { marginTop: 10, flexWrap: 'wrap' }]}>
          <Chips items={[{ key: 1, label: '1 year' }, { key: 2, label: '2 years' }, { key: 3, label: '3 years' }]} value={years} onPick={setYears} />
        </View>
        <TouchableOpacity style={[s.gold, { marginTop: 12 }, (sharing || !goodDate) && { opacity: 0.55 }]} disabled={sharing || !goodDate} onPress={shareExcel} accessibilityRole="button">
          {sharing ? <ActivityIndicator color={COLORS.goldInk} /> : <Text style={s.goldText}>Excel file to fill in</Text>}
        </TouchableOpacity>
      </View>

      <Chips<Tab> items={[{ key: 'income', label: 'Income statement' }, { key: 'position', label: 'Balance sheet' }, { key: 'cashflow', label: 'Cash flow' }, { key: 'accounts', label: 'Account lines' }]} value={tab} onPick={setTab} />

      {!!error && <Text style={s.warn}>{error}</Text>}
      {report && !loading && report.accounts > 0 && (wrong.length
        ? <Text style={s.bad}>Does not balance in {wrong.join(', ')}. Fix the books before filing.</Text>
        : <Text style={s.good}>Every year shown balances.</Text>)}
      {report && !loading && report.accounts === 0 && <Text style={s.warn}>Nothing is posted up to this year end.</Text>}

      {tab === 'accounts' ? (!accounts ? <ActivityIndicator color={COLORS.primary} /> : (<>
        <Text style={s.label}>Kind of business (changes suggestions only)</Text>
        <Chips items={accounts.businessTypes} value={accounts.businessType} onPick={setBusinessType} />
        <View style={s.card}>
          {accounts.accounts.map((a) => {
            const first = a.saved[0]?.line || a.suggested;
            const text = a.saved.length > 1 ? a.saved.map((x) => `${x.percent}% ${lineName(accounts.lines.find((l) => l.key === x.line)?.label || '')}`).join(', ') : lineName(accounts.lines.find((l) => l.key === first)?.label || '');
            return (
              <TouchableOpacity key={a.id} style={s.account} onPress={() => setEditing(a)} accessibilityRole="button">
                <View style={{ flex: 1 }}>
                  <Text style={s.accountName}>{a.code} {a.name}</Text>
                  <Text style={s.muted}>{text}</Text>
                  <Text style={[s.tag, !a.saved.length && !a.matched && { color: '#B45309' }]}>{a.saved.length ? 'Chosen by you' : a.matched ? 'Suggested from its name' : 'Check this one'}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={COLORS.faint} />
              </TouchableOpacity>
            );
          })}
        </View>
      </>)) : loading ? <ActivityIndicator color={COLORS.primary} style={{ marginTop: 24 }} /> : report && (
        <View style={s.card}>
          {report.periods.length > 1 && <View style={s.line}><Text style={[s.head, { flex: 1 }]}>{getCurrency()}</Text>{labels.map((y) => <Text key={y} style={[s.amount, s.head]}>{y}</Text>)}</View>}
          {rows.map((r, i) => r.kind === 'head' ? <Text key={`h${i}`} style={s.section}>{plainLabel(r.label)}</Text> : (
            <View key={r.id || i}>
              <TouchableOpacity activeOpacity={r.accounts.length ? 0.7 : 1} onPress={() => r.accounts.length && setOpen((o) => ({ ...o, [r.id!]: !o[r.id!] }))}
                style={[s.line, r.strong && s.strong, report.periods.length > 1 && { flexWrap: 'wrap' }]}>
                <Text style={[s.lineText, { paddingLeft: r.indent * 10, flexBasis: report.periods.length > 1 ? '100%' : undefined, flex: report.periods.length > 1 ? undefined : 1 }, (r.strong || r.kind === 'total') && s.bold]}>
                  {r.accounts.length ? (open[r.id!] ? '▾ ' : '▸ ') : ''}{plainLabel(r.label)}
                </Text>
                {report.periods.length > 1 && <View style={{ flex: 1 }} />}
                {(r.values || []).map((v, n) => <Text key={n} style={[s.amount, (r.strong || r.kind === 'total') && s.bold]}>{money(v)}</Text>)}
              </TouchableOpacity>
              {open[r.id!] && r.accounts.map((a) => (
                <View key={a.id} style={[s.line, { backgroundColor: COLORS.surfaceMuted }]}>
                  <Text style={[s.muted, { flex: 1, paddingLeft: r.indent * 10 + 14 }]}>{a.code} {a.name}{a.percent < 100 ? ` (${a.percent}%)` : ''}</Text>
                  {a.amounts.map((v, n) => <Text key={n} style={[s.amount, s.muted]}>{money(v)}</Text>)}
                </View>
              ))}
            </View>
          ))}
        </View>
      )}
      {report && !report.official && <Text style={s.muted}>Detailed statements. This is not an official tax form of your country.</Text>}
      {editing && accounts && <LineEditor tenantId={tenantId} account={editing} lines={accounts.lines} onClose={() => setEditing(null)} onDone={() => { setEditing(null); loadAccounts(); load(); }} />}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: COLORS.surface, borderRadius: RADIUS.xl, borderWidth: 1, borderColor: COLORS.border, padding: 12 },
  label: { fontSize: 12, color: COLORS.subtle, fontFamily: FONT.heading, marginBottom: 6 },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: COLORS.ink, backgroundColor: COLORS.surface, fontFamily: FONT.bodyRegular },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chip: { borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.pill, paddingHorizontal: 14, paddingVertical: 9, backgroundColor: COLORS.surface },
  chipOn: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { fontSize: 13, color: COLORS.ink, fontFamily: FONT.heading },
  chipTextOn: { color: '#FFFFFF' },
  gold: { backgroundColor: COLORS.gold, borderRadius: RADIUS.pill, minHeight: 46, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  goldText: { color: COLORS.goldInk, fontSize: 14.5, fontFamily: FONT.displaySemibold },
  section: { fontSize: 11, color: COLORS.primary, fontFamily: FONT.displaySemibold, textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 14, marginBottom: 4 },
  head: { fontSize: 12, color: COLORS.primary, fontFamily: FONT.displaySemibold },
  line: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 7, paddingHorizontal: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.border, gap: 6 },
  strong: { backgroundColor: COLORS.primarySoft, borderRadius: RADIUS.sm },
  lineText: { fontSize: 13, color: COLORS.ink, fontFamily: FONT.bodyRegular },
  bold: { fontFamily: FONT.displaySemibold },
  amount: { fontSize: 12.5, color: COLORS.ink, fontFamily: FONT.body, textAlign: 'right', minWidth: 92 },
  muted: { fontSize: 12, color: COLORS.subtle, fontFamily: FONT.bodyRegular },
  good: { fontSize: 13, color: COLORS.success, fontFamily: FONT.heading },
  bad: { backgroundColor: COLORS.dangerBg, color: '#991B1B', borderRadius: RADIUS.md, padding: 10, fontSize: 13 },
  warn: { backgroundColor: '#FFFBEB', color: '#92400E', borderRadius: RADIUS.md, padding: 10, fontSize: 13 },
  account: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.border },
  accountName: { fontSize: 13.5, color: COLORS.ink, fontFamily: FONT.heading },
  tag: { fontSize: 11, color: COLORS.success, marginTop: 2, fontFamily: FONT.body },
  modal: { flex: 1, backgroundColor: COLORS.background },
  modalTop: { backgroundColor: COLORS.primary, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 14 },
  modalTitle: { flex: 1, color: '#FFFFFF', fontSize: 16, fontFamily: FONT.displaySemibold },
  option: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.md, padding: 12 },
  optionText: { fontSize: 14, color: COLORS.ink, fontFamily: FONT.body },
  share: { width: 70, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.md, padding: 10, fontSize: 14, color: COLORS.ink, backgroundColor: COLORS.surface, textAlign: 'right' },
  link: { color: COLORS.accent, fontSize: 14, fontFamily: FONT.heading, paddingVertical: 8 },
});
