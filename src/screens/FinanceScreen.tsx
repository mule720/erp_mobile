import PickField from '../components/PickField';
import SafeHeader from '../components/SafeHeader';
import StatementsView from './StatementsView';
import { cur, getCurrency } from '../lib/region';
import { useAllowedTabs } from '../lib/screenTabs';
import React, { useEffect, useState, useCallback } from 'react';
import { Ionicons } from '@expo/vector-icons';
import Empty from '../components/Empty';
import {
  View, Text, ScrollView, ActivityIndicator, StyleSheet,
  TouchableOpacity, Modal, Alert, RefreshControl, TextInput,
} from 'react-native';
import { gql, act } from '../api/graphql';
import { useAuth } from '../store/AuthContext';
import { useRole } from '../store/RoleContext';
import ModuleTabs from '../components/ModuleTabs';
import StatusBadge from '../components/StatusBadge';
import FormModal from '../components/FormModal';
import { Field, SelectField, Section } from '../components/Field';
import FAB from '../components/FAB';

const NAVY = '#1565C0';
const GOLD = '#1565C0';
const today = () => new Date().toISOString().slice(0, 10);
const fmt = (n: any) => Number(n ?? 0).toLocaleString('en-ZM', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtK = (n: any) => `${cur()}${Number(n ?? 0).toLocaleString()}`;

const TABS = [
  { key: 'overview', label: 'Overview' },
  { key: 'posting', label: 'Posting Center' },
  { key: 'ageing', label: 'Ageing' },
  { key: 'budget', label: 'Budget' },
  { key: 'journals', label: 'Journals' },
  { key: 'payments', label: 'Payments' },
  { key: 'expenses', label: 'Expense Claims' },
  { key: 'petty', label: 'Petty Cash' },
  { key: 'bankrec', label: 'Bank Rec' },
  { key: 'reports', label: 'Reports' },
  { key: 'statements', label: 'Statements' },
  { key: 'treasury', label: 'Treasury' },
  { key: 'finmgr', label: 'Finance Mgr' },
  { key: 'costing', label: 'Costing' },
];

const BUCKET_LABELS = [
  { key: 'current', label: 'Current' }, { key: 'days30', label: '1–30 Days' },
  { key: 'days60', label: '31–60 Days' }, { key: 'days90', label: '61–90 Days' },
  { key: 'over90', label: '90+ Days' },
];

/* ─────────────────────────── AGEING REPORTS ─────────────────────────── */
function AgeingTab({ tenantId }: { tenantId: string }) {
  const [side, setSide] = useState<'receivables' | 'payables'>('receivables');
  const [ar, setAr] = useState<any>(null);
  const [ap, setAp] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [bucket, setBucket] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [arData, apData] = await Promise.all([
        gql<any>(`query($t:UUID!){agedReceivables(tenantId:$t)}`, { t: tenantId }).catch(() => ({})),
        gql<any>(`query($t:UUID!){agedPayables(tenantId:$t)}`, { t: tenantId }).catch(() => ({})),
      ]);
      setAr(arData?.agedReceivables); setAp(apData?.agedPayables);
    } catch {} finally { setLoading(false); setRefreshing(false); }
  }, [tenantId]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { setBucket(null); }, [side]);

  if (loading) return <Loader />;
  const data = side === 'receivables' ? ar : ap;
  const rows: any[] = data?.rows || [];
  const visible = bucket ? rows.filter(r => r.bucket === bucket) : rows;

  return (
    <ScrollView style={{ flex: 1 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} colors={[NAVY]} />}>
      <View style={{ flexDirection: 'row', margin: 16, marginBottom: 8, backgroundColor: '#E2E8F0', borderRadius: 10, padding: 3 }}>
        {(['receivables', 'payables'] as const).map(k => (
          <TouchableOpacity key={k} style={{ flex: 1, paddingVertical: 8, borderRadius: 8, backgroundColor: side === k ? '#fff' : 'transparent', alignItems: 'center' }} onPress={() => setSide(k)}>
            <Text style={{ fontSize: 13, fontWeight: '700', color: side === k ? NAVY : '#64748B' }}>{k === 'receivables' ? 'Receivables' : 'Payables'}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {!data ? <Empty msg={`No ${side} ageing data available.`} /> : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, gap: 8 }}>
            {BUCKET_LABELS.map(b => (
              <TouchableOpacity key={b.key} style={[s.kpi, { minWidth: '30%' }, bucket === b.key && { borderWidth: 2, borderColor: NAVY }]}
                onPress={() => setBucket(cur => cur === b.key ? null : b.key)}>
                <Text style={s.kpiLabel}>{b.label}</Text>
                <Text style={[s.kpiValue, { fontSize: 14, color: side === 'receivables' ? '#1565C0' : '#DC2626' }]}>{fmtK(data.buckets?.[b.key])}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={[s.card, { marginTop: 12, flexDirection: 'row', paddingVertical: 14 }]}>
            <View style={{ flex: 1, alignItems: 'center' }}>
              <Text style={s.kpiLabel}>Total Outstanding</Text>
              <Text style={[s.kpiValue, { color: NAVY }]}>{fmtK(data.total)}</Text>
            </View>
          </View>

          <Text style={s.sectionTitle}>{visible.length} record{visible.length !== 1 ? 's' : ''}{bucket ? ` · ${BUCKET_LABELS.find(b => b.key === bucket)?.label}` : ''}</Text>
          <View style={[s.card, { marginBottom: 32 }]}>
            {visible.length === 0 ? <Empty /> : visible.map((r, i) => (
              <View key={i} style={[s.row, i < visible.length - 1 && s.border, { justifyContent: 'space-between' }]}>
                <View style={{ flex: 1 }}>
                  <Text style={s.main}>{r.customer || r.supplier || '—'}</Text>
                  <Text style={s.sub}>{r.invoiceNumber || r.billNumber} · due {r.dueDate}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={s.amount}>{fmtK(r.outstanding)}</Text>
                  <Text style={[s.sub2, r.daysOverdue > 90 && { color: '#DC2626', fontWeight: '700' }]}>{r.daysOverdue > 0 ? `${r.daysOverdue}d overdue` : 'Current'}</Text>
                </View>
              </View>
            ))}
          </View>
        </>
      )}
    </ScrollView>
  );
}

/* ─────────────────────────── BUDGET vs ACTUAL ─────────────────────────── */
function BudgetTab({ tenantId }: { tenantId: string }) {
  const [budgets, setBudgets] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [variance, setVariance] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [loadingVariance, setLoadingVariance] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await gql<any>(`query($t:UUID!){budgets(tenantId:$t)}`, { t: tenantId });
      const list = d?.budgets || [];
      setBudgets(list);
      if (list.length && !selectedId) setSelectedId(list[0].id);
    } catch {} finally { setLoading(false); setRefreshing(false); }
  }, [tenantId, selectedId]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!selectedId) return;
    setLoadingVariance(true);
    gql<any>(`query($id:UUID!){budgetVariance(budgetId:$id)}`, { id: selectedId })
      .then(d => setVariance(d?.budgetVariance)).catch(() => {}).finally(() => setLoadingVariance(false));
  }, [selectedId]);

  if (loading) return <Loader />;
  const lines: any[] = variance?.lines || [];

  return (
    <ScrollView style={{ flex: 1 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} colors={[NAVY]} />}>
      {budgets.length === 0 ? <Empty msg="No budgets set up yet." /> : (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 12, gap: 8 }}>
            {budgets.map(b => (
              <TouchableOpacity key={b.id} onPress={() => setSelectedId(b.id)}
                style={[s.chip, selectedId === b.id && { backgroundColor: NAVY }]}>
                <Text style={[s.chipTxt, selectedId === b.id && { color: '#fff' }]}>{b.name}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {loadingVariance ? <Loader /> : !variance ? <Empty /> : (
            <>
              <Text style={s.sectionTitle}>{variance.budgetName} · {variance.startDate} → {variance.endDate}</Text>
              <View style={[s.card, { marginBottom: 32 }]}>
                {lines.length === 0 ? <Empty /> : lines.map((l, i) => {
                  const over = Number(l.variancePct) < -10;
                  return (
                    <View key={i} style={[s.row, i < lines.length - 1 && s.border, { flexDirection: 'column', alignItems: 'stretch' }]}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                        <Text style={s.main}>{l.accountName} ({l.accountCode})</Text>
                        <Text style={[s.sub2, { color: over ? '#DC2626' : '#16A34A', fontWeight: '700' }]}>{Number(l.variancePct).toFixed(1)}%</Text>
                      </View>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
                        <Text style={s.sub}>Budgeted {fmtK(l.budgeted)}</Text>
                        <Text style={s.sub}>Actual {fmtK(l.actual)}</Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            </>
          )}
        </>
      )}
    </ScrollView>
  );
}

/* ─────────────────────────── POSTING CENTER ─────────────────────────── */
// Same aggregated queue as the web app's Posting Center — draft journals,
// unposted invoices/bills, payroll not yet on the GL, depreciation batches
// pending approval, submitted expense claims, migration data awaiting
// review. Every "Post" call here hits the exact same mutation the web
// page uses — this never invents a shortcut posting path.
const POSTING_MUTATIONS: Record<string, { query: string; field: string }> = {
  postJournalEntry: { field: 'postJournalEntry', query: `mutation($entryId:UUID!){postJournalEntry(entryId:$entryId)}` },
  postSalesInvoice: { field: 'postSalesInvoice', query: `mutation($invoiceId:UUID!){postSalesInvoice(invoiceId:$invoiceId){ok error approvalPending}}` },
  approveSupplierBill: { field: 'approveSupplierBill', query: `mutation($billId:UUID!){approveSupplierBill(billId:$billId)}` },
  postPayrollRunToGl: { field: 'postPayrollRunToGl', query: `mutation($runId:UUID!){postPayrollRunToGl(runId:$runId){ok error accrualPosted disbursementPosted}}` },
  approveDepreciationBatch: { field: 'approveDepreciationBatch', query: `mutation($batchId:UUID!){approveDepreciationBatch(batchId:$batchId)}` },
  approveExpenseClaim: { field: 'approveExpenseClaim', query: `mutation($claimId:UUID!){approveExpenseClaim(claimId:$claimId)}` },
  bulkSetStagingApproval: { field: 'bulkSetStagingApproval', query: `mutation($projectId:UUID!,$entityType:String!,$approved:Boolean!){bulkSetStagingApproval(projectId:$projectId,entityType:$entityType,approved:$approved){ok error affected}}` },
  postTaxProvision: { field: 'postTaxProvision', query: `mutation($asOfDate:Date!){postTaxProvision(asOfDate:$asOfDate)}` },
};
const CATEGORY_LABEL: Record<string, string> = {
  journal_entry: 'Journal Entry', sales_invoice: 'Sales Invoice', supplier_bill: 'Supplier Bill',
  payroll_run: 'Payroll Run', depreciation_batch: 'Depreciation Batch', expense_claim: 'Expense Claim',
  migration_staging: 'Migration Data', tax_provision: 'Tax Provision',
};

function PostingCenterTab() {
  const [data, setData] = useState<{ items: any[]; totalCount: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [posting, setPosting] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    try {
      const d = await gql<any>(`query{postingCenterQueue}`, {});
      setData(d?.postingCenterQueue || { items: [], totalCount: 0 });
    } catch {} finally { setLoading(false); setRefreshing(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const post = async (item: any) => {
    const m = POSTING_MUTATIONS[item.mutation];
    if (!m) { Alert.alert('Not supported', 'Open this item on the web app to post it.'); return; }
    setPosting(p => ({ ...p, [item.id]: true }));
    try {
      const d = await gql<any>(m.query, item.mutationArgs);
      const res = d?.[m.field];
      if (res?.requiresApproval || res?.approvalPending) {
        Alert.alert('Sent for approval', 'This item needs sign-off before it can post.');
      } else if (res && res.ok === false) {
        throw new Error(res.error || 'Failed to post');
      } else if (res && res.journalPosted === false) {
        Alert.alert('Approved, but not posted', res.glError || 'The GL entry could not be created — check the period and accounts.');
      } else {
        Alert.alert('Posted', item.description);
      }
      await load();
    } catch (e: any) {
      Alert.alert('Failed to post', e.message || 'Something went wrong');
    } finally {
      setPosting(p => { const n = { ...p }; delete n[item.id]; return n; });
    }
  };

  if (loading) return <Loader />;
  const items = data?.items || [];

  return (
    <ScrollView style={{ flex: 1 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} colors={[NAVY]} />}>
      <View style={[s.card, { marginTop: 12, flexDirection: 'row', alignItems: 'center', paddingVertical: 14 }]}>
        <Ionicons name={items.length === 0 ? 'checkmark-circle' : 'download-outline'} size={28} color={items.length === 0 ? '#059669' : '#1565C0'} style={{ marginRight: 10 }} />
        <View style={{ flex: 1 }}>
          <Text style={s.main}>{items.length === 0 ? 'Nothing pending' : `${items.length} item${items.length !== 1 ? 's' : ''} pending`}</Text>
          <Text style={s.sub}>{items.length === 0 ? 'Everything across the app has been posted or approved.' : 'Every draft, unposted document and pending approval, in one place.'}</Text>
        </View>
      </View>

      {items.map((item: any) => (
        <View key={item.id} style={[s.card, { marginTop: 8, paddingVertical: 12 }]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text style={s.sub2}>{CATEGORY_LABEL[item.category] || item.category}</Text>
              <Text style={s.main}>{item.description}</Text>
              <Text style={s.sub}>
                {item.date ? new Date(item.date).toLocaleDateString('en-ZM', { day: '2-digit', month: 'short', year: 'numeric' }) : ''}
                {item.amount != null ? `  ·  ${cur()}${Number(item.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}` : ''}
              </Text>
            </View>
            <ActionBtn label={posting[item.id] ? 'Posting…' : 'Post'} onPress={() => post(item)} />
          </View>
        </View>
      ))}
      <View style={{ height: 32 }} />
    </ScrollView>
  );
}

function Loader() { return <View style={s.center}><ActivityIndicator size="large" color={NAVY} /></View>; }

function ActionBtn({ label, color = NAVY, onPress }: { label: string; color?: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={[s.actionBtn, { backgroundColor: color }]} onPress={onPress} activeOpacity={0.8}>
      <Text style={s.actionBtnTxt}>{label}</Text>
    </TouchableOpacity>
  );
}

/* ─────────────────────────── OVERVIEW ─────────────────────────── */
function OverviewTab({ tenantId }: { tenantId: string }) {
  const [dash, setDash] = useState<any>(null);
  const [cashFlow, setCashFlow] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [dData, cfData, eData] = await Promise.all([
        gql<any>(`query{accountingDashboard}`, {}),
        gql<any>(`query($t:UUID!){cashFlowTrend(tenantId:$t,months:6){month operating investing financing netCash}}`, { t: tenantId }),
        gql<any>(`query($t:UUID!){expenseBreakdown(tenantId:$t){name amount percent accountId accountCode}}`, { t: tenantId }),
      ]);
      setDash(dData?.accountingDashboard);
      setCashFlow(cfData?.cashFlowTrend || []);
      setExpenses(eData?.expenseBreakdown || []);
    } catch {} finally { setLoading(false); setRefreshing(false); }
  }, [tenantId]);

  useEffect(() => { load(); }, [load]);
  if (loading) return <Loader />;

  const d = typeof dash === 'string' ? JSON.parse(dash) : (dash || {});
  const maxBar = Math.max(...cashFlow.map(m => Math.max(Number(m.operating || 0), Number(m.investing || 0), Number(m.financing || 0))), 1);

  return (
    <ScrollView style={{ flex: 1 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} colors={[NAVY]} />}>
      {/* KPI cards */}
      <View style={s.kpiRow}>
        {[
          { label: 'Revenue', value: fmtK(d.totalRevenue ?? d.revenue), color: '#16A34A' },
          { label: 'Expenses', value: fmtK(d.totalExpenses ?? d.expenses), color: '#DC2626' },
          { label: 'Net Profit', value: fmtK(d.netProfit ?? d.profit), color: NAVY },
          { label: 'Cash Balance', value: fmtK(d.cashBalance ?? d.cash), color: GOLD },
        ].map(k => (
          <View key={k.label} style={s.kpi}>
            <Text style={s.kpiLabel}>{k.label}</Text>
            <Text style={[s.kpiValue, { color: k.color }]}>{k.value}</Text>
          </View>
        ))}
      </View>

      {/* AR/AP summary */}
      {(d.arBalance != null || d.apBalance != null) && (
        <View style={[s.card, { flexDirection: 'row', paddingVertical: 14 }]}>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={s.kpiLabel}>Accounts Receivable</Text>
            <Text style={[s.kpiValue, { color: '#1565C0', fontSize: 16 }]}>{fmtK(d.arBalance ?? d.receivables)}</Text>
          </View>
          <View style={{ width: 1, backgroundColor: '#E2E8F0' }} />
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={s.kpiLabel}>Accounts Payable</Text>
            <Text style={[s.kpiValue, { color: '#DC2626', fontSize: 16 }]}>{fmtK(d.apBalance ?? d.payables)}</Text>
          </View>
        </View>
      )}

      {/* Cash flow bars */}
      {cashFlow.length > 0 && (
        <>
          <Text style={s.sectionTitle}>Cash Flow (6 months)</Text>
          <View style={s.card}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 80, gap: 4, paddingVertical: 8 }}>
              {cashFlow.map((m, i) => {
                const opH = (Math.abs(Number(m.operating || 0)) / maxBar) * 64;
                const netH = (Math.abs(Number(m.netCash || 0)) / maxBar) * 64;
                const netPos = Number(m.netCash || 0) >= 0;
                return (
                  <View key={i} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 64 }}>
                      <View style={{ width: 6, height: Math.max(2, opH), backgroundColor: '#16A34A', borderRadius: 2 }} />
                      <View style={{ width: 6, height: Math.max(2, netH), backgroundColor: netPos ? '#1565C0' : '#DC2626', borderRadius: 2 }} />
                    </View>
                    <Text style={{ fontSize: 11, color: '#94A3B8', textAlign: 'center' }}>{m.month?.slice(0, 3)}</Text>
                  </View>
                );
              })}
            </View>
            <View style={{ flexDirection: 'row', gap: 16, paddingBottom: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <View style={{ width: 8, height: 8, backgroundColor: '#16A34A', borderRadius: 2 }} />
                <Text style={{ fontSize: 11, color: '#64748B' }}>Inflow</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <View style={{ width: 8, height: 8, backgroundColor: '#DC2626', borderRadius: 2 }} />
                <Text style={{ fontSize: 11, color: '#64748B' }}>Outflow</Text>
              </View>
            </View>
          </View>
        </>
      )}

      {/* Expense breakdown */}
      <Text style={s.sectionTitle}>Expense Breakdown</Text>
      <View style={[s.card, { marginBottom: 32 }]}>
        {expenses.length === 0 ? <Empty /> : expenses.slice(0, 8).map((e, i) => (
          <View key={i} style={[s.row, i < Math.min(expenses.length, 8) - 1 && s.border]}>
            <View style={{ flex: 1 }}>
              <Text style={s.main}>{e.name}</Text>
              {!!e.accountCode && <Text style={s.sub}>{e.accountCode}</Text>}
            </View>
            <Text style={s.amount}>{fmtK(e.amount)}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

/* ─────────────────────────── JOURNALS ─────────────────────────── */
function JournalsTab({ tenantId }: { tenantId: string }) {
  const { isAdmin, isAccountant } = useRole();
  const [entries, setEntries] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<any>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    date: today(), description: '',
    lines: [{ accountId: '', debit: '', credit: '', description: '' }],
  });

  const load = useCallback(async () => {
    try {
      const [jData, aData] = await Promise.all([
        gql<any>(`query{accountingJournalEntries}`, {}),
        gql<any>(`query{accountingAccounts}`, {}),
      ]);
      const rawEntries = jData?.accountingJournalEntries;
      setEntries(Array.isArray(rawEntries) ? rawEntries : (typeof rawEntries === 'string' ? JSON.parse(rawEntries) : []));
      const rawAccounts = aData?.accountingAccounts;
      setAccounts(Array.isArray(rawAccounts) ? rawAccounts : (typeof rawAccounts === 'string' ? JSON.parse(rawAccounts) : []));
    } catch {} finally { setLoading(false); }
  }, [tenantId]);

  useEffect(() => { load(); }, [load]);

  const setLine = (i: number, k: string, v: string) =>
    setForm(f => ({ ...f, lines: f.lines.map((l, j) => j === i ? { ...l, [k]: v } : l) }));

  const saveJournal = async () => {
    if (!form.description) { Alert.alert('Error', 'Description required'); return; }
    setSaving(true);
    try {
      const data = {
        date: form.date,
        description: form.description,
        lines: form.lines.map(l => ({
          accountId: l.accountId,
          debitAmount: parseFloat(l.debit) || 0,
          creditAmount: parseFloat(l.credit) || 0,
          description: l.description,
        })),
      };
      await act(`mutation($d:GenericScalar!){saveJournalEntry(inputJson:$d)}`, { d: data });
      setShowCreate(false);
      setForm({ date: today(), description: '', lines: [{ accountId: '', debit: '', credit: '', description: '' }] });
      load();
    } catch (e: any) { Alert.alert('Error', e.message); } finally { setSaving(false); }
  };

  const postJournal = async (journalId: string) => {
    try {
      await act(`mutation($id:UUID!){postJournalEntry(entryId:$id)}`, { id: journalId });
      setSelected(null); load();
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  if (loading) return <Loader />;
  return (
    <View style={{ flex: 1 }}>
      <ScrollView style={{ flex: 1 }}>
        <Text style={s.sectionTitle}>Journal Entries ({entries.length})</Text>
        <View style={[s.card, { marginBottom: 100 }]}>
          {entries.length === 0 ? <Empty msg="No journal entries" /> : entries.map((e, i) => (
            <TouchableOpacity key={e.id} style={[s.row, i < entries.length - 1 && s.border]} onPress={() => setSelected(e)} activeOpacity={0.7}>
              <View style={{ flex: 1 }}>
                <Text style={s.main}>{e.reference || 'JE'} · {e.date?.slice(0, 10)}</Text>
                <Text style={s.sub} numberOfLines={1}>{e.description}</Text>
                <Text style={s.sub2}>Dr: K{fmt(e.totalDebit)} · Cr: K{fmt(e.totalCredit)}</Text>
              </View>
              <StatusBadge status={e.status || 'draft'} />
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
      <FAB onPress={() => setShowCreate(true)} />

      {/* Detail modal */}
      <Modal visible={!!selected} animationType="slide" onRequestClose={() => setSelected(null)}>
        <SafeHeader style={s.modalHeader}>
          <Text style={s.modalTitle}>Journal Entry</Text>
          <TouchableOpacity onPress={() => setSelected(null)}><Text style={s.modalClose}>✕</Text></TouchableOpacity>
        </SafeHeader>
        {!!selected && (
          <ScrollView style={{ flex: 1, backgroundColor: '#F1F5F9' }}>
            <View style={[s.card, { marginTop: 12 }]}>
              {[
                ['Reference', selected.reference],
                ['Date', selected.date?.slice(0, 10)],
                ['Description', selected.description],
                ['Total Debit', `${cur()}${fmt(selected.totalDebit)}`],
                ['Total Credit', `${cur()}${fmt(selected.totalCredit)}`],
                ['Status', selected.status],
                ['Posted By', selected.postedBy ? `${selected.postedBy.firstName} ${selected.postedBy.lastName}` : null],
              ].filter(([, v]) => v).map(([l, v]) => (
                <View key={l} style={[s.detailRow, { borderBottomWidth: 1, borderBottomColor: '#F1F5F9' }]}>
                  <Text style={s.detailLabel}>{l}</Text>
                  <Text style={s.detailValue}>{v}</Text>
                </View>
              ))}
            </View>
            {(isAdmin || isAccountant) && selected.status === 'draft' && (
              <View style={s.actionRow}>
                <ActionBtn label="Post Journal" color="#16A34A" onPress={() => postJournal(selected.id)} />
              </View>
            )}
          </ScrollView>
        )}
      </Modal>

      {/* Create journal modal */}
      <FormModal visible={showCreate} title="New Journal Entry" onClose={() => setShowCreate(false)} onSubmit={saveJournal} submitting={saving}>
        <Section title="Entry Details" />
        <Field label="Date" value={form.date} onChangeText={v => setForm(f => ({ ...f, date: v }))} required placeholder="YYYY-MM-DD" />
        <Field label="Description" value={form.description} onChangeText={v => setForm(f => ({ ...f, description: v }))} required multiline />
        <Section title="Line Items" />
        {form.lines.map((line, i) => (
          <View key={i} style={s.lineItem}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
              <Text style={{ fontSize: 12, fontWeight: '600', color: '#64748B' }}>Line {i + 1}</Text>
              {form.lines.length > 1 && (
                <TouchableOpacity onPress={() => setForm(f => ({ ...f, lines: f.lines.filter((_, j) => j !== i) }))}>
                  <Text style={{ color: '#DC2626', fontSize: 13 }}>Remove</Text>
                </TouchableOpacity>
              )}
            </View>
            <SelectField
              label="Account"
              value={line.accountId}
              onChange={v => setLine(i, 'accountId', v)}
              options={accounts.map(a => ({ label: `${a.code} – ${a.name}`, value: a.id }))}
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><Field label="Debit" value={line.debit} onChangeText={v => setLine(i, 'debit', v)} keyboardType="decimal-pad" placeholder="0.00" /></View>
              <View style={{ flex: 1 }}><Field label="Credit" value={line.credit} onChangeText={v => setLine(i, 'credit', v)} keyboardType="decimal-pad" placeholder="0.00" /></View>
            </View>
            <Field label="Line Description" value={line.description} onChangeText={v => setLine(i, 'description', v)} placeholder="Optional" />
          </View>
        ))}
        <TouchableOpacity style={s.addLineBtn} onPress={() => setForm(f => ({ ...f, lines: [...f.lines, { accountId: '', debit: '', credit: '', description: '' }] }))}>
          <Text style={s.addLineTxt}>+ Add Line</Text>
        </TouchableOpacity>
      </FormModal>
    </View>
  );
}

/* ─────────────────────────── PAYMENTS ─────────────────────────── */
function PaymentsTab({ tenantId }: { tenantId: string }) {
  const [customerPayments, setCustomerPayments] = useState<any[]>([]);
  const [supplierPayments, setSupplierPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<'customer' | 'supplier'>('customer');
  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ customerId: '', amount: '', date: today(), method: 'cash', reference: '' });
  const [customers, setCustomers] = useState<{ id: string; name: string }[]>([]);

  const load = useCallback(async () => {
    try {
      const [cpData, spData, cuData] = await Promise.all([
        gql<any>(`query($t:UUID!){customerPayments(tenantId:$t)}`, { t: tenantId }),
        gql<any>(`query($t:UUID!){supplierBills(tenantId:$t)}`, { t: tenantId }),
        gql<any>(`query($t:UUID!){customers(tenantId:$t,limit:200){id name}}`, { t: tenantId }).catch(() => null),
      ]);
      setCustomers(cuData?.customers || []);
      setCustomerPayments((cpData?.customerPayments || []).map((p: any) => ({
        ...p, date: p.paymentDate, paymentMethod: p.method,
      })));
      // only what has actually been paid on each bill
      setSupplierPayments((spData?.supplierBills || []).filter((b: any) => Number(b.amountPaid) > 0).map((b: any) => ({
        id: b.id, supplierName: b.supplier, reference: b.billNumber, amount: b.amountPaid, date: b.billDate,
      })));
    } catch {} finally { setLoading(false); }
  }, [tenantId]);

  useEffect(() => { load(); }, [load]);

  const recordPayment = async () => {
    if (!form.customerId || !form.amount) { Alert.alert('Error', 'Choose the customer and enter the amount'); return; }
    setSaving(true);
    try {
      await act(
        `mutation($t:UUID!,$cid:UUID!,$d:Date!,$a:Float!,$m:String,$r:String,$cur:String){recordCustomerPayment(tenantId:$t,customerId:$cid,paymentDate:$d,amount:$a,method:$m,reference:$r,currency:$cur)}`,
        { t: tenantId, cid: form.customerId, d: form.date, a: parseFloat(form.amount), m: form.method, r: form.reference, cur: getCurrency() }
      );
      setShowCreate(false);
      setForm({ customerId: '', amount: '', date: today(), method: 'cash', reference: '' });
      load();
    } catch (e: any) { Alert.alert('Error', e.message); } finally { setSaving(false); }
  };

  if (loading) return <Loader />;

  const list = view === 'customer' ? customerPayments : supplierPayments;
  const total = list.reduce((s, p) => s + Number(p.amount || 0), 0);

  return (
    <View style={{ flex: 1 }}>
      {/* Toggle chips */}
      <View style={{ flexDirection: 'row', paddingHorizontal: 16, paddingTop: 12, gap: 8 }}>
        {(['customer', 'supplier'] as const).map(v => (
          <TouchableOpacity key={v} onPress={() => setView(v)}
            style={[s.chip, view === v && { backgroundColor: NAVY }]}>
            <Text style={[s.chipTxt, view === v && { color: '#fff' }]}>{v === 'customer' ? 'Customer' : 'Supplier'}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={s.kpiRow}>
        <View style={s.kpi}>
          <Text style={s.kpiLabel}>{view === 'customer' ? 'Total Received' : 'Total Paid'}</Text>
          <Text style={[s.kpiValue, { color: view === 'customer' ? '#16A34A' : '#DC2626' }]}>{fmtK(total)}</Text>
        </View>
        <View style={s.kpi}>
          <Text style={s.kpiLabel}>Transactions</Text>
          <Text style={s.kpiValue}>{list.length}</Text>
        </View>
      </View>

      <ScrollView style={{ flex: 1 }}>
        <Text style={s.sectionTitle}>{view === 'customer' ? 'Customer' : 'Supplier'} Payments ({list.length})</Text>
        <View style={[s.card, { marginBottom: 100 }]}>
          {list.length === 0 ? <Empty msg="No payments" /> : list.map((p, i) => (
            <View key={p.id} style={[s.row, i < list.length - 1 && s.border]}>
              <View style={{ flex: 1 }}>
                <Text style={s.main}>{p.customerName || p.supplierName || 'Unknown'}</Text>
                <Text style={s.sub}>{p.reference} · {p.date?.slice(0, 10)}</Text>
                {!!p.paymentMethod && <Text style={s.sub2}>{p.paymentMethod}</Text>}
              </View>
              <Text style={[s.amount, { color: view === 'customer' ? '#16A34A' : '#DC2626' }]}>{cur()}{fmt(p.amount)}</Text>
            </View>
          ))}
        </View>
      </ScrollView>

      {view === 'customer' && <FAB onPress={() => setShowCreate(true)} />}

      <FormModal visible={showCreate} title="Record Customer Payment" onClose={() => setShowCreate(false)} onSubmit={recordPayment} submitting={saving}>
        <PickField label="Customer" value={form.customerId} items={customers} onPick={(id: string) => setForm(f => ({ ...f, customerId: id }))} />
        <Field label="Amount" value={form.amount} onChangeText={v => setForm(f => ({ ...f, amount: v }))} keyboardType="decimal-pad" required />
        <Field label="Payment Date" value={form.date} onChangeText={v => setForm(f => ({ ...f, date: v }))} placeholder="YYYY-MM-DD" required />
        <SelectField label="Method" value={form.method} onChange={v => setForm(f => ({ ...f, method: v }))} options={[
          { label: 'Cash', value: 'cash' },
          { label: 'Bank Transfer', value: 'bank_transfer' },
          { label: 'Cheque', value: 'cheque' },
          { label: 'Mobile Money', value: 'mobile_money' },
        ]} />
        <Field label="Reference" value={form.reference} onChangeText={v => setForm(f => ({ ...f, reference: v }))} placeholder="Ref / receipt number" />
      </FormModal>
    </View>
  );
}

/* ─────────────────────────── EXPENSE CLAIMS ─────────────────────────── */
function ExpenseClaimsTab({ tenantId }: { tenantId: string }) {
  const { isAdmin } = useRole();
  const [claims, setClaims] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<any>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ employeeId: '', description: '', amount: '', category: '', date: today(), receipt: '' });
  const [people, setPeople] = useState<{ id: string; firstName: string; lastName: string }[]>([]);
  const [codes, setCodes] = useState<{ label: string; value: string }[]>([]);

  const load = useCallback(async () => {
    try {
      const d = await gql<any>(`query($t:UUID!){expenseClaims(tenantId:$t,limit:100)}`, { t: tenantId });
      setClaims((d?.expenseClaims || []).map((c: any) => ({ ...c, date: c.claimDate, receiptRef: c.claimNumber })));
    } catch {} finally { setLoading(false); }
  }, [tenantId]);

  useEffect(() => { load(); }, [load]);

  // for the new claim form; a person without access to these lists simply sees them empty
  useEffect(() => {
    if (!showCreate) return;
    gql<any>(`query($t:UUID!){employees(tenantId:$t,limit:200){id firstName lastName}}`, { t: tenantId }).then(d => setPeople(d?.employees || [])).catch(() => {});
    gql<any>(`query{accountingAccounts}`, {}).then(d => setCodes((d?.accountingAccounts || []).filter((a: any) => a.accountType === 'expense' && a.isActive)
      .map((a: any) => ({ label: `${a.code} ${a.name}`, value: a.code })))).catch(() => {});
  }, [showCreate, tenantId]);

  const submit = async () => {
    if (!form.employeeId || !form.description || !form.amount) { Alert.alert('Error', 'Choose the employee, and enter what it was for and the amount'); return; }
    setSaving(true);
    try {
      await act(
        `mutation($t:UUID!,$e:UUID!,$p:String!,$d:Date!,$lines:GenericScalar!){submitExpenseClaim(tenantId:$t,employeeId:$e,purpose:$p,claimDate:$d,lines:$lines)}`,
        { t: tenantId, e: form.employeeId, p: form.description, d: form.date,
          lines: [{ date: form.date, description: form.description, amount: parseFloat(form.amount), expenseAccountCode: form.category, receiptReference: form.receipt }] }
      );
      setShowCreate(false);
      setForm({ employeeId: '', description: '', amount: '', category: '', date: today(), receipt: '' });
      load();
    } catch (e: any) { Alert.alert('Error', e.message); } finally { setSaving(false); }
  };

  const approve = async (claimId: string) => {
    try {
      await act(`mutation($id:UUID!){approveExpenseClaim(claimId:$id)}`, { id: claimId });
      setSelected(null); load();
    } catch (e: any) { Alert.alert('Not approved', e.message); }
  };

  if (loading) return <Loader />;

  const pending = claims.filter(c => c.status?.toLowerCase() === 'submitted').length;
  const total = claims.reduce((s, c) => s + Number(c.amount || 0), 0);

  return (
    <View style={{ flex: 1 }}>
      <View style={s.kpiRow}>
        <View style={s.kpi}>
          <Text style={s.kpiLabel}>Total Claims</Text>
          <Text style={s.kpiValue}>{fmtK(total)}</Text>
        </View>
        <View style={s.kpi}>
          <Text style={s.kpiLabel}>Pending</Text>
          <Text style={[s.kpiValue, { color: '#D97706' }]}>{pending}</Text>
        </View>
      </View>
      <ScrollView style={{ flex: 1 }}>
        <Text style={s.sectionTitle}>Expense Claims ({claims.length})</Text>
        <View style={[s.card, { marginBottom: 100 }]}>
          {claims.length === 0 ? <Empty msg="No expense claims" /> : claims.map((c, i) => (
            <TouchableOpacity key={c.id} style={[s.row, i < claims.length - 1 && s.border]} onPress={() => setSelected(c)} activeOpacity={0.7}>
              <View style={{ flex: 1 }}>
                <Text style={s.main}>{c.description}</Text>
                <Text style={s.sub}>{c.employeeName} · {c.date?.slice(0, 10)}</Text>
                {!!c.category && <Text style={s.sub2}>{c.category}</Text>}
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={s.amount}>{cur()}{fmt(c.amount)}</Text>
                <View style={{ marginTop: 4 }}><StatusBadge status={c.status} /></View>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
      <FAB onPress={() => setShowCreate(true)} />

      <Modal visible={!!selected} animationType="slide" onRequestClose={() => setSelected(null)}>
        <SafeHeader style={s.modalHeader}>
          <Text style={s.modalTitle}>Expense Claim</Text>
          <TouchableOpacity onPress={() => setSelected(null)}><Text style={s.modalClose}>✕</Text></TouchableOpacity>
        </SafeHeader>
        {!!selected && (
          <ScrollView style={{ flex: 1, backgroundColor: '#F1F5F9' }}>
            <View style={[s.card, { marginTop: 12 }]}>
              {[
                ['Description', selected.description],
                ['Employee', selected.employeeName],
                ['Amount', `${cur()}${fmt(selected.amount)}`],
                ['Category', selected.category],
                ['Date', selected.date?.slice(0, 10)],
                ['Claim number', selected.receiptRef],
                ['Status', selected.status],
              ].filter(([, v]) => v).map(([l, v]) => (
                <View key={l} style={[s.detailRow, { borderBottomWidth: 1, borderBottomColor: '#F1F5F9' }]}>
                  <Text style={s.detailLabel}>{l}</Text>
                  <Text style={s.detailValue}>{v}</Text>
                </View>
              ))}
            </View>
            {isAdmin && selected.status?.toLowerCase() === 'submitted' && (
              <View style={s.actionRow}>
                <ActionBtn label="Approve" color="#16A34A" onPress={() => approve(selected.id)} />
              </View>
            )}
          </ScrollView>
        )}
      </Modal>

      <FormModal visible={showCreate} title="Submit Expense Claim" onClose={() => setShowCreate(false)} onSubmit={submit} submitting={saving}>
        <PickField label="Employee claiming" value={form.employeeId} items={people.map(p => ({ id: p.id, name: `${p.firstName} ${p.lastName}` }))} onPick={(id: string) => setForm(f => ({ ...f, employeeId: id }))} />
        <Field label="What it was for" value={form.description} onChangeText={v => setForm(f => ({ ...f, description: v }))} required multiline />
        <Field label="Amount" value={form.amount} onChangeText={v => setForm(f => ({ ...f, amount: v }))} keyboardType="decimal-pad" required />
        <SelectField label="Expense account" value={form.category} onChange={v => setForm(f => ({ ...f, category: v }))} options={codes} />
        <Field label="Date" value={form.date} onChangeText={v => setForm(f => ({ ...f, date: v }))} placeholder="YYYY-MM-DD" required />
        <Field label="Receipt Reference" value={form.receipt} onChangeText={v => setForm(f => ({ ...f, receipt: v }))} placeholder="Receipt / invoice number" />
      </FormModal>

    </View>
  );
}

/* ─────────────────────────── PETTY CASH ─────────────────────────── */
function PettyCashTab({ tenantId }: { tenantId: string }) {
  const [floats, setFloats] = useState<any[]>([]);
  const [vouchers, setVouchers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedFloat, setSelectedFloat] = useState<any>(null);
  const [showVoucher, setShowVoucher] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ amount: '', payee: '', description: '', category: '', date: today() });
  const [codes, setCodes] = useState<{ label: string; value: string }[]>([]);

  const load = useCallback(async () => {
    try {
      const [fData, vData] = await Promise.all([
        gql<any>(`query($t:UUID!){pettyCashFloats(tenantId:$t)}`, { t: tenantId }),
        gql<any>(`query($t:UUID!){pettyCashVouchers(tenantId:$t)}`, { t: tenantId }),
      ]);
      setFloats((fData?.pettyCashFloats || []).map((x: any) => ({ ...x, balance: x.currentBalance, currency: getCurrency() })));
      setVouchers((vData?.pettyCashVouchers || []).map((v: any) => ({ ...v, description: `${v.purpose}${v.payee ? ' — ' + v.payee : ''}`, date: v.voucherDate, category: v.expenseAccount })));
      gql<any>(`query{accountingAccounts}`, {}).then(d => setCodes((d?.accountingAccounts || []).filter((a: any) => a.accountType === 'expense' && a.isActive)
        .map((a: any) => ({ label: `${a.code} ${a.name}`, value: a.code })))).catch(() => {});
    } catch {} finally { setLoading(false); }
  }, [tenantId]);

  useEffect(() => { load(); }, [load]);

  const postVoucher = async () => {
    if (!form.amount || !form.payee || !form.description) { Alert.alert('Error', 'Enter who was paid, what for and the amount'); return; }
    setSaving(true);
    try {
      await act(
        `mutation($t:UUID!,$f:UUID!,$payee:String!,$p:String!,$a:Float!,$d:Date!,$c:String){postPettyCashVoucher(tenantId:$t,floatId:$f,payee:$payee,purpose:$p,amount:$a,voucherDate:$d,expenseAccountCode:$c)}`,
        { t: tenantId, f: selectedFloat?.id, payee: form.payee, p: form.description, a: parseFloat(form.amount), d: form.date, c: form.category || null }
      );
      setShowVoucher(false);
      setForm({ amount: '', payee: '', description: '', category: '', date: today() });
      load();
    } catch (e: any) { Alert.alert('Error', e.message); } finally { setSaving(false); }
  };

  if (loading) return <Loader />;

  const filteredVouchers = selectedFloat
    ? vouchers.filter(v => v.floatId === selectedFloat.id || v.floatName === selectedFloat.name)
    : vouchers;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView style={{ flex: 1 }}>
        <Text style={s.sectionTitle}>Cash Floats</Text>
        <View style={s.card}>
          {floats.length === 0 ? <Empty msg="No floats configured" /> : floats.map((f, i) => (
            <TouchableOpacity
              key={f.id}
              style={[s.row, i < floats.length - 1 && s.border, selectedFloat?.id === f.id && { backgroundColor: NAVY + '08' }]}
              onPress={() => setSelectedFloat(selectedFloat?.id === f.id ? null : f)}
              activeOpacity={0.7}
            >
              <View style={{ flex: 1 }}>
                <Text style={s.main}>{f.name}</Text>
                {!!f.custodian && <Text style={s.sub}>Custodian: {f.custodian}</Text>}
              </View>
              <Text style={s.amount}>{f.currency} {Number(f.balance).toLocaleString()}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={s.sectionTitle}>
          Vouchers {selectedFloat ? `— ${selectedFloat.name}` : '(All Floats)'}
        </Text>
        <View style={[s.card, { marginBottom: selectedFloat ? 100 : 32 }]}>
          {filteredVouchers.length === 0 ? <Empty msg="No vouchers" /> : filteredVouchers.slice(0, 40).map((v, i) => (
            <View key={v.id} style={[s.row, i < Math.min(filteredVouchers.length, 40) - 1 && s.border]}>
              <View style={{ flex: 1 }}>
                <Text style={s.main}>{v.description}</Text>
                <Text style={s.sub}>{v.date?.slice(0, 10)}{v.category ? ` · ${v.category}` : ''}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[s.amount, { color: '#DC2626' }]}>{cur()}{fmt(v.amount)}</Text>
                <View style={{ marginTop: 4 }}><StatusBadge status={v.status} /></View>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>

      {!!selectedFloat && <FAB onPress={() => setShowVoucher(true)} />}

      <FormModal visible={showVoucher} title={`New Voucher — ${selectedFloat?.name}`} onClose={() => setShowVoucher(false)} onSubmit={postVoucher} submitting={saving}>
        <Field label="Amount" value={form.amount} onChangeText={v => setForm(f => ({ ...f, amount: v }))} keyboardType="decimal-pad" required />
        <Field label="Paid to" value={form.payee} onChangeText={v => setForm(f => ({ ...f, payee: v }))} required />
        <Field label="What it was for" value={form.description} onChangeText={v => setForm(f => ({ ...f, description: v }))} required multiline />
        <SelectField label="Expense account" value={form.category} onChange={v => setForm(f => ({ ...f, category: v }))} options={codes} />
        <Field label="Date" value={form.date} onChangeText={v => setForm(f => ({ ...f, date: v }))} placeholder="YYYY-MM-DD" required />
      </FormModal>
    </View>
  );
}

/* ─────────────────────────── BANK REC ─────────────────────────── */
function BankRecTab({ tenantId }: { tenantId: string }) {
  const [accounts, setAccounts] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [statement, setStatement] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [txLoading, setTxLoading] = useState(false);
  const [selectedAccount, setSelectedAccount] = useState<any>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const d = await gql<any>(`query($t:UUID!){bankAccounts(tenantId:$t)}`, { t: tenantId });
        setAccounts(d?.bankAccounts || []);
      } catch (e: any) { setError(e?.message || 'The bank accounts could not be read.'); } finally { setLoading(false); }
    })();
  }, [tenantId]);

  const selectAccount = async (acct: any) => {
    setSelectedAccount(acct); setStatement(null); setTransactions([]); setError('');
    setTxLoading(true);
    try {
      const st = await gql<any>(`query($a:UUID!){bankStatements(bankAccountId:$a)}`, { a: acct.id });
      const latest = (st?.bankStatements || [])[0];
      setStatement(latest || null);
      if (latest) {
        const d = await gql<any>(`query($s:UUID!){bankTransactions(statementId:$s)}`, { s: latest.id });
        setTransactions(d?.bankTransactions || []);
      }
    } catch (e: any) { setError(e?.message || 'The statement could not be read.'); } finally { setTxLoading(false); }
  };

  if (loading) return <Loader />;

  const unreconciled = transactions.filter(tx => !tx.isReconciled);

  return (
    <ScrollView style={{ flex: 1 }}>
      {!!error && <Text style={[s.sub, { color: '#B91C1C', margin: 16 }]}>{error}</Text>}
      <Text style={s.sectionTitle}>Bank Accounts</Text>
      <View style={s.card}>
        {accounts.length === 0 ? <Empty msg="No bank accounts" /> : accounts.map((a, i) => (
          <TouchableOpacity key={a.id} style={[s.row, i < accounts.length - 1 && s.border, selectedAccount?.id === a.id && { backgroundColor: NAVY + '08' }]} onPress={() => selectAccount(a)} activeOpacity={0.7}>
            <View style={{ flex: 1 }}>
              <Text style={s.main}>{a.name}</Text>
              <Text style={s.sub}>{[a.bankName, a.accountNumber].filter(Boolean).join(' · ')}</Text>
              {!!a.lastReconciledDate && <Text style={s.sub2}>Last reconciled: {a.lastReconciledDate}</Text>}
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={s.amount}>{cur()}{fmt(a.statementBalance)}</Text>
              <Text style={s.sub2}>statement</Text>
            </View>
          </TouchableOpacity>
        ))}
      </View>

      {selectedAccount && (txLoading ? <Loader /> : !statement ? <Text style={[s.sub, { margin: 16 }]}>No bank statement has been imported for this account. Import one on the website.</Text> : (
        <>
          <Text style={s.sectionTitle}>Statement of {statement.statementDate}: still unmatched ({unreconciled.length})</Text>
          <View style={[s.card, { marginBottom: 8 }]}>
            {unreconciled.length === 0 ? <Empty msg="All transactions are matched" /> : unreconciled.slice(0, 50).map((tx, i) => (
              <View key={tx.id} style={[s.row, i < Math.min(unreconciled.length, 50) - 1 && s.border]}>
                <View style={{ flex: 1 }}>
                  <Text style={s.main}>{tx.description}</Text>
                  <Text style={s.sub}>{tx.transactionDate}{tx.reference ? ` · ${tx.reference}` : ''}</Text>
                </View>
                <Text style={[s.amount, { color: Number(tx.credit) > 0 ? '#16A34A' : '#DC2626' }]}>
                  {Number(tx.credit) > 0 ? '+' : '-'}{cur()}{fmt(Number(tx.credit) > 0 ? tx.credit : tx.debit)}
                </Text>
              </View>
            ))}
          </View>
          <Text style={[s.sub, { marginHorizontal: 16, marginBottom: 32 }]}>Match these and finish the reconciliation on the website.</Text>
        </>
      ))}
    </ScrollView>
  );
}

/* ─────────────────────────── REPORTS ─────────────────────────── */
function ReportsTab({ tenantId }: { tenantId: string }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [fromDate, setFromDate] = useState(new Date().getFullYear() + '-01-01');
  const [toDate, setToDate] = useState(today());
  const [asOf, setAsOf] = useState(today());

  const fetchReport = async (type: string) => {
    setSelected(type); setLoading(true); setData(null);
    try {
      const reportType = type === 'trial_balance' ? 'trial_balance' : type === 'pl' ? 'income_statement' : 'balance_sheet';
      const d = await gql<any>(
        `query($type:String!,$f:String,$to:String){financialReport(reportType:$type,startDate:$f,endDate:$to)}`,
        { type: reportType, f: fromDate, to: toDate }
      );
      const raw = d?.financialReport;
      setData(typeof raw === 'string' ? JSON.parse(raw) : raw);
    } catch (e: any) { Alert.alert('Report not available', e.message); } finally { setLoading(false); }
  };

  const REPORTS = [
    { key: 'trial_balance', label: 'Trial Balance', icon: 'scale-outline', desc: 'Debit/credit totals by account' },
    { key: 'pl', label: 'Profit & Loss', icon: 'trending-up-outline', desc: 'Revenue, expenses, net profit' },
    { key: 'balance_sheet', label: 'Balance Sheet', icon: 'business-outline', desc: 'Assets, liabilities, equity' },
  ];

  return (
    <ScrollView style={{ flex: 1 }}>
      {/* Date range inputs */}
      <View style={[s.card, { marginTop: 12 }]}>
        <Text style={[s.sub, { marginBottom: 8, fontWeight: '600' }]}>Report Period</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}><Field label="From" value={fromDate} onChangeText={setFromDate} placeholder="YYYY-MM-DD" /></View>
          <View style={{ flex: 1 }}><Field label="To / As Of" value={toDate} onChangeText={v => { setToDate(v); setAsOf(v); }} placeholder="YYYY-MM-DD" /></View>
        </View>
      </View>

      <Text style={s.sectionTitle}>Financial Reports</Text>
      <View style={s.card}>
        {REPORTS.map((r, i) => (
          <TouchableOpacity key={r.key} style={[s.row, i < REPORTS.length - 1 && s.border, { gap: 12 }]} onPress={() => fetchReport(r.key)} activeOpacity={0.7}>
            <Ionicons name={r.icon as any} size={24} color="#1565C0" />
            <View style={{ flex: 1 }}>
              <Text style={s.main}>{r.label}</Text>
              <Text style={s.sub}>{r.desc}</Text>
            </View>
            <Text style={{ color: GOLD, fontSize: 18, fontWeight: '700' }}>›</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Report results */}
      {!!selected && (
        <>
          <Text style={s.sectionTitle}>{REPORTS.find(r => r.key === selected)?.label}</Text>
          {loading ? <Loader /> : data ? (
            <>
              <View style={[s.card, { marginBottom: 8 }]}>
                {(selected === 'trial_balance'
                  ? [['Total debits', data.summary?.totalDebits], ['Total credits', data.summary?.totalCredits]]
                  : selected === 'pl'
                    ? [['Revenue', data.summary?.totalRevenue], ['Expenses', data.summary?.totalExpenses], ['Net profit', data.summary?.netIncome]]
                    : [['Total liabilities', data.summary?.totalLiabilities], ['Total equity and liabilities', data.summary?.totalEquityAndLiabilities]]
                ).map(([l, v]) => (
                  <View key={l as string} style={[s.detailRow, { borderBottomWidth: 1, borderBottomColor: '#F1F5F9' }]}>
                    <Text style={[s.detailLabel, { fontWeight: '800' }]}>{l}</Text>
                    <Text style={s.detailValue}>{fmtK(v)}</Text>
                  </View>
                ))}
                {(data.rows || []).map((a: any, i: number) => (
                  <View key={`${a.code}-${i}`}>
                    {a.section && a.section !== data.rows[i - 1]?.section && <Text style={[s.sub, { fontWeight: '800', marginTop: 10, paddingHorizontal: 12 }]}>{a.section}</Text>}
                    <View style={[s.row, s.border]}>
                      <Text style={[s.sub, { flex: 2 }]}>{a.code} {a.name}</Text>
                      <Text style={[s.sub, { flex: 1, textAlign: 'right' }]}>
                        {selected === 'trial_balance' ? (a.debit ? `Dr ${fmt(a.debit)}` : `Cr ${fmt(a.credit)}`) : fmt(a.amount)}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
              <View style={{ marginHorizontal: 16, marginBottom: 32 }}>
                <ActionBtn label="Export Report" color={GOLD} onPress={() => Alert.alert('Export', 'Use the web app to export reports to PDF or Excel.')} />
              </View>
            </>
          ) : <Empty msg="No data returned" />}
        </>
      )}
    </ScrollView>
  );
}

/* ─────────────────────────── TREASURY ─────────────────────────── */
function TreasuryTab({ tenantId }: { tenantId: string }) {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await gql<any>(`query($t:UUID!){cashPosition(tenantId:$t)}`, { t: tenantId });
      setData(d?.cashPosition || null); setError('');
    } catch (e: any) { setError(e?.message || 'The cash position could not be read.'); } finally { setLoading(false); setRefreshing(false); }
  }, [tenantId]);
  useEffect(() => { load(); }, [load]);

  if (loading) return <Loader />;
  return (
    <ScrollView style={{ flex: 1 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} colors={[NAVY]} />}>
      <Text style={s.sectionTitle}>Cash position{data?.asOf ? ` on ${data.asOf}` : ''}</Text>
      {!!error && <Text style={[s.sub, { color: '#B91C1C', margin: 16 }]}>{error}</Text>}
      {!data ? !error && <Empty msg="No treasury data available." /> : (
        <>
          <View style={[s.kpiRow, { flexWrap: 'wrap' }]}>
            {[
              { label: 'All cash in the books', value: data.totals?.cash },
              { label: 'In the bank', value: data.totals?.bank },
              { label: 'Petty cash', value: data.totals?.petty },
              { label: 'After the next 7 days', value: data.position?.afterNext7Days },
            ].map(k => (
              <View key={k.label} style={[s.kpi, { minWidth: '45%' }]}>
                <Text style={s.kpiLabel}>{k.label}</Text>
                <Text style={s.kpiValue}>{fmtK(k.value)}</Text>
              </View>
            ))}
          </View>
          <View style={[s.card, { marginTop: 12, marginBottom: 32 }]}>
            {(data.alerts || []).map((a: any, i: number) => (
              <View key={i} style={[{ paddingVertical: 10, paddingHorizontal: 12 }, i < data.alerts.length - 1 && s.border]}>
                <Text style={[s.sub, a.level === 'bad' && { color: '#B91C1C' }, a.level === 'watch' && { color: '#B45309' }, a.level === 'good' && { color: '#15803D' }]}>{a.text}</Text>
              </View>
            ))}
          </View>
        </>
      )}
    </ScrollView>
  );
}

/* ─────────────────────────── FINANCE MANAGER ─────────────────────────── */
function FinanceManagerTab({ tenantId }: { tenantId: string }) {
  const [periods, setPeriods] = useState<any[]>([]);
  const [periodId, setPeriodId] = useState('');
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    gql<any>(`query{accountingPeriods}`, {}).then(d => {
      const all: any[] = d?.accountingPeriods || [];
      setPeriods(all);
      // the period that holds today, else the latest that has started
      const now = today();
      const pick = all.find(p => p.startDate <= now && p.endDate >= now) || [...all].reverse().find(p => p.startDate <= now) || all[0];
      if (pick) setPeriodId(pick.id); else setLoading(false);
    }).catch((e: any) => { setError(e?.message || 'The periods could not be read.'); setLoading(false); });
  }, [tenantId]);

  useEffect(() => {
    if (!periodId) return;
    setLoading(true); setError('');
    gql<any>(`query($t:UUID!,$p:UUID!){closeCockpit(tenantId:$t,periodId:$p)}`, { t: tenantId, p: periodId })
      .then(d => setData(d?.closeCockpit || null))
      .catch((e: any) => { setData(null); setError(e?.message || 'The checklist could not be read.'); })
      .finally(() => setLoading(false));
  }, [tenantId, periodId]);

  const rows: any[] = [...(data?.checks || []), ...(data?.tasks || []).map((t: any) => ({ ...t, status: t.done ? 'ok' : 'attention' }))];
  return (
    <ScrollView style={{ flex: 1 }}>
      <Text style={s.sectionTitle}>Month-end close</Text>
      {periods.length > 0 && <View style={{ paddingHorizontal: 16 }}><PickField label="Period" value={periodId} items={periods.map(p => ({ id: p.id, name: `${p.name} (${p.fiscalYearName})` }))} onPick={setPeriodId} /></View>}
      {!!error && <Text style={[s.sub, { color: '#B91C1C', margin: 16 }]}>{error}</Text>}
      {loading ? <Loader /> : !data ? !error && <Empty msg="Set up your accounting periods on the website first." /> : (
        <View style={[s.card, { marginBottom: 32 }]}>
          {!!data.headline && <Text style={[s.main, { padding: 12 }]}>{data.headline}</Text>}
          {rows.map((item, i) => (
            <View key={item.key || item.id} style={[s.row, i < rows.length - 1 && s.border]}>
              <View style={{ flex: 1 }}>
                <Text style={s.main}>{item.title || item.label}</Text>
                {!!(item.detail || item.note) && <Text style={s.sub}>{item.detail || item.note}</Text>}
                {!!item.signedOffBy && <Text style={s.sub2}>Signed off by {item.signedOffBy}</Text>}
              </View>
              <StatusBadge status={item.signedOffAt ? 'done' : item.status === 'ok' ? 'done' : item.status} />
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

/* ─────────────────────────── COSTING ─────────────────────────── */
function CostingTab({ tenantId }: { tenantId: string }) {
  const [centres, setCentres] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await gql<any>(`query($t:UUID!){costCenters(tenantId:$t)}`, { t: tenantId }).catch(() => ({}));
      setCentres(d?.costCenters || []);
    } catch {} finally { setLoading(false); setRefreshing(false); }
  }, [tenantId]);
  useEffect(() => { load(); }, [load]);

  if (loading) return <Loader />;
  return (
    <ScrollView style={{ flex: 1 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} colors={[NAVY]} />}>
      <Text style={s.sectionTitle}>Cost Centres ({centres.length})</Text>
      {centres.length === 0 ? <Empty msg="No cost centres configured." /> : (
        <View style={[s.card, { marginBottom: 32 }]}>
          {centres.map((c, i) => (
            <View key={c.id} style={[{ paddingVertical: 12 }, i < centres.length - 1 && s.border]}>
              <View style={s.row}>
                <View style={{ flex: 1 }}>
                  <Text style={s.main}>{c.name}</Text>
                  {!!c.code && <Text style={s.sub}>{c.code}</Text>}
                  {!!c.description && <Text style={s.sub2}>{c.description}</Text>}
                </View>
                <StatusBadge status={c.isActive ? 'active' : 'inactive'} />
              </View>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

/* ─────────────────────────── MAIN SCREEN ─────────────────────────── */
export default function FinanceScreen() {
  const { tenant } = useAuth();
  const tenantId = tenant?.id || '';
  const [picked, setTab] = useState('overview');
  const { tabs, tab } = useAllowedTabs('finance', TABS, picked);

  return (
    <View style={{ flex: 1, backgroundColor: '#F1F5F9' }}>
      <ModuleTabs tabs={tabs} active={tab} onChange={setTab} />
      {tab === 'overview' && <OverviewTab tenantId={tenantId} />}
      {tab === 'posting' && <PostingCenterTab />}
      {tab === 'ageing' && <AgeingTab tenantId={tenantId} />}
      {tab === 'budget' && <BudgetTab tenantId={tenantId} />}
      {tab === 'journals' && <JournalsTab tenantId={tenantId} />}
      {tab === 'payments' && <PaymentsTab tenantId={tenantId} />}
      {tab === 'expenses' && <ExpenseClaimsTab tenantId={tenantId} />}
      {tab === 'petty' && <PettyCashTab tenantId={tenantId} />}
      {tab === 'bankrec' && <BankRecTab tenantId={tenantId} />}
      {tab === 'reports' && <ReportsTab tenantId={tenantId} />}
      {tab === 'statements' && <StatementsView tenantId={tenantId} />}
      {tab === 'treasury' && <TreasuryTab tenantId={tenantId} />}
      {tab === 'finmgr' && <FinanceManagerTab tenantId={tenantId} />}
      {tab === 'costing' && <CostingTab tenantId={tenantId} />}
    </View>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 40 },
  empty: { color: '#94A3B8', fontSize: 14, textAlign: 'center', padding: 16 },
  card: { backgroundColor: '#fff', borderRadius: 12, paddingHorizontal: 16, marginHorizontal: 16, marginTop: 8, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 4, elevation: 2 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  border: { borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  main: { fontSize: 14, fontWeight: '600', color: '#17243B' },
  sub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  sub2: { fontSize: 11, color: '#94A3B8', marginTop: 1 },
  amount: { fontSize: 14, fontWeight: '700', color: NAVY },
  sectionTitle: { fontSize: 13, fontWeight: '700', color: NAVY, marginHorizontal: 16, marginTop: 16, marginBottom: 4 },
  kpiRow: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, paddingTop: 12, gap: 8 },
  kpi: { flex: 1, minWidth: '45%', backgroundColor: '#fff', borderRadius: 12, padding: 14, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 3, elevation: 1 },
  kpiLabel: { fontSize: 11, color: '#64748B', fontWeight: '600', textTransform: 'uppercase' },
  kpiValue: { fontSize: 18, fontWeight: '800', color: NAVY, marginTop: 4 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: '#E2E8F0', backgroundColor: '#fff' },
  modalTitle: { flex: 1, fontSize: 17, fontWeight: '700', color: NAVY },
  modalClose: { fontSize: 18, color: '#64748B', padding: 4 },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12 },
  detailLabel: { fontSize: 13, color: '#64748B' },
  detailValue: { fontSize: 13, fontWeight: '600', color: '#17243B', flex: 1, textAlign: 'right', marginLeft: 8 },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, padding: 16 },
  actionBtn: { paddingHorizontal: 18, paddingVertical: 11, borderRadius: 10, backgroundColor: NAVY },
  actionBtnTxt: { color: '#fff', fontSize: 14, fontWeight: '700' },
  lineItem: { backgroundColor: '#F8FAFC', borderRadius: 10, padding: 12, marginBottom: 10, borderWidth: 1, borderColor: '#E2E8F0' },
  addLineBtn: { borderStyle: 'dashed', borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 10, padding: 12, alignItems: 'center', marginBottom: 14 },
  addLineTxt: { color: NAVY, fontSize: 13, fontWeight: '600' },
  chip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, backgroundColor: '#E2E8F0' },
  chipTxt: { fontSize: 13, fontWeight: '600', color: '#334155' },
});
