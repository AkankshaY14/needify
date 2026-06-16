import { useState, useRef } from 'react';
import { View, Text, StyleSheet, TextInput, Pressable, ScrollView, ActivityIndicator, KeyboardAvoidingView, Platform, Modal, FlatList } from 'react-native';
import { Image } from 'expo-image';
import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { AudioModule, useAudioRecorder, RecordingPresets } from 'expo-audio';
import { api, transcribe } from '@/src/api';
import { colors, spacing, radius, font, CATEGORIES } from '@/src/theme';

const LANGS = ['English', 'Hindi', 'Marathi', 'Tamil', 'Telugu', 'Bengali', 'Kannada', 'Gujarati', 'Punjabi', 'Malayalam'];

export default function CreatePostScreen() {
  const router = useRouter();
  const [text, setText] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [price, setPrice] = useState('');
  const [location, setLocation] = useState('');
  const [category, setCategory] = useState('Other');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Voice
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);

  // Translate
  const [translating, setTranslating] = useState(false);
  const [showLangModal, setShowLangModal] = useState(false);
  const [showCatModal, setShowCatModal] = useState(false);

  const pickImages = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { setError('Permission denied for photos'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      base64: true,
      quality: 0.5,
      selectionLimit: 5 - images.length,
    });
    if (!result.canceled) {
      const newImgs = result.assets
        .filter((a) => a.base64)
        .map((a) => `data:image/jpeg;base64,${a.base64}`);
      setImages((prev) => [...prev, ...newImgs].slice(0, 5));
    }
  };

  const removeImage = (idx: number) => {
    setImages((prev) => prev.filter((_, i) => i !== idx));
  };

  const startRec = async () => {
    setError(null);
    const perm = await AudioModule.requestRecordingPermissionsAsync();
    if (!perm.granted) { setError('Microphone permission denied'); return; }
    await recorder.prepareToRecordAsync();
    recorder.record();
    setRecording(true);
  };

  const stopRecAndTranscribe = async () => {
    setRecording(false);
    setTranscribing(true);
    try {
      await recorder.stop();
      const uri = recorder.uri;
      if (!uri) throw new Error('No recording uri');
      const transcribed = await transcribe(uri);
      if (transcribed) setText((prev) => (prev ? prev + ' ' + transcribed : transcribed));
    } catch (e: any) {
      setError(e?.message || 'Transcription failed');
    } finally {
      setTranscribing(false);
    }
  };

  const onMicPress = () => {
    if (recording) stopRecAndTranscribe();
    else startRec();
  };

  const handleTranslate = async (lang: string) => {
    setShowLangModal(false);
    if (!text.trim()) { setError('Type something to translate'); return; }
    setTranslating(true);
    try {
      const r = await api.translate(text, lang);
      setText(r.text || text);
    } catch (e: any) {
      setError('Translation failed');
    } finally {
      setTranslating(false);
    }
  };

  const submit = async () => {
    setError(null);
    if (!text.trim()) { setError('Please describe your need'); return; }
    setSubmitting(true);
    try {
      await api.createPost({
        text: text.trim(),
        images,
        price: price ? parseInt(price, 10) : null,
        location: location.trim(),
        category,
      });
      router.replace('/(tabs)');
    } catch (e: any) {
      setError(e?.message || 'Failed to post');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView edges={['top']} style={styles.container}>
      <View style={styles.header}>
        <Pressable testID="create-back" onPress={() => router.back()}><Feather name="x" size={24} color={colors.onSurface} /></Pressable>
        <Text style={styles.headerTitle}>New Need</Text>
        <Pressable
          testID="create-submit-top"
          onPress={submit}
          disabled={submitting || !text.trim()}
          style={({ pressed }) => [styles.postBtnTop, (submitting || !text.trim()) && { opacity: 0.5 }, pressed && { opacity: 0.7 }]}
        >
          <Text style={styles.postBtnTopText}>Post</Text>
        </Pressable>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 120 }}>
          <View style={styles.textArea}>
            <TextInput
              testID="post-text-input"
              placeholder="Describe what help you need... (e.g., I need a home cleaner for my 3BHK)"
              placeholderTextColor={colors.onSurfaceTertiary}
              multiline
              value={text}
              onChangeText={setText}
              style={styles.input}
            />
            <View style={styles.actionRow}>
              <Pressable
                testID="mic-button"
                onPress={onMicPress}
                style={[styles.micBtn, recording && styles.micBtnActive]}
                disabled={transcribing}
              >
                {transcribing ? (
                  <ActivityIndicator color={colors.onBrandPrimary} />
                ) : (
                  <Feather name={recording ? 'square' : 'mic'} size={20} color={colors.onBrandPrimary} />
                )}
                <Text style={styles.micText}>{transcribing ? 'Transcribing…' : recording ? 'Stop' : 'Speak'}</Text>
              </Pressable>
              <Pressable
                testID="translate-button"
                onPress={() => setShowLangModal(true)}
                style={styles.translateBtn}
                disabled={translating || !text.trim()}
              >
                {translating ? (
                  <ActivityIndicator color={colors.onSurface} size="small" />
                ) : (
                  <Feather name="globe" size={18} color={colors.onSurface} />
                )}
                <Text style={styles.translateText}>Translate</Text>
              </Pressable>
            </View>
          </View>

          {images.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.imgsRow}>
              {images.map((img, i) => (
                <View key={i} style={styles.imgWrap}>
                  <Image source={{ uri: img }} style={styles.thumb} />
                  <Pressable style={styles.imgRemove} onPress={() => removeImage(i)}>
                    <Feather name="x" size={14} color="#fff" />
                  </Pressable>
                </View>
              ))}
            </ScrollView>
          )}

          <Pressable testID="add-photos" style={styles.row} onPress={pickImages} disabled={images.length >= 5}>
            <Feather name="image" size={20} color={colors.onSurface} />
            <Text style={styles.rowText}>Add Photos {images.length > 0 ? `(${images.length}/5)` : ''}</Text>
            <Feather name="chevron-right" size={18} color={colors.onSurfaceTertiary} />
          </Pressable>

          <View style={styles.row}>
            <Feather name="map-pin" size={20} color={colors.onSurface} />
            <TextInput
              testID="location-input"
              placeholder="Location (e.g., Andheri, Mumbai)"
              placeholderTextColor={colors.onSurfaceTertiary}
              value={location}
              onChangeText={setLocation}
              style={styles.rowInput}
            />
          </View>

          <View style={styles.row}>
            <Text style={styles.rupee}>₹</Text>
            <TextInput
              testID="price-input"
              placeholder="Budget (per day)"
              placeholderTextColor={colors.onSurfaceTertiary}
              keyboardType="number-pad"
              value={price}
              onChangeText={(t) => setPrice(t.replace(/[^0-9]/g, ''))}
              style={styles.rowInput}
            />
          </View>

          <Pressable testID="category-row" style={styles.row} onPress={() => setShowCatModal(true)}>
            <Feather name="tag" size={20} color={colors.onSurface} />
            <Text style={styles.rowText}>{category}</Text>
            <Feather name="chevron-right" size={18} color={colors.onSurfaceTertiary} />
          </Pressable>

          {error && <Text testID="create-error" style={styles.error}>{error}</Text>}
        </ScrollView>

        <View style={styles.footer}>
          <Pressable
            testID="post-submit"
            onPress={submit}
            disabled={submitting || !text.trim()}
            style={({ pressed }) => [styles.postBtn, (submitting || !text.trim()) && { opacity: 0.5 }, pressed && { opacity: 0.8 }]}
          >
            {submitting ? <ActivityIndicator color={colors.onBrandPrimary} /> : <Text style={styles.postBtnText}>Post Need</Text>}
          </Pressable>
        </View>
      </KeyboardAvoidingView>

      <Modal visible={showLangModal} transparent animationType="slide" onRequestClose={() => setShowLangModal(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setShowLangModal(false)} />
        <View style={styles.modalSheet}>
          <Text style={styles.modalTitle}>Translate to…</Text>
          <FlatList
            data={LANGS}
            keyExtractor={(l) => l}
            renderItem={({ item }) => (
              <Pressable testID={`lang-${item}`} style={styles.langRow} onPress={() => handleTranslate(item)}>
                <Text style={styles.langText}>{item}</Text>
                <Feather name="chevron-right" size={18} color={colors.onSurfaceTertiary} />
              </Pressable>
            )}
          />
        </View>
      </Modal>

      <Modal visible={showCatModal} transparent animationType="slide" onRequestClose={() => setShowCatModal(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setShowCatModal(false)} />
        <View style={styles.modalSheet}>
          <Text style={styles.modalTitle}>Category</Text>
          <FlatList
            data={CATEGORIES.filter((c) => c !== 'All')}
            keyExtractor={(c) => c}
            renderItem={({ item }) => (
              <Pressable
                testID={`pick-cat-${item}`}
                style={styles.langRow}
                onPress={() => { setCategory(item); setShowCatModal(false); }}
              >
                <Text style={styles.langText}>{item}</Text>
                {category === item && <Feather name="check" size={18} color={colors.success} />}
              </Pressable>
            )}
          />
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderBottomWidth: 0.5, borderBottomColor: colors.border },
  headerTitle: { fontSize: font.xl, fontWeight: '700', color: colors.onSurface },
  postBtnTop: { paddingHorizontal: spacing.lg, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: colors.brandPrimary },
  postBtnTopText: { color: colors.onBrandPrimary, fontWeight: '600' },
  textArea: { padding: spacing.lg, gap: spacing.md },
  input: { minHeight: 140, fontSize: font.lg, color: colors.onSurface, textAlignVertical: 'top' },
  actionRow: { flexDirection: 'row', gap: spacing.md },
  micBtn: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.brandPrimary, paddingHorizontal: spacing.lg, paddingVertical: 10, borderRadius: radius.pill },
  micBtnActive: { backgroundColor: colors.error },
  micText: { color: colors.onBrandPrimary, fontWeight: '600' },
  translateBtn: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.surfaceSecondary, paddingHorizontal: spacing.lg, paddingVertical: 10, borderRadius: radius.pill },
  translateText: { color: colors.onSurface, fontWeight: '600' },
  imgsRow: { paddingHorizontal: spacing.lg, marginBottom: spacing.md },
  imgWrap: { marginRight: spacing.sm, position: 'relative' },
  thumb: { width: 88, height: 88, borderRadius: radius.md, backgroundColor: colors.surfaceSecondary },
  imgRemove: { position: 'absolute', top: 4, right: 4, backgroundColor: 'rgba(0,0,0,0.7)', borderRadius: 12, width: 22, height: 22, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.lg, borderTopWidth: 0.5, borderTopColor: colors.border },
  rowText: { flex: 1, color: colors.onSurface, fontSize: font.lg },
  rowInput: { flex: 1, color: colors.onSurface, fontSize: font.lg, paddingVertical: 0 },
  rupee: { fontSize: 22, color: colors.onSurface, width: 20, textAlign: 'center' },
  footer: { padding: spacing.lg, borderTopWidth: 0.5, borderTopColor: colors.border, backgroundColor: colors.surface },
  postBtn: { backgroundColor: colors.brandPrimary, paddingVertical: 16, borderRadius: radius.md, alignItems: 'center' },
  postBtnText: { color: colors.onBrandPrimary, fontWeight: '700', fontSize: font.lg },
  error: { color: colors.error, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  modalSheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, maxHeight: '60%', paddingTop: spacing.lg, paddingBottom: spacing.xl },
  modalTitle: { fontSize: font.xl, fontWeight: '700', color: colors.onSurface, paddingHorizontal: spacing.lg, marginBottom: spacing.md },
  langRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg, paddingVertical: spacing.lg, borderTopWidth: 0.5, borderTopColor: colors.border },
  langText: { fontSize: font.lg, color: colors.onSurface },
});
