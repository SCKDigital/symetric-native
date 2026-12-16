import { View } from 'react-native';

import { SymetricLogo } from '@/components/symetric-logo';
import { makeThemeStyles } from '@/lib/accent-styles';

/** Matches the web app's App.tsx loading screen (same markup used for both
 * the initial auth-loading gate and the profile-refetch gate). */
export function PulseLoadingScreen() {
  const styles = useStyles();
  return (
    <View style={styles.root}>
      <SymetricLogo size={96} pulse />
    </View>
  );
}

const useStyles = makeThemeStyles(th => ({
  root: { flex: 1, backgroundColor: th.colors.ground, alignItems: 'center', justifyContent: 'center' },
}));
