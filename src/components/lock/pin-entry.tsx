import { Pressable, Text, View } from 'react-native';
import { makeAccentStyles } from '@/lib/accent-styles';

// Ported from the web app's components/lock/PinEntry.tsx — a dot-progress
// row + numeric keypad, shared by AppLockScreen and AppLockPinSheet.
// Mechanic swap: the web version's CSS @keyframes shake -> a small
// Animated.sequence of translateX steps, triggered on `shake` flipping true.

interface Props {
  length: number;
  value: string;
  onChange: (value: string) => void;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];

export default function PinEntry({ length, value, onChange }: Props) {
  const styles = useStyles();
  const press = (key: string) => {
    if (key === '') return;
    if (key === 'del') { onChange(value.slice(0, -1)); return; }
    if (value.length >= length) return;
    onChange(value + key);
  };

  return (
    <View style={styles.root}>
      <View style={styles.dotsRow}>
        {Array.from({ length }).map((_, i) => (
          <View key={i} style={[styles.dot, i < value.length && styles.dotFilled]} />
        ))}
      </View>
      <View style={styles.keypad}>
        {KEYS.map((key, i) => (
          <Pressable key={i} onPress={() => press(key)} disabled={key === ''} accessibilityRole={key === '' ? undefined : 'button'} accessibilityLabel={key === 'del' ? 'Delete' : key} style={[styles.key, key === '' && styles.keyHidden]}>
            <Text style={[styles.keyText, key === 'del' && styles.keyTextDel]}>{key === 'del' ? 'Delete' : key}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const useStyles = makeAccentStyles((b, th) => ({
  root: { alignItems: 'center', gap: 32 },
  dotsRow: { flexDirection: 'row', gap: 14 },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 1.5, borderColor: th.colors.lineStrong, backgroundColor: 'transparent' },
  dotFilled: { backgroundColor: b.text, borderColor: b.text },
  keypad: { flexDirection: 'row', flexWrap: 'wrap', width: 3 * 64 + 2 * 14, gap: 14 },
  key: { width: 64, height: 64, borderRadius: 32, backgroundColor: th.colors.raised, alignItems: 'center', justifyContent: 'center' },
  keyHidden: { backgroundColor: 'transparent' },
  keyText: { fontSize: 22, fontWeight: '500', color: th.colors.ink },
  keyTextDel: { fontSize: 13 },
}));
