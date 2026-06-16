import { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '@/src/api';
import { useAuth } from '@/src/auth';
import { formatPrice, formatTimeAgo, PostItem } from '@/src/components/PostCard';
import { colors, spacing, radius, font } from '@/src/theme';

export default function PostDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [post, setPost] = useState<PostItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const p = await api.getPost(id);
      setPost(p);
    } catch {}
    setLoading(false);
  }, [id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const message = async () => {
    if (!post || !user || post.user.user_id === user.user_id) return;
    setBusy(true);
    try {
      const r = await api.startChat(post.post_id, post.user.user_id);
      router.push(`/chat/${r.chat_id}`);
    } finally { setBusy(false); }
  };

  if (loading || !post) {
    return <View style={styles.center}><ActivityIndicator color={colors.brand} /></View>;
  }

  const isMine = user?.user_id === post.user.user_id;

  return (
    <SafeAreaView edges={['top']} style={styles.container}>
      <View style={styles.header}>
        <Pressable testID="post-back" onPress={() => router.back()}><Feather name="arrow-left" size={24} color={colors.onSurface} /></Pressable>
        <Text style={styles.headerTitle}>Post</Text>
        <View style={{ width: 24 }} />
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 140 }}>
        <Pressable style={styles.userRow} onPress={() => router.push(`/user/${post.user.user_id}`)}>
          <View style={styles.avatar}>
            {post.user.picture ? <Image source={{ uri: post.user.picture }} style={{ width: '100%', height: '100%' }} /> : <Text style={styles.avatarText}>{post.user.name.charAt(0).toUpperCase()}</Text>}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.userName}>{post.user.name}</Text>
            <Text style={styles.userMeta}>{formatTimeAgo(post.created_at)}{post.location ? ` · ${post.location}` : ''}</Text>
          </View>
          <View style={styles.catChip}><Text style={styles.catChipText}>{post.category}</Text></View>
        </Pressable>

        <Text style={styles.body}>{post.text}</Text>

        {post.images.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.imgs}>
            {post.images.map((img, i) => (
              <Image
                key={i}
                source={{ uri: img.startsWith('data:') ? img : `data:image/jpeg;base64,${img}` }}
                style={styles.image}
                contentFit="cover"
              />
            ))}
          </ScrollView>
        )}

        {post.price != null && (
          <View style={styles.priceBox}>
            <Text style={styles.priceLabel}>Offered Budget</Text>
            <Text style={styles.priceVal}>{formatPrice(post.price)} <Text style={styles.priceDay}>/ day</Text></Text>
          </View>
        )}
      </ScrollView>

      {!isMine && (
        <View style={styles.footer}>
          <Pressable testID="message-post-owner" onPress={message} disabled={busy} style={({ pressed }) => [styles.cta, pressed && { opacity: 0.85 }]}>
            {busy ? <ActivityIndicator color={colors.onBrandPrimary} /> : (
              <>
                <Feather name="message-circle" size={18} color={colors.onBrandPrimary} />
                <Text style={styles.ctaText}>Message about this job</Text>
              </>
            )}
          </Pressable>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderBottomWidth: 0.5, borderBottomColor: colors.border },
  headerTitle: { fontSize: font.lg, fontWeight: '700', color: colors.onSurface },
  userRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.brandPrimary, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarText: { color: colors.onBrandPrimary, fontWeight: '700', fontSize: font.lg },
  userName: { fontSize: font.lg, fontWeight: '600', color: colors.onSurface },
  userMeta: { fontSize: font.sm, color: colors.onSurfaceTertiary, marginTop: 2 },
  catChip: { backgroundColor: colors.surfaceSecondary, paddingHorizontal: spacing.md, paddingVertical: 4, borderRadius: radius.pill },
  catChipText: { fontSize: font.sm, color: colors.onSurfaceSecondary, fontWeight: '500' },
  body: { fontSize: font.lg, color: colors.onSurface, paddingHorizontal: spacing.lg, lineHeight: 24, paddingBottom: spacing.md },
  imgs: { paddingLeft: spacing.lg },
  image: { width: 280, height: 280, borderRadius: radius.md, marginRight: spacing.md, backgroundColor: colors.surfaceSecondary },
  priceBox: { margin: spacing.lg, padding: spacing.lg, borderRadius: radius.md, backgroundColor: colors.surfaceSecondary },
  priceLabel: { fontSize: font.sm, color: colors.onSurfaceTertiary },
  priceVal: { fontSize: 30, fontWeight: '800', color: colors.success, marginTop: spacing.xs },
  priceDay: { fontSize: font.base, fontWeight: '500', color: colors.onSurfaceSecondary },
  footer: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: spacing.lg, backgroundColor: colors.surface, borderTopWidth: 0.5, borderTopColor: colors.border },
  cta: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.brandPrimary, paddingVertical: 16, borderRadius: radius.md },
  ctaText: { color: colors.onBrandPrimary, fontWeight: '700', fontSize: font.lg },
});
