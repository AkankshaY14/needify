import { useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, Dimensions } from 'react-native';
import { Image } from 'expo-image';
import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { colors, spacing, radius, font } from '@/src/theme';
import { api } from '@/src/api';

const { width: SCREEN_W } = Dimensions.get('window');

export type PostUser = {
  user_id: string;
  name: string;
  picture?: string | null;
};

export type PostItem = {
  post_id: string;
  user: PostUser;
  text: string;
  images: string[];
  price?: number | null;
  location?: string;
  category?: string;
  created_at: string;
  like_count: number;
  comment_count: number;
  liked: boolean;
};

export function formatTimeAgo(iso: string) {
  const now = Date.now();
  const then = new Date(iso).getTime();
  const diff = Math.max(0, now - then) / 1000;
  if (diff < 60) return 'now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  return `${Math.floor(diff / 86400)}d`;
}

export function formatPrice(p?: number | null) {
  if (p == null) return null;
  return `₹${Number(p).toLocaleString('en-IN')}`;
}

export default function PostCard({ post, onChange, currentUserId }: { post: PostItem; onChange?: (p: PostItem) => void; currentUserId?: string }) {
  const router = useRouter();
  const [liked, setLiked] = useState(post.liked);
  const [likeCount, setLikeCount] = useState(post.like_count);

  const toggleLike = async () => {
    const next = !liked;
    setLiked(next);
    setLikeCount((c) => c + (next ? 1 : -1));
    try {
      const r = next ? await api.likePost(post.post_id) : await api.unlikePost(post.post_id);
      setLikeCount(r.like_count);
      onChange?.({ ...post, liked: next, like_count: r.like_count });
    } catch {
      setLiked(!next);
      setLikeCount((c) => c + (next ? -1 : 1));
    }
  };

  const messagePoster = async () => {
    if (!currentUserId || currentUserId === post.user.user_id) {
      router.push(`/post/${post.post_id}`);
      return;
    }
    try {
      const r = await api.startChat(post.post_id, post.user.user_id);
      router.push(`/chat/${r.chat_id}`);
    } catch (e) {
      console.warn('startChat failed', e);
    }
  };

  const goProfile = () => router.push(`/user/${post.user.user_id}`);

  return (
    <View style={styles.card} testID={`post-card-${post.post_id}`}>
      <Pressable style={styles.header} onPress={goProfile}>
        <View style={styles.avatar}>
          {post.user.picture ? (
            <Image source={{ uri: post.user.picture }} style={styles.avatarImg} />
          ) : (
            <Text style={styles.avatarText}>{post.user.name.charAt(0).toUpperCase()}</Text>
          )}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.name} numberOfLines={1}>{post.user.name}</Text>
          <Text style={styles.meta} numberOfLines={1}>
            {formatTimeAgo(post.created_at)}{post.location ? ` · ${post.location}` : ''}
          </Text>
        </View>
        <View style={styles.categoryChip}>
          <Text style={styles.categoryChipText}>{post.category || 'Other'}</Text>
        </View>
      </Pressable>

      <Pressable onPress={() => router.push(`/post/${post.post_id}`)}>
        <Text style={styles.bodyText}>{post.text}</Text>
      </Pressable>

      {post.images.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.carousel}>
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
          <View>
            <Text style={styles.priceLabel}>Offering</Text>
            <Text style={styles.priceValue}>{formatPrice(post.price)}</Text>
          </View>
          <Pressable
            testID={`apply-message-${post.post_id}`}
            style={({ pressed }) => [styles.applyBtn, pressed && { opacity: 0.85 }]}
            onPress={messagePoster}
          >
            <Feather name="message-circle" size={16} color={colors.onBrandPrimary} />
            <Text style={styles.applyText}>Apply via Message</Text>
          </Pressable>
        </View>
      )}

      <View style={styles.actions}>
        <Pressable testID={`like-${post.post_id}`} onPress={toggleLike} style={styles.action}>
          <Feather name="heart" size={20} color={liked ? colors.error : colors.onSurfaceSecondary} />
          <Text style={styles.actionText}>{likeCount}</Text>
        </Pressable>
        <Pressable onPress={() => router.push(`/post/${post.post_id}`)} style={styles.action}>
          <Feather name="message-square" size={20} color={colors.onSurfaceSecondary} />
          <Text style={styles.actionText}>{post.comment_count}</Text>
        </Pressable>
        <Pressable onPress={messagePoster} style={styles.action}>
          <Feather name="send" size={20} color={colors.onSurfaceSecondary} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderBottomWidth: 8,
    borderBottomColor: colors.surfaceSecondary,
    paddingTop: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.brandPrimary,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: { width: '100%', height: '100%' },
  avatarText: { color: colors.onBrandPrimary, fontWeight: '700', fontSize: font.lg },
  name: { fontSize: font.lg, fontWeight: '600', color: colors.onSurface },
  meta: { fontSize: font.sm, color: colors.onSurfaceTertiary, marginTop: 2 },
  categoryChip: {
    backgroundColor: colors.surfaceSecondary,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  categoryChipText: { fontSize: font.sm, color: colors.onSurfaceSecondary, fontWeight: '500' },
  bodyText: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    fontSize: font.lg,
    color: colors.onSurface,
    lineHeight: 22,
  },
  carousel: { paddingLeft: spacing.lg, marginBottom: spacing.md },
  image: {
    width: SCREEN_W - spacing.lg * 2,
    height: 240,
    borderRadius: radius.md,
    marginRight: spacing.md,
    backgroundColor: colors.surfaceSecondary,
  },
  priceBox: {
    marginHorizontal: spacing.lg,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  priceLabel: { fontSize: font.sm, color: colors.onSurfaceTertiary, marginBottom: 2 },
  priceValue: { fontSize: 22, fontWeight: '700', color: colors.success },
  applyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.brandPrimary,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.pill,
  },
  applyText: { color: colors.onBrandPrimary, fontWeight: '600', fontSize: font.base },
  actions: {
    flexDirection: 'row',
    gap: spacing.xl,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
  },
  action: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  actionText: { color: colors.onSurfaceSecondary, fontSize: font.base, fontWeight: '500' },
});
