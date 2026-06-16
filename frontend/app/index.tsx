import { useEffect } from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { Redirect } from 'expo-router';
import { useAuth } from '@/src/auth';
import { colors } from '@/src/theme';

export default function Index() {
  const { user, loading } = useAuth();

  useEffect(() => {
    // splash logic handled by _layout
  }, []);

  if (loading) {
    return (
      <View style={styles.container} testID="splash-screen">
        <Text style={styles.logo} testID="splash-logo">Needify</Text>
        <ActivityIndicator color={colors.brand} style={{ marginTop: 24 }} />
      </View>
    );
  }
  if (user) return <Redirect href="/(tabs)" />;
  return <Redirect href="/login" />;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    fontSize: 44,
    fontWeight: '800',
    color: '#1C1C1E',
    letterSpacing: -1,
  },
});
