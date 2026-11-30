import SafeHeader from '../components/SafeHeader';
import { currencyChoices, getCurrency, getLabels } from '../lib/region';
import { useAllowedTabs } from '../lib/screenTabs';
import React, { useEffect, useState, useCallback } from 'react';
import Empty from '../components/Empty';
import {
  View, Text, ScrollView, ActivityIndicator, StyleSheet,
  TouchableOpacity, Modal, Alert, TextInput, RefreshControl,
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
const fmt = (n: any, cur = getCurrency()) =>
  new Intl.NumberFormat('en-ZM', { style: 'currency', currency: cur, maximumFractionDigits: 2 }).format(Number(n ?? 0));

const TABS = [
  { key: 'overview', label: 'Overview' },
  { key: 'employees', label: 'Employees' },
  { key: 'leave', label: 'Leave' },
  { key: 'payroll', label: 'Payroll' },
  { key: 'loans', label: 'Loans' },
  { key: 'overtime', label: 'Overtime' },
  { key: 'compliance', label: 'Compliance' },
  { key: 'payrollreports', label: 'Payroll Reports' },
  { key: 'attendance', label: 'Attendance' },
  { key: 'timesheets', label: 'Timesheets' },
];

/* ═══════════════════════ STATUTORY COMPLIANCE TAB ═══════════════════════ */
function ComplianceTab({ tenantId }: { tenantId: string }) {
  const [employees, setEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    gql<any>(`query($t:UUID!){employees(tenantId:$t,limit:200){id status fullName tpin napsaMemberNumber nhimaMemberNumber}}`, { t: tenantId })
      .then(d => setEmployees(d?.employees || [])).catch(() => {}).finally(() => setLoading(false));
  }, [tenantId]);

  if (loading) return <Loader />;
  const active = employees.filter(e => !['terminated', 'inactive'].includes((e.status || '').toLowerCase()));
  const total = active.length || 1;
  const score = {
    paye: Math.round(active.filter(e => e.tpin).length / total * 100),
    napsa: Math.round(active.filter(e => e.napsaMemberNumber).length / total * 100),
    nhima: Math.round(active.filter(e => e.nhimaMemberNumber).length / total * 100),
  };
  const missing = active.filter(e => !e.tpin || !e.napsaMemberNumber || !e.nhimaMemberNumber);

  return (
    <ScrollView style={{ flex: 1 }}>
      <Text style={s.sectionTitle}>Statutory Filing Readiness</Text>
      <View style={s.kpiRow}>
        {[
          { label: `${getLabels().income_tax} / ${getLabels().tax_id} on file`, value: `${score.paye}%`, color: score.paye === 100 ? '#16A34A' : '#DC2626' },
          { label: `${getLabels().social_security} on file`, value: `${score.napsa}%`, color: score.napsa === 100 ? '#16A34A' : '#DC2626' },
          { label: `${getLabels().health_insurance} on file`, value: `${score.nhima}%`, color: score.nhima === 100 ? '#16A34A' : '#DC2626' },
        ].map(k => (
          <View key={k.label} style={s.kpi}>
            <Text style={s.kpiLabel}>{k.label}</Text>
            <Text style={[s.kpiValue, { color: k.color }]}>{k.value}</Text>
          </View>
        ))}
      </View>

      <Text style={s.sectionTitle}>{missing.length === 0 ? 'All employees compliant' : `${missing.length} employee${missing.length !== 1 ? 's' : ''} missing statutory numbers`}</Text>
      <View style={[s.card, { marginBottom: 32 }]}>
        {missing.length === 0 ? <Empty msg={`Every active employee has ${getLabels().tax_id}, ${getLabels().social_security} and ${getLabels().health_insurance} numbers on file.`} /> : missing.map((e, i) => (
          <View key={e.id} style={[s.row, i < missing.length - 1 && s.border, { justifyContent: 'space-between' }]}>
            <Text style={s.main}>{e.fullName}</Text>
            <Text style={[s.sub2, { color: '#DC2626' }]}>
              {[!e.tpin && getLabels().tax_id, !e.napsaMemberNumber && getLabels().social_security, !e.nhimaMemberNumber && getLabels().health_insurance].filter(Boolean).join(', ')} missing
            </Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

/* ═══════════════════════ PAYROLL REPORTS TAB ═══════════════════════ */
function PayrollReportsTab({ tenantId }: { tenantId: string }) {
  const [runs, setRuns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      // PayrollDeptTrendRow only exposes combined totalNapsa (employee+employer), not a split.
      const d = await gql<any>(
        `query($t:UUID!){payrollDeptTrend(tenantId:$t,limit:12){periodLabel totalGross totalNet totalPaye totalNapsa totalNhima employeeCount}}`,
        { t: tenantId },
      );
      setRuns((d?.payrollDeptTrend || []).slice().reverse());
    } catch {} finally { setLoading(false); setRefreshing(false); }
  }, [tenantId]);
  useEffect(() => { load(); }, [load]);

  if (loading) return <Loader />;
  const totalNet = runs.reduce((sum, r) => sum + Number(r.totalNet || 0), 0);

  return (
    <ScrollView style={{ flex: 1 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} colors={[NAVY]} />}>
      <View style={[s.card, { marginTop: 12, flexDirection: 'row', paddingVertical: 14 }]}>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={s.kpiLabel}>Periods on Record</Text>
          <Text style={[s.kpiValue, { color: NAVY }]}>{runs.length}</Text>
        </View>
        <View style={{ width: 1, backgroundColor: '#E2E8F0' }} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={s.kpiLabel}>Total Net Paid</Text>
          <Text style={[s.kpiValue, { color: GOLD }]}>{fmt(totalNet)}</Text>
        </View>
      </View>

      <Text style={s.sectionTitle}>Payroll History</Text>
      <View style={[s.card, { marginBottom: 32 }]}>
        {runs.length === 0 ? <Empty msg="No payroll history yet." /> : runs.map((r, i) => (
          <View key={i} style={[s.row, i < runs.length - 1 && s.border, { flexDirection: 'column', alignItems: 'stretch' }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={s.main}>{r.periodLabel}</Text>
              <Text style={s.amount}>{fmt(r.totalNet)}</Text>
            </View>
            <Text style={s.sub}>{r.employeeCount} employees · Gross {fmt(r.totalGross)} · {getLabels().income_tax} {fmt(r.totalPaye)} · {getLabels().social_security} (total) {fmt(r.totalNapsa)}</Text>
          </View>
        ))}
      </View>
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

function SubChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity style={[s.subChip, active && s.subChipActive]} onPress={onPress} activeOpacity={0.7}>
      <Text style={[s.subChipTxt, active && s.subChipTxtActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

/* ═══════════════════════ OVERVIEW TAB ═══════════════════════ */
function OverviewTab({ tenantId }: { tenantId: string }) {
  const [stats, setStats] = useState<any>(null);
  const [activity, setActivity] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const [dashData, empData, actData] = await Promise.all([
          gql<any>(`query($t:UUID!){payrollDashboard(tenantId:$t){totalEmployees activeEmployees grossThisMonth pendingApprovals currentPeriodLabel}}`, { t: tenantId }),
          gql<any>(`query($t:UUID!){employees(tenantId:$t,limit:200){id status}}`, { t: tenantId }),
          gql<any>(`query($t:UUID!){recentActivities(tenantId:$t,limit:5){activityType reference description amount date}}`, { t: tenantId }),
        ]);
        const dash = dashData?.payrollDashboard || {};
        const allEmp = empData?.employees || [];
        setStats({ ...dash, totalEmployees: allEmp.length, activeEmployees: allEmp.filter((e: any) => e.status === 'active').length });
        setActivity(actData?.recentActivities || []);
      } catch { } finally { setLoading(false); }
    })();
  }, [tenantId]);

  if (loading) return <Loader />;
  const statItems = [
    { label: 'Total Employees', value: stats?.totalEmployees ?? '–', color: NAVY },
    { label: 'Active', value: stats?.activeEmployees ?? '–', color: GOLD },
    { label: 'Pending Approvals', value: stats?.pendingApprovals ?? '–', color: '#DC2626' },
  ];
  return (
    <ScrollView style={{ flex: 1 }}>
      <View style={s.statGrid}>
        {statItems.map(st => (
          <View key={st.label} style={s.statCard}>
            <Text style={[s.statNum, { color: st.color }]}>{st.value}</Text>
            <Text style={s.statLbl}>{st.label}</Text>
          </View>
        ))}
      </View>
      <Text style={s.sectionTitle}>Recent Activity</Text>
      <View style={[s.card, { marginBottom: 32 }]}>
        {activity.length === 0 ? <Empty msg="No recent activity" /> : activity.map((a, i) => (
          <View key={i} style={[s.row, i < activity.length - 1 && s.border]}>
            <View style={[s.activityDot, { backgroundColor: a.type === 'leave' ? GOLD : NAVY }]} />
            <View style={{ flex: 1 }}>
              <Text style={s.main}>{a.description}</Text>
              <Text style={s.sub}>{a.date?.slice(0, 10)}</Text>
            </View>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

/* ═══════════════════════ EMPLOYEES TAB ═══════════════════════ */
function EmployeesTab({ tenantId }: { tenantId: string }) {
  const { isAdmin, isHRAdmin } = useRole();
  const canAdmin = isAdmin || isHRAdmin;

  const [employees, setEmployees] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [filtered, setFiltered] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<any>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);

  const blankForm = {
    firstName: '', lastName: '', email: '', phone: '', employeeNumber: '',
    departmentId: '', position: '', salary: '', employmentType: 'full_time',
    hireDate: today(), nationalId: '',
  };
  const [form, setForm] = useState(blankForm);

  const load = useCallback(async () => {
    try {
      const [eData, dData] = await Promise.all([
        gql<any>(
          `query($t:UUID!){employees(tenantId:$t,limit:200){id firstName lastName email phone jobTitle department status employeeNumber hireDate employmentType nrcNumber basicSalary annualSalary fullName}}`,
          { t: tenantId }
        ),
        gql<any>(`query($t:UUID!){departments(tenantId:$t){id name}}`, { t: tenantId }),
      ]);
      setEmployees((eData?.employees || []).filter(Boolean));
      setDepartments((dData?.departments || []).filter(Boolean));
    } catch { } finally { setLoading(false); }
  }, [tenantId]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    let list = employees;
    if (deptFilter) list = list.filter((e: any) => e.department === deptFilter);
    if (search) list = list.filter((e: any) =>
      `${e.firstName} ${e.lastName} ${e.email} ${e.jobTitle || ''}`.toLowerCase().includes(search.toLowerCase())
    );
    setFiltered(list);
  }, [employees, search, deptFilter]);

  const create = async () => {
    if (!form.firstName || !form.lastName || !form.email) { Alert.alert('Error', 'First name, last name and email are required'); return; }
    setSaving(true);
    try {
      const input: any = {
        firstName: form.firstName, lastName: form.lastName, email: form.email, phone: form.phone,
        employeeNumber: form.employeeNumber, department: form.departmentId || undefined,
        jobTitle: form.position, basicSalary: parseFloat(form.salary) || undefined,
        employmentType: form.employmentType, hireDate: form.hireDate,
        nrcNumber: form.nationalId || undefined,
      };
      await gql<any>(`mutation($t:UUID!,$i:EmployeeInput!){createEmployee(tenantId:$t,input:$i){ok error}}`, { t: tenantId, i: input });
      setShowCreate(false);
      setForm(blankForm);
      load();
    } catch (e: any) { Alert.alert('Error', e.message); } finally { setSaving(false); }
  };

  const deactivate = async (emp: any) => {
    Alert.alert('Deactivate Employee', `Are you sure you want to deactivate ${emp.firstName} ${emp.lastName}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Deactivate', style: 'destructive', onPress: async () => {
          try {
            await act(`mutation($id:UUID!,$d:Date){terminateEmployee(employeeId:$id,terminationDate:$d){ok error}}`, { id: emp.id, d: today() });
            setSelected(null);
            load();
          } catch (e: any) { Alert.alert('Error', e.message); }
        }
      }
    ]);
  };

  if (loading) return <Loader />;
  return (
    <View style={{ flex: 1 }}>
      <View style={s.searchWrap}>
        <TextInput style={s.searchInput} value={search} onChangeText={setSearch} placeholder="Search employees…" placeholderTextColor="#94A3B8" />
      </View>
      {departments.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.chipRow} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
          <TouchableOpacity style={[s.chip, !deptFilter && s.chipActive]} onPress={() => setDeptFilter('')} activeOpacity={0.7}>
            <Text style={[s.chipTxt, !deptFilter && s.chipTxtActive]}>All</Text>
          </TouchableOpacity>
          {departments.map(d => (
            <TouchableOpacity key={d.id} style={[s.chip, deptFilter === d.id && s.chipActive]} onPress={() => setDeptFilter(d.id)} activeOpacity={0.7}>
              <Text style={[s.chipTxt, deptFilter === d.id && s.chipTxtActive]}>{d.name}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}
      <ScrollView style={{ flex: 1 }}>
        <Text style={s.sectionTitle}>Employees ({filtered.length})</Text>
        <View style={[s.card, { marginBottom: 100 }]}>
          {filtered.length === 0 ? <Empty msg="No employees" /> : filtered.map((e, i) => (
            <TouchableOpacity key={e.id} style={[s.row, i < filtered.length - 1 && s.border]} onPress={() => setSelected(e)} activeOpacity={0.7}>
              <View style={s.avatar}>
                <Text style={s.avatarTxt}>{(e.firstName?.[0] || '?').toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={s.main}>{e.firstName} {e.lastName}</Text>
                <Text style={s.sub}>{e.jobTitle || e.email}</Text>
                {!!e.department && <Text style={s.sub2}>{e.department}</Text>}
              </View>
              <StatusBadge status={e.status || 'active'} />
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
      {!!canAdmin && <FAB onPress={() => { setForm(blankForm); setShowCreate(true); }} />}

      {/* Detail modal */}
      <Modal visible={!!selected} animationType="slide" onRequestClose={() => setSelected(null)}>
        <SafeHeader style={s.modalHeader}>
          <Text style={s.modalTitle}>Employee Details</Text>
          <TouchableOpacity onPress={() => setSelected(null)}><Text style={s.modalClose}>✕</Text></TouchableOpacity>
        </SafeHeader>
        {!!selected && (
          <ScrollView style={{ flex: 1, backgroundColor: '#F1F5F9' }}>
            <View style={{ alignItems: 'center', padding: 24, backgroundColor: NAVY }}>
              <View style={[s.avatar, { width: 64, height: 64, borderRadius: 32 }]}>
                <Text style={[s.avatarTxt, { fontSize: 24 }]}>{(selected.firstName?.[0] || '?').toUpperCase()}</Text>
              </View>
              <Text style={{ color: '#fff', fontSize: 18, fontWeight: '800', marginTop: 10 }}>
                {selected.firstName} {selected.lastName}
              </Text>
              <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 13, marginTop: 2 }}>{selected.jobTitle}</Text>
            </View>
            <View style={[s.card, { marginTop: 12 }]}>
              {([
                ['Employee #', selected.employeeNumber],
                ['Email', selected.email],
                ['Phone', selected.phone],
                ['Department', selected.department],
                ['Job Title', selected.jobTitle],
                ['Employment Type', selected.employmentType],
                ['Hire Date', selected.hireDate?.slice(0, 10)],
                [`${getLabels().national_id} Number`, selected.nrcNumber],
                ['Salary', selected.basicSalary ? fmt(selected.basicSalary) : (selected.annualSalary ? fmt(selected.annualSalary) : undefined)],
                ['Status', selected.status],
              ] as [string, any][]).filter(([, v]) => v).map(([l, v]) => (
                <View key={l} style={[s.detailRow, { borderBottomWidth: 1, borderBottomColor: '#F1F5F9' }]}>
                  <Text style={s.detailLabel}>{l}</Text>
                  <Text style={s.detailValue}>{v}</Text>
                </View>
              ))}
            </View>
            {canAdmin && selected.status === 'active' && (
              <View style={s.actionRow}>
                <ActionBtn label="Deactivate" color="#DC2626" onPress={() => deactivate(selected)} />
              </View>
            )}
          </ScrollView>
        )}
      </Modal>

      <FormModal visible={showCreate} title="New Employee" onClose={() => setShowCreate(false)} onSubmit={create} submitting={saving}>
        <Section title="Personal Info" />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}><Field label="First Name" value={form.firstName} onChangeText={v => setForm(f => ({ ...f, firstName: v }))} required /></View>
          <View style={{ flex: 1 }}><Field label="Last Name" value={form.lastName} onChangeText={v => setForm(f => ({ ...f, lastName: v }))} required /></View>
        </View>
        <Field label="Email" value={form.email} onChangeText={v => setForm(f => ({ ...f, email: v }))} keyboardType="email-address" required />
        <Field label="Phone" value={form.phone} onChangeText={v => setForm(f => ({ ...f, phone: v }))} keyboardType="phone-pad" />
        <Field label="National ID" value={form.nationalId} onChangeText={v => setForm(f => ({ ...f, nationalId: v }))} />
        <Section title="Employment" />
        <Field label="Employee Number" value={form.employeeNumber} onChangeText={v => setForm(f => ({ ...f, employeeNumber: v }))} placeholder="e.g. EMP-001" />
        <SelectField label="Department" value={form.departmentId} onChange={v => setForm(f => ({ ...f, departmentId: v }))}
          options={departments.map(d => ({ label: d.name, value: d.id }))} />
        <Field label="Position / Job Title" value={form.position} onChangeText={v => setForm(f => ({ ...f, position: v }))} />
        <SelectField label="Employment Type" value={form.employmentType} onChange={v => setForm(f => ({ ...f, employmentType: v }))}
          options={[
            { label: 'Full Time', value: 'full_time' },
            { label: 'Part Time', value: 'part_time' },
            { label: 'Contract', value: 'contract' },
          ]} />
        <Field label="Hire Date" value={form.hireDate} onChangeText={v => setForm(f => ({ ...f, hireDate: v }))} placeholder="YYYY-MM-DD" />
        <Field label="Salary" value={form.salary} onChangeText={v => setForm(f => ({ ...f, salary: v }))} keyboardType="decimal-pad" />
      </FormModal>
    </View>
  );
}

/* ═══════════════════════ LEAVE TAB ═══════════════════════ */
function LeaveTab({ tenantId, employeeId }: { tenantId: string; employeeId: string | null }) {
  const { isAdmin, isHRAdmin } = useRole();
  const canAdmin = isAdmin || isHRAdmin;

  const [view, setView] = useState<'requests' | 'balance'>('requests');
  const [requests, setRequests] = useState<any[]>([]);
  const [balances, setBalances] = useState<any[]>([]);
  const [leaveTypes, setLeaveTypes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showApply, setShowApply] = useState(false);
  const [showReject, setShowReject] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<any>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ leaveTypeId: '', startDate: '', endDate: '', reason: '' });

  const load = useCallback(async () => {
    try {
      const queries = await Promise.all([
        canAdmin
          ? gql<any>(`query($t:UUID!){leaveRequests(tenantId:$t,limit:50){id employee{id firstName lastName} leaveType{name} startDate endDate daysRequested status reason}}`, { t: tenantId })
          : employeeId
          ? gql<any>(`query($e:UUID!,$t:UUID!){leaveRequests(employeeId:$e,tenantId:$t,limit:30){id leaveType{name} startDate endDate daysRequested status reason}}`, { e: employeeId, t: tenantId })
          : Promise.resolve(null),
        employeeId
          ? gql<any>(`query($e:UUID!,$t:UUID!){leaveBalances(employeeId:$e,tenantId:$t){leaveType{id name} remainingDays entitledDays usedDays year}}`, { e: employeeId, t: tenantId })
          : Promise.resolve(null),
        gql<any>(`query($t:UUID!){leaveTypes(tenantId:$t){id name daysPerYear}}`, { t: tenantId }),
      ]);
      setRequests((queries[0]?.leaveRequests || []).filter(Boolean));
      setBalances(queries[1]?.leaveBalances || []);
      setLeaveTypes(queries[2]?.leaveTypes || []);
    } catch { } finally { setLoading(false); }
  }, [tenantId, employeeId, canAdmin]);

  useEffect(() => { load(); }, [load]);

  const applyLeave = async () => {
    if (!form.leaveTypeId || !form.startDate || !form.endDate) { Alert.alert('Error', 'Fill all required fields'); return; }
    setSaving(true);
    try {
      if (!employeeId) throw new Error('Your sign-in is not linked to an employee record, so leave cannot be requested here.');
      await act(
        `mutation($t:UUID!,$e:UUID!,$lt:UUID!,$s:Date!,$end:Date!,$r:String){applyForLeave(tenantId:$t,employeeId:$e,leaveTypeId:$lt,startDate:$s,endDate:$end,reason:$r){ok error}}`,
        { t: tenantId, e: employeeId, lt: form.leaveTypeId, s: form.startDate, end: form.endDate, r: form.reason }
      );
      setShowApply(false);
      setForm({ leaveTypeId: '', startDate: '', endDate: '', reason: '' });
      load();
    } catch (e: any) { Alert.alert('Error', e.message); } finally { setSaving(false); }
  };

  const approveRequest = async (req: any) => {
    try {
      await gql<any>(`mutation($id:UUID!){approveLeaveRequest(requestId:$id){ok error}}`, { id: req.id });
      load();
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  const openReject = (req: any) => { setRejectTarget(req); setRejectReason(''); setShowReject(true); };

  const rejectRequest = async () => {
    if (!rejectReason) { Alert.alert('Error', 'Reason required'); return; }
    setSaving(true);
    try {
      await gql<any>(`mutation($id:UUID!,$r:String!){rejectLeaveRequest(requestId:$id,reason:$r){ok error}}`, { id: rejectTarget.id, r: rejectReason });
      setShowReject(false);
      setRejectTarget(null);
      load();
    } catch (e: any) { Alert.alert('Error', e.message); } finally { setSaving(false); }
  };

  if (loading) return <Loader />;
  return (
    <View style={{ flex: 1 }}>
      <View style={s.subChipRow}>
        <SubChip label="Requests" active={view === 'requests'} onPress={() => setView('requests')} />
        <SubChip label="My Balance" active={view === 'balance'} onPress={() => setView('balance')} />
      </View>
      <ScrollView style={{ flex: 1 }}>
        {view === 'requests' && (
          <>
            <Text style={s.sectionTitle}>Leave Requests ({requests.length})</Text>
            <View style={[s.card, { marginBottom: 100 }]}>
              {requests.length === 0 ? <Empty msg="No leave requests" /> : requests.map((r, i) => (
                <View key={r.id} style={[{ paddingVertical: 12 }, i < requests.length - 1 && s.border]}>
                  <View style={s.row}>
                    <View style={{ flex: 1 }}>
                      {!!r.employee && <Text style={s.main}>{r.employee.firstName} {r.employee.lastName}</Text>}
                      <Text style={r.employee ? s.sub : s.main}>{r.leaveType?.name}</Text>
                      <Text style={s.sub}>{r.startDate} → {r.endDate} ({r.daysRequested} days)</Text>
                      {r.reason ? <Text style={s.sub2}>{r.reason}</Text> : null}
                    </View>
                    <StatusBadge status={r.status} />
                  </View>
                  {canAdmin && r.status === 'pending' && (
                    <View style={[s.actionRow, { paddingHorizontal: 0, paddingTop: 8, paddingBottom: 0 }]}>
                      <ActionBtn label="Approve" color="#16A34A" onPress={() => approveRequest(r)} />
                      <ActionBtn label="Reject" color="#DC2626" onPress={() => openReject(r)} />
                    </View>
                  )}
                </View>
              ))}
            </View>
          </>
        )}
        {view === 'balance' && (
          <>
            <Text style={s.sectionTitle}>Leave Balances</Text>
            {balances.length === 0 ? (
              <View style={[s.card, { marginBottom: 32 }]}><Empty msg="No leave balances" /></View>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ paddingLeft: 16, marginBottom: 32 }}>
                {balances.map((b, i) => {
                  const pct = b.entitledDays > 0 ? Math.round(((b.remainingDays ?? 0) / b.entitledDays) * 100) : 0;
                  return (
                    <View key={i} style={s.balCard}>
                      <Text style={s.balName}>{b.leaveType?.name}</Text>
                      <Text style={s.balNum}>{b.remainingDays ?? 0}<Text style={s.balOf}>/{b.entitledDays ?? 0}</Text></Text>
                      <View style={s.barBg}><View style={[s.barFg, { width: `${pct}%` as any }]} /></View>
                      <Text style={s.balSub}>Used: {b.usedDays ?? 0} · Remaining: {b.remainingDays ?? 0}</Text>
                    </View>
                  );
                })}
              </ScrollView>
            )}
          </>
        )}
      </ScrollView>
      {!!employeeId && <FAB onPress={() => setShowApply(true)} />}

      <FormModal visible={showApply} title="Apply for Leave" onClose={() => setShowApply(false)} onSubmit={applyLeave} submitting={saving}>
        <SelectField label="Leave Type" value={form.leaveTypeId} onChange={v => setForm(f => ({ ...f, leaveTypeId: v }))}
          options={leaveTypes.map(lt => ({ label: lt.name, value: lt.id }))} />
        <Field label="Start Date" value={form.startDate} onChangeText={v => setForm(f => ({ ...f, startDate: v }))} placeholder="YYYY-MM-DD" required />
        <Field label="End Date" value={form.endDate} onChangeText={v => setForm(f => ({ ...f, endDate: v }))} placeholder="YYYY-MM-DD" required />
        <Field label="Reason" value={form.reason} onChangeText={v => setForm(f => ({ ...f, reason: v }))} multiline placeholder="Optional reason" />
      </FormModal>

      <FormModal visible={showReject} title="Reject Leave Request" onClose={() => setShowReject(false)} onSubmit={rejectRequest} submitting={saving} submitLabel="Reject">
        <Field label="Reason for Rejection" value={rejectReason} onChangeText={setRejectReason} multiline required />
      </FormModal>
    </View>
  );
}

/* ═══════════════════════ PAYROLL TAB ═══════════════════════ */
function PayrollTab({ tenantId, employeeId }: { tenantId: string; employeeId: string | null }) {
  const { isAdmin, isAccountant } = useRole();
  const canAdmin = isAdmin || isAccountant;

  const [view, setView] = useState<'runs' | 'payslips' | 'approvals'>('runs');
  const [runs, setRuns] = useState<any[]>([]);
  const [payslips, setPayslips] = useState<any[]>([]);
  const [approvals, setApprovals] = useState<any[]>([]);
  const [filteredPayslips, setFilteredPayslips] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [selectedPayslip, setSelectedPayslip] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showCreateRun, setShowCreateRun] = useState(false);
  const [saving, setSaving] = useState(false);
  const [runForm, setRunForm] = useState({ period: '', currency: getCurrency() });

  const load = useCallback(async () => {
    try {
      const rData = await gql<any>(`query($t:UUID!){payrollRuns(tenantId:$t,limit:20){id periodLabel periodStart periodEnd status totalGross totalNet employeeCount}}`, { t: tenantId });
      const allRuns = rData?.payrollRuns || [];
      setRuns(allRuns);
      setApprovals(allRuns.filter((r: any) => r.status === 'pending_approval'));
    } catch { } finally { setLoading(false); }
  }, [tenantId]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!search) { setFilteredPayslips(payslips); return; }
    setFilteredPayslips(payslips.filter((p: any) =>
      `${p.employee?.firstName} ${p.employee?.lastName} ${p.period}`.toLowerCase().includes(search.toLowerCase())
    ));
  }, [search, payslips]);

  const createRun = async () => {
    if (!runForm.period) { Alert.alert('Error', 'Period required'); return; }
    setSaving(true);
    try {
      const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(runForm.period.trim());
      if (!m) throw new Error('Enter the pay month as year-month, for example 2026-11.');
      const days = new Date(Date.UTC(Number(m[1]), Number(m[2]), 0)).getUTCDate();
      const label = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
      await act(`mutation($t:UUID!,$l:String!,$s:Date!,$e:Date!){createPayrollRun(tenantId:$t,periodLabel:$l,periodStart:$s,periodEnd:$e){ok error}}`,
        { t: tenantId, l: label, s: `${m[1]}-${m[2]}-01`, e: `${m[1]}-${m[2]}-${days}` });
      setShowCreateRun(false);
      setRunForm({ period: '', currency: getCurrency() });
      load();
    } catch (e: any) { Alert.alert('Error', e.message); } finally { setSaving(false); }
  };

  const calcRun = async (run: any) => {
    try {
      await gql<any>(`mutation($id:UUID!){calculatePayrollRun(runId:$id){ok error}}`, { id: run.id });
      load();
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  const approveRun = async (run: any) => {
    try {
      await gql<any>(`mutation($id:UUID!){approvePayrollRun(runId:$id){ok error}}`, { id: run.id });
      load();
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  const reopenRun = async (run: any) => {
    try {
      await act(`mutation($id:UUID!,$r:String!){reopenPayrollRun(runId:$id,reason:$r){ok error}}`, { id: run.id, r: 'Reopened from mobile' });
      load();
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  if (loading) return <Loader />;
  return (
    <View style={{ flex: 1 }}>
      <View style={s.subChipRow}>
        <SubChip label="Runs" active={view === 'runs'} onPress={() => setView('runs')} />
        <SubChip label="Payslips" active={view === 'payslips'} onPress={() => setView('payslips')} />
        <SubChip label="Approvals" active={view === 'approvals'} onPress={() => setView('approvals')} />
      </View>

      {view === 'runs' && (
        <View style={{ flex: 1 }}>
          <ScrollView style={{ flex: 1 }}>
            <Text style={s.sectionTitle}>Payroll Runs ({runs.length})</Text>
            <View style={[s.card, { marginBottom: 100 }]}>
              {runs.length === 0 ? <Empty msg="No payroll runs" /> : runs.map((r, i) => (
                <View key={r.id} style={[{ paddingVertical: 12 }, i < runs.length - 1 && s.border]}>
                  <View style={s.row}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.main}>{r.periodLabel}</Text>
                      <Text style={s.sub}>{r.periodStart?.slice(0, 10)} → {r.periodEnd?.slice(0, 10)}</Text>
                      <Text style={s.sub2}>Gross: {fmt(r.totalGross)} · Net: {fmt(r.totalNet)} · {r.employeeCount} employees</Text>
                    </View>
                    <StatusBadge status={r.status} />
                  </View>
                  {!!canAdmin && (
                    <View style={[s.actionRow, { paddingHorizontal: 0, paddingTop: 8, paddingBottom: 0 }]}>
                      {r.status === 'draft' && <ActionBtn label="Calculate" color={GOLD} onPress={() => calcRun(r)} />}
                      {r.status === 'calculated' && <ActionBtn label="Approve" color="#16A34A" onPress={() => approveRun(r)} />}
                      {(r.status === 'approved' || r.status === 'paid') && <ActionBtn label="Reopen" color="#DC2626" onPress={() => reopenRun(r)} />}
                    </View>
                  )}
                </View>
              ))}
            </View>
          </ScrollView>
          {!!canAdmin && <FAB onPress={() => setShowCreateRun(true)} />}
        </View>
      )}

      {view === 'payslips' && (
        <View style={[s.center, { padding: 32 }]}>
          <Text style={[s.main, { textAlign: 'center', color: '#64748B' }]}>
            Payslips are available on the web portal.{'\n'}Please log in via browser to view and download payslips.
          </Text>
        </View>
      )}

      {view === 'approvals' && (
        <ScrollView style={{ flex: 1 }}>
          <Text style={s.sectionTitle}>Pending Approvals ({approvals.length})</Text>
          <View style={[s.card, { marginBottom: 32 }]}>
            {approvals.length === 0 ? <Empty msg="No pending approvals" /> : approvals.map((a, i) => (
              <View key={a.id} style={[{ paddingVertical: 12 }, i < approvals.length - 1 && s.border]}>
                <View style={s.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.main}>{a.periodLabel}</Text>
                    <Text style={s.sub}>{a.periodStart?.slice(0, 10)} → {a.periodEnd?.slice(0, 10)}</Text>
                    <Text style={s.sub2}>Gross: {fmt(a.totalGross)} · Net: {fmt(a.totalNet)}</Text>
                  </View>
                  <StatusBadge status={a.status} />
                </View>
                {!!canAdmin && (
                  <View style={[s.actionRow, { paddingHorizontal: 0, paddingTop: 8, paddingBottom: 0 }]}>
                    <ActionBtn label="Approve" color="#16A34A" onPress={() => approveRun(a)} />
                  </View>
                )}
              </View>
            ))}
          </View>
        </ScrollView>
      )}

      <FormModal visible={showCreateRun} title="New Payroll Run" onClose={() => setShowCreateRun(false)} onSubmit={createRun} submitting={saving}>
        <Field label="Period" value={runForm.period} onChangeText={v => setRunForm(f => ({ ...f, period: v }))} placeholder="e.g. 2026-08" required />
        
      </FormModal>

      {/* Payslip detail modal */}
      <Modal visible={!!selectedPayslip} animationType="slide" onRequestClose={() => setSelectedPayslip(null)}>
        <SafeHeader style={s.modalHeader}>
          <Text style={s.modalTitle}>Payslip</Text>
          <TouchableOpacity onPress={() => setSelectedPayslip(null)}><Text style={s.modalClose}>✕</Text></TouchableOpacity>
        </SafeHeader>
        {!!selectedPayslip && (
          <ScrollView style={{ flex: 1, backgroundColor: '#F1F5F9' }}>
            <View style={{ alignItems: 'center', backgroundColor: NAVY, padding: 16 }}>
              <Text style={{ color: '#fff', fontSize: 16, fontWeight: '800' }}>
                {selectedPayslip.employee?.firstName} {selectedPayslip.employee?.lastName}
              </Text>
              <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 13, marginTop: 2 }}>{selectedPayslip.period}</Text>
            </View>
            <View style={[s.card, { marginTop: 12, marginBottom: 32 }]}>
              {([
                ['Basic Salary', fmt(selectedPayslip.basicSalary)],
                ['Gross Earnings', fmt(selectedPayslip.grossPay)],
                ['PAYE', fmt(selectedPayslip.paye)],
                [`${getLabels().social_security} (Employee)`, fmt(selectedPayslip.napsaEmployee)],
                [getLabels().health_insurance, fmt(selectedPayslip.nhima)],
                ['Total Deductions', fmt(selectedPayslip.totalDeductions)],
                ['Net Pay', fmt(selectedPayslip.netPay)],
              ] as [string, string][]).map(([l, v]) => (
                <View key={l} style={[s.detailRow, { borderBottomWidth: 1, borderBottomColor: '#F1F5F9' }]}>
                  <Text style={s.detailLabel}>{l}</Text>
                  <Text style={[s.detailValue, l === 'Net Pay' && { fontWeight: '800', color: NAVY }]}>{v}</Text>
                </View>
              ))}
            </View>
          </ScrollView>
        )}
      </Modal>
    </View>
  );
}

/* ═══════════════════════ ATTENDANCE TAB ═══════════════════════ */
function AttendanceTab({ tenantId, employeeId }: { tenantId: string; employeeId: string | null }) {
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!employeeId) { setLoading(false); return; }
    setLoading(true);
    try {
      const d = await gql<any>(
        `query($e:UUID!){attendanceRecords(employeeId:$e,limit:50){id workDate checkIn checkOut hoursWorked notes employee{firstName lastName}}}`,
        { e: employeeId }
      );
      setRecords((d?.attendanceRecords || []).filter(Boolean));
    } catch { } finally { setLoading(false); }
  }, [employeeId]);

  useEffect(() => { load(); }, [load]);

  if (!employeeId) {
    return (
      <View style={s.center}>
        <Text style={[s.empty, { color: '#64748B' }]}>Sign in as an employee to view attendance records.</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      {loading ? <Loader /> : (
        <ScrollView style={{ flex: 1 }}>
          <Text style={s.sectionTitle}>Attendance Records ({records.length})</Text>
          <View style={[s.card, { marginBottom: 32 }]}>
            {records.length === 0 ? <Empty msg="No attendance records" /> : records.map((r, i) => (
              <View key={r.id} style={[s.row, i < records.length - 1 && s.border]}>
                <View style={{ flex: 1 }}>
                  <Text style={s.main}>{r.workDate}</Text>
                  <Text style={s.sub}>In: {r.checkIn || '–'} · Out: {r.checkOut || '–'}</Text>
                  {r.hoursWorked ? <Text style={s.sub2}>{r.hoursWorked} hrs worked</Text> : null}
                  {r.notes ? <Text style={s.sub2}>{r.notes}</Text> : null}
                </View>
              </View>
            ))}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

/* ═══════════════════════ TIMESHEETS TAB ═══════════════════════ */
function TimesheetsTab({ tenantId, employeeId }: { tenantId: string; employeeId: string | null }) {
  const { isAdmin, isHRAdmin } = useRole();
  const canAdmin = isAdmin || isHRAdmin;

  const [sheets, setSheets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<any>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await gql<any>(
        `query($t:UUID!){timesheets(tenantId:$t)}`,
        { t: tenantId }
      );
      setSheets(Array.isArray(d?.timesheets) ? d.timesheets : []);
    } catch { } finally { setLoading(false); }
  }, [tenantId, employeeId]);

  useEffect(() => { load(); }, [load]);

  const approveSheet = async (ts: any) => {
    setSaving(true);
    try {
      await act(`mutation($id:UUID!){approveTimesheet(timesheetId:$id,approve:true)}`, { id: ts.id });
      setSelected(null);
      load();
    } catch (e: any) { Alert.alert('Error', e.message); } finally { setSaving(false); }
  };

  if (loading) return <Loader />;
  return (
    <View style={{ flex: 1 }}>
      <ScrollView style={{ flex: 1 }}>
        <Text style={s.sectionTitle}>Timesheets ({sheets.length})</Text>
        <View style={[s.card, { marginBottom: 32 }]}>
          {sheets.length === 0 ? <Empty msg="No timesheets" /> : sheets.map((ts, i) => (
            <TouchableOpacity key={ts.id} style={[s.row, i < sheets.length - 1 && s.border]} onPress={() => setSelected(ts)} activeOpacity={0.7}>
              <View style={{ flex: 1 }}>
                <Text style={s.main}>{ts.employeeName}</Text>
                <Text style={s.sub}>{ts.periodStart} to {ts.periodEnd}</Text>
                <Text style={s.sub2}>{ts.totalHours} hrs total</Text>
              </View>
              <StatusBadge status={ts.status} />
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      <Modal visible={!!selected} animationType="slide" onRequestClose={() => setSelected(null)}>
        <SafeHeader style={s.modalHeader}>
          <Text style={s.modalTitle}>Timesheet Detail</Text>
          <TouchableOpacity onPress={() => setSelected(null)}><Text style={s.modalClose}>✕</Text></TouchableOpacity>
        </SafeHeader>
        {!!selected && (
          <ScrollView style={{ flex: 1, backgroundColor: '#F1F5F9' }}>
            <View style={[s.card, { marginTop: 12 }]}>
              {([
                ['Employee', selected.employeeName],
                ['Period', `${selected.periodStart} to ${selected.periodEnd}`],
                ['Total Hours', `${selected.totalHours} hrs`],
                ['Status', selected.status],
              ] as [string, string][]).map(([l, v]) => (
                <View key={l} style={[s.detailRow, { borderBottomWidth: 1, borderBottomColor: '#F1F5F9' }]}>
                  <Text style={s.detailLabel}>{l}</Text>
                  <Text style={s.detailValue}>{v}</Text>
                </View>
              ))}
            </View>
            {Array.isArray(selected.entries) && selected.entries.length > 0 && (
              <>
                <Text style={s.sectionTitle}>Daily Breakdown</Text>
                <View style={[s.card, { marginBottom: 12 }]}>
                  {selected.entries.map((e: any, i: number) => (
                    <View key={i} style={[s.row, i < selected.entries.length - 1 && s.border]}>
                      <View style={{ flex: 1 }}>
                        <Text style={s.main}>{e.date}</Text>
                        {e.notes ? <Text style={s.sub}>{e.notes}</Text> : null}
                      </View>
                      <Text style={s.amount}>{e.hours} hrs</Text>
                    </View>
                  ))}
                </View>
              </>
            )}
            {canAdmin && selected.status === 'submitted' && (
              <View style={s.actionRow}>
                <ActionBtn label={saving ? 'Approving…' : 'Approve'} color="#16A34A" onPress={() => approveSheet(selected)} />
              </View>
            )}
          </ScrollView>
        )}
      </Modal>
    </View>
  );
}

/* ═══════════════════════ LOANS TAB ═══════════════════════ */
function LoansTab({ tenantId }: { tenantId: string }) {
  const [loans, setLoans] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    gql<any>(`query($t:UUID!){ employeeLoans(tenantId:$t) }`, { t: tenantId })
      .then(d => {
        const raw = d?.employeeLoans;
        setLoans(typeof raw === 'string' ? (() => { try { return JSON.parse(raw); } catch { return []; } })() : (Array.isArray(raw) ? raw : []));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [tenantId]);

  const STATUS_COLOR: Record<string, string> = { active: '#16A34A', pending: '#F59E0B', closed: '#64748B', overdue: '#DC2626' };

  if (loading) return <View style={s.center}><ActivityIndicator size="large" color={NAVY} /></View>;
  if (!loans.length) return <Text style={s.empty}>No employee loans</Text>;

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 20 }}>
      {loans.map((loan: any, i: number) => (
        <View key={loan.id || i} style={[s.card, { margin: 8 }]}>
          <View style={[s.row, s.border]}>
            <View style={{ flex: 1 }}>
              <Text style={s.main}>{loan.employeeName || loan.employee?.name || `Loan #${loan.loanNumber || i + 1}`}</Text>
              {!!loan.loanNumber && <Text style={s.sub}>Ref: {loan.loanNumber}</Text>}
            </View>
            {!!loan.status && (
              <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12, backgroundColor: (STATUS_COLOR[loan.status] || '#64748B') + '22' }}>
                <Text style={{ fontSize: 11, fontWeight: '600', color: STATUS_COLOR[loan.status] || '#64748B' }}>{loan.status}</Text>
              </View>
            )}
          </View>
          <View style={[s.row, { justifyContent: 'space-between' }]}>
            <View>
              <Text style={s.sub}>Principal</Text>
              <Text style={s.amount}>{fmt(loan.principalAmount ?? loan.principal)}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={s.sub}>Balance</Text>
              <Text style={[s.amount, { color: '#DC2626' }]}>{fmt(loan.outstandingBalance ?? loan.balance)}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={s.sub}>Installment</Text>
              <Text style={s.amount}>{fmt(loan.monthlyInstallment ?? loan.installment)}</Text>
            </View>
          </View>
          {!!loan.startDate && <Text style={[s.sub, { marginTop: 4 }]}>Started: {loan.startDate}</Text>}
        </View>
      ))}
    </ScrollView>
  );
}

/* ═══════════════════════ OVERTIME TAB ═══════════════════════ */
function OvertimeTab({ tenantId }: { tenantId: string }) {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    gql<any>(`query($t:UUID!){ overtimeAuthorizations(tenantId:$t) }`, { t: tenantId })
      .then(d => {
        const raw = d?.overtimeAuthorizations;
        setItems(typeof raw === 'string' ? (() => { try { return JSON.parse(raw); } catch { return []; } })() : (Array.isArray(raw) ? raw : []));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [tenantId]);

  const STATUS_COLOR: Record<string, string> = { pending: '#F59E0B', approved: '#16A34A', rejected: '#DC2626', paid: '#64748B' };

  if (loading) return <View style={s.center}><ActivityIndicator size="large" color={NAVY} /></View>;
  if (!items.length) return <Text style={s.empty}>No overtime authorizations</Text>;

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 20 }}>
      {items.map((ot: any, i: number) => (
        <View key={ot.id || i} style={[s.card, { margin: 8 }]}>
          <View style={[s.row, s.border]}>
            <View style={{ flex: 1 }}>
              <Text style={s.main}>{ot.employeeName || `Employee OT`}</Text>
              {!!ot.workDate && <Text style={s.sub}>{ot.workDate}</Text>}
            </View>
            {!!ot.status && (
              <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12, backgroundColor: (STATUS_COLOR[ot.status] || '#64748B') + '22' }}>
                <Text style={{ fontSize: 11, fontWeight: '600', color: STATUS_COLOR[ot.status] || '#64748B' }}>{ot.status}</Text>
              </View>
            )}
          </View>
          <View style={[s.row, { justifyContent: 'space-between' }]}>
            <View>
              <Text style={s.sub}>Hours</Text>
              <Text style={s.amount}>{ot.hoursRequested ?? ot.hours ?? '—'}</Text>
            </View>
            {(ot.rateMultiplier ?? ot.multiplier) && (
              <View>
                <Text style={s.sub}>Rate</Text>
                <Text style={s.amount}>×{ot.rateMultiplier ?? ot.multiplier}</Text>
              </View>
            )}
            {(ot.grossAmount ?? ot.amount) && (
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={s.sub}>Amount</Text>
                <Text style={s.amount}>{fmt(ot.grossAmount ?? ot.amount)}</Text>
              </View>
            )}
          </View>
          {!!ot.reason && <Text style={[s.sub, { marginTop: 4 }]}>Reason: {ot.reason}</Text>}
        </View>
      ))}
    </ScrollView>
  );
}

/* ═══════════════════════ MAIN SCREEN ═══════════════════════ */
export default function HRScreen() {
  const { tenant, employeeId } = useAuth();
  const tenantId = tenant?.id || '';
  const [picked, setTab] = useState('overview');
  const { tabs, tab } = useAllowedTabs('people', TABS, picked);

  return (
    <View style={{ flex: 1, backgroundColor: '#F1F5F9' }}>
      <ModuleTabs tabs={tabs} active={tab} onChange={setTab} />
      {tab === 'overview' && <OverviewTab tenantId={tenantId} />}
      {tab === 'employees' && <EmployeesTab tenantId={tenantId} />}
      {tab === 'leave' && <LeaveTab tenantId={tenantId} employeeId={employeeId} />}
      {tab === 'payroll' && <PayrollTab tenantId={tenantId} employeeId={employeeId} />}
      {tab === 'loans' && <LoansTab tenantId={tenantId} />}
      {tab === 'overtime' && <OvertimeTab tenantId={tenantId} />}
      {tab === 'compliance' && <ComplianceTab tenantId={tenantId} />}
      {tab === 'payrollreports' && <PayrollReportsTab tenantId={tenantId} />}
      {tab === 'attendance' && <AttendanceTab tenantId={tenantId} employeeId={employeeId} />}
      {tab === 'timesheets' && <TimesheetsTab tenantId={tenantId} employeeId={employeeId} />}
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
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: NAVY + '18', justifyContent: 'center', alignItems: 'center' },
  avatarTxt: { fontSize: 15, fontWeight: '700', color: NAVY },
  modalHeader: { flexDirection: 'row', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: '#E2E8F0', backgroundColor: '#fff' },
  modalTitle: { flex: 1, fontSize: 17, fontWeight: '700', color: NAVY },
  modalClose: { fontSize: 18, color: '#64748B', padding: 4 },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12 },
  detailLabel: { fontSize: 13, color: '#64748B' },
  detailValue: { fontSize: 13, fontWeight: '600', color: '#17243B' },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, padding: 16 },
  actionBtn: { paddingHorizontal: 18, paddingVertical: 11, borderRadius: 10, backgroundColor: NAVY },
  actionBtnTxt: { color: '#fff', fontSize: 14, fontWeight: '700' },
  searchWrap: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 4 },
  searchInput: { backgroundColor: '#fff', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, fontSize: 14, color: '#17243B', borderWidth: 1, borderColor: '#E2E8F0' },
  chipRow: { paddingVertical: 6, flexGrow: 0 },
  chip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#fff' },
  chipActive: { backgroundColor: NAVY, borderColor: NAVY },
  chipTxt: { fontSize: 12, fontWeight: '600', color: '#334155' },
  chipTxtActive: { color: '#fff' },
  subChipRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingVertical: 10 },
  subChip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#fff' },
  subChipActive: { backgroundColor: NAVY, borderColor: NAVY },
  subChipTxt: { fontSize: 13, fontWeight: '600', color: '#334155' },
  subChipTxtActive: { color: '#fff' },
  statGrid: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 12 },
  statCard: { flex: 1, backgroundColor: '#fff', borderRadius: 12, padding: 14, alignItems: 'center', shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 3, elevation: 1 },
  statNum: { fontSize: 22, fontWeight: '800', color: NAVY },
  statLbl: { fontSize: 11, color: '#64748B', marginTop: 2, textAlign: 'center' },
  activityDot: { width: 8, height: 8, borderRadius: 4, marginRight: 12 },
  balCard: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginRight: 10, width: 140, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 3, elevation: 1 },
  balName: { fontSize: 11, fontWeight: '600', color: '#64748B', marginBottom: 6 },
  balNum: { fontSize: 24, fontWeight: '800', color: NAVY },
  balOf: { fontSize: 14, fontWeight: '400', color: '#94A3B8' },
  barBg: { height: 4, backgroundColor: '#E2E8F0', borderRadius: 2, marginVertical: 6 },
  barFg: { height: 4, backgroundColor: GOLD, borderRadius: 2 },
  balSub: { fontSize: 11, color: '#94A3B8' },
  dateBtn: { backgroundColor: NAVY, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 10 },
  dateBtnTxt: { color: '#fff', fontSize: 14, fontWeight: '700' },
});
