import React, { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Button, Field, colors } from '../components/UI';
import { supabase } from '../lib/supabase';

type HouseholdMode = 'choose' | 'create' | 'join';

type HouseholdSetupScreenProps = {
  onHouseholdReady: () => Promise<void> | void;
};

export function HouseholdSetupScreen({
  onHouseholdReady,
}: HouseholdSetupScreenProps) {
  const [mode, setMode] = useState<HouseholdMode>('choose');
  const [householdName, setHouseholdName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [loading, setLoading] = useState(false);

  async function createHousehold() {
    const cleanName = householdName.trim();

    if (!cleanName) {
      Alert.alert(
        'Family name required',
        'Enter a name such as “The Vencer Family”.',
      );
      return;
    }

    try {
      setLoading(true);

      const { data, error } = await supabase.rpc('create_household', {
        household_name: cleanName,
      });

      if (error) {
        Alert.alert('Unable to create family', error.message);
        return;
      }

      const household = Array.isArray(data) ? data[0] : data;

      Alert.alert(
        'Family created',
        household?.invite_code
          ? `Your invite code is ${household.invite_code}. Share it only with people you want to join your family.`
          : 'Your MealSwipe family has been created.',
        [
          {
            text: 'Continue',
            onPress: () => {
              void onHouseholdReady();
            },
          },
        ],
      );
    } catch {
      Alert.alert(
        'Connection problem',
        'MealSwipe could not create your family. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }

  async function joinHousehold() {
    const cleanCode = inviteCode
      .trim()
      .replace(/\s/g, '')
      .toUpperCase();

    if (cleanCode.length !== 6) {
      Alert.alert(
        'Invalid invite code',
        'Enter the complete 6-character family invite code.',
      );
      return;
    }

    try {
      setLoading(true);

      const { data, error } = await supabase.rpc('join_household', {
        household_invite_code: cleanCode,
      });

      if (error) {
        Alert.alert('Unable to join family', error.message);
        return;
      }

      const household = Array.isArray(data) ? data[0] : data;

      Alert.alert(
        'Family joined',
        household?.name
          ? `You joined ${household.name}.`
          : 'You now share the household pantry, expenses and receipts.',
        [
          {
            text: 'Continue',
            onPress: () => {
              void onHouseholdReady();
            },
          },
        ],
      );
    } catch {
      Alert.alert(
        'Connection problem',
        'MealSwipe could not join the family. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }

  async function signOut() {
    try {
      setLoading(true);

      const { error } = await supabase.auth.signOut();

      if (error) {
        Alert.alert('Unable to sign out', error.message);
      }
    } catch {
      Alert.alert(
        'Connection problem',
        'MealSwipe could not sign you out. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }

  function returnToChoice() {
    setMode('choose');
    setHouseholdName('');
    setInviteCode('');
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.brand}>
            <View style={styles.iconContainer}>
              <Text style={styles.icon}>👨‍👩‍👧‍👦</Text>
            </View>

            <Text style={styles.title}>Your MealSwipe Family</Text>

            <Text style={styles.subtitle}>
              Everyone in one family shares the same pantry, expenses,
              receipts and meal decisions.
            </Text>
          </View>

          {mode === 'choose' ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Choose how to begin</Text>

              <Text style={styles.cardDescription}>
                Create a new family when you are setting up MealSwipe for your
                household.
              </Text>

              <Button
                title="Create a Family"
                onPress={() => setMode('create')}
                disabled={loading}
              />

              <View style={styles.divider}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>OR</Text>
                <View style={styles.dividerLine} />
              </View>

              <Text style={styles.cardDescription}>
                Join an existing family using the private code shared by its
                owner.
              </Text>

              <Button
                title="Join Existing Family"
                onPress={() => setMode('join')}
                kind="secondary"
                disabled={loading}
              />
            </View>
          ) : null}

          {mode === 'create' ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Create your family</Text>

              <Text style={styles.cardDescription}>
                Choose a name everyone in your household will recognize.
              </Text>

              <Field
                value={householdName}
                onChangeText={setHouseholdName}
                placeholder="The Vencer Family"
                autoCapitalize="words"
                autoCorrect={false}
                editable={!loading}
                onSubmitEditing={() => {
                  void createHousehold();
                }}
              />

              <Button
                title={loading ? 'Creating…' : 'Create Family'}
                onPress={() => {
                  void createHousehold();
                }}
                disabled={loading}
              />

              <Button
                title="Go Back"
                onPress={returnToChoice}
                kind="ghost"
                disabled={loading}
              />
            </View>
          ) : null}

          {mode === 'join' ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Join your family</Text>

              <Text style={styles.cardDescription}>
                Enter the six-character invite code shared by the family
                owner.
              </Text>

              <Field
                value={inviteCode}
                onChangeText={(value) => {
                  setInviteCode(
                    value
                      .replace(/[^a-zA-Z0-9]/g, '')
                      .toUpperCase()
                      .slice(0, 6),
                  );
                }}
                placeholder="A7K9P2"
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={6}
                editable={!loading}
                onSubmitEditing={() => {
                  void joinHousehold();
                }}
              />

              <Text style={styles.codePreview}>
                {inviteCode || '______'}
              </Text>

              <Button
                title={loading ? 'Joining…' : 'Join Family'}
                onPress={() => {
                  void joinHousehold();
                }}
                disabled={loading}
              />

              <Button
                title="Go Back"
                onPress={returnToChoice}
                kind="ghost"
                disabled={loading}
              />
            </View>
          ) : null}

          <Button
            title={loading ? 'Please wait…' : 'Sign Out'}
            onPress={() => {
              void signOut();
            }}
            kind="ghost"
            disabled={loading}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  flex: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 32,
  },
  brand: {
    alignItems: 'center',
    marginBottom: 28,
  },
  iconContainer: {
    width: 82,
    height: 82,
    borderRadius: 26,
    backgroundColor: '#FFF0EB',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  icon: {
    fontSize: 38,
  },
  title: {
    color: '#111827',
    fontSize: 30,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: -0.8,
  },
  subtitle: {
    color: '#6B7280',
    fontSize: 16,
    lineHeight: 23,
    textAlign: 'center',
    marginTop: 10,
    maxWidth: 420,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E5E7EB',
    borderWidth: 1,
    borderRadius: 24,
    padding: 20,
    marginBottom: 16,
  },
  cardTitle: {
    color: '#111827',
    fontSize: 23,
    fontWeight: '900',
    marginBottom: 8,
  },
  cardDescription: {
    color: '#6B7280',
    fontSize: 15,
    lineHeight: 21,
    marginBottom: 14,
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 18,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#E5E7EB',
  },
  dividerText: {
    color: '#9CA3AF',
    fontSize: 12,
    fontWeight: '800',
    marginHorizontal: 12,
  },
  codePreview: {
    color: colors.primary,
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 8,
    textAlign: 'center',
    marginBottom: 16,
  },
});