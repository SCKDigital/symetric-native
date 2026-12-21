import Svg, { Circle, Line, Polyline } from 'react-native-svg';

import { useTheme } from '@/theme/theme-context';

interface SparklineProps {
  values: number[];
  color: string;
  /** Her baseline for this measurement, drawn as a dashed line. Left out
   *  before a baseline exists (see the Sparklines component). */
  typical?: number;
  /** The bottom of the scale: 1 for mind domains (the default), 0 for body
   *  ones, whose readings can be 0. */
  min?: number;
  width?: number;
  height?: number;
}

const DEFAULT_MIN = 1;
const MAX = 10;

// Ported from the web app's Sparkline.tsx. The y-axis is fixed at 1–10, the
// scale every mind domain is rated on, so rows are comparable to each other
// rather than each auto-scaling to its own range: a flat day must look flat.
// It was 0–10, which put a 1 above the floor and squeezed every line.
export default function Sparkline({ values, color, typical, min: MIN = DEFAULT_MIN, width = 96, height = 24 }: SparklineProps) {
  const th = useTheme();
  // Room for the larger end dot and its ring, so it isn't clipped at 1 or 10.
  const pad = 4;
  const usableHeight = height - pad * 2;
  const usableWidth = width - pad * 2;

  const clamp = (v: number) => Math.min(MAX, Math.max(MIN, v));
  const y = (v: number) => pad + usableHeight * (1 - (clamp(v) - MIN) / (MAX - MIN));
  const x = (i: number) => pad + (values.length <= 1 ? usableWidth / 2 : (i / (values.length - 1)) * usableWidth);
  const last = values.length - 1;

  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      {typical != null && (
        <Line x1={pad} x2={width - pad} y1={y(typical)} y2={y(typical)} stroke={th.colors.lineStrong} strokeWidth={1} strokeDasharray="2 3" />
      )}
      {values.length >= 2 && (
        <Polyline points={values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} fill="none" stroke={color} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
      )}
      {/* The latest reading carries a slightly larger dot, so the end of the
          day reads at a glance. */}
      {last >= 0 && <Circle cx={x(last)} cy={y(values[last])} r={3.2} fill={color} stroke={th.colors.surface} strokeWidth={1.5} />}
    </Svg>
  );
}
