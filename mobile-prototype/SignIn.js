import React, { useEffect, useRef, useState, useEffectEvent } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { Image } from 'expo-image';
import { getNetworkStateAsync, useNetworkState } from 'expo-network';
import { ArrowRight, WifiOff } from 'lucide-react-native';
import { auth, watchEmailLink } from './auth';
import { demoAccounts, providers } from './accounts.mjs';
import { Action, c, common as s, Field, grow, Hit, Label, LanguageButton, Pack, row } from './ui';

export function providerName(provider, t) {
  return { google: 'Google', apple: 'Apple', github: 'GitHub', email: t('E-Mail', 'Email') }[
    provider
  ];
}

const offline = (state) => state.isConnected === false || state.isInternetReachable === false;

export default function SignIn({ lang, onLanguage, onLogin, failed }) {
  const t = (de, en) => (lang === 'de' ? de : en);
  const [step, setStep] = useState('choose');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState(failed ? 'storage' : '');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const network = useNetworkState();
  const disconnected = offline(network);
  useEffect(() => {
    if (Platform.OS === 'web') document.documentElement.lang = lang;
  }, [lang]);
  const receive = useEffectEvent((url) => {
    if (!pending.current) void submit('email', url);
  });
  useEffect(() => watchEmailLink(receive), []);
  const notice = {
    limit: t(
      'Versandlimit erreicht. Bitte versuche es später erneut.',
      'Email limit reached. Try again later.',
    ),
    link: t(
      'Link ungültig oder abgelaufen. Fordere eine neue E-Mail an.',
      'Invalid or expired link. Request a new email.',
    ),
    identity: t(
      'Zugang nicht eindeutig. Dein Regal bleibt unverändert. Versuche deinen bisherigen Anmeldeweg oder bitte um Hilfe.',
      'This sign-in could not be linked to one shelf. Your shelf is unchanged. Try your previous sign-in method or ask for help.',
    ),
    config: t('Die Anmeldung ist noch nicht eingerichtet.', 'Sign-in has not been configured.'),
    storage: t(
      'Konto konnte nicht geöffnet werden. Prüfe den Gerätespeicher.',
      'Cannot open account. Check device storage.',
    ),
    address: t('Gib eine gültige E-Mail-Adresse ein.', 'Enter a valid email address.'),
    code: t(
      'Code falsch oder abgelaufen. Bitte erneut versuchen.',
      'Invalid or expired code. Please try again.',
    ),
    auth: t(
      'Anmeldung fehlgeschlagen. Prüfe deine Verbindung und versuche es erneut.',
      'Sign-in failed. Check your connection and try again.',
    ),
  }[auth.configured === false ? 'config' : problem];
  const disabled = busy || disconnected || auth.configured === false;

  async function submit(provider, link) {
    if (pending.current || (!link && disabled)) return;
    pending.current = true;
    setBusy(true);
    setProblem('');
    try {
      if (!link && offline(await getNetworkStateAsync())) return;
      if (!link && provider === 'email' && step !== 'code') {
        if (step === 'choose' && !auth.demo) return setStep('address');
        if (!auth.demo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
          return setProblem('address');
        await auth.sendCode(email.trim());
        return setStep('code');
      }
      if (!link && provider === 'email' && !/^\d{6,10}$/.test(code)) return setProblem('code');
      const account = link
        ? await auth.openEmail(link)
        : await auth.signIn(provider, email.trim(), code);
      if (!account) return;
      try {
        onLogin(account);
      } catch {
        auth.signOut?.();
        setProblem('storage');
      }
    } catch (error) {
      if (error.message !== 'cancel')
        setProblem(
          ['identity', 'code', 'config', 'link', 'limit'].includes(error.message)
            ? error.message
            : 'auth',
        );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={grow} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ alignItems: 'center', padding: 20 }}
      >
        <View style={{ width: '100%', maxWidth: 440, gap: 20 }}>
          <View style={s.spread}>
            <Image
              source={require('./assets/yummy_rater_logo_dark.svg')}
              contentFit="contain"
              style={{ width: 126, height: 25 }}
              accessibilityLabel="Yummy Rater"
            />
            <LanguageButton {...{ lang, onLanguage, t }} />
          </View>
          {step === 'choose' && (
            <View
              aria-hidden
              style={[
                row,
                {
                  justifyContent: 'center',
                  backgroundColor: c.mint,
                  borderRadius: 24,
                  paddingVertical: 22,
                  gap: 0,
                },
              ]}
            >
              {[1, 0, 7].map((photo, i) => (
                <View
                  key={photo}
                  style={{
                    transform: [{ rotate: (i - 1) * 9 + 'deg' }],
                    zIndex: i === 1 ? 1 : 0,
                    marginHorizontal: -5,
                    borderColor: c.white,
                    borderWidth: 4,
                    borderRadius: 18,
                  }}
                >
                  <Pack item={{ photo }} size={i === 1 ? 98 : 82} />
                </View>
              ))}
            </View>
          )}
          <View style={{ gap: 6 }}>
            <Label strong size={30} accessibilityRole="header">
              {step === 'choose'
                ? t('Dein Regal wartet', 'Your shelf awaits')
                : step === 'address'
                  ? t('Mit E-Mail anmelden', 'Sign in with email')
                  : auth.demo
                    ? t('Code eingeben', 'Enter code')
                    : t('E-Mail öffnen', 'Check your email')}
            </Label>
            <Label color={c.subtle}>
              {step === 'choose'
                ? auth.demo
                  ? t(
                      'Wähle ein Testkonto. Die Anmeldung ist simuliert. Deine Bewertungen bleiben auf diesem Gerät.',
                      'Choose a test account. Sign-in is simulated. Your ratings stay on this device.',
                    )
                  : t(
                      'Testprojekt: Einträge, Notizen und Fotos werden mit Supabase abgeglichen. Nur Testdaten verwenden.',
                      'Test project: Entries, notes and photos sync to Supabase. Use test data only.',
                    )
                : step === 'address'
                  ? t(
                      'Wir schicken dir eine E-Mail zur Anmeldung.',
                      'We’ll email you a sign-in link or code.',
                    )
                  : auth.demo
                    ? t(
                        'Dein Testcode ist 246810. Es wird keine E-Mail verschickt.',
                        'Your test code is 246810. No email will be sent.',
                      )
                    : t(
                        'Öffne den neuesten Link auf diesem Gerät. Enthält die E-Mail stattdessen einen Zahlencode, gib ihn hier ein.',
                        'Open the latest link on this device. If the email contains a numeric code instead, enter it here.',
                      )}
            </Label>
          </View>
          {disconnected && (
            <View style={[s.panel, row]}>
              <WifiOff size={22} color={c.ink} />
              <Label style={grow} accessibilityRole="alert">
                {t(
                  'Du bist offline. Zum Anmelden brauchst du eine Internetverbindung.',
                  'You’re offline. Connect to the internet to sign in.',
                )}
              </Label>
            </View>
          )}
          {!!notice && (
            <Label accessibilityRole="alert" color={c.red}>
              {notice}
            </Label>
          )}
          {step === 'choose' ? (
            <View style={{ gap: 10 }}>
              {providers.map((provider, i) => {
                const name = providerName(provider, t);
                const testName = demoAccounts.find((a) => a.provider === provider).name;
                const label = t('Mit ' + name + ' anmelden', 'Sign in with ' + name);
                return (
                  <Hit
                    key={provider}
                    label={label}
                    accessibilityHint={
                      auth.demo ? t('Testkonto ', 'Test account ') + testName : undefined
                    }
                    disabled={disabled}
                    accessibilityState={{ disabled }}
                    onPress={() => submit(provider)}
                    style={[
                      row,
                      {
                        padding: 15,
                        backgroundColor: i === 0 && auth.demo ? c.sun : c.white,
                        borderWidth: 1,
                        borderColor: i === 0 && auth.demo ? c.sun : c.line,
                        opacity: disabled ? 0.55 : 1,
                      },
                    ]}
                  >
                    <Label strong style={grow}>
                      {label}
                    </Label>
                    {auth.demo && <Label size={14}>{testName}</Label>}
                    <ArrowRight size={19} color={c.ink} />
                  </Hit>
                );
              })}
              {auth.demo && (
                <Label size={14} color={c.subtle}>
                  {t(
                    'Schon die frühere Demo genutzt? Deine Einträge findest du bei Mia.',
                    'Used the earlier demo? Find your entries under Mia.',
                  )}
                </Label>
              )}
            </View>
          ) : (
            <View style={s.section}>
              {step === 'address' ? (
                <Field
                  label={t('E-Mail-Adresse', 'Email address')}
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  editable={!busy}
                />
              ) : (
                <Field
                  label={
                    auth.demo
                      ? t('Einmalcode', 'One-time code')
                      : t('Einmalcode (falls vorhanden)', 'One-time code (if provided)')
                  }
                  value={code}
                  onChangeText={setCode}
                  keyboardType="number-pad"
                  autoComplete="one-time-code"
                  maxLength={10}
                  editable={!busy}
                />
              )}
              <Action
                primary
                disabled={disabled || (step === 'code' && !code)}
                onPress={() => submit('email')}
              >
                {step === 'address'
                  ? t('E-Mail anfordern', 'Send email')
                  : t('Anmelden', 'Sign in')}
              </Action>
              <Action
                disabled={busy}
                onPress={() => {
                  auth.cancelEmail?.();
                  setStep('choose');
                  setCode('');
                  setEmail('');
                  setProblem('');
                }}
              >
                {t('Zurück', 'Back')}
              </Action>
            </View>
          )}
          {busy && (
            <Label accessibilityLiveRegion="polite">{t('Bitte warten …', 'Please wait…')}</Label>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
