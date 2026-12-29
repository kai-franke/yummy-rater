import { sharedFile } from './social.mjs';
import React from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import { Star, Check, X, Minus, Languages } from 'lucide-react-native';

export const PhotoContext = React.createContext(null);

if (Platform.OS === 'web') require('./tokens.css');

export const c = {
  paper: '#fffcf5',
  white: '#fffefa',
  ink: '#1c2823',
  subtle: '#57635c',
  green: '#17654b',
  mint: '#d9f1e4',
  line: '#dcded5',
  surface: '#f3f1e8',
  sun: '#f1cb42',
  amber: '#966000',
  red: '#963a2d',
  rose: '#ffe2da',
  brown: '#74420d',
  beige: '#fbeacb',
  field: '#808780',
  film: '#dae6dc',
};
export const row = { flexDirection: 'row', alignItems: 'center', gap: 10 };
export const grow = { flex: 1, minWidth: 0 };
export const common = StyleSheet.create({
  section: { gap: 12 },
  spread: { ...row, justifyContent: 'space-between' },
  rule: { borderBottomColor: c.line, borderBottomWidth: 1 },
  wrap: { ...row, flexWrap: 'wrap', gap: 8 },
  panel: { borderRadius: 18, padding: 16, gap: 12, backgroundColor: c.surface },
  input: {
    fontFamily: 'Medium',
    fontSize: 16,
    color: c.ink,
    minHeight: 48,
    borderWidth: 1,
    borderColor: c.field,
    borderRadius: 14,
    paddingHorizontal: 14,
    backgroundColor: c.white,
  },
});

export function Label({ children, size = 16, strong = false, color = c.ink, style, ...props }) {
  return (
    <Text
      {...props}
      style={[
        {
          color,
          fontSize: size,
          fontFamily: strong ? 'Bold' : 'Medium',
          letterSpacing: size >= 22 ? -0.75 : 0,
          lineHeight: Math.ceil(size * 1.35),
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

export function Hit({ children, label, active, style, onPress, ...props }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={active === undefined ? undefined : { selected: active }}
      {...props}
      onPress={onPress}
      style={({ pressed, hovered }) => [
        {
          minHeight: 48,
          minWidth: 48,
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: 13,
        },
        style,
        hovered && { opacity: 0.85 },
        pressed && { opacity: 0.65 },
      ]}
    >
      {children}
    </Pressable>
  );
}

export function Action({ children, icon: Icon, primary, active, style, destructive, ...props }) {
  const color = destructive ? c.red : active ? c.white : c.ink;
  return (
    <Hit
      label={children}
      active={active}
      {...props}
      style={[
        row,
        { paddingHorizontal: 14, backgroundColor: primary ? c.sun : active ? c.green : c.surface },
        style,
      ]}
    >
      {Icon && <Icon aria-hidden size={21} color={color} />}
      <Label strong size={15} color={color} style={{flexShrink:1}}>
        {children}
      </Label>
    </Hit>
  );
}

export function LanguageButton({ t, lang, onLanguage }) {
  return (
    <Hit
      label={t('Switch to English', 'Zu Deutsch wechseln')}
      style={[row, { gap: 6 }]}
      onPress={onLanguage}
    >
      <Languages size={18} color={c.subtle} />
      <Label size={14} color={c.subtle} strong>
        {lang === 'de' ? 'EN' : 'DE'}
      </Label>
    </Hit>
  );
}

export function Field({ label, style, ...props }) {
  return (
    <TextInput
      accessibilityLabel={label}
      placeholder={label}
      placeholderTextColor={c.subtle}
      style={[common.input, style]}
      {...props}
    />
  );
}

// The original 1254 px studio sheet stays intact. The nine crops are layout windows.
const x = [0, 418, 836, 1254],
  y = [0, 418, 820, 1254];
export function Pack({ item: p, size, radius = 14 }) {
  const photos = React.useContext(PhotoContext);
  const [broken, setBroken] = React.useState(null);
  const i = p.photo;
  const own = p.ownPhoto && photos.photoUri(p.ownPhoto, size <= 400);
  const incoming = !p.saved && p.shared?.owner && sharedFile(p.shared);
  const uri = own || (incoming && photos.has(incoming) && photos.photoUri(incoming, size <= 400)) || (i == null && p.preview);
  if (uri && broken !== uri)
    return (
      <Image
        source={{ uri }}
        onError={() => setBroken(uri)}
        contentFit="contain"
        recyclingKey={p.ownPhoto ? String(p.id ?? 'draft') : undefined}
        cachePolicy="none"
        style={{ width: size, height: size, borderRadius: radius, backgroundColor: c.white }}
      />
    );
  if (i == null)
    return (
      <Image
        source={require('./assets/no_product_image.jpg')}
        style={{ width: size, height: size, borderRadius: radius }}
      />
    );
  const col = i % 3,
    r = Math.floor(i / 3);
  const scale = size / (Math.min(x[col + 1] - x[col], y[r + 1] - y[r]) - 5);
  return (
    <View style={{ overflow: 'hidden', width: size, height: size, borderRadius: radius }}>
      <Image
        source={require('./assets/packshots.png')}
        style={{
          width: 1254 * scale,
          height: 1254 * scale,
          left: size / 2 - ((x[col] + x[col + 1]) * scale) / 2,
          top: size / 2 - ((y[r] + y[r + 1]) * scale) / 2,
        }}
      />
    </View>
  );
}

export function Stars({ value, size = 17 }) {
  return (
    <View style={[row, { gap: 2 }]} accessible accessibilityLabel={value + '/5'}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          size={size}
          color={value >= i ? c.amber : c.field}
          fill={value >= i ? c.sun : 'transparent'}
          aria-hidden
        />
      ))}
    </View>
  );
}

export function repeatLabel(key, t) {
  return { yes: t('Ja', 'Yes'), no: t('Nein', 'No'), maybe: t('Vielleicht', 'Maybe') }[key];
}

export function Verdict({ p, t, brief = false }) {
  const kind = p.again;
  if (!kind) return null;
  const [Icon, fg, bg] = {
    yes: [Check, c.green, c.mint],
    no: [X, c.red, c.rose],
    maybe: [Minus, c.brown, c.beige],
  }[kind];
  const text = brief
    ? repeatLabel(kind, t)
    : {
        yes: t('Wieder kaufen', 'Buy again'),
        no: t('Nicht wieder', 'Skip next time'),
        maybe: t('Vielleicht', 'Maybe'),
      }[kind];
  return (
    <View
      style={[
        row,
        {
          gap: 3,
          alignSelf: 'flex-start',
          backgroundColor: bg,
          borderRadius: 20,
          paddingVertical: 4,
          paddingHorizontal: 9,
        },
      ]}
    >
      <Icon aria-hidden size={14} color={fg} strokeWidth={2.6} />
      <Label color={fg} size={12} strong>
        {text}
      </Label>
    </View>
  );
}
