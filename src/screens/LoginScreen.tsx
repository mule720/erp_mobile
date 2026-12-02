import React, { useEffect, useState } from 'react';
import { rememberedEmail, remembersMe, setRemember } from '../lock/prefs';
import {
  Image, View, Text, TextInput, TouchableOpacity, StyleSheet,
  ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { gql } from '../api/graphql';
import { lekisaSignIn } from '../api/lekisa';
import { useAuth } from '../store/AuthContext';
import { COLORS, FONT, RADIUS, SHADOW } from '../theme';
import { registerForPushNotificationsAsync } from '../lib/pushNotifications';
import { registerSoftPosDevice } from '../lib/softPosApi';

const LOGIN = `
  mutation($email: String!, $password: String!) {
    authLogin(email: $email, password: $password) {
      ok error
      auth {
        token
        refreshToken
        user { id email firstName lastName fullName }
        tenant { id name }
      }
    }
  }
`;

const FIND_EMPLOYEE = `
  query($tenantId: UUID!, $email: String!) {
    employees(tenantId: $tenantId, email: $email, limit: 1) {
      id
    }
  }
`;

export default function LoginScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();      // keeps the last field and button clear of the system navigation buttons
  const { signIn, setEmployeeId } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);   // the eye on the password box
  const [focused, setFocused] = useState<'email' | 'password' | null>(null);
  const [loading, setLoading] = useState(false);
  // sellers can sign in with their Lekisa shop account, as on the website
  const [viaLekisa, setViaLekisa] = useState(false);
  const [remember, setRememberMe] = useState(true);
  useEffect(() => {
    remembersMe().then(setRememberMe);
    rememberedEmail().then(saved => { if (saved) setEmail(current => current || saved); });
  }, []);

  const handleLogin = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert('Required', 'Please enter your email, phone number or username, and your password.');
      return;
    }
    setLoading(true);
    try {
      let auth;
      if (viaLekisa) {
        auth = await lekisaSignIn(email.trim(), password);
      } else {
        const data = await gql(LOGIN, { email: email.trim(), password });
        const result = data?.authLogin;
        if (!result?.ok) throw new Error(result?.error || 'Login failed');
        auth = result.auth;
      }
      const { token, refreshToken, user, tenant } = auth;
      await setRemember(remember, user.email);
      await signIn(
        token,
        { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, fullName: user.fullName },
        { id: tenant.id, name: tenant.name },
        refreshToken,
      );

      let resolvedEmployeeId: string | undefined;
      try {
        const empData = await gql(FIND_EMPLOYEE, { tenantId: tenant.id, email: user.email });
        const emp = empData?.employees?.[0];
        if (emp?.id) {
          await setEmployeeId(emp.id);
          resolvedEmployeeId = emp.id;
        }
      } catch {}

      // Register device for Soft-POS push notifications (fire-and-forget)
      const staffRef = resolvedEmployeeId ?? user.id;
      registerForPushNotificationsAsync()
        .then(expoToken => {
          if (!expoToken) return;
          const deviceType = Platform.OS === 'ios' ? 'ios' : 'android';
          return registerSoftPosDevice({
            staffRef,
            expoToken,
            deviceType,
            label: `ERP Pro — ${Platform.OS}`,
          });
        })
        .catch(() => {});
    } catch (e: any) {
      Alert.alert('Login failed', e.message || 'Check your credentials and try again.');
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
            <Text style={s.tagline}>Your business, in your pocket</Text>
          </View>

          <View style={s.card}>
            {!!viaLekisa && <Text style={s.lekisaNote}>Sign in with your Lekisa seller account. Your shop opens here with its till and products.</Text>}
            <Text style={s.label}>{viaLekisa ? 'Lekisa email' : 'Email, phone or username'}</Text>
            <TextInput
              style={[s.input, focused === 'email' && s.inputFocused]}
              value={email}
              onChangeText={setEmail}
              onFocus={() => setFocused('email')}
              onBlur={() => setFocused(null)}
              placeholder={viaLekisa ? 'you@company.com' : 'Email, phone number or username'}
              placeholderTextColor={COLORS.faint}
              keyboardType={viaLekisa ? 'email-address' : 'default'}
              autoCapitalize="none"
              autoCorrect={false}
              // these tell Google and iPhone password filling which box is which
              autoComplete="username"
              textContentType="username"
              importantForAutofill="yes"
            />

            <Text style={s.label}>{viaLekisa ? 'Lekisa password' : 'Password'}</Text>
            <View>
              <TextInput
                style={[s.input, { paddingRight: 46 }, focused === 'password' && s.inputFocused]}
                value={password}
                onChangeText={setPassword}
                onFocus={() => setFocused('password')}
                onBlur={() => setFocused(null)}
                placeholder="••••••••"
                placeholderTextColor={COLORS.faint}
                secureTextEntry={!showPassword}
                autoComplete="current-password"
                textContentType="password"
                importantForAutofill="yes"
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="go"
                onSubmitEditing={handleLogin}
              />
              <TouchableOpacity
                onPress={() => setShowPassword(v => !v)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                style={{ position: 'absolute', right: 14, top: 0, bottom: 0, justifyContent: 'center' }}
                accessibilityRole="button" accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
              >
                <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color={COLORS.subtle} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity style={s.remember} onPress={() => setRememberMe(v => !v)} activeOpacity={0.7}
              accessibilityRole="checkbox" accessibilityState={{ checked: remember }} accessibilityLabel="Remember me">
              <Ionicons name={remember ? 'checkbox' : 'square-outline'} size={21} color={remember ? COLORS.primary : COLORS.subtle} />
              <Text style={s.rememberText}>Remember me</Text>
            </TouchableOpacity>

            <TouchableOpacity style={s.btn} onPress={handleLogin} disabled={loading} activeOpacity={0.85}>
              {loading
                ? <ActivityIndicator color={COLORS.goldInk} />
                : (
                  <>
                    <Text style={s.btnText}>{viaLekisa ? 'Sign in with Lekisa' : 'Sign In'}</Text>
                    <Ionicons name="arrow-forward" size={16} color={COLORS.goldInk} />
                  </>
                )}
            </TouchableOpacity>
          </View>

          <TouchableOpacity style={s.lekisaBtn} onPress={() => { setViaLekisa(v => !v); setPassword(''); }} activeOpacity={0.8} accessibilityRole="button">
            <Ionicons name={viaLekisa ? 'arrow-back' : 'bag-handle-outline'} size={17} color="#C2410C" />
            <Text style={s.lekisaText}>{viaLekisa ? 'Use my NetOn ERP password' : 'Sign in with Lekisa account'}</Text>
          </TouchableOpacity>

          <TouchableOpacity style={s.switchLink} onPress={() => navigation.navigate('Register')} activeOpacity={0.7}>
            <Text style={s.switchText}>New business? <Text style={s.switchTextBold}>Create an account</Text></Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },

  container: { flexGrow: 1, justifyContent: 'center', padding: 24, paddingTop: 72 },
  // the website's navy panel, holding the logo
  header: { alignItems: 'center', marginBottom: 20, backgroundColor: COLORS.primary, borderRadius: RADIUS.xl, paddingVertical: 24, paddingHorizontal: 16, borderBottomWidth: 4, borderBottomColor: COLORS.gold },
  logo: { width: 72, height: 72, marginBottom: 10, backgroundColor: '#FFFFFF', borderRadius: 16 },
  brand: { fontSize: 24, color: '#FFFFFF', fontFamily: FONT.display },
  tagline: { fontSize: 14, color: '#CFE0FF', marginTop: 6, fontFamily: FONT.bodyRegular },

  card: {
    backgroundColor: COLORS.surface, borderRadius: RADIUS.xl, padding: 24,
    borderWidth: 1, borderColor: COLORS.border, ...SHADOW.card,
  },
  label: { fontSize: 12, fontFamily: FONT.heading, color: COLORS.subtle, marginBottom: 8, marginTop: 16, textTransform: 'uppercase', letterSpacing: 0.4 },
  input: {
    borderWidth: 1.5, borderColor: COLORS.border, borderRadius: RADIUS.md,
    paddingHorizontal: 14, paddingVertical: 13, fontSize: 15, color: COLORS.ink,
    backgroundColor: COLORS.surfaceMuted, fontFamily: FONT.bodyRegular,
  },
  remember: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16, paddingVertical: 4 },
  rememberText: { fontSize: 14, color: COLORS.ink, fontFamily: FONT.bodyRegular },
  lekisaNote: { fontSize: 12, color: '#9A3412', backgroundColor: '#FFF7ED', borderRadius: RADIUS.md, padding: 10, lineHeight: 18, fontFamily: FONT.bodyRegular },
  lekisaBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 14, paddingVertical: 13, borderRadius: RADIUS.md, borderWidth: 1, borderColor: '#FDBA74', backgroundColor: '#FFF7ED' },
  lekisaText: { color: '#C2410C', fontSize: 14, fontFamily: FONT.heading },
  inputFocused: { borderColor: COLORS.navy, backgroundColor: COLORS.surface },
  btn: {
    marginTop: 26, backgroundColor: COLORS.gold, borderRadius: RADIUS.pill,
    paddingVertical: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  btnText: { color: COLORS.goldInk, fontSize: 16, fontFamily: FONT.displaySemibold },

  switchLink: { marginTop: 24, alignItems: 'center' },
  switchText: { color: COLORS.subtle, fontSize: 13, fontFamily: FONT.bodyRegular },
  switchTextBold: { color: COLORS.primary, fontFamily: FONT.heading },
});
