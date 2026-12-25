import React, { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { Hit, Label, row, c } from './ui';

const keys = ['A', 'B', 'C'];
const defaultVariant = 'B';

export function useVariant() {
  // Only an explicit comparison link enables the demo controls and arrow keys.
  const [preview, setPreview] = useState(() => {
    if (Platform.OS !== 'web') return null;
    const url = new URL(window.location.href);
    const key =
      url.protocol === 'file:'
        ? new URLSearchParams(url.hash.slice(1)).get('variant')
        : url.searchParams.get('variant');
    return keys.includes(key) ? key : null;
  });
  const variant = preview ?? defaultVariant;
  function cycle(delta) {
    const next = keys[(keys.indexOf(variant) + delta + 3) % 3];
    if (Platform.OS === 'web') {
      const url = new URL(window.location.href);
      if (url.protocol === 'file:') url.hash = 'variant=' + next;
      else url.searchParams.set('variant', next);
      try {
        window.history.replaceState(null, '', url);
      } catch {
        // Some offline viewers restrict address changes. Keep the switch usable.
      }
    }
    setPreview(next);
  }
  return { variant, cycle, comparing: preview !== null };
}

export function PrototypeSwitcher({ variant, cycle, t, compact }) {
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    function keys(e) {
      if (
        e.defaultPrevented ||
        e.target.isContentEditable ||
        /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey
      )
        return;
      if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        cycle(e.key === 'ArrowRight' ? 1 : -1);
      }
    }
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, [cycle]);
  const name = { A: t('Liste', 'List'), B: t('Regal', 'Shelf'), C: t('Fokus', 'Focus') }[variant];
  return (
    <View style={[row, { gap: 0, alignSelf: 'center', borderRadius: 28, backgroundColor: c.ink }]}>
      <Hit label={t('Vorige Variante', 'Previous variant')} onPress={() => cycle(-1)}>
        <ChevronLeft color={c.white} size={18} />
      </Hit>
      <Label color={c.white} strong size={13} accessibilityLiveRegion="polite">
        {compact ? 'Demo ' + variant : 'Demo ' + variant + ' · ' + name}
      </Label>
      <Hit label={t('Nächste Variante', 'Next variant')} onPress={() => cycle(1)}>
        <ChevronRight color={c.white} size={18} />
      </Hit>
    </View>
  );
}
