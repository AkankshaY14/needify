import { useCallback, useState } from 'react';
import { View, Text, StyleSheet, FlatList, Pressable, ActivityIndicator, RefreshControl } from 'react-native';
import { Image } from 'expo-image';
import { Feather } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '@/src/api';
import { formatTimeAgo, formatPrice } from '@/src/components/PostCard';
import { colors, spacing, radius, font } from '@/src/theme';

export default function ChatsScreen() {
  const router = useRouter();
  const [chats, setChats] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await api.listChats();
      setChats(data);
    } catch {}
    setLoading(false);
    setRefreshing(false);
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  return (
    <SafeAreaView edges={['top']} style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Messages</Text>
        <Text style={styles.subtitle}>Each conversation is tied to one post</Text>
      </View>
      {loading ? (
        <View style={styles.center}><ActivityIndicator color={colors.brand} /></View>
      ) : chats.length === 0 ? (
        <View style={styles.center}>
          <Feather name="send" size={40} color={colors.onSurfaceTertiary} />
          <Text style={styles.emptyText}>No messages yet</Text>
          <Text style={styles.emptySub}>Apply to a post to start a conversation</Text>
        </View>
      ) : (
        <FlatList
          data={chats}
          keyExtractor={(c) => c.chat_id}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.brand} />}
          contentContainerStyle={{ paddingBottom: 120 }}
          renderItem={({ item }) => (
            <Pressable
              testID={`chat-row-${item.chat_id}`}
              onPress={() => router.push(`/chat/${item.chat_id}`)}
              style={({ pressed }) => [styles.row, pressed && { opacity: 0.8 }]}
            >
              <View style={styles.avatar}>
                {item.other_user?.picture ? (
                  <Image source={{ uri: item.other_user.picture }} style={styles.avatarImg} />
                ) : (
                  <Text style={styles.avatarText}>{(item.other_user?.name || '?').charAt(0).toUpperCase()}</Text>
                )}
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.rowTop}>
                  <Text style={styles.name} numberOfLines={1}>{item.other_user?.name || 'Unknown'}</Text>
                  {item.last_message_at && <Text style={styles.time}>{formatTimeAgo(item.last_message_at)}</Text>}
                </View>
                <Text style={styles.jobTitle} numberOfLines={1}>
                  <Feather name="briefcase" size={11} color={colors.success} /> {item.post_title}{item.post_price ? ` · ${formatPrice(item.post_price)}` : ''}
                </Text>
                <Text style={styles.lastMsg} numberOfLines={1}>{item.last_message || 'No messages yet'}</Text>
              </View>
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  header: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.md, borderBottomWidth: 0.5, borderBottomColor: colors.border },
  title: { fontSize: 26, fontWeight: '800', color: colors.onSurface, letterSpacing: -0.5 },
  subtitle: { fontSize: font.sm, color: colors.onSurfaceTertiary, marginTop: 4 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, padding: spacing.xl },
  emptyText: { color: colors.onSurface, fontSize: font.xl, fontWeight: '600', marginTop: spacing.md },
  emptySub: { color: colors.onSurfaceTertiary, fontSize: font.base },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderBottomWidth: 0.5, borderBottomColor: colors.border },
  avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.brandPrimary, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImg: { width: '100%', height: '100%' },
  avatarText: { color: colors.onBrandPrimary, fontWeight: '700', fontSize: font.xl },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { fontSize: font.lg, fontWeight: '600', color: colors.onSurface, flex: 1 },
  time: { color: colors.onSurfaceTertiary, fontSize: font.sm },
  jobTitle: { color: colors.onSurfaceSecondary, fontSize: font.sm, marginTop: 2 },
  lastMsg: { color: colors.onSurfaceTertiary, fontSize: font.base, marginTop: 2 },
});
