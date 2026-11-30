import PickField from '../components/PickField';
import SafeHeader from '../components/SafeHeader';
import { getCurrency } from '../lib/region';
import { useAllowedTabs } from '../lib/screenTabs';
import React, { useEffect, useState, useCallback } from 'react';
import Empty from '../components/Empty';
import {
  View, Text, ScrollView, ActivityIndicator, StyleSheet,
  TouchableOpacity, Modal, Alert, RefreshControl,
} from 'react-native';
import { gql, act } from '../api/graphql';
const parseList = (v: any): any[] => Array.isArray(v) ? v : (typeof v === 'string' ? (() => { try { return JSON.parse(v); } catch { return []; } })() : []);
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
const fmt = (n: any) =>
  new Intl.NumberFormat('en-ZM', { style: 'currency', currency: getCurrency() }).format(Number(n ?? 0));

const TABS = [
  { key: 'register', label: 'Asset Register' },
  { key: 'depreciation', label: 'Depreciation' },
  { key: 'categories', label: 'Categories' },
  { key: 'maintenance', label: 'Maintenance' },
];

function Loader() { return <View style={s.center}><ActivityIndicator size="large" color={NAVY} /></View>; }

function ActionBtn({ label, color = NAVY, onPress }: { label: string; color?: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={[s.actionBtn, { backgroundColor: color }]} onPress={onPress} activeOpacity={0.8}>
      <Text style={s.actionBtnTxt}>{label}</Text>
    </TouchableOpacity>
  );
}

/* ─────────────────────────── ASSET REGISTER ─────────────────────────── */
function AssetRegisterTab({ tenantId }: { tenantId: string }) {
  const { isAdmin } = useRole();
  const [assets, setAssets] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<any>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showDispose, setShowDispose] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: '', categoryId: '', purchaseDate: today(), purchasePrice: '',
    usefulLife: '', residualValue: '', depreciationMethod: 'straight_line',
    location: '', serialNumber: '',
  });
  const [disposeForm, setDisposeForm] = useState({ disposalDate: today(), disposalType: 'sale', disposalValue: '' });

  const load = useCallback(async () => {
    try {
      const [aData, cData] = await Promise.all([
        gql<any>(`query($t:UUID!){fixedAssets(tenantId:$t)}`, { t: tenantId }),
        gql<any>(`query($t:UUID!){assetCategories(tenantId:$t)}`, { t: tenantId }),
      ]);
      setAssets(parseList(aData?.fixedAssets));
      setCategories(parseList(cData?.assetCategories));
    } catch {} finally { setLoading(false); }
  }, [tenantId]);

  useEffect(() => { load(); }, [load]);

  const createAsset = async () => {
    if (!form.name || !((parseFloat(form.purchasePrice) || 0) > 0)) { Alert.alert('Error', 'Enter the asset name and what it cost'); return; }
    setSaving(true);
    try {
      await act(
        `mutation($t:UUID!,$no:String!,$name:String!,$cat:UUID,$d:Date!,$cost:Float!,$m:String,$life:Int,$salv:Float,$loc:String,$sn:String,$cur:String){createFixedAsset(tenantId:$t,assetNumber:$no,name:$name,categoryId:$cat,acquisitionDate:$d,acquisitionCost:$cost,depreciationMethod:$m,usefulLifeYears:$life,salvageValue:$salv,location:$loc,serialNumber:$sn,currency:$cur)}`,
        { t: tenantId, no: 'FA-' + Date.now().toString().slice(-8), name: form.name, cat: form.categoryId || null, d: form.purchaseDate,
          cost: parseFloat(form.purchasePrice), m: form.depreciationMethod, life: parseInt(form.usefulLife) || 5,
          salv: parseFloat(form.residualValue) || 0, loc: form.location, sn: form.serialNumber, cur: getCurrency() }
      );
      setShowCreate(false);
      setForm({ name: '', categoryId: '', purchaseDate: today(), purchasePrice: '', usefulLife: '', residualValue: '', depreciationMethod: 'straight_line', location: '', serialNumber: '' });
      load();
    } catch (e: any) { Alert.alert('Asset not added', e.message); } finally { setSaving(false); }
  };

  const disposeAsset = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      await act(`mutation($id:UUID!,$date:Date!,$type:String!,$val:Float){disposeAsset(assetId:$id,disposalDate:$date,disposalType:$type,proceeds:$val)}`,
        { id: selected.id, date: disposeForm.disposalDate, type: disposeForm.disposalType, val: parseFloat(disposeForm.disposalValue) || 0 });
      setShowDispose(false);
      setSelected(null);
      load();
    } catch (e: any) { Alert.alert('Not disposed', e.message); } finally { setSaving(false); }
  };

  if (loading) return <Loader />;
  return (
    <View style={{ flex: 1 }}>
      <ScrollView style={{ flex: 1 }}>
        <Text style={s.sectionTitle}>Fixed Assets ({assets.length})</Text>
        <View style={[s.card, { marginBottom: 100 }]}>
          {assets.length === 0 ? <Empty msg="No assets registered" /> : assets.map((a, i) => (
            <TouchableOpacity key={a.id} style={[s.row, i < assets.length - 1 && s.border]} onPress={() => setSelected(a)} activeOpacity={0.7}>
              <View style={{ flex: 1 }}>
                <Text style={s.main}>{a.name}</Text>
                <Text style={s.sub}>{a.category || 'Uncategorised'} · {a.acquisitionDate}</Text>
                {!!a.location && <Text style={s.sub2}>{a.location}</Text>}
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={s.amount}>{fmt(a.bookValue)}</Text>
                <View style={{ marginTop: 4 }}><StatusBadge status={a.status} /></View>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
      <FAB onPress={() => setShowCreate(true)} />

      <Modal visible={!!selected} animationType="slide" onRequestClose={() => setSelected(null)}>
        <SafeHeader style={s.modalHeader}>
          <Text style={s.modalTitle}>{selected?.name}</Text>
          <TouchableOpacity onPress={() => setSelected(null)}><Text style={s.modalClose}>✕</Text></TouchableOpacity>
        </SafeHeader>
        {!!selected && (
          <ScrollView style={{ flex: 1, backgroundColor: '#F1F5F9' }}>
            <View style={[s.card, { marginTop: 12 }]}>
              {[
                ['Asset number', selected.assetNumber],
                ['Category', selected.category],
                ['Purchase Date', selected.acquisitionDate],
                ['Purchase Price', fmt(selected.acquisitionCost)],
                ['Current Value', fmt(selected.bookValue)],
                ['Useful Life', selected.usefulLifeYears ? `${selected.usefulLifeYears} years` : undefined],
                ['Depreciation', selected.depreciationMethod?.replace('_', ' ')],
                ['Location', selected.location],
                ['Serial #', selected.serialNumber],
                ['Status', selected.status],
              ].filter(([, v]) => v).map(([l, v]) => (
                <View key={String(l)} style={[s.detailRow, { borderBottomWidth: 1, borderBottomColor: '#F1F5F9' }]}>
                  <Text style={s.detailLabel}>{l}</Text><Text style={s.detailValue}>{v}</Text>
                </View>
              ))}
            </View>
            {isAdmin && selected.status !== 'disposed' && (
              <View style={s.actionRow}>
                <ActionBtn label="Dispose Asset" color="#DC2626" onPress={() => setShowDispose(true)} />
              </View>
            )}
          </ScrollView>
        )}
      </Modal>

      <FormModal visible={showCreate} title="New Fixed Asset" onClose={() => setShowCreate(false)} onSubmit={createAsset} submitting={saving}>
        <Section title="Asset Details" />
        <Field label="Name" value={form.name} onChangeText={v => setForm(f => ({ ...f, name: v }))} required />
        <SelectField label="Category" value={form.categoryId} onChange={v => setForm(f => ({ ...f, categoryId: v }))} options={categories.map(c => ({ label: c.name, value: c.id }))} />
        <Field label="Serial Number" value={form.serialNumber} onChangeText={v => setForm(f => ({ ...f, serialNumber: v }))} />
        <Field label="Location" value={form.location} onChangeText={v => setForm(f => ({ ...f, location: v }))} />
        <Section title="Financials" />
        <Field label="Purchase Date" value={form.purchaseDate} onChangeText={v => setForm(f => ({ ...f, purchaseDate: v }))} placeholder="YYYY-MM-DD" required />
        <Field label={`Purchase Price (${getCurrency()})`} value={form.purchasePrice} onChangeText={v => setForm(f => ({ ...f, purchasePrice: v }))} keyboardType="decimal-pad" />
        <Field label="Useful Life (years)" value={form.usefulLife} onChangeText={v => setForm(f => ({ ...f, usefulLife: v }))} keyboardType="numeric" />
        <Field label={`Residual Value (${getCurrency()})`} value={form.residualValue} onChangeText={v => setForm(f => ({ ...f, residualValue: v }))} keyboardType="decimal-pad" />
        <SelectField label="Depreciation Method" value={form.depreciationMethod} onChange={v => setForm(f => ({ ...f, depreciationMethod: v }))} options={[{ label: 'Straight Line', value: 'straight_line' }, { label: 'Reducing Balance', value: 'double_declining' }]} />
      </FormModal>

      <FormModal visible={showDispose} title="Dispose Asset" onClose={() => setShowDispose(false)} onSubmit={disposeAsset} submitting={saving} submitLabel="Dispose">
        <Field label="Disposal Date" value={disposeForm.disposalDate} onChangeText={v => setDisposeForm(f => ({ ...f, disposalDate: v }))} required placeholder="YYYY-MM-DD" />
        <SelectField label="How" value={disposeForm.disposalType} onChange={v => setDisposeForm(f => ({ ...f, disposalType: v }))}
          options={[{ label: 'Sold', value: 'sale' }, { label: 'Scrapped', value: 'scrap' }, { label: 'Donated', value: 'donation' }]} />
        <Field label={`Disposal Value (${getCurrency()})`} value={disposeForm.disposalValue} onChangeText={v => setDisposeForm(f => ({ ...f, disposalValue: v }))} keyboardType="decimal-pad" />
      </FormModal>
    </View>
  );
}

/* ─────────────────────────── DEPRECIATION ─────────────────────────── */
function DepreciationTab({ tenantId }: { tenantId: string }) {
  const { isAdmin } = useRole();
  const [assets, setAssets] = useState<any[]>([]);
  const [assetId, setAssetId] = useState('');
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [running, setRunning] = useState(false);
  const [showRun, setShowRun] = useState(false);
  const [period, setPeriod] = useState('');

  useEffect(() => {
    gql<any>(`query($t:UUID!){fixedAssets(tenantId:$t)}`, { t: tenantId })
      .then(d => { const all = parseList(d?.fixedAssets); setAssets(all); if (all[0]) setAssetId(all[0].id); })
      .catch((e: any) => Alert.alert('Could not read the assets', e.message))
      .finally(() => setLoading(false));
  }, [tenantId]);

  const load = useCallback(async () => {
    if (!assetId) return;
    setBusy(true);
    try {
      const d = await gql<any>(`query($a:UUID!){assetDepreciationSchedule(assetId:$a)}`, { a: assetId });
      setRows(parseList(d?.assetDepreciationSchedule));
    } catch (e: any) { setRows([]); Alert.alert('Could not read the schedule', e.message); } finally { setBusy(false); }
  }, [assetId]);

  useEffect(() => { load(); }, [load]);

  const runDepreciation = async () => {
    const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(period.trim());
    if (!m) { Alert.alert('Error', 'Enter the month as year-month, for example 2026-11'); return; }
    // posted on the last day of that month
    const last = `${m[1]}-${m[2]}-${String(new Date(Date.UTC(Number(m[1]), Number(m[2]), 0)).getUTCDate()).padStart(2, '0')}`;
    setRunning(true);
    try {
      await act(`mutation($a:UUID!,$d:Date!){runDepreciation(assetId:$a,periodDate:$d)}`, { a: assetId, d: last });
      setShowRun(false);
      setPeriod('');
      load();
    } catch (e: any) { Alert.alert('Not posted', e.message); } finally { setRunning(false); }
  };

  if (loading) return <Loader />;
  const posted = rows.length > 0 && rows[0].posted;
  return (
    <View style={{ flex: 1 }}>
      <ScrollView style={{ flex: 1 }}>
        <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
          <PickField label="Asset" value={assetId} items={assets} onPick={setAssetId} />
          {isAdmin && !!assetId && <ActionBtn label="Post one month's depreciation" color={GOLD} onPress={() => setShowRun(true)} />}
        </View>
        <Text style={s.sectionTitle}>{posted ? 'Posted depreciation' : 'Expected depreciation (nothing posted yet)'}</Text>
        {busy ? <Loader /> : (
          <View style={[s.card, { marginBottom: 32 }]}>
            {rows.length === 0 ? <Empty msg="No depreciation records" /> : rows.slice(0, 60).map((sc, i) => (
              <View key={`${sc.periodDate || sc.period}-${i}`} style={[s.row, i < Math.min(rows.length, 60) - 1 && s.border]}>
                <View style={{ flex: 1 }}>
                  <Text style={s.main}>{String(sc.periodDate || sc.period)}</Text>
                  <Text style={s.sub2}>Total so far: {fmt(sc.accumulatedDepreciation)}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={s.amount}>{fmt(sc.depreciationAmount)}</Text>
                  <Text style={{ fontSize: 11, color: '#64748B', marginTop: 3 }}>Book: {fmt(sc.bookValue)}</Text>
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
      <FormModal visible={showRun} title="Post Depreciation" onClose={() => setShowRun(false)} onSubmit={runDepreciation} submitting={running} submitLabel="Post">
        <Field label="Month (YYYY-MM)" value={period} onChangeText={setPeriod} required placeholder="e.g. 2026-11" />
      </FormModal>
    </View>
  );
}

/* ─────────────────────────── CATEGORIES ─────────────────────────── */
function CategoriesTab({ tenantId }: { tenantId: string }) {
  const [categories, setCategories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: '', usefulLife: '5', depreciationMethod: 'straight_line' });

  const load = useCallback(async () => {
    try {
      const d = await gql<any>(`query($t:UUID!){assetCategories(tenantId:$t)}`, { t: tenantId });
      setCategories(parseList(d?.assetCategories));
    } catch {} finally { setLoading(false); }
  }, [tenantId]);

  useEffect(() => { load(); }, [load]);

  const create = async () => {
    if (!form.name) { Alert.alert('Error', 'Name required'); return; }
    setSaving(true);
    try {
      const code = form.name.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '-').slice(0, 12) + '-' + Date.now().toString().slice(-4);
      await act(`mutation($t:UUID!,$n:String!,$c:String!,$m:String,$l:Int){createAssetCategory(tenantId:$t,name:$n,code:$c,defaultDepreciationMethod:$m,defaultUsefulLifeYears:$l)}`,
        { t: tenantId, n: form.name.trim(), c: code, m: form.depreciationMethod, l: parseInt(form.usefulLife) || 5 });
      setShowCreate(false);
      setForm({ name: '', usefulLife: '5', depreciationMethod: 'straight_line' });
      load();
    } catch (e: any) { Alert.alert('Error', e.message); } finally { setSaving(false); }
  };

  if (loading) return <Loader />;
  return (
    <View style={{ flex: 1 }}>
      <ScrollView style={{ flex: 1 }}>
        <Text style={s.sectionTitle}>Asset Categories ({categories.length})</Text>
        <View style={[s.card, { marginBottom: 100 }]}>
          {categories.length === 0 ? <Empty msg="No categories" /> : categories.map((c, i) => (
            <View key={c.id} style={[s.row, i < categories.length - 1 && s.border]}>
              <View style={{ flex: 1 }}>
                <Text style={s.main}>{c.name}</Text>
                <Text style={s.sub}>{c.defaultDepreciationMethod?.replace('_', ' ')}</Text>
              </View>
              <Text style={s.amount}>{c.defaultUsefulLifeYears} years</Text>
            </View>
          ))}
        </View>
      </ScrollView>
      <FAB onPress={() => setShowCreate(true)} />
      <FormModal visible={showCreate} title="New Category" onClose={() => setShowCreate(false)} onSubmit={create} submitting={saving}>
        <Field label="Name" value={form.name} onChangeText={v => setForm(f => ({ ...f, name: v }))} required />
        <Field label="Useful life (years)" value={form.usefulLife} onChangeText={v => setForm(f => ({ ...f, usefulLife: v }))} keyboardType="numeric" />
        <SelectField label="Depreciation Method" value={form.depreciationMethod} onChange={v => setForm(f => ({ ...f, depreciationMethod: v }))} options={[{ label: 'Straight Line', value: 'straight_line' }, { label: 'Reducing Balance', value: 'double_declining' }]} />
      </FormModal>
    </View>
  );
}

/* ─────────────────────────── MAINTENANCE ─────────────────────────── */
function MaintenanceTab({ tenantId }: { tenantId: string }) {
  const [records, setRecords] = useState<any[]>([]);
  const [assets, setAssets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<any>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    assetId: '', maintenanceType: '', scheduledDate: today(),
    description: '', estimatedCost: '',
  });

  const load = useCallback(async () => {
    try {
      const aData = await gql<any>(`query($t:UUID!){fixedAssets(tenantId:$t)}`, { t: tenantId });
      const assetList = parseList(aData?.fixedAssets);
      setAssets(assetList);
      // Fetch maintenance records for each asset and flatten
      const allRecords: any[] = [];
      await Promise.all(assetList.slice(0, 20).map(async (a: any) => {
        try {
          const mData = await gql<any>(`query($id:UUID!){assetMaintenanceRecords(assetId:$id)}`, { id: a.id });
          const recs = parseList(mData?.assetMaintenanceRecords);
          recs.forEach((r: any) => allRecords.push({ ...r, asset: a }));
        } catch {}
      }));
      setRecords(allRecords);
    } catch {} finally { setLoading(false); }
  }, [tenantId]);

  useEffect(() => { load(); }, [load]);

  const logMaintenance = async () => {
    if (!form.assetId) { Alert.alert('Error', 'Select an asset'); return; }
    if (!form.maintenanceType) { Alert.alert('Error', 'Enter maintenance type'); return; }
    setSaving(true);
    try {
      await act(`mutation($a:UUID!,$k:String!,$d:Date!,$x:String!,$c:Float){addMaintenanceRecord(assetId:$a,maintenanceType:$k,scheduledDate:$d,maintenanceDescription:$x,cost:$c)}`,
        { a: form.assetId, k: form.maintenanceType, d: form.scheduledDate, x: form.description || form.maintenanceType, c: parseFloat(form.estimatedCost) || 0 });
      setShowCreate(false);
      setForm({ assetId: '', maintenanceType: '', scheduledDate: today(), description: '', estimatedCost: '' });
      load();
    } catch (e: any) { Alert.alert('Error', e.message); } finally { setSaving(false); }
  };

  const markComplete = async (rec: any) => {
    try {
      await act(`mutation($id:UUID!,$d:Date!){completeMaintenance(maintenanceId:$id,completedDate:$d)}`, { id: rec.id, d: today() });
      setSelected(null);
      load();
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  if (loading) return <Loader />;
  return (
    <View style={{ flex: 1 }}>
      <ScrollView style={{ flex: 1 }}>
        <Text style={s.sectionTitle}>Maintenance Records ({records.length})</Text>
        <View style={[s.card, { marginBottom: 100 }]}>
          {records.length === 0 ? <Empty msg="No maintenance records" /> : records.map((r, i) => (
            <TouchableOpacity key={r.id} style={[s.row, i < records.length - 1 && s.border]} onPress={() => setSelected(r)} activeOpacity={0.7}>
              <View style={{ flex: 1 }}>
                <Text style={s.main}>{r.asset?.name}</Text>
                <Text style={s.sub}>{r.maintenanceType} · {r.scheduledDate?.slice(0, 10)}</Text>
                {!!r.description && <Text style={s.sub2} numberOfLines={1}>{r.description}</Text>}
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                {r.cost != null && <Text style={s.amount}>{fmt(r.cost)}</Text>}
                <View style={{ marginTop: 4 }}><StatusBadge status={r.status} /></View>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
      <FAB onPress={() => setShowCreate(true)} />

      <Modal visible={!!selected} animationType="slide" onRequestClose={() => setSelected(null)}>
        <SafeHeader style={s.modalHeader}>
          <Text style={s.modalTitle}>{selected?.asset?.name}</Text>
          <TouchableOpacity onPress={() => setSelected(null)}><Text style={s.modalClose}>✕</Text></TouchableOpacity>
        </SafeHeader>
        {!!selected && (
          <ScrollView style={{ flex: 1, backgroundColor: '#F1F5F9' }}>
            <View style={[s.card, { marginTop: 12 }]}>
              {[
                ['Type', selected.maintenanceType],
                ['Scheduled', selected.scheduledDate?.slice(0, 10)],
                ['Status', selected.status],
                ['Cost', selected.cost != null ? fmt(selected.cost) : undefined],
                ['Description', selected.description],
              ].filter(([, v]) => v).map(([l, v]) => (
                <View key={String(l)} style={[s.detailRow, { borderBottomWidth: 1, borderBottomColor: '#F1F5F9' }]}>
                  <Text style={s.detailLabel}>{l}</Text><Text style={s.detailValue}>{v}</Text>
                </View>
              ))}
            </View>
            {selected.status !== 'completed' && (
              <View style={s.actionRow}>
                <ActionBtn label="Mark Complete" color="#16A34A" onPress={() => markComplete(selected)} />
              </View>
            )}
          </ScrollView>
        )}
      </Modal>

      <FormModal visible={showCreate} title="Log Maintenance" onClose={() => setShowCreate(false)} onSubmit={logMaintenance} submitting={saving}>
        <SelectField label="Asset" value={form.assetId} onChange={v => setForm(f => ({ ...f, assetId: v }))} options={assets.map(a => ({ label: a.name, value: a.id }))} />
        <Field label="Maintenance Type" value={form.maintenanceType} onChangeText={v => setForm(f => ({ ...f, maintenanceType: v }))} placeholder="e.g. Servicing, Repair" required />
        <Field label="Scheduled Date" value={form.scheduledDate} onChangeText={v => setForm(f => ({ ...f, scheduledDate: v }))} placeholder="YYYY-MM-DD" />
        <Field label="Description" value={form.description} onChangeText={v => setForm(f => ({ ...f, description: v }))} multiline />
        <Field label={`Estimated Cost (${getCurrency()})`} value={form.estimatedCost} onChangeText={v => setForm(f => ({ ...f, estimatedCost: v }))} keyboardType="decimal-pad" />
      </FormModal>
    </View>
  );
}

/* ─────────────────────────── ROOT ─────────────────────────── */
export default function FixedAssetsScreen() {
  const { tenant } = useAuth();
  const tenantId = tenant?.id || '';
  const [picked, setTab] = useState('register');
  const { tabs, tab } = useAllowedTabs('fixed_assets', TABS, picked);
  return (
    <View style={{ flex: 1, backgroundColor: '#F1F5F9' }}>
      <ModuleTabs tabs={tabs} active={tab} onChange={setTab} />
      {tab === 'register' && <AssetRegisterTab tenantId={tenantId} />}
      {tab === 'depreciation' && <DepreciationTab tenantId={tenantId} />}
      {tab === 'categories' && <CategoriesTab tenantId={tenantId} />}
      {tab === 'maintenance' && <MaintenanceTab tenantId={tenantId} />}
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
  modalHeader: { flexDirection: 'row', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: '#E2E8F0', backgroundColor: '#fff' },
  modalTitle: { flex: 1, fontSize: 17, fontWeight: '700', color: NAVY },
  modalClose: { fontSize: 18, color: '#64748B', padding: 4 },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12 },
  detailLabel: { fontSize: 13, color: '#64748B' },
  detailValue: { fontSize: 13, fontWeight: '600', color: '#17243B', flex: 1, textAlign: 'right' },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, padding: 16 },
  actionBtn: { paddingHorizontal: 18, paddingVertical: 11, borderRadius: 10, backgroundColor: NAVY },
  actionBtnTxt: { color: '#fff', fontSize: 14, fontWeight: '700' },
});
