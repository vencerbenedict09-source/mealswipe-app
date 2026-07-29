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

type AuthMode = 'signIn' | 'signUp';

export function AuthScreen() {
  const [mode, setMode] = useState<AuthMode>('signIn');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const cleanEmail = email.trim().toLowerCase();

  async function handleSignIn() {
    if (!cleanEmail || !password) {
      Alert.alert('Missing information', 'Enter your email and password.');
      return;
    }

    try {
      setLoading(true);

      const { error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (error) {
        Alert.alert('Unable to sign in', error.message);
      }
    } catch {
      Alert.alert(
        'Connection problem',
        'MealSwipe could not contact the server. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleSignUp() {
    const cleanName = displayName.trim();

    if (!cleanName) {
      Alert.alert('Name required', 'Enter your name.');
      return;
    }

    if (!cleanEmail) {
      Alert.alert('Email required', 'Enter your email address.');
      return;
    }

    if (password.length < 6) {
      Alert.alert(
        'Password too short',
        'Your password must contain at least 6 characters.',
      );
      return;
    }

    try {
      setLoading(true);

      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            display_name: cleanName,
          },
        },
      });

      if (error) {
        Alert.alert('Unable to create account', error.message);
        return;
      }

      if (!data.session) {
        Alert.alert(
          'Check your email',
          'MealSwipe sent you a confirmation email. Open it, confirm your account, and then return here to sign in.',
        );

        setMode('signIn');
        setPassword('');
        return;
      }

      Alert.alert('Account created', 'Welcome to MealSwipe!');
    } catch {
      Alert.alert(
        'Connection problem',
        'MealSwipe could not contact the server. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }

  function switchMode() {
    setMode((currentMode) =>
      currentMode === 'signIn' ? 'signUp' : 'signIn',
    );

    setPassword('');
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
          <View style={styles.brandContainer}>
            <View style={styles.logoCircle}>
              <Text style={styles.logoEmoji}>🍽️</Text>
            </View>

            <Text style={styles.title}>MealSwipe</Text>
            <Text style={styles.tagline}>Swipe. Vote. Eat.</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.heading}>
              {mode === 'signIn' ? 'Welcome back' : 'Create your account'}
            </Text>

            <Text style={styles.description}>
              {mode === 'signIn'
                ? 'Sign in to access your household, pantry, votes and expenses.'
                : 'Create your personal account. You can create or join a household next.'}
            </Text>

            {mode === 'signUp' ? (
              <Field
                value={displayName}
                onChangeText={setDisplayName}
                placeholder="Your name"
                autoCapitalize="words"
                autoCorrect={false}
                editable={!loading}
              />
            ) : null}

            <Field
              value={email}
              onChangeText={setEmail}
              placeholder="Email address"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              editable={!loading}
            />

            <Field
              value={password}
              onChangeText={setPassword}
              placeholder="Password"
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete={
                mode === 'signIn' ? 'current-password' : 'new-password'
              }
              editable={!loading}
              onSubmitEditing={
                mode === 'signIn' ? handleSignIn : handleSignUp
              }
            />

            <Button
              title={
                loading
                  ? 'Please wait…'
                  : mode === 'signIn'
                    ? 'Sign In'
                    : 'Create Account'
              }
              onPress={mode === 'signIn' ? handleSignIn : handleSignUp}
              disabled={loading}
            />

            <Text style={styles.switchQuestion}>
              {mode === 'signIn'
                ? 'New to MealSwipe?'
                : 'Already have an account?'}
            </Text>

            <Button
              title={
                mode === 'signIn'
                  ? 'Create an Account'
                  : 'Return to Sign In'
              }
              onPress={switchMode}
              kind="ghost"
              disabled={loading}
            />
          </View>

          <Text style={styles.privacyText}>
            Your household data remains private and is shared only with
            members of your MealSwipe household.
          </Text>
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
  brandContainer: {
    alignItems: 'center',
    marginBottom: 28,
  },
  logoCircle: {
    width: 76,
    height: 76,
    borderRadius: 24,
    backgroundColor: '#FFF0EB',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  logoEmoji: {
    fontSize: 38,
  },
  title: {
    color: colors.primary,
    fontSize: 42,
    fontWeight: '900',
    letterSpacing: -1.5,
  },
  tagline: {
    color: '#6B7280',
    fontSize: 17,
    fontWeight: '600',
    marginTop: 4,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E5E7EB',
    borderWidth: 1,
    borderRadius: 24,
    padding: 20,
  },
  heading: {
    color: '#111827',
    fontSize: 26,
    fontWeight: '900',
    marginBottom: 8,
  },
  description: {
    color: '#6B7280',
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 14,
  },
  switchQuestion: {
    color: '#6B7280',
    textAlign: 'center',
    marginTop: 12,
  },
  privacyText: {
    color: '#9CA3AF',
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: 22,
    paddingHorizontal: 10,
  },
});