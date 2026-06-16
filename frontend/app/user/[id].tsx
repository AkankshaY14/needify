import { useCallback, useState } from 'react';
import { View, Text, StyleSheet, FlatList, Pressable, ActivityIndicator } from 'react-native';
import { Image } from 'expo-image';
import { Feather } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '@/src/api';
import { useAuth } from '@/src/auth';
import { formatPrice, formatTimeAgo, PostItem } from '@/src/components/PostCard';
import { colors, spacing, radius, font } from '@/src/theme';

export default function UserProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user: me } = useAuth();
  const [profile, setProfile] = useState<any>(null);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [p, ps] = await Promise.all([api.getUser(id), api.userPosts(id)]);
      setProfile(p);
      setPosts(ps);
    } catch {}
    setLoading(false);
  }, [id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const toggleFollow = async () => {
    if (!profile) return;
    setBusy(true);
    try {
      const res = profile.is_following ? await api.unfollow(profile.user_id) : await api.follow(profile.user_id);
      setProfile((p: any) => ({
        ...p,
        is_following: res.is_following,
        followers_count: (p.followers_count || 0) + (res.is_following ? 1 : -1),
      }));
    } catch {} finally { setBusy(false); }
  };

  if (loading || !profile) return <View style={styles.center}><ActivityIndicator color={colors.brand} /></View>;
  const isSelf = me?.user_id === profile.user_id;

  return (
    <SafeAreaView edges={['top']} style={styles.container}>
      <View style={styles.header}>
        <Pressable testID="user-back" onPress={() => router.back()}><Feather name="arrow-left" size={24} color={colors.onSurface} /></Pressable>
        <Text style={styles.headerTitle}>{profile.name}</Text>
        <View style={{ width: 24 }} />
      </View>
      <FlatList
        data={posts}
        keyExtractor={(p) => p.post_id}
        ListHeaderComponent={
          <View>
            <View style={styles.profileRow}>
              <View style={styles.bigAvatar}>
                {profile.picture ? <Image source={{ uri: profile.picture }} style={{ width: '100%', height: '100%' }} /> : <Text style={styles.avatarBigText}>{profile.name.charAt(0).toUpperCase()}</Text>}
              </View>
              <View style={styles.stats}>
                <Stat label="Posts" value={profile.posts_count || 0} />
                <Stat label="Followers" value={profile.followers_count || 0} />
                <Stat label="Following" value={profile.following_count || 0} />
              </View>
            </View>
            <View style={styles.bioBlock}>
              <Text style={styles.name}>{profile.name}</Text>
              {profile.bio ? <Text style={styles.bio}>{profile.bio}</Text> : null}
            </View>
            {!isSelf && (
              <Pressable
                testID="follow-button"
                disabled={busy}
                onPress={toggleFollow}
                style={({ pressed }) => [styles.followBtn, profile.is_following && styles.followBtnActive, pressed && { opacity: 0.85 }]}
              >
                {busy ? <ActivityIndicator color={profile.is_following ? colors.onSurface : colors.onBrandPrimary} /> : (
                  <Text style={[styles.followText, profile.is_following && styles.followTextActive]}>
                    {profile.is_following ? 'Following' : 'Follow'}
                  </Text>
                )}
              </Pressable>
            )}
            <View style={styles.tabRow}>
              <Text style={styles.tabActive}>Posts</Text>
            </View>
          </View>
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => router.push(`/post/${item.post_id}`)}
            style={styles.miniPost}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.miniText} numberOfLines={2}>{item.text}</Text>
              <Text style={styles.miniMeta}>{formatTimeAgo(item.created_at)} · {item.category}{item.location ? ` · ${item.location}` : ''}</Text>
            </View>
            {item.price != null && <Text style={styles.miniPrice}>{formatPrice(item.price)}</Text>}
          </Pressable>
        )}
        ListEmptyComponent={<Text style={styles.empty}>No posts yet</Text>}
        contentContainerStyle={{ paddingBottom: 60 }}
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
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderBottomWidth: 0.5, borderBottomColor: colors.border },
  headerTitle: { fontSize: font.lg, fontWeight: '700', color: colors.onSurface },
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
  followBtn: { marginHorizontal: spacing.lg, backgroundColor: colors.brandPrimary, paddingVertical: 12, borderRadius: radius.md, alignItems: 'center', marginBottom: spacing.md },
  followBtnActive: { backgroundColor: colors.surfaceSecondary },
  followText: { color: colors.onBrandPrimary, fontWeight: '700', fontSize: font.lg },
  followTextActive: { color: colors.onSurface },
  tabRow: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderTopWidth: 0.5, borderTopColor: colors.border, borderBottomWidth: 0.5, borderBottomColor: colors.border },
  tabActive: { fontSize: font.base, fontWeight: '700', color: colors.onSurface },
  miniPost: { padding: spacing.lg, borderBottomWidth: 0.5, borderBottomColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  miniText: { fontSize: font.base, color: colors.onSurface },
  miniMeta: { fontSize: font.sm, color: colors.onSurfaceTertiary, marginTop: 4 },
  miniPrice: { fontSize: font.lg, fontWeight: '700', color: colors.success },
  empty: { textAlign: 'center', color: colors.onSurfaceTertiary, padding: spacing.xl },
});
