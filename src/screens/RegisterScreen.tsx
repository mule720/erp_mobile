import React, { useEffect, useState } from 'react';
import {
  Image, View, Text, TextInput, TouchableOpacity, StyleSheet,
  ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SecureStore from '../api/secureStorage';
import { gql } from '../api/graphql';
import { useAuth } from '../store/AuthContext';
import { COLORS, FONT, RADIUS, SHADOW } from '../theme';
import ModulePicker from '../components/ModulePicker';
import SetupGuide from '../components/SetupGuide';
import PickField from '../components/PickField';
import { COUNTRIES } from '../lib/countries';

// mobilePlans is a query only this app calls - it returns the two base
// plans, Sell (point of sale and inventory) and Books (accounting). It is deliberately NOT the same
// query the web frontend uses (subscriptionPlans), so this plan can
// never appear on the website even by accident - see
// subscriptions.SubscriptionPlan.mobile_only.
const MOBILE_PLANS = `{
  mobilePlans {
    code name description basePrice monthlyPrice currency billingCycle trialDays includedModules
  }
}`;

const SIMPLE_REGISTER = `
  mutation($email: String!, $phone: String!, $username: String!, $password: String!, $firstName: String, $lastName: String) {
    simpleRegister(email: $email, phone: $phone, username: $username, password: $password, firstName: $firstName, lastName: $lastName) {
      ok error auth { token refreshToken }
    }
  }
`;

const SETUP_COMPANY = `
  mutation($companyName: String!, $country: String, $plan: String, $startTrial: Boolean, $cycle: String, $modules: [String]) {
    setupCompany(companyName: $companyName, country: $country, plan: $plan, startTrial: $startTrial, billingCycle: $cycle, modules: $modules) {
      ok error
      auth {
        token refreshToken
        user { id email firstName lastName fullName }
        tenant { id name }
      }
    }
  }
`;

interface MobilePlan {
  code: string; name: string; description: string;
  basePrice: string; monthlyPrice?: string | null; currency: string; billingCycle: string; trialDays: number; includedModules?: any;
}

const modulesOf = (raw: any): string[] => {
  if (Array.isArray(raw)) return raw;
  try { return JSON.parse(raw || '[]'); } catch { return []; }
};

const FIELDS: Array<{ key: string; label: string; placeholder: string; icon: keyof typeof Ionicons.glyphMap; keyboardType?: any; secure?: boolean; autoCapitalize?: any }> = [
  { key: 'companyName', label: 'Shop / Business Name', placeholder: 'Your shop name', icon: 'storefront-outline', autoCapitalize: 'words' },
  { key: 'firstName', label: 'First Name', placeholder: 'First name', icon: 'person-outline', autoCapitalize: 'words' },
  { key: 'lastName', label: 'Last Name', placeholder: 'Last name', icon: 'person-outline', autoCapitalize: 'words' },
  { key: 'email', label: 'Email', placeholder: 'you@shop.com', icon: 'mail-outline', keyboardType: 'email-address', autoCapitalize: 'none' },
  { key: 'phone', label: 'Phone Number', placeholder: 'With your country code', icon: 'call-outline', keyboardType: 'phone-pad' },
  { key: 'password', label: 'Password', placeholder: 'Min. 8 characters', icon: 'lock-closed-outline', secure: true },
  { key: 'confirmPassword', label: 'Confirm Password', placeholder: 'Repeat password', icon: 'lock-closed-outline', secure: true },
];

export default function RegisterScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();      // keeps the last field and button clear of the system navigation buttons
  const { signIn } = useAuth();
  const [plans, setPlans] = useState<MobilePlan[]>([]);
  const [plan, setPlan] = useState<MobilePlan | null>(null);
  const [planLoading, setPlanLoading] = useState(true);
  // yearly (the plan's own price) or monthly, when the plan offers both
  const [cycle, setCycle] = useState<'yearly' | 'monthly'>('monthly');
  const [loading, setLoading] = useState(false);
  // sign up on a ready-made plan, or choose single modules
  const [way, setWay] = useState<'plan' | 'modules'>('plan');
  const [chosenModules, setChosenModules] = useState<string[]>([]);
  const [guide, setGuide] = useState(false);
  const [country, setCountry] = useState('');          // decides the new business's currency
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);   // the eye on the two password boxes

  const [form, setForm] = useState({
    companyName: '', firstName: '', lastName: '', email: '', phone: '',
    password: '', confirmPassword: '',
  });
  const set = (k: keyof typeof form) => (v: string) => setForm((p) => ({ ...p, [k]: v }));

  useEffect(() => {
    gql(MOBILE_PLANS)
      .then((data) => { const list: MobilePlan[] = data?.mobilePlans ?? []; setPlans(list); setPlan(list[0] ?? null); })
      .catch(() => setPlan(null))
      .finally(() => setPlanLoading(false));
  }, []);

  const handleRegister = async () => {
    if (!form.companyName.trim()) return Alert.alert('Required', 'Enter your shop / business name.');
    if (!country) return Alert.alert('Required', 'Choose the country your business is in.');
    if (!form.firstName.trim() || !form.lastName.trim()) return Alert.alert('Required', 'Enter your first and last name.');
    if (!form.email.trim() || !form.phone.trim()) return Alert.alert('Required', 'Enter your email and phone number.');
    if (form.password.length < 8) return Alert.alert('Password too short', 'Use at least 8 characters.');
    if (form.password !== form.confirmPassword) return Alert.alert('Passwords do not match', 'Re-type your password.');
    if (way === 'plan' && !plan) return Alert.alert('No plan available', 'Please try again in a moment.');
    if (way === 'modules' && chosenModules.length === 0) return Alert.alert('Choose a module', 'Choose at least one module, or pick a plan.');

    setLoading(true);
    try {
      const username = `${form.firstName}${form.lastName}`.toLowerCase().replace(/\s+/g, '') || form.email.split('@')[0];
      const reg = await gql(SIMPLE_REGISTER, {
        email: form.email.trim(), phone: form.phone.trim(), username,
        password: form.password, firstName: form.firstName.trim(), lastName: form.lastName.trim(),
      });
      const regResult = reg?.simpleRegister;
      if (!regResult?.ok) throw new Error(regResult?.error || 'Registration failed');

      // gql() reads its bearer token from SecureStore, not a param (see
      // src/api/graphql.ts) - stash the pre-tenant token from simpleRegister
      // there so setupCompany's own auth check finds it; signIn() below
      // overwrites both entries with the final post-setup token/refreshToken.
      await SecureStore.setItemAsync('erp_token', regResult.auth.token);

      const setup = await gql(SETUP_COMPANY, {
        companyName: form.companyName.trim(), country, plan: way === 'modules' ? 'custom_modules' : plan!.code, startTrial: true, cycle,
        modules: way === 'modules' ? chosenModules : null,
      });
      const setupResult = setup?.setupCompany;
      if (!setupResult?.ok) throw new Error(setupResult?.error || 'Could not set up your shop. Please try again.');

      const { token, refreshToken, user, tenant } = setupResult.auth;
      await signIn(
        token,
        { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, fullName: user.fullName },
        { id: tenant.id, name: tenant.name },
        refreshToken,
      );
    } catch (e: any) {
      // Don't leave a dangling pre-tenant token behind if setupCompany
      // failed after simpleRegister already succeeded - a stale token
      // would otherwise get sent as Authorization on the next gql() call.
      await SecureStore.deleteItemAsync('erp_token');
      Alert.alert('Could not create your account', e.message || 'Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={s.root}>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={[s.container, { paddingTop: Math.max(56, insets.top + 24), paddingBottom: 24 + insets.bottom }]} keyboardShouldPersistTaps="handled">
          <View style={s.header}>
            <Image source={require('../../assets/logo.png')} style={s.logo} resizeMode="contain" accessibilityLabel="Neton ERP Pro" />
            <Text style={s.brand}>Neton ERP Pro</Text>
            <Text style={s.tagline}>Set up your business in minutes</Text>
          </View>

          <TouchableOpacity style={s.guideBtn} onPress={() => setGuide(true)} activeOpacity={0.85} accessibilityRole="button">
            <Ionicons name="sparkles-outline" size={17} color={COLORS.primary} />
            <Text style={s.guideText}>Not sure? Answer a few questions and I'll set it up</Text>
          </TouchableOpacity>
          <SetupGuide visible={guide} mode="signup" currency={plan?.currency || 'ZMW'} onClose={() => setGuide(false)}
            plans={plans.filter((p) => p.monthlyPrice != null).map((p) => ({ code: p.code, name: p.name, modules: modulesOf(p.includedModules), monthly: Number(p.monthlyPrice),
              yearly: p.billingCycle?.toUpperCase() === 'YEARLY' ? Number(p.basePrice) : Number(p.monthlyPrice) * 12, users: 2, branches: 1 }))}
            onApply={(result, chosenCycle) => {
              setCycle(chosenCycle);
              if (result.plan) { setWay('plan'); setPlan(plans.find((p) => p.code === result.plan!.code) || plan); }
              else { setWay('modules'); setChosenModules(result.pick); }
              setGuide(false);
            }} />

          <View style={[s.cycleRow, { marginTop: 0, marginBottom: 12 }]}>
            {([['plan', 'Pick a plan'], ['modules', 'Choose modules']] as const).map(([w, label]) => (
              <TouchableOpacity key={w} onPress={() => setWay(w)} activeOpacity={0.8} style={[s.cycleBtn, way === w && s.cycleBtnOn]}
                accessibilityRole="button" accessibilityState={{ selected: way === w }}>
                <Text style={[s.cycleText, way === w && s.cycleTextOn]}>{label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {way === 'modules' ? (
            <>
              <View style={[s.cycleRow, { marginTop: 0, marginBottom: 10 }]}>
                {(['monthly', 'yearly'] as const).map((c) => (
                  <TouchableOpacity key={c} onPress={() => setCycle(c)} activeOpacity={0.8} style={[s.cycleBtn, cycle === c && s.cycleBtnOn]}>
                    <Text style={[s.cycleText, cycle === c && s.cycleTextOn]}>{c === 'yearly' ? 'Pay yearly (save)' : 'Pay monthly'}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <ModulePicker cycle={cycle} chosen={chosenModules} onChange={setChosenModules}
                plans={plans.filter((p) => p.monthlyPrice != null).map((p) => ({ code: p.code, name: p.name, modules: modulesOf(p.includedModules), monthly: Number(p.monthlyPrice) }))}
                onUsePlan={(code) => { setPlan(plans.find((p) => p.code === code) || plan); setWay('plan'); }} />
            </>
          ) : planLoading ? (
            <ActivityIndicator color={COLORS.amberLight} style={{ marginBottom: 20 }} />
          ) : plan ? (
            <View style={s.planCard}>
              {plans.length > 1 && (
                <View style={s.cycleRow}>
                  {plans.map((p) => (
                    <TouchableOpacity key={p.code} onPress={() => setPlan(p)} activeOpacity={0.8} style={[s.cycleBtn, plan.code === p.code && s.cycleBtnOn]}>
                      <Text style={[s.cycleText, plan.code === p.code && s.cycleTextOn]}>{p.name}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
              <View style={s.planRow}>
                <Text style={s.planName}>{plan.name} plan</Text>
                <Text style={s.planPrice}>
                  {plan.billingCycle?.toUpperCase() === 'YEARLY' && plan.monthlyPrice && cycle === 'monthly'
                    ? `K${Number(plan.monthlyPrice).toLocaleString()}/mo`
                    : `K${Number(plan.basePrice).toLocaleString()}/${plan.billingCycle?.toUpperCase() === 'YEARLY' ? 'year' : 'mo'}`}
                </Text>
              </View>
              {plan.billingCycle?.toUpperCase() === 'YEARLY' && !!plan.monthlyPrice && (
                <View style={s.cycleRow}>
                  {(['monthly', 'yearly'] as const).map((c) => (
                    <TouchableOpacity key={c} onPress={() => setCycle(c)} activeOpacity={0.8}
                      style={[s.cycleBtn, cycle === c && s.cycleBtnOn]}>
                      <Text style={[s.cycleText, cycle === c && s.cycleTextOn]}>{c === 'yearly' ? 'Pay yearly (save)' : 'Pay monthly'}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
              {plan.billingCycle?.toUpperCase() === 'YEARLY' && cycle === 'yearly' && (
                <Text style={s.planDesc}>That is K{Math.round(Number(plan.basePrice) / 12).toLocaleString()} a month, paid once a year{Number(plan.monthlyPrice) * 12 > Number(plan.basePrice) ? ` — you save K${Math.round(Number(plan.monthlyPrice) * 12 - Number(plan.basePrice)).toLocaleString()} a year.` : '.'}</Text>
              )}
              <Text style={s.planDesc}>{plan.description}</Text>
              <View style={s.planTrialRow}>
                <Ionicons name="checkmark-circle" size={13} color={COLORS.amberLight} />
                <Text style={s.planTrial}>{plan.trialDays}-day free trial · no credit card needed</Text>
              </View>
            </View>
          ) : (
            <Text style={s.planFallback}>No plan available right now — please try again shortly.</Text>
          )}

          <View style={s.card}>
            <PickField label="Country your business is in" value={country} onPick={setCountry} placeholder="Choose your country"
              items={COUNTRIES.map((x) => ({ id: x.value, name: x.label }))} />
            {FIELDS.map((f) => (
              <View key={f.key}>
                <Text style={s.label}>{f.label}</Text>
                <View style={[s.inputRow, focusedField === f.key && s.inputRowFocused]}>
                  <Ionicons name={f.icon} size={17} color={focusedField === f.key ? COLORS.navy : COLORS.faint} style={s.inputIcon} />
                  <TextInput
                    style={s.input}
                    value={(form as any)[f.key]}
                    onChangeText={set(f.key as keyof typeof form)}
                    onFocus={() => setFocusedField(f.key)}
                    onBlur={() => setFocusedField(null)}
                    placeholder={f.placeholder}
                    placeholderTextColor={COLORS.faint}
                    keyboardType={f.keyboardType}
                    autoCapitalize={f.autoCapitalize}
                    secureTextEntry={f.secure && !showPassword}
                    autoComplete={f.key === 'email' ? 'email' : f.secure ? 'password' : undefined}
                  />
                  {!!f.secure && (
                    <TouchableOpacity onPress={() => setShowPassword(v => !v)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                      accessibilityRole="button" accessibilityLabel={showPassword ? 'Hide password' : 'Show password'} style={{ paddingHorizontal: 10 }}>
                      <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={19} color={COLORS.subtle} />
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            ))}

            <TouchableOpacity style={s.btn} onPress={handleRegister} disabled={loading || planLoading} activeOpacity={0.85}>
              {loading
                ? <ActivityIndicator color={COLORS.goldInk} />
                : (
                  <>
                    <Text style={s.btnText}>Create My Shop</Text>
                    <Ionicons name="arrow-forward" size={16} color={COLORS.goldInk} />
                  </>
                )}
            </TouchableOpacity>
          </View>

          <TouchableOpacity style={s.switchLink} onPress={() => navigation.goBack()} activeOpacity={0.7}>
            <Text style={s.switchText}>Already have an account? <Text style={s.switchTextBold}>Sign In</Text></Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const s = StyleSheet.create({
  guideBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1.5, borderColor: COLORS.primary, borderRadius: RADIUS.pill, paddingHorizontal: 16, paddingVertical: 12, marginBottom: 14, backgroundColor: COLORS.surface },
  guideText: { flex: 1, color: COLORS.primary, fontSize: 13.5, fontFamily: FONT.heading },
  root: { flex: 1, backgroundColor: COLORS.background },

  container: { flexGrow: 1, padding: 24, paddingTop: 56 },
  header: { alignItems: 'center', marginBottom: 20 },
  logo: { width: 64, height: 64, marginBottom: 8 },
  brand: { fontSize: 21, color: COLORS.ink, fontFamily: FONT.display },
  tagline: { fontSize: 13, color: COLORS.subtle, marginTop: 4, fontFamily: FONT.bodyRegular },

  planCard: {
    backgroundColor: COLORS.surface, borderRadius: RADIUS.lg, padding: 18, marginBottom: 18,
    borderWidth: 1, borderColor: COLORS.border, ...SHADOW.card,
  },
  planRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  planName: { color: COLORS.ink, fontSize: 15, fontFamily: FONT.heading },
  planPrice: { color: COLORS.primary, fontSize: 16, fontFamily: FONT.displaySemibold },
  cycleRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  cycleBtn: { flex: 1, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center' },
  cycleBtnOn: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  cycleText: { color: COLORS.subtle, fontSize: 12, fontFamily: FONT.heading },
  cycleTextOn: { color: '#fff' },
  planDesc: { color: COLORS.subtle, fontSize: 12, marginTop: 8, lineHeight: 17, fontFamily: FONT.bodyRegular },
  planTrialRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  planTrial: { color: COLORS.success, fontSize: 11, fontFamily: FONT.heading },
  planFallback: { color: COLORS.subtle, fontSize: 12, marginBottom: 18, textAlign: 'center', fontFamily: FONT.bodyRegular },

  card: {
    backgroundColor: COLORS.surface, borderRadius: RADIUS.xl, padding: 22,
    borderWidth: 1, borderColor: COLORS.border, ...SHADOW.card,
  },
  label: { fontSize: 11, fontFamily: FONT.heading, color: COLORS.subtle, marginBottom: 7, marginTop: 15, textTransform: 'uppercase', letterSpacing: 0.4 },
  inputRow: {
    flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderColor: COLORS.border,
    borderRadius: RADIUS.md, backgroundColor: COLORS.surfaceMuted, paddingHorizontal: 12,
  },
  inputRowFocused: { borderColor: COLORS.navy, backgroundColor: COLORS.surface },
  inputIcon: { marginRight: 8 },
  input: { flex: 1, paddingVertical: 12, fontSize: 15, color: COLORS.ink, fontFamily: FONT.bodyRegular },

  btn: {
    marginTop: 24, backgroundColor: COLORS.gold, borderRadius: RADIUS.md,
    paddingVertical: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  btnText: { color: COLORS.goldInk, fontSize: 16, fontFamily: FONT.displaySemibold },
  switchLink: { marginTop: 20, alignItems: 'center' },
  switchText: { color: COLORS.subtle, fontSize: 13, fontFamily: FONT.bodyRegular },
  switchTextBold: { color: COLORS.primary, fontFamily: FONT.heading },
});
