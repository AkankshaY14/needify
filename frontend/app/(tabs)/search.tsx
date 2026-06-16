import { useState, useCallback } from 'react';
import { View, Text, StyleSheet, TextInput, FlatList, ActivityIndicator, Pressable } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import PostCard, { PostItem } from '@/src/components/PostCard';
import { api } from '@/src/api';
import { useAuth } from '@/src/auth';
import { colors, spacing, radius, font } from '@/src/theme';

export default function SearchScreen() {
  const { user } = useAuth();
  const [q, setQ] = useState('');
  const [results, setResults] = useState<PostItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  const doSearch = useCallback(async (text: string) => {
    setLoading(true);
    setSearched(true);
    try {
      const data = await api.listPosts(text);
      setResults(data);
    } catch {}
    setLoading(false);
  }, []);

  return (
    <SafeAreaView edges={['top']} style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Search</Text>
        <View style={styles.searchBox}>
          <Feather name="search" size={18} color={colors.onSurfaceTertiary} />
          <TextInput
            testID="search-input"
            placeholder="Search by need, location, category..."
            placeholderTextColor={colors.onSurfaceTertiary}
            value={q}
            onChangeText={setQ}
            onSubmitEditing={() => doSearch(q)}
            returnKeyType="search"
            style={styles.input}
          />
          {q.length > 0 && (
            <Pressable onPress={() => { setQ(''); setResults([]); setSearched(false); }}>
              <Feather name="x-circle" size={18} color={colors.onSurfaceTertiary} />
            </Pressable>
          )}
        </View>
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator color={colors.brand} /></View>
      ) : results.length === 0 && searched ? (
        <View style={styles.center}>
          <Feather name="search" size={36} color={colors.onSurfaceTertiary} />
          <Text style={styles.emptyText}>No results for {`"${q}"`}</Text>
        </View>
      ) : results.length === 0 ? (
        <View style={styles.center}>
          <Feather name="compass" size={36} color={colors.onSurfaceTertiary} />
          <Text style={styles.emptyText}>{`Try "cleaner", "driver", "delivery"...`}</Text>
        </View>
      ) : (
        <FlatList
          data={results}
          keyExtractor={(p) => p.post_id}
          renderItem={({ item }) => <PostCard post={item} currentUserId={user?.user_id} />}
          contentContainerStyle={{ paddingBottom: 120 }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  header: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.md, gap: spacing.md, borderBottomWidth: 0.5, borderBottomColor: colors.border },
  title: { fontSize: 26, fontWeight: '800', color: colors.onSurface, letterSpacing: -0.5 },
  searchBox: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surfaceSecondary, paddingHorizontal: spacing.md,
    borderRadius: radius.md, paddingVertical: 10,
  },
  input: { flex: 1, color: colors.onSurface, fontSize: font.lg, paddingVertical: 0 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.xl },
  emptyText: { color: colors.onSurfaceTertiary, fontSize: font.base },
});
