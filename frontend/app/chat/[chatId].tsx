import { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TextInput, Pressable, KeyboardAvoidingView, Platform, ActivityIndicator } from 'react-native';
import { Image } from 'expo-image';
import { Feather } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, getToken, wsUrl } from '@/src/api';
import { useAuth } from '@/src/auth';
import { formatPrice, formatTimeAgo } from '@/src/components/PostCard';
import { colors, spacing, radius, font } from '@/src/theme';

type Msg = { message_id: string; chat_id: string; sender_id: string; text: string; created_at: string };

export default function ChatThread() {
  const { chatId } = useLocalSearchParams<{ chatId: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [post, setPost] = useState<any>(null);
  const [other, setOther] = useState<any>(null);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const listRef = useRef<FlatList>(null);

  const load = useCallback(async () => {
    if (!chatId) return;
    try {
      const data = await api.getMessages(chatId);
      setMessages(data.messages || []);
      setPost(data.post);
      setOther(data.other_user);
    } catch (e) {
      console.warn('load chat failed', e);
    }
    setLoading(false);
  }, [chatId]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!chatId) return;
    let mounted = true;
    (async () => {
      const tok = await getToken();
      if (!tok || !mounted) return;
      const ws = new WebSocket(wsUrl(String(chatId), tok));
      wsRef.current = ws;
      ws.onmessage = (ev) => {
        try {
          const payload = JSON.parse(ev.data);
          if (payload?.type === 'message' && payload?.data) {
            setMessages((prev) => {
              if (prev.some((m) => m.message_id === payload.data.message_id)) return prev;
              return [...prev, payload.data];
            });
            setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 50);
          }
        } catch {}
      };
      ws.onerror = () => { /* fallback to HTTP */ };
    })();
    return () => {
      mounted = false;
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [chatId]);

  const send = async () => {
    const text = input.trim();
    if (!text || !chatId) return;
    setInput('');
    setSending(true);
    // Try WS first
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'message', text }));
      setSending(false);
      return;
    }
    // HTTP fallback
    try {
      const m = await api.sendMessage(String(chatId), text);
      setMessages((prev) => [...prev, m]);
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 50);
    } catch (e) {
      console.warn('send failed', e);
    } finally {
      setSending(false);
    }
  };

  if (loading) return <View style={styles.center}><ActivityIndicator color={colors.brand} /></View>;

  return (
    <SafeAreaView edges={['top']} style={styles.container}>
      <View style={styles.header}>
        <Pressable testID="chat-back" onPress={() => router.back()}><Feather name="arrow-left" size={24} color={colors.onSurface} /></Pressable>
        <View style={styles.avatar}>
          {other?.picture ? <Image source={{ uri: other.picture }} style={{ width: '100%', height: '100%' }} /> : <Text style={styles.avatarText}>{(other?.name || '?').charAt(0).toUpperCase()}</Text>}
        </View>
        <Pressable style={{ flex: 1 }} onPress={() => other && router.push(`/user/${other.user_id}`)}>
          <Text style={styles.headerName}>{other?.name || 'Chat'}</Text>
          <Text style={styles.headerSub}>Discussing: {post?.text?.slice(0, 30) || 'post'}…</Text>
        </Pressable>
      </View>

      {post && (
        <Pressable
          testID="chat-context-card"
          onPress={() => router.push(`/post/${post.post_id}`)}
          style={styles.contextCard}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.ctxLabel}>About this job</Text>
            <Text style={styles.ctxTitle} numberOfLines={2}>{post.text}</Text>
          </View>
          {post.price != null && <Text style={styles.ctxPrice}>{formatPrice(post.price)}</Text>}
        </Pressable>
      )}

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }} keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}>
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => m.message_id}
          contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm }}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
          renderItem={({ item }) => {
            const mine = item.sender_id === user?.user_id;
            return (
              <View testID={`msg-${item.message_id}`} style={[styles.bubbleRow, { justifyContent: mine ? 'flex-end' : 'flex-start' }]}>
                <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleTheirs]}>
                  <Text style={[styles.bubbleText, mine && { color: colors.onBrandPrimary }]}>{item.text}</Text>
                  <Text style={[styles.bubbleTime, mine && { color: 'rgba(255,255,255,0.7)' }]}>{formatTimeAgo(item.created_at)}</Text>
                </View>
              </View>
            );
          }}
          ListEmptyComponent={<Text style={styles.empty}>Start the conversation</Text>}
        />
        <View style={styles.composer}>
          <TextInput
            testID="msg-input"
            placeholder="Message…"
            placeholderTextColor={colors.onSurfaceTertiary}
            value={input}
            onChangeText={setInput}
            style={styles.composerInput}
            multiline
          />
          <Pressable testID="msg-send" disabled={sending || !input.trim()} onPress={send} style={({ pressed }) => [styles.sendBtn, (!input.trim() || sending) && { opacity: 0.5 }, pressed && { opacity: 0.8 }]}>
            <Feather name="send" size={18} color={colors.onBrandPrimary} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderBottomWidth: 0.5, borderBottomColor: colors.border },
  avatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.brandPrimary, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarText: { color: colors.onBrandPrimary, fontWeight: '700' },
  headerName: { fontSize: font.lg, fontWeight: '700', color: colors.onSurface },
  headerSub: { fontSize: font.sm, color: colors.onSurfaceTertiary, marginTop: 2 },
  contextCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, margin: spacing.lg, padding: spacing.md, backgroundColor: colors.surfaceSecondary, borderRadius: radius.md },
  ctxLabel: { fontSize: 11, color: colors.onSurfaceTertiary, marginBottom: 2, textTransform: 'uppercase', letterSpacing: 0.5 },
  ctxTitle: { fontSize: font.base, color: colors.onSurface, fontWeight: '500' },
  ctxPrice: { fontSize: font.lg, fontWeight: '700', color: colors.success },
  empty: { textAlign: 'center', color: colors.onSurfaceTertiary, marginTop: spacing.xxl },
  bubbleRow: { flexDirection: 'row' },
  bubble: { maxWidth: '78%', paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.lg },
  bubbleMine: { backgroundColor: colors.brandPrimary, borderBottomRightRadius: 4 },
  bubbleTheirs: { backgroundColor: colors.surfaceSecondary, borderBottomLeftRadius: 4 },
  bubbleText: { fontSize: font.lg, color: colors.onSurface },
  bubbleTime: { fontSize: 10, color: colors.onSurfaceTertiary, marginTop: 4, alignSelf: 'flex-end' },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, padding: spacing.md, borderTopWidth: 0.5, borderTopColor: colors.border, backgroundColor: colors.surface },
  composerInput: { flex: 1, maxHeight: 120, fontSize: font.lg, color: colors.onSurface, backgroundColor: colors.surfaceSecondary, borderRadius: radius.lg, paddingHorizontal: spacing.md, paddingVertical: 10 },
  sendBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.brandPrimary, alignItems: 'center', justifyContent: 'center' },
});
