import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { gql } from '../api/graphql';
import { COLORS, FONT, RADIUS } from '../theme';
import { CatalogueModule, GUIDE, PlanOffer, ROLES, cheaperPlan, findModules, needsMap, offered, withNeeds } from '../lib/moduleFinder';

interface Props {
  cycle: 'monthly' | 'yearly';
  chosen: string[];
  onChange: (codes: string[]) => void;
  plans: PlanOffer[];
  onUsePlan: (code: string) => void;
}

const kw = (n: number) => `K${Math.round(n).toLocaleString()}`;

/** Choose modules without picking a plan: pick your job or search in your own words. The same as on the website. */
export default function ModulePicker({ cycle, chosen, onChange, plans, onUsePlan }: Props) {
  const [modules, setModules] = useState<CatalogueModule[]>([]);
  const [needs, setNeeds] = useState<Record<string, string[]>>({});
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [role, setRole] = useState('');
  const [search, setSearch] = useState('');

  const load = useCallback(() => {
    setState('loading');
    Promise.all([gql<any>(`query { modules(isActive:true) { code name monthlyPrice yearlyPrice } }`), gql<any>(`query { moduleRequirements }`)])
      .then(([m, r]) => {
        const rows = offered(m?.modules);
        const req = typeof r?.moduleRequirements === 'string' ? JSON.parse(r.moduleRequirements) : r?.moduleRequirements;
        if (!rows.length || !req?.modules) throw new Error('no catalogue');
        setModules(rows);
        setNeeds(needsMap(req.modules));
        setState('ready');
      })
      .catch(() => setState('failed'));
  }, []);
  useEffect(() => { load(); }, [load]);

  const byCode = useMemo(() => Object.fromEntries(modules.map((m) => [m.code, m])) as Record<string, CatalogueModule>, [modules]);
  const switchedOn = withNeeds(chosen, needs);
  const price = (m?: CatalogueModule) => (m ? (cycle === 'yearly' ? m.yearlyPrice : m.monthlyPrice) : 0);
  const total = switchedOn.reduce((n, c) => n + price(byCode[c]), 0);
  const monthlyTotal = switchedOn.reduce((n, c) => n + (byCode[c]?.monthlyPrice || 0), 0);
  const better = chosen.length ? cheaperPlan(switchedOn, monthlyTotal, plans) : null;
  const shown = findModules(modules, role, search);
  const unit = cycle === 'yearly' ? 'a year' : 'a month';
  const toggle = (code: string) => onChange(chosen.includes(code) ? chosen.filter((c) => c !== code) : [...chosen, code]);

  if (state === 'loading') return <ActivityIndicator color={COLORS.primary} style={{ marginVertical: 24 }} />;
  if (state === 'failed') {
    return (
      <View style={s.failed}>
        <Text style={s.does}>Couldn't load the modules. Check your internet.</Text>
        <TouchableOpacity onPress={load} style={s.chip}><Text style={s.chipText}>Try again</Text></TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={{ gap: 10, marginBottom: 18 }}>
      <View style={s.search}>
        <Ionicons name="search" size={16} color={COLORS.faint} />
        <TextInput style={s.searchInput} value={search} onChangeText={setSearch} autoCapitalize="none"
          placeholder="Search, e.g. payslip, cash flow, stock" placeholderTextColor={COLORS.faint} accessibilityLabel="Search modules" />
        {!!search && <TouchableOpacity onPress={() => setSearch('')} accessibilityLabel="Clear search"><Ionicons name="close-circle" size={17} color={COLORS.faint} /></TouchableOpacity>}
      </View>

      <Text style={s.heading}>Or choose your job</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {[{ key: '', label: 'All modules' }, ...ROLES].map((r) => {
          const on = !search && role === r.key;
          return (
            <TouchableOpacity key={r.key || 'all'} style={[s.chip, on && s.chipOn]} onPress={() => { setRole(r.key); setSearch(''); }}
              accessibilityRole="button" accessibilityState={{ selected: on }}>
              <Text style={[s.chipText, on && { color: '#fff' }]}>{r.label}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {shown.length === 0 && <Text style={[s.does, { textAlign: 'center', padding: 16 }]}>No module matches that. Try another word.</Text>}
      {shown.map((m) => {
        const picked = chosen.includes(m.code);
        const pulledIn = !picked && switchedOn.includes(m.code);
        const alsoNeeds = withNeeds([m.code], needs).filter((c) => c !== m.code && byCode[c]);
        return (
          <TouchableOpacity key={m.code} style={[s.module, (picked || pulledIn) && s.moduleOn]} onPress={() => !pulledIn && toggle(m.code)} activeOpacity={0.8}
            accessibilityRole="checkbox" accessibilityState={{ checked: picked || pulledIn, disabled: pulledIn }} accessibilityLabel={m.name}>
            <Ionicons name={picked || pulledIn ? 'checkbox' : 'square-outline'} size={22} color={picked || pulledIn ? COLORS.primary : COLORS.subtle} />
            <View style={{ flex: 1 }}>
              <Text style={s.name}>{m.name}</Text>
              <Text style={s.does}>{GUIDE[m.code].does}</Text>
              <Text style={s.price}>{kw(price(m))} <Text style={s.does}>{unit}</Text></Text>
              {!!pulledIn && <Text style={s.note}>Included because something you chose needs it</Text>}
              {!pulledIn && alsoNeeds.length > 0 && <Text style={s.does}>Needs {alsoNeeds.map((c) => byCode[c].name).join(', ')}</Text>}
            </View>
          </TouchableOpacity>
        );
      })}

      <View style={s.total}>
        {chosen.length === 0 ? (
          <Text style={s.does}>Nothing chosen yet. Setting up your business is free: you pay only for the modules you choose.</Text>
        ) : (
          <>
            <Text style={s.name}>{kw(total)} {unit} for {switchedOn.length} module{switchedOn.length === 1 ? '' : 's'}</Text>
            <Text style={s.does}>{switchedOn.map((c) => byCode[c]?.name || c).join(' · ')}</Text>
            <Text style={s.does}>Includes 2 users, 1 branch and 1 warehouse.</Text>
          </>
        )}
        {!!better && (
          <TouchableOpacity style={s.better} onPress={() => onUsePlan(better.code)} accessibilityRole="button">
            <Text style={s.betterText}>The {better.name} plan includes all of these for {kw(better.monthly)} a month instead of {kw(monthlyTotal)}. Tap to use {better.name}.</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  failed: { alignItems: 'center', gap: 10, marginVertical: 18 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: COLORS.surface, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 12, paddingVertical: 10 },
  searchInput: { flex: 1, fontSize: 14, color: COLORS.ink, padding: 0 },
  heading: { fontSize: 12, color: COLORS.ink, fontFamily: FONT.heading },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface },
  chipOn: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { fontSize: 12, color: COLORS.ink, fontFamily: FONT.body },
  module: { flexDirection: 'row', gap: 10, backgroundColor: COLORS.surface, borderRadius: RADIUS.lg, padding: 12, borderWidth: 1.5, borderColor: COLORS.border },
  moduleOn: { borderColor: COLORS.primary },
  name: { fontSize: 14, color: COLORS.ink, fontFamily: FONT.heading },
  does: { fontSize: 12, color: COLORS.subtle, lineHeight: 17, marginTop: 2, fontFamily: FONT.bodyRegular },
  price: { fontSize: 14, color: COLORS.ink, marginTop: 4, fontFamily: FONT.displaySemibold },
  note: { fontSize: 11, color: COLORS.primary, marginTop: 2, fontFamily: FONT.body },
  total: { backgroundColor: COLORS.surface, borderRadius: RADIUS.lg, padding: 12, borderWidth: 1, borderColor: COLORS.border },
  better: { marginTop: 8, borderRadius: RADIUS.md, borderWidth: 1, borderColor: '#6EE7B7', backgroundColor: '#ECFDF5', padding: 10 },
  betterText: { fontSize: 12, color: '#065F46', lineHeight: 17, fontFamily: FONT.body },
});
