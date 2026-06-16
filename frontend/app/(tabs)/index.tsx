import { useEffect, useState, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, Pressable, RefreshControl, ActivityIndicator, ScrollView } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import PostCard, { PostItem } from '@/src/components/PostCard';
import { api } from '@/src/api';
import { useAuth } from '@/src/auth';
import { colors, spacing, radius, font, CATEGORIES } from '@/src/theme';

export default function FeedScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [category, setCategory] = useState<string>('All');

  const load = useCallback(async (cat: string = category) => {
    try {
      const data = await api.listPosts(undefined, cat);
      setPosts(data);
    } catch (e) {
      console.warn('load posts failed', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [category]);

  useEffect(() => { load(); }, [load]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const onRefresh = () => { setRefreshing(true); load(); };
  const selectCat = (c: string) => { setCategory(c); setLoading(true); load(c); };

  return (
    <SafeAreaView edges={['top']} style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.brand} testID="feed-brand">Needify</Text>
        <View style={styles.headerActions}>
          <Pressable
            testID="header-create"
            onPress={() => router.push('/(tabs)/create')}
            style={styles.iconBtn}
          >
            <Feather name="plus-square" size={22} color={colors.onSurface} />
          </Pressable>
          <Pressable
            testID="header-messages"
            onPress={() => router.push('/(tabs)/chats')}
            style={styles.iconBtn}
          >
            <Feather name="send" size={22} color={colors.onSurface} />
          </Pressable>
        </View>
      </View>

      <View style={styles.chipsWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          {CATEGORIES.map((c) => (
            <Pressable
              key={c}
              testID={`category-${c}`}
              onPress={() => selectCat(c)}
              style={[styles.chip, category === c && styles.chipActive]}
            >
              <Text style={[styles.chipText, category === c && styles.chipTextActive]}>{c}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator color={colors.brand} /></View>
      ) : posts.length === 0 ? (
        <View style={styles.center}>
          <Feather name="inbox" size={48} color={colors.onSurfaceTertiary} />
          <Text style={styles.emptyTitle}>No jobs found</Text>
          <Text style={styles.emptySub}>Be the first to post a need!</Text>
          <Pressable testID="empty-create-btn" style={styles.emptyBtn} onPress={() => router.push('/(tabs)/create')}>
            <Text style={styles.emptyBtnText}>Create Post</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={posts}
          keyExtractor={(p) => p.post_id}
          renderItem={({ item }) => <PostCard post={item} currentUserId={user?.user_id} />}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} />}
          contentContainerStyle={{ paddingBottom: 120 }}
          testID="feed-list"
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 0.5,
    borderBottomColor: colors.border,
  },
  brand: { fontSize: 26, fontWeight: '800', color: colors.onSurface, letterSpacing: -0.5 },
  headerActions: { flexDirection: 'row', gap: spacing.md },
  iconBtn: { padding: 6 },
  chipsWrap: { height: 56, borderBottomWidth: 0.5, borderBottomColor: colors.border, justifyContent: 'center' },
  chipsRow: { gap: spacing.sm, paddingHorizontal: spacing.lg, alignItems: 'center' },
  chip: {
    height: 36,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    borderWidth: 1,
    borderColor: colors.surfaceSecondary,
  },
  chipActive: { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
  chipText: { color: colors.onSurfaceSecondary, fontSize: font.base, fontWeight: '500' },
  chipTextActive: { color: colors.onBrandPrimary, fontWeight: '600' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  emptyTitle: { marginTop: spacing.md, fontSize: font.xl, fontWeight: '600', color: colors.onSurface },
  emptySub: { marginTop: spacing.xs, fontSize: font.base, color: colors.onSurfaceTertiary },
  emptyBtn: {
    marginTop: spacing.xl, backgroundColor: colors.brandPrimary,
    paddingHorizontal: spacing.xl, paddingVertical: spacing.md, borderRadius: radius.pill,
  },
  emptyBtnText: { color: colors.onBrandPrimary, fontWeight: '600', fontSize: font.lg },
});
