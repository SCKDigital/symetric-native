import Svg, { Circle, Path, Polyline, Rect } from 'react-native-svg';
import { useTheme } from '@/theme/theme-context';

interface IconProps {
  size?: number;
  color?: string;
}

// Ported from the web app's src/components/icons/MarkerIcons.tsx — same
// hand-rolled line icons (24x24 viewBox, stroke-based, round caps/joins),
// react-native-svg instead of raw <svg>.

export function MoonIcon({ size = 14, color: colorProp }: IconProps) {
  const th = useTheme();
  const color = colorProp ?? th.colors.inkMuted;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z" />
    </Svg>
  );
}

export function PillIcon({ size = 14, color: colorProp }: IconProps) {
  const th = useTheme();
  const color = colorProp ?? th.colors.inkMuted;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z" />
      <Path d="m8.5 8.5 7 7" />
    </Svg>
  );
}

export function CalendarIcon({ size = 14, color: colorProp }: IconProps) {
  const th = useTheme();
  const color = colorProp ?? th.colors.inkMuted;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Rect x={3} y={4} width={18} height={18} rx={2} />
      <Path d="M16 2v4M8 2v4M3 10h18" />
    </Svg>
  );
}

export function PinIcon({ size = 14, color: colorProp }: IconProps) {
  const th = useTheme();
  const color = colorProp ?? th.colors.inkMuted;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
      <Circle cx={12} cy={10} r={3} />
    </Svg>
  );
}

export function NoteIcon({ size = 14, color: colorProp }: IconProps) {
  const th = useTheme();
  const color = colorProp ?? th.colors.inkMuted;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" />
      <Path d="M14 3v5h5" />
      <Path d="M9 13h6M9 17h4" />
    </Svg>
  );
}

export function CheckIcon({ size = 14, color: colorProp }: IconProps) {
  const th = useTheme();
  const color = colorProp ?? th.colors.inkMuted;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
      <Polyline points="20 6 9 17 4 12" />
    </Svg>
  );
}
