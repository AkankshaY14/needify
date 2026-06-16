import { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, FlatList, RefreshControl, ActivityIndicator } from 'react-native';
import { Image } from 'expo-image';
import { Feather } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '@/src/auth';
import { api } from '@/src/api';
import { formatPrice, formatTimeAgo, PostItem } from '@/src/components/PostCard';
import { colors, spacing, radius, font } from '@/src/theme';

export default function ProfileTab() {
  const { user, signOut } = useAuth();
  const router = useRouter();
  const [profile, setProfile] = useState<any>(null);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const [p, ps] = await Promise.all([api.getUser(user.user_id), api.userPosts(user.user_id)]);
      setProfile(p);
      setPosts(ps);
    } catch {}
    setLoading(false);
  }, [user]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (!user || loading) return <View style={styles.center}><ActivityIndicator color={colors.brand} /></View>;

  return (
    <SafeAreaView edges={['top']} style={styles.container}>
      <FlatList
        data={posts}
        keyExtractor={(p) => p.post_id}
        refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}
        ListHeaderComponent={
          <View>
            <View style={styles.header}>
              <Text style={styles.title}>{profile?.name || user.name}</Text>
              <Pressable testID="signout-button" onPress={signOut} style={styles.iconBtn}>
                <Feather name="log-out" size={20} color={colors.onSurface} />
              </Pressable>
            </View>
            <View style={styles.profileRow}>
              <View style={styles.bigAvatar}>
                {profile?.picture ? (
                  <Image source={{ uri: profile.picture }} style={{ width: '100%', height: '100%' }} />
                ) : (
                  <Text style={styles.avatarBigText}>{user.name.charAt(0).toUpperCase()}</Text>
                )}
              </View>
              <View style={styles.stats}>
                <Stat label="Posts" value={profile?.posts_count || 0} />
                <Stat label="Followers" value={profile?.followers_count || 0} />
                <Stat label="Following" value={profile?.following_count || 0} />
              </View>
            </View>
            <View style={styles.bioBlock}>
              <Text style={styles.name}>{profile?.name}</Text>
              {profile?.bio ? <Text style={styles.bio}>{profile.bio}</Text> : <Text style={styles.bioMuted}>Add a bio in settings…</Text>}
              <Text style={styles.email}>{profile?.email}</Text>
            </View>
            <View style={styles.tabRow}>
              <Text style={styles.tabActive}>Your Posts</Text>
            </View>
          </View>
        }
        renderItem={({ item }) => (
          <Pressable
            testID={`my-post-${item.post_id}`}
            onPress={() => router.push(`/post/${item.post_id}`)}
            style={styles.miniPost}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.miniText} numberOfLines={2}>{item.text}</Text>
              <Text style={styles.miniMeta}>{formatTimeAgo(item.created_at)} · {item.category}</Text>
            </View>
            {item.price != null && <Text style={styles.miniPrice}>{formatPrice(item.price)}</Text>}
          </Pressable>
        )}
        ListEmptyComponent={<Text style={styles.empty}>No posts yet. Tap + to create your first need.</Text>}
        contentContainerStyle={{ paddingBottom: 120 }}
      />
    </SafeAreaView>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statVal}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.md, borderBottomWidth: 0.5, borderBottomColor: colors.border },
  title: { fontSize: 24, fontWeight: '800', color: colors.onSurface },
  iconBtn: { padding: 6 },
  profileRow: { flexDirection: 'row', alignItems: 'center', padding: spacing.lg, gap: spacing.lg },
  bigAvatar: { width: 88, height: 88, borderRadius: 44, backgroundColor: colors.brandPrimary, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarBigText: { color: colors.onBrandPrimary, fontSize: 36, fontWeight: '700' },
  stats: { flex: 1, flexDirection: 'row', justifyContent: 'space-around' },
  stat: { alignItems: 'center' },
  statVal: { fontSize: 18, fontWeight: '700', color: colors.onSurface },
  statLabel: { fontSize: font.sm, color: colors.onSurfaceTertiary, marginTop: 2 },
  bioBlock: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
  name: { fontSize: font.lg, fontWeight: '600', color: colors.onSurface },
  bio: { fontSize: font.base, color: colors.onSurfaceSecondary, marginTop: 4 },
  bioMuted: { fontSize: font.base, color: colors.onSurfaceTertiary, marginTop: 4, fontStyle: 'italic' },
  email: { fontSize: font.sm, color: colors.onSurfaceTertiary, marginTop: spacing.xs },
  tabRow: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderTopWidth: 0.5, borderTopColor: colors.border, borderBottomWidth: 0.5, borderBottomColor: colors.border },
  tabActive: { fontSize: font.base, fontWeight: '700', color: colors.onSurface },
  miniPost: { padding: spacing.lg, borderBottomWidth: 0.5, borderBottomColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  miniText: { fontSize: font.base, color: colors.onSurface },
  miniMeta: { fontSize: font.sm, color: colors.onSurfaceTertiary, marginTop: 4 },
  miniPrice: { fontSize: font.lg, fontWeight: '700', color: colors.success },
  empty: { textAlign: 'center', color: colors.onSurfaceTertiary, padding: spacing.xl },
});
