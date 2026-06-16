import { useState } from 'react';
import { View, Text, StyleSheet, Pressable, TextInput, ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '@/src/auth';
import { colors, spacing, radius, font } from '@/src/theme';

export default function Login() {
  const { user, signInGoogle, signInDev, loading } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');

  if (user && !loading) return <Redirect href="/(tabs)" />;

  const handleGoogle = async () => {
    setError(null);
    setBusy(true);
    try {
      await signInGoogle();
      router.replace('/(tabs)');
    } catch (e: any) {
      setError(e?.message || 'Sign in failed');
    } finally {
      setBusy(false);
    }
  };

  const handleDev = async () => {
    setError(null);
    if (!email.trim()) {
      setError('Enter an email');
      return;
    }
    setBusy(true);
    try {
      await signInDev(email.trim().toLowerCase(), name.trim() || undefined);
      router.replace('/(tabs)');
    } catch (e: any) {
      setError(e?.message || 'Login failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.brandBlock}>
          <Text style={styles.logo}>Needify</Text>
          <Text style={styles.tagline}>Find work. Get help. In one tap.</Text>
        </View>

        <View style={styles.card}>
          <Pressable
            testID="google-signin-button"
            style={({ pressed }) => [styles.googleBtn, pressed && { opacity: 0.85 }]}
            onPress={handleGoogle}
            disabled={busy}
          >
            <Feather name="chrome" size={18} color={colors.onBrandPrimary} />
            <Text style={styles.googleText}>Continue with Google</Text>
          </Pressable>

          <View style={styles.divider}>
            <View style={styles.line} />
            <Text style={styles.dividerText}>or quick test login</Text>
            <View style={styles.line} />
          </View>

          <TextInput
            testID="dev-email-input"
            placeholder="Email"
            placeholderTextColor={colors.onSurfaceTertiary}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            style={styles.input}
          />
          <TextInput
            testID="dev-name-input"
            placeholder="Your name (optional)"
            placeholderTextColor={colors.onSurfaceTertiary}
            value={name}
            onChangeText={setName}
            style={styles.input}
          />
          <Pressable
            testID="dev-signin-button"
            style={({ pressed }) => [styles.devBtn, pressed && { opacity: 0.85 }]}
            onPress={handleDev}
            disabled={busy}
          >
            <Text style={styles.devText}>Continue</Text>
          </Pressable>

          {busy && <ActivityIndicator color={colors.brand} style={{ marginTop: 12 }} />}
          {error && <Text testID="login-error" style={styles.error}>{error}</Text>}
        </View>

        <Text style={styles.footer}>By continuing, you agree to Needify&apos;s Terms &amp; Privacy.</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: spacing.xl },
  brandBlock: { alignItems: 'center', marginBottom: spacing.xxxl },
  logo: { fontSize: 44, fontWeight: '800', color: colors.onSurface, letterSpacing: -1 },
  tagline: { marginTop: spacing.sm, fontSize: font.lg, color: colors.onSurfaceSecondary },
  card: { gap: spacing.md },
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.brandPrimary,
    paddingVertical: 16,
    borderRadius: radius.md,
  },
  googleText: { color: colors.onBrandPrimary, fontWeight: '600', fontSize: font.lg },
  divider: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginVertical: spacing.md },
  line: { flex: 1, height: 1, backgroundColor: colors.border },
  dividerText: { color: colors.onSurfaceTertiary, fontSize: font.sm },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
    fontSize: font.lg,
    color: colors.onSurface,
    backgroundColor: colors.surface,
  },
  devBtn: {
    backgroundColor: colors.surfaceSecondary,
    paddingVertical: 16,
    borderRadius: radius.md,
    alignItems: 'center',
  },
  devText: { color: colors.onSurface, fontWeight: '600', fontSize: font.lg },
  error: { color: colors.error, fontSize: font.base, marginTop: spacing.sm, textAlign: 'center' },
  footer: { textAlign: 'center', color: colors.onSurfaceTertiary, fontSize: font.sm, marginTop: spacing.xxl },
});
