// The setup assistant as a conversation, the same as on the website: one question, an answer, the next, then a
// recommendation. Used before sign-up and, for a business that already subscribes, to add what is missing.
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { gql } from '../api/graphql';
import { COLORS, FONT, RADIUS } from '../theme';
import { CatalogueModule, needsMap, offered } from '../lib/moduleFinder';
import { Answer, PlanOption, QUESTIONS, Recommendation, recommend } from '../lib/setupGuide';

interface Props {
  visible: boolean;
  mode: 'signup' | 'upgrade';
  /** plans a new business could start on (sign-up), or the present plan's limits (upgrade) */
  plans: PlanOption[];
  /** module codes the business already has (upgrade only) */
  have?: string[];
  currency?: string;
  busy?: boolean;
  message?: string;
  onApply: (result: Recommendation, cycle: 'monthly' | 'yearly') => void;
  onClose: () => void;
}

type Stage = 'questions' | 'people' | 'result';

export default function SetupGuide({ visible, mode, plans, have = [], currency = 'ZMW', busy, message, onApply, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const [modules, setModules] = useState<CatalogueModule[]>([]);
  const [needs, setNeeds] = useState<Record<string, string[]>>({});
  const [load, setLoad] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [tries, setTries] = useState(0);
  const [stage, setStage] = useState<Stage>('questions');
  const [at, setAt] = useState(0);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [total, setTotal] = useState('');
  const [signIns, setSignIns] = useState('');
  const [branches, setBranches] = useState('1');
  const [cycle, setCycle] = useState<'monthly' | 'yearly'>('monthly');

  useEffect(() => {
    if (!visible) return;
    setLoad('loading');
    Promise.all([gql<any>('query { modules(isActive:true) { code name monthlyPrice yearlyPrice } }'), gql<any>('query { moduleRequirements }')])
      .then(([m, r]) => {
        const rows = offered(m?.modules);
        const req = typeof r?.moduleRequirements === 'string' ? JSON.parse(r.moduleRequirements) : r?.moduleRequirements;
        if (!rows.length || !req?.modules) throw new Error('no catalogue');
        setModules(rows); setNeeds(needsMap(req.modules)); setLoad('ready');
      })
      .catch(() => setLoad('failed'));
  }, [visible, tries]);

  const questions = useMemo(() => QUESTIONS.filter((q) => q.modules.some((c) => modules.some((m) => m.code === c))), [modules]);
  const q = questions[Math.min(at, Math.max(questions.length - 1, 0))];
  const reply = (a: Answer) => {
    setAnswers((old) => ({ ...old, [q.id]: a }));
    if (at + 1 < questions.length) setAt(at + 1); else setStage('people');
  };
  const back = () => {
    if (stage === 'result') setStage('people');
    else if (stage === 'people') { setStage('questions'); setAt(questions.length - 1); }
    else if (at > 0) setAt(at - 1);
    else onClose();
  };

  const totalN = Math.max(0, Math.round(Number(total) || 0));
  const signN = Math.max(0, Math.round(Number(signIns) || 0));
  const branchN = Math.max(1, Math.round(Number(branches) || 1));
  const problem = !totalN ? 'Say how many people work in the business.' : !signN ? 'At least one person has to sign in.' : signN > totalN ? 'More people sign in than work there. Check the two numbers.' : '';
  const result = stage === 'result' ? recommend({ answers, titles, totalPeople: totalN, signIns: signN, branches: branchN }, modules, needs, plans) : null;
  const byCode = Object.fromEntries(modules.map((m) => [m.code, m])) as Record<string, CatalogueModule>;
  const money = (n: number) => `${currency} ${Math.round(n).toLocaleString()}`;
  const price = (c: string) => (cycle === 'yearly' ? byCode[c].yearlyPrice : byCode[c].monthlyPrice);
  const toAdd = result ? result.needed.filter((c) => !have.includes(c)) : [];
  const shownTotal = !result ? 0 : mode === 'upgrade' ? toAdd.reduce((n, c) => n + price(c), 0) : cycle === 'yearly' ? result.yearly : result.monthly;
  const progress = stage === 'result' ? 100 : stage === 'people' ? 92 : Math.round((at / (questions.length + 1)) * 100);

  const Choice = ({ label, onPress }: { label: string; onPress: () => void }) => (
    <TouchableOpacity style={s.choice} onPress={onPress} activeOpacity={0.8} accessibilityRole="button"><Text style={s.choiceText}>{label}</Text></TouchableOpacity>
  );
  const Gold = ({ label, onPress, off }: { label: string; onPress: () => void; off?: boolean }) => (
    <TouchableOpacity style={[s.gold, off && { opacity: 0.55 }]} onPress={onPress} disabled={off} activeOpacity={0.85} accessibilityRole="button"><Text style={s.goldText}>{label}</Text></TouchableOpacity>
  );

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={back}>
      <KeyboardAvoidingView style={s.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[s.top, { paddingTop: insets.top + 12 }]}>
          <View style={s.row}>
            <Ionicons name="sparkles" size={18} color={COLORS.gold} />
            <Text style={s.topTitle}>Setup assistant</Text>
            <TouchableOpacity onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close the assistant"><Ionicons name="close" size={22} color="#FFFFFF" /></TouchableOpacity>
          </View>
          <View style={s.track}><View style={[s.fill, { width: `${progress}%` }]} /></View>
        </View>

        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 12 }} keyboardShouldPersistTaps="handled">
          {load === 'loading' && <ActivityIndicator color={COLORS.primary} style={{ marginTop: 40 }} />}
          {load === 'failed' && (<><Text style={s.text}>The price list could not be read. Check your internet.</Text><Gold label="Try again" onPress={() => setTries((t) => t + 1)} /></>)}

          {load === 'ready' && stage === 'questions' && q && (<>
            <Text style={s.small}>Question {at + 1} of {questions.length}</Text>
            <View style={s.bubble}>
              <Text style={s.ask}>{q.ask}</Text>
              {!!q.hint && <Text style={s.text}>{q.hint}</Text>}
            </View>
            {q.kind === 'job' && (<>
              <Text style={s.small}>What do you call that person? (optional)</Text>
              <TextInput style={s.input} value={titles[q.id] || ''} onChangeText={(v) => setTitles((t) => ({ ...t, [q.id]: v }))} maxLength={60} placeholder="For example: shop attendant" placeholderTextColor={COLORS.faint} />
            </>)}
            {q.kind === 'job' ? (<>
              <Choice label="Yes, and they will use the system themselves" onPress={() => reply('signs_in')} />
              <Choice label="Yes, but they won't sign in: someone else records their work" onPress={() => reply('recorded')} />
              <Choice label="No, nobody does this" onPress={() => reply('no')} />
            </>) : (<>
              <Choice label="Yes" onPress={() => reply('signs_in')} />
              <Choice label="No, or not now" onPress={() => reply('no')} />
            </>)}
          </>)}

          {load === 'ready' && stage === 'people' && (<>
            <View style={s.bubble}>
              <Text style={s.ask}>Last one: how many people, and how many places?</Text>
              <Text style={s.text}>One person may do several of those jobs, so count each person once. People who never sign in, such as drivers, cleaners and guards, belong in the first number only.</Text>
            </View>
            {([['People who work in the business', total, setTotal], ['Of those, how many will sign in', signIns, setSignIns], ['Shops, branches or sites', branches, setBranches]] as const).map(([label, value, set]) => (
              <View key={label}>
                <Text style={s.label}>{label}</Text>
                <TextInput style={s.input} value={value} onChangeText={set} keyboardType="number-pad" accessibilityLabel={label} />
              </View>
            ))}
            <Gold label="Show what I need" off={!!problem} onPress={() => setStage('result')} />
            {!!problem && <Text style={[s.small, { textAlign: 'center' }]}>{problem}</Text>}
          </>)}

          {load === 'ready' && result && (!result.needed.length ? <Text style={s.text}>You answered no to every job, so there is nothing to suggest. Go back and change an answer.</Text> : (<>
            <View style={s.bubble}>
              <Text style={s.ask}>{mode === 'upgrade' ? (toAdd.length ? 'Here is what to add' : 'You already have everything this work needs') : result.plan ? `Start with the ${result.plan.name} plan` : 'Pay only for these modules'}</Text>
              {result.items.map((i) => (
                <View key={i.code} style={s.item}>
                  <Ionicons name="checkmark-circle" size={18} color={COLORS.success} />
                  <View style={{ flex: 1 }}><Text style={s.itemName}>{i.name}</Text><Text style={s.text}>{i.why}</Text></View>
                  {mode === 'upgrade' ? <Text style={s.itemPrice}>{have.includes(i.code) ? 'You have it' : money(price(i.code))}</Text> : !result.plan && <Text style={s.itemPrice}>{money(price(i.code))}</Text>}
                </View>
              ))}
              <View style={s.cycles}>
                {(['monthly', 'yearly'] as const).map((c) => (
                  <TouchableOpacity key={c} onPress={() => setCycle(c)} style={[s.cycle, cycle === c && s.cycleOn]} accessibilityRole="button" accessibilityState={{ selected: cycle === c }}>
                    <Text style={[s.cycleText, cycle === c && { color: '#FFFFFF' }]}>{c === 'monthly' ? 'Monthly' : 'Yearly'}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              {(mode === 'signup' || toAdd.length > 0) && <Text style={s.total}>{mode === 'upgrade' ? 'Added to your bill: ' : 'After the trial: '}{money(shownTotal)} {cycle === 'yearly' ? 'a year' : 'a month'}</Text>}
            </View>

            <View style={s.bubble}>
              <Text style={s.ask}>Your people</Text>
              {result.people.map((p) => (
                <View key={p.job} style={s.item}><Text style={[s.text, { flex: 1 }]}>{p.title ? `${p.title}: ${p.job.toLowerCase()}` : p.job}</Text><Text style={s.itemPrice}>{p.signsIn ? 'Signs in' : 'No sign-in'}</Text></View>
              ))}
              <Text style={[s.text, { marginTop: 6 }]}>{signN} of {totalN} will sign in.{result.notInSystem > 0 ? ` The other ${result.notInSystem} need no sign-in${result.needed.includes('payroll') || result.needed.includes('human_resources') ? '; you can still keep their employee records' : ''}.` : ''}</Text>
            </View>
            {result.warnings.map((w) => <Text key={w} style={s.warn}>{w}</Text>)}
            {!!message && <Text style={s.warn}>{message}</Text>}
            {mode === 'signup' ? <Gold label="Use this setup" onPress={() => onApply(result, cycle)} />
              : toAdd.length > 0 && (<>
                <Gold label={busy ? 'Switching on…' : 'Authorise and switch on'} off={busy} onPress={() => onApply(result, cycle)} />
                <Text style={[s.small, { textAlign: 'center' }]}>Nothing changes until you press this. It appears on your next invoice.</Text>
              </>)}
          </>))}

          {(stage !== 'questions' || at > 0) && (
            <TouchableOpacity onPress={back} style={s.back} accessibilityRole="button"><Ionicons name="arrow-back" size={16} color={COLORS.accent} /><Text style={s.backText}>Back</Text></TouchableOpacity>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  top: { backgroundColor: COLORS.primary, paddingHorizontal: 16, paddingBottom: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  topTitle: { flex: 1, color: '#FFFFFF', fontSize: 16, fontFamily: FONT.displaySemibold },
  track: { height: 6, borderRadius: 3, backgroundColor: '#33508A', marginTop: 12 },
  fill: { height: 6, borderRadius: 3, backgroundColor: COLORS.gold },
  bubble: { backgroundColor: COLORS.surface, borderRadius: RADIUS.xl, padding: 14, borderWidth: 1, borderColor: COLORS.border },
  ask: { fontSize: 16, color: COLORS.ink, fontFamily: FONT.displaySemibold, lineHeight: 22 },
  text: { fontSize: 13.5, color: COLORS.subtle, fontFamily: FONT.bodyRegular, lineHeight: 19, marginTop: 4 },
  small: { fontSize: 12, color: COLORS.subtle, fontFamily: FONT.body },
  label: { fontSize: 13, color: COLORS.ink, fontFamily: FONT.heading, marginBottom: 6 },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.md, backgroundColor: COLORS.surface, paddingHorizontal: 12, paddingVertical: 11, fontSize: 15, color: COLORS.ink, fontFamily: FONT.bodyRegular },
  choice: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.lg, padding: 14, minHeight: 48, justifyContent: 'center' },
  choiceText: { color: COLORS.ink, fontSize: 14, fontFamily: FONT.heading },
  gold: { backgroundColor: COLORS.gold, borderRadius: RADIUS.pill, minHeight: 50, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  goldText: { color: COLORS.goldInk, fontSize: 15, fontFamily: FONT.displaySemibold },
  item: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 10 },
  itemName: { color: COLORS.ink, fontSize: 14, fontFamily: FONT.heading },
  itemPrice: { color: COLORS.ink, fontSize: 12, fontFamily: FONT.heading },
  cycles: { flexDirection: 'row', gap: 8, marginTop: 14 },
  cycle: { borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.pill, paddingHorizontal: 16, paddingVertical: 8 },
  cycleOn: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  cycleText: { color: COLORS.ink, fontSize: 13, fontFamily: FONT.heading },
  total: { marginTop: 10, color: COLORS.ink, fontSize: 15, fontFamily: FONT.displaySemibold },
  warn: { backgroundColor: '#FFFBEB', color: '#92400E', borderRadius: RADIUS.lg, padding: 12, fontSize: 13, lineHeight: 19, fontFamily: FONT.bodyRegular },
  back: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 10 },
  backText: { color: COLORS.accent, fontSize: 14, fontFamily: FONT.heading },
});
