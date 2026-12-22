import { useState } from 'react';
import { Text } from 'react-native';

import { SheetButton, SheetCancel, SheetShell } from '@/components/settings/settings-primitives';
import { useStopTrackingPrompt } from '@/hooks/use-stop-tracking-prompt';
import { makeThemeStyles } from '@/lib/accent-styles';

/**
 * "You've recorded 0 for X at every check-in for 14 days. Stop tracking it?"
 *
 * "Yes" turns the measure off here, without a trip to Settings. "Keep
 * tracking" closes it, and it isn't asked about again until another 14 days
 * of 0s. When it appears, and for which measures, is lib/stop-tracking.ts.
 */
export default function StopTrackingPrompt({ hidden, onStopped }: {
  /** True while Today has something that mustn't have a question over it. */
  hidden: boolean;
  /** After a measure is turned off, so Today reads its settings again. */
  onStopped: () => void;
}) {
  const styles = useStyles();
  const prompt = useStopTrackingPrompt(hidden);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  if (!prompt.candidate || !prompt.label) return null;
  const name = prompt.label.toLowerCase();

  return (
    <SheetShell
      title={`Stop tracking ${name}?`}
      description={`You’ve recorded 0 for ${name} at every check-in for 14 days. If you stop, what you’ve already recorded is kept, and you can turn it back on in Settings any time.`}
      onClose={prompt.keep}>
      {failed && <Text style={styles.error}>That change didn’t save. Try again.</Text>}
      <SheetButton
        label={saving ? 'Saving...' : 'Yes, stop tracking it'}
        disabled={saving}
        onPress={async () => {
          setSaving(true);
          setFailed(false);
          const ok = await prompt.stop();
          setSaving(false);
          if (ok) onStopped();
          else setFailed(true);
        }}
      />
      <SheetCancel onPress={prompt.keep} label="Keep tracking" />
    </SheetShell>
  );
}

const useStyles = makeThemeStyles(th => ({
  error: { fontSize: th.fs(13), lineHeight: th.fs(19), color: th.colors.danger, marginBottom: 10 },
}));
