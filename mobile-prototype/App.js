import React, { useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { ArrowLeft, ScanBarcode } from 'lucide-react-native';
import { lookup, saveEntry, removeEntry, withoutBarcode } from './catalog.mjs';
import { sessions, watchSession } from './store';
import SignIn from './SignIn';
import { c, common as s, row, grow, Action, Label, Hit, PhotoContext } from './ui';
import Collection from './Collection';
import Preferences from './Preferences';
import { useNetworkState } from 'expo-network';
import { clearLookup } from './food.mjs';
import { useFoodSetting, useShelfLookups } from './FoodLookup';
import Detail from './Detail';
import { Compare, LinkPacks } from './Compare';
import { CloudStatus, useCloudSync } from './CloudSync';
import { DeviceSettings, SyncNotice, useDeviceSync } from './DeviceSync';
import { enqueue, resolve } from './sync.mjs';
import { linkPacks } from './packs.mjs';
import Scanner from './Scanner';
import { PrototypeSwitcher, useVariant } from './Switcher';

function resume() {
  try {
    return { session: sessions.restore() };
  } catch {
    return { failed: true };
  }
}

function Gateway() {
  const [loaded, fontError] = useFonts({
    Medium: require('@expo-google-fonts/manrope/500Medium/Manrope_500Medium.ttf'),
    Bold: require('@expo-google-fonts/manrope/800ExtraBold/Manrope_800ExtraBold.ttf'),
  });
  const [{ session, failed }, set] = useState(resume);
  const [lang, language] = useState('de');
  useEffect(watchSession, []);
  if (!loaded && !fontError) return <View style={s.panel} />;
  if (!session)
    return (
      <SignIn
        {...{ lang, failed }}
        onLanguage={() => language(lang === 'de' ? 'en' : 'de')}
        onLogin={(account) => set({ session: sessions.activate(account, lang) })}
      />
    );
  return (
    <PhotoContext.Provider value={session.store.photos}>
      <Demo
        key={session.account.id}
        session={session}
        onLogout={(currentLang) => {
          sessions.signOut();
          language(currentLang);
          set({ session: null });
        }}
      />
    </PhotoContext.Provider>
  );
}

function Demo({ session, onLogout }) {
  const { store, account } = session;
  const setting = useFoodSetting(store);
  useEffect(() => () => store.close?.(), [store]);
  const [data, setData] = useState(session.data);
  const [failed, fail] = useState(false);
  const [selectedScreen, navigate] = useState('collection');
  const firstUse = setting.enabled === null;
  const screen = firstUse ? 'preferences' : selectedScreen;
  const [item, select] = useState(null);
  const [query, search] = useState('');
  const [filters, setFilters] = useState({});
  const { variant, cycle, comparing } = useVariant();
  const max = screen === 'collection' ? 936 : 550;
  const { width: windowWidth } = useWindowDimensions();
  const [measured, measure] = useState(windowWidth);
  const width = Math.min(measured - 32, max);
  const t = (de, en) => (data.lang === 'de' ? de : en);
  const scroll = useRef(null);
  useEffect(() => {
    if (Platform.OS === 'web') document.documentElement.lang = data.lang;
  }, [data.lang]);
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
    if (firstUse || screen === 'collection') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      navigate('collection');
      return true;
    });
    return () => sub.remove();
  }, [screen, variant, firstUse]);
  function commit(next) {
    return write(() => enqueue(data, next));
  }
  function write(prepare) {
    try {
      const next = prepare();
      if (next === data) return true;
      store.persist(next);
      setData(next);
      fail(false);
      return true;
    } catch {
      fail(true);
      return false;
    }
  }
  function open(p) {
    select(p);
    navigate('detail');
  }
  const onLanguage = () => commit({ ...data, lang: data.lang === 'de' ? 'en' : 'de' });
  const scan = () => navigate('scan');
  const home = screen === 'collection';
  const network = useNetworkState();
  const online = network.isConnected === true && network.isInternetReachable !== false;
  useDeviceSync(data, home && online, write);
  const cloud = useCloudSync(session, data, home && online, write);
  const current = item && (data.rows.find((row) => row.id === item.id) ?? item);
  const cancel = () => navigate('collection');
  const pulling =
    data.trial && !data.sync.paused && data.trial.server.version !== data.sync.version;
  useShelfLookups(data, home && setting.enabled && online && !pulling, commit);
  function toggle(enabled) {
    setting.toggle(enabled);
    if (!enabled) {
      const trial = data.trial;
      const other = trial?.other;
      commit({
        ...data,
        rows: data.rows.map(clearLookup),
        trial: trial && { ...trial, other: { ...other, rows: other.rows.map(clearLookup) } },
      });
    }
  }
  return (
    <KeyboardAvoidingView style={grow} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        onLayout={(e) => measure(e.nativeEvent.layout.width)}
        contentContainerStyle={{
          alignItems: 'center',
          paddingTop: 10,
          paddingBottom: 24,
          paddingHorizontal: 16,
        }}
      >
        <View style={{ maxWidth: max, width: '100%', gap: 12 }}>
          {!home && !firstUse && (
            <View style={s.spread}>
              <Hit
                label={t('Zur Sammlung', 'Back to collection')}
                style={row}
                onPress={() => navigate('collection')}
              >
                <ArrowLeft size={20} color={c.ink} />
                <Label strong>{t('Sammlung', 'Collection')}</Label>
              </Hit>
              {screen === 'detail' && (
                <Hit style={row} onPress={scan}>
                  <ScanBarcode color={c.green} />
                  <Label color={c.green} strong>
                    {t('Scannen', 'Scan')}
                  </Label>
                </Hit>
              )}
            </View>
          )}
          {failed && (
            <Label accessibilityRole="alert" color={c.red}>
              {t(
                'Speichern fehlgeschlagen. Prüfe den freien Speicherplatz.',
                'Could not save. Check the available storage.',
              )}
            </Label>
          )}
          {setting.failed && (
            <Label accessibilityRole="alert" color={c.red}>
              {t(
                'Deine Wahl zu Open Food Facts gilt nur für diese Sitzung. Bitte prüfe den Gerätespeicher.',
                'Your Open Food Facts choice only applies to this session. Check device storage.',
              )}
            </Label>
          )}
          {screen === 'preferences' && (
            <Preferences
              {...{
                setting: { ...setting, toggle },
                firstUse,
                t,
                onLanguage,
                account,
                onLogout,
                lang: data.lang,
                devices: !firstUse && data.trial && (
                  <DeviceSettings
                    {...{ data, online, write, t }}
                    home={() => {
                      search('');
                      setFilters({});
                      select(null);
                      cancel();
                    }}
                  />
                ),
              }}
            />
          )}
          {screen === 'link' && (
            <LinkPacks
              left={current}
              rows={data.rows}
              {...{ t, cancel }}
              lang={data.lang}
              confirm={(right, choices) => {
                if (commit({ ...data, rows: linkPacks(data.rows, current, right, choices) }))
                  cancel();
              }}
            />
          )}
          {screen === 'conflict' &&
            (online ? (
              <Compare
                {...data.sync.conflict}
                {...{ t, cancel }}
                lang={data.lang}
                confirm={(choices) => {
                  if (write(() => resolve(data, choices))) cancel();
                }}
              />
            ) : (
              <Label>
                {t('Zum Vergleichen wieder verbinden.', 'Reconnect to compare changes.')}
              </Label>
            ))}
          {home && session.remote && (
            <CloudStatus
              {...{ cloud, data, online, t }}
              signOut={() => {
                try {
                  onLogout(data.lang);
                } catch {
                  fail(true);
                }
              }}
            />
          )}
          {home && (
            <SyncNotice {...{ data, t, online, write }} review={() => navigate('conflict')} />
          )}
          {home && (
            <Collection
              {...{
                data,
                commit,
                t,
                variant,
                open,
                width,
                query,
                search,
                filters,
                setFilters,
                onLanguage,
              }}
              onSettings={() => navigate('preferences')}
              add={() => open(withoutBarcode(data.rows, Date.now(), data.sync.device))}
            />
          )}
          {screen === 'scan' && (
            <Scanner t={t} lang={data.lang} onCode={(value) => open(lookup(data.rows, value))} />
          )}
          {screen === 'detail' && (
            <Detail
              key={item.id}
              {...{ lookupEnabled: setting.enabled, online, t, width, lang: data.lang }}
              item={current}
              link={
                current.saved &&
                current.code &&
                data.rows.some((p) => p.saved && p.code && p.id !== current.id)
                  ? () => navigate('link')
                  : null
              }
              updateProduct={(p) =>
                commit({ ...data, rows: data.rows.map((row) => (row.id === p.id ? p : row)) })
              }
              save={(p) => commit({ ...data, rows: saveEntry(data.rows, p) })}
              remove={(id) => {
                if (commit({ ...data, rows: removeEntry(data.rows, id) })) navigate('collection');
              }}
            />
          )}
        </View>
      </ScrollView>
      {home && (
        <View
          style={{
            position: Platform.OS === 'web' ? 'sticky' : 'relative',
            bottom: 0,
            borderTopWidth: 1,
            borderTopColor: c.line,
            padding: 12,
            backgroundColor: c.paper,
          }}
        >
          <View
            style={[
              row,
              {
                alignSelf: 'center',
                width: '100%',
                maxWidth: 550,
                justifyContent: 'center',
                flexWrap: 'wrap',
              },
            ]}
          >
            {comparing && (
              <PrototypeSwitcher {...{ variant, cycle, t }} compact={windowWidth < 370} />
            )}
            <Action
              primary
              onPress={scan}
              icon={ScanBarcode}
              style={{ flexGrow: 1, borderRadius: 26 }}
            >
              {t('Scannen', 'Scan')}
            </Action>
          </View>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.paper }}>
        <StatusBar barStyle="dark-content" />
        <Gateway />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
