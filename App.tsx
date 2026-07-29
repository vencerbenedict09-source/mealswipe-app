import 'react-native-gesture-handler';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  View,
  useColorScheme,
} from 'react-native';
import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
} from '@react-navigation/native';
import type { Session } from '@supabase/supabase-js';
import { StatusBar } from 'expo-status-bar';

import { colors } from './src/components/UI';
import { AppProvider } from './src/context/AppContext';
import { supabase } from './src/lib/supabase';
import { RootTabs } from './src/navigation/RootTabs';
import { AuthScreen } from './src/screens/AuthScreen';
import { HouseholdSetupScreen } from './src/screens/HouseholdSetupScreen';

type HouseholdMembership = {
  household_id: string;
  role: 'owner' | 'member';
};

export default function App() {
  const colorScheme = useColorScheme();

  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [householdReady, setHouseholdReady] = useState(false);
  const [checkingHousehold, setCheckingHousehold] = useState(false);

  const checkHouseholdMembership = useCallback(async () => {
    if (!session?.user.id) {
      setHouseholdReady(false);
      return;
    }

    try {
      setCheckingHousehold(true);

      const { data, error } = await supabase
        .from('household_members')
        .select('household_id, role')
        .eq('user_id', session.user.id)
        .maybeSingle<HouseholdMembership>();

      if (error) {
        console.warn(
          'Unable to check household membership:',
          error.message,
        );

        setHouseholdReady(false);
        return;
      }

      setHouseholdReady(Boolean(data?.household_id));
    } finally {
      setCheckingHousehold(false);
    }
  }, [session?.user.id]);

  useEffect(() => {
    let mounted = true;

    async function loadInitialSession() {
      const { data, error } = await supabase.auth.getSession();

      if (!mounted) {
        return;
      }

      if (error) {
        console.warn(
          'Unable to restore Supabase session:',
          error.message,
        );
      }

      setSession(data.session);
      setAuthReady(true);
    }

    void loadInitialSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) {
        return;
      }

      setSession(nextSession);
      setAuthReady(true);

      if (!nextSession) {
        setHouseholdReady(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (session) {
      void checkHouseholdMembership();
    }
  }, [session, checkHouseholdMembership]);

  if (!authReady || (session && checkingHousehold)) {
    return (
      <View style={styles.loadingScreen}>
        <StatusBar style="dark" />
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!session) {
    return (
      <>
        <StatusBar style="dark" />
        <AuthScreen />
      </>
    );
  }

  if (!householdReady) {
    return (
      <>
        <StatusBar style="dark" />
        <HouseholdSetupScreen
          onHouseholdReady={checkHouseholdMembership}
        />
      </>
    );
  }

  return (
    <AppProvider>
      <NavigationContainer
        theme={colorScheme === 'dark' ? DarkTheme : DefaultTheme}
      >
        <StatusBar style="auto" />
        <RootTabs />
      </NavigationContainer>
    </AppProvider>
  );
}

const styles = StyleSheet.create({
  loadingScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
  },
});