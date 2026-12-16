import { Tabs, usePathname } from 'expo-router';
import { useEffect } from 'react';

import { TabBar } from '@/components/tab-bar';
import { trackScreen } from '@/lib/analytics';
import { IS_DEMO } from '@/lib/supabase';

// Standard expo-router Tabs rather than the (still-unstable) NativeTabs API —
// five screens matching the web app's Screen union in App.tsx (today / history
// / insights / prepare / settings). Body and cycle tracking live inside History,
// Insights and the report, not as tabs of their own.
//
// The bar itself is components/tab-bar.tsx: the destinations as words in a
// capsule, coloured by the theme.
export default function AppTabs() {
  // Which tab is open: the path only (no query string), and every route is
  // static, so nothing about what's on screen goes with it.
  const pathname = usePathname();
  useEffect(() => {
    trackScreen(pathname);
  }, [pathname]);

  return (
    <Tabs
      tabBar={props => <TabBar {...props} />}
      screenOptions={{
        headerShown: false,
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Today',
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: 'History',
        }}
      />
      <Tabs.Screen
        name="insights"
        options={{
          title: 'Insights',
        }}
      />
      <Tabs.Screen
        name="prepare"
        options={{
          title: 'Prepare',
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          // Hidden in the website demo: account, notifications, app lock and
          // data export are all things a sample account can't meaningfully do.
          href: IS_DEMO ? null : undefined,
        }}
      />

      {/*
        The magic-link deep-link target (src/app/auth/callback.tsx). It lands in
        this navigator like any other route file, so it needs declaring — with
        href: null, or expo-router would give it a sixth tab button.
      */}
      <Tabs.Screen name="auth/callback" options={{ href: null }} />

      {/*
        The catch-all in src/app/+not-found.tsx, declared for the same reason:
        it lands in this navigator and would otherwise take a tab button.
      */}
      <Tabs.Screen name="+not-found" options={{ href: null }} />
    </Tabs>
  );
}
