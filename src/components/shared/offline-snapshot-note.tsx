import { Text, View } from 'react-native';
import { makeThemeStyles } from '@/lib/accent-styles';
import { RADIUS } from '@/theme/tokens.generated';

/**
 * Says that a screen is showing the copy saved the last time it loaded online,
 * and from when. Insights and Prepare are worked out from the server's data, so
 * offline they can't move. Showing that copy undated would pass old findings
 * off as current, and showing nothing would look broken.
 */
export default function OfflineSnapshotNote({ savedAt, what, extra }: { savedAt?: string; what: string; extra?: string }) {
  const styles = useStyles();
  const when = savedAt
    ? ` from ${new Date(savedAt).toLocaleString('en-GB', {
      weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
    })}`
    : ' as last loaded';
  return (
    <View style={styles.note}>
      <Text style={styles.title}>Offline</Text>
      <Text style={styles.meta}>
        Showing {what}{when}. {extra ?? 'New entries count once they sync.'}
      </Text>
    </View>
  );
}

const useStyles = makeThemeStyles(th => ({
  note: {
    backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile,
    paddingVertical: 12, paddingHorizontal: 18, marginBottom: 16,
  },
  title: { fontSize: 15, fontWeight: '500', color: th.colors.inkMuted },
  meta: { fontSize: 13, color: th.colors.inkMuted, marginTop: 2 },
}));
