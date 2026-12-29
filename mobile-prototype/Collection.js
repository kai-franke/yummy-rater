import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Image } from 'expo-image';
import {
  Plus,
  Search,
  SlidersHorizontal,
  ArrowUpDown,
  ChevronRight,
  X,
  Settings,
  RotateCcw,
} from 'lucide-react-native';
import {
  c,
  common as s,
  row,
  grow,
  Action,
  Hit,
  Label,
  LanguageButton,
  Field,
  Pack,
  Stars,
  Verdict,
  repeatLabel,
} from './ui';
import { opinions, results, title } from './catalog.mjs';

function Summary({ p, t, grid = false }) {
  if (!p.saved)
    return (
      <View style={s.wrap}>
        <Label color={c.green} strong size={14}>
          {p.shared.name}
        </Label>
        <Stars value={p.shared.rating} size={14} />
      </View>
    );
  return (
    <View style={[s.wrap, { gap: 6 }]}>
      {p.rating ? (
        <Stars value={p.rating} size={grid ? 16 : 15} />
      ) : (
        <Label color={c.subtle} size={14}>
          {p.wish ? t('Möchte ich probieren', 'Want to try') : t('Unbewertet', 'Unrated')}
        </Label>
      )}
      <Verdict t={t} p={p} />
    </View>
  );
}

function VariantA({ items, open, t, lang, width }) {
  const wide = width >= 610;
  const size = width < 360 ? 64 : 82;
  return items.map((p) => (
    <Hit
      key={p.id}
      onPress={() => open(p)}
      style={[row, s.rule, { paddingVertical: 12, gap: 16, borderRadius: 0 }]}
    >
      <Pack size={size} item={p} />
      <View style={[grow, { gap: 4 }]}>
        <Label size={13} color={c.subtle}>
          {p.brand || p.code || t('Eigener Eintrag', 'My item')}
        </Label>
        <Label strong size={18}>
          {title(p, lang)}
        </Label>
        {!wide && <Summary p={p} t={t} />}
      </View>
      {wide && (
        <View style={{ width: 245 }}>
          <Summary p={p} t={t} />
        </View>
      )}
      <ChevronRight size={19} color={c.subtle} />
    </Hit>
  ));
}

function VariantB({ items, open, t, lang, width }) {
  const cols = width >= 860 ? 4 : width >= 600 ? 3 : 2;
  const tile = Math.floor((width - 14 * (cols - 1)) / cols);
  return (
    <View
      style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 24, paddingTop: 10 }}
    >
      {items.map((p) => (
        <Hit
          key={p.id}
          onPress={() => open(p)}
          style={{ width: tile, justifyContent: 'flex-start', alignItems: 'flex-start', gap: 4 }}
        >
          <Pack size={tile} item={p} radius={18} />
          <Label color={c.subtle} size={13} style={{ marginTop: 5 }}>
            {p.brand || p.code || t('Eigener Eintrag', 'My item')}
          </Label>
          <Label strong size={16}>
            {title(p, lang)}
          </Label>
          <Summary p={p} t={t} grid />
        </Hit>
      ))}
    </View>
  );
}

function VariantC({ items, open, t, lang, width }) {
  const [picked, select] = useState(null);
  const p = items.find((a) => a.id === picked) || items[0];
  const wide = width >= 600;
  return (
    <View style={{ gap: 14, paddingTop: 8 }}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 7 }}
      >
        {items.map((x) => (
          <Hit
            key={x.id}
            label={title(x, lang)}
            active={x === p}
            onPress={() => select(x.id)}
            style={{
              padding: 3,
              borderWidth: 2,
              borderColor: x === p ? c.green : 'transparent',
              borderRadius: 16,
            }}
          >
            <Pack size={50} item={x} radius={11} />
          </Hit>
        ))}
      </ScrollView>
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 20 }}>
        <View style={{ alignItems: 'center', borderRadius: 20, backgroundColor: c.surface }}>
          <Pack
            item={p}
            size={wide ? Math.min(338, width * 0.46) : Math.min(180, width)}
            radius={18}
          />
        </View>
        <View style={[wide && grow, s.section, { justifyContent: 'center' }]}>
          <Label strong size={24}>
            {[p.brand, title(p, lang)].filter(Boolean).join(' ')}
          </Label>
          <Label color={c.subtle}>{t('Deine Bewertung', 'Your rating')}</Label>
          {p.saved ? (
            <Summary p={p} t={t} />
          ) : (
            <Label>{t('Noch nicht gespeichert', 'Not saved yet')}</Label>
          )}
          {!!p.note && <Label>{p.note}</Label>}
          {opinions(p).map(({ code, shared }) => (
            <View key={(shared.owner??'')+code+shared.item} style={s.wrap}>
              <Label strong>{shared.name}</Label>
              <Stars value={shared.rating} />
              <Verdict p={shared} t={t} />
            </View>
          ))}
          <Action onPress={() => open(p)} icon={ChevronRight}>
            {t('Produkt öffnen', 'Open product')}
          </Action>
        </View>
      </View>
    </View>
  );
}

const variants = { A: VariantA, B: VariantB, C: VariantC };

function FilterPanel({ filters, setFilters, t, rows }) {
  const groups = [
    [
      'state',
      t('Zustand', 'Status'),
      [
        ['rated', t('Bewertet', 'Rated')],
        ['unrated', t('Unbewertet', 'Unrated')],
        ['wish', t('Möchte ich probieren', 'Want to try')],
        ['missing', t('Ohne eigenes Urteil', 'No rating of my own')],
      ],
    ],
    ['stars', t('Mindestens', 'Minimum stars'), [1, 2, 3, 4, 5].map((n) => [n, n + '/5'])],
    [
      'again',
      t('Wieder kaufen?', 'Buy again?'),
      ['yes', 'maybe', 'no'].map((key) => [key, repeatLabel(key, t)]),
    ],
    [
      'contact',
      t('Bewertung von', 'Rating by'),
      [...new Map(rows.flatMap(opinions).map(({shared:o}) => [o.owner ?? o.name,o.name]))],
    ],
    [
      'brand',
      t('Marke', 'Brand'),
      [...new Set(rows.map((p) => p.brand).filter(Boolean))].map((a) => [a, a]),
    ],
  ];
  return (
    <View style={{ gap: 10, paddingBottom: 16 }}>
      {groups.map(([key, label, options]) => (
        <View key={key} style={{ gap: 5 }}>
          <Label strong>{label}</Label>
          <View style={s.wrap}>
            {options.map(([id, text]) => (
              <Action
                key={id}
                active={filters[key] === id}
                onPress={() => setFilters({ ...filters, [key]: filters[key] === id ? null : id })}
              >
                {text}
              </Action>
            ))}
          </View>
        </View>
      ))}
      <Action icon={RotateCcw} onPress={() => setFilters({})}>
        {t('Filter zurücksetzen', 'Clear filters')}
      </Action>
    </View>
  );
}

export default function Collection({
  data,
  commit,
  onSettings,
  onLanguage,
  t,
  variant,
  open,
  width,
  query,
  search,
  filters,
  setFilters,
  add,
}) {
  const { lang, sort } = data;
  const [panel, setPanel] = useState('');
  const toggle = (k) => setPanel(panel === k ? '' : k);
  const matches = results(data, query, filters);
  const ViewMode = variants[variant];
  const count = Object.values(filters).filter(Boolean).length;
  const sorts = {
    latest: t('Zuletzt geändert', 'Recently updated'),
    name: t('Name', 'Name'),
    stars: t('Beste Bewertung', 'Highest rating'),
  };
  return (
    <View style={{ gap: 12 }}>
      <View style={s.spread}>
        <Image
          source={require('./assets/yummy_rater_logo_dark.svg')}
          contentFit="contain"
          style={{ width: 126, height: 25, flexShrink: 1 }}
          accessibilityLabel="Yummy Rater"
        />
        <View style={[row, { gap: 4 }]}>
          <LanguageButton {...{ t, lang, onLanguage }} />
          <Hit label={t('Persönliche Einstellungen', 'Personal settings')} onPress={onSettings}>
            <Settings size={22} color={c.subtle} />
          </Hit>
          <Hit
            label={t('Ohne Barcode hinzufügen', 'Add without barcode')}
            style={{ backgroundColor: c.surface, borderRadius: 24 }}
            onPress={add}
          >
            <Plus color={c.ink} />
          </Hit>
        </View>
      </View>
      <Label strong size={width >= 600 ? 40 : 30} accessibilityRole="header">
        {t('Meine Sammlung', 'My collection')}
      </Label>
      <View style={row}>
        <View style={[row, grow, s.input, { paddingHorizontal: 12 }]}>
          <Search color={c.subtle} size={19} />
          <Field
            label={t('Produkte suchen', 'Search products')}
            value={query}
            onChangeText={search}
            style={[grow, { borderWidth: 0, paddingHorizontal: 0 }]}
            returnKeyType="search"
          />
          {!!query && (
            <Hit label={t('Leeren', 'Clear')} onPress={() => search('')}>
              <X size={20} color={c.ink} />
            </Hit>
          )}
        </View>
        <Hit
          label={t('Filter', 'Filters')}
          active={panel === 'filter'}
          onPress={() => toggle('filter')}
          style={[
            row,
            {
              backgroundColor: panel === 'filter' || count ? c.green : c.surface,
              paddingHorizontal: 12,
            },
          ]}
        >
          <SlidersHorizontal size={20} color={panel === 'filter' || count ? c.white : c.ink} />
          {count > 0 && (
            <Label strong color={c.white}>
              {count}
            </Label>
          )}
        </Hit>
      </View>
      <View style={[s.spread, { marginVertical: -6 }]}>
        <Label size={14} color={c.subtle} accessibilityLiveRegion="polite">
          {matches.length +
            ' ' +
            (matches.length === 1 ? t('Produkt', 'product') : t('Produkte', 'products'))}
        </Label>
        <Hit style={row} onPress={() => toggle('sort')} label={t('Sortierung', 'Sort order')}>
          <ArrowUpDown size={16} color={c.ink} />
          <Label size={14} strong>
            {sorts[sort]}
          </Label>
        </Hit>
      </View>
      {panel === 'sort' && (
        <View style={s.wrap}>
          {Object.keys(sorts).map((k) => (
            <Action
              key={k}
              active={k === sort}
              onPress={() => {
                commit({ ...data, sort: k });
                setPanel('');
              }}
            >
              {sorts[k]}
            </Action>
          ))}
        </View>
      )}
      {panel === 'filter' && <FilterPanel {...{ filters, setFilters, t, rows: data.rows }} />}
      {data.rows.length === 0 ? (
        <View style={s.panel}>
          <Label strong>{t('Dein Regal ist noch leer', 'Your shelf is empty')}</Label>
          <Label>
            {t(
              'Scanne eine Packung oder füge ein Produkt ohne Barcode hinzu.',
              'Scan a package or add a product without a barcode.',
            )}
          </Label>
          <Action icon={Plus} onPress={add}>
            {t('Produkt anlegen', 'Add product')}
          </Action>
        </View>
      ) : (
        matches.length === 0 && (
          <View style={s.panel}>
            <Label strong>{t('Kein passendes Produkt', 'No matching products')}</Label>
            <Action
              onPress={() => {
                search('');
                setFilters({});
                setPanel('');
              }}
            >
              {t('Alle anzeigen', 'Show all')}
            </Action>
            <Action icon={Plus} onPress={add}>
              {t('Produkt anlegen', 'Add product')}
            </Action>
          </View>
        )
      )}
      {[true, false].map((own) => {
        const items = matches.filter((p) => p.saved === own);
        if (!items.length) return null;
        return (
          <View key={String(own)}>
            {!own && (
              <Label size={21} strong style={{ marginVertical: 12 }}>
                {t('Mit mir geteilt', 'Shared with me')}
              </Label>
            )}
            <ViewMode {...{ items, open, t, lang, width }} />
          </View>
        );
      })}
    </View>
  );
}
