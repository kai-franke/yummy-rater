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
import { initial, lookup, saveEntry, removeEntry } from './catalog.mjs';
import { load, persist } from './store';
import { c, common as s, row, grow, Action, Label, Hit } from './ui';
import Collection from './Collection';
import { useFoodSetting } from './FoodLookup';
import Detail from './Detail';
import Scanner from './Scanner';
import { PrototypeSwitcher, useVariant } from './Switcher';

function restore() {
  try {
    return { data: load() ?? initial };
  } catch {
    return { data: initial, unavailable: true };
  }
}

function Demo() {
  const [loaded, fontError] = useFonts({
    Medium: require('@expo-google-fonts/manrope/500Medium/Manrope_500Medium.ttf'),
    Bold: require('@expo-google-fonts/manrope/800ExtraBold/Manrope_800ExtraBold.ttf'),
  });
  const setting = useFoodSetting();
  const [boot] = useState(restore);
  const [data, setData] = useState(boot.data);
  const [failed, fail] = useState(false);
  const [screen, navigate] = useState('collection');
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
    if (screen === 'collection') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      navigate('collection');
      return true;
    });
    return () => sub.remove();
  }, [screen, variant]);
  function commit(next) {
    if (boot.unavailable) {
      setData(next);
      return true;
    }
    try {
      persist(next);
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
  const scan = () => navigate('scan');
  if (!loaded && !fontError) return <View style={s.panel} />;
  const home = screen === 'collection';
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
          {!home && (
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
          {boot.unavailable && (
            <Label accessibilityRole="alert" color={c.red}>
              {t(
                'Gerätespeicher gesperrt. Änderungen gelten nur bis zum Neuladen.',
                'Storage unavailable. Changes last only until reload.',
              )}
            </Label>
          )}
          {failed && (
            <Label accessibilityRole="alert" color={c.red}>
              {t(
                'Speichern fehlgeschlagen. Prüfe den freien Speicherplatz.',
                'Could not save. Check the available storage.',
              )}
            </Label>
          )}
          {home && (
            <Collection
              {...{ data, commit, t, variant, open, width, query, search, filters, setFilters }}
              add={() => open({ id: 'local-' + Date.now(), code: '', brand: '', note: '' })}
            />
          )}
          {screen === 'scan' && (
            <Scanner
              setting={setting}
              t={t}
              lang={data.lang}
              onCode={(value) => open(lookup(data.rows, value))}
            />
          )}
          {screen === 'detail' && (
            <Detail
              key={item.id}
              {...{ setting, t, width, lang: data.lang }}
              item={data.rows.find((row) => row.id === item.id) ?? item}
              updateProduct={(p) =>
                commit({ ...data, rows: data.rows.map((row) => (row.id === p.id ? p : row)) })
              }
              temporary={boot.unavailable}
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
        <Demo />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
