import { Ionicons } from '@expo/vector-icons';
import { forwardRef, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { KeyboardStickyView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassSurface } from '@/components/chat/glass-surface';
import { useSendChatMessage } from '@/hooks/use-send-chat-message';
import { useChatStore } from '@/stores/chat-store';

type ChatComposerProps = {
  onBeforeSend: () => void;
  onComposerLayout: (event: LayoutChangeEvent) => void;
  onMessageCommitted: () => void;
};

export const ChatComposer = forwardRef<View, ChatComposerProps>(function ChatComposer(
  { onBeforeSend, onComposerLayout, onMessageCommitted },
  ref
) {
  const [value, setValue] = useState('');
  const insets = useSafeAreaInsets();
  const isStreaming = useChatStore((state) => state.isStreaming);
  const { sendMessage, cancel } = useSendChatMessage();
  const canSend = value.trim().length > 0 && !isStreaming;

  const submit = () => {
    if (!canSend) {
      return;
    }

    const message = value;
    onBeforeSend();
    setValue('');
    void sendMessage(message);
    requestAnimationFrame(onMessageCommitted);
  };

  return (
    <KeyboardStickyView
      offset={{ closed: 0, opened: insets.bottom }}
      style={styles.sticky}>
      <View
        ref={ref}
        onLayout={onComposerLayout}
        style={[styles.composerOuter, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        <GlassSurface style={styles.composer} tintColor="#23252BCC">
          <TextInput
            accessibilityLabel="输入消息"
            blurOnSubmit={false}
            maxLength={2_000}
            multiline
            onChangeText={setValue}
            onSubmitEditing={submit}
            placeholder="描述你的旅行计划…"
            placeholderTextColor="#777985"
            returnKeyType="send"
            style={styles.input}
            value={value}
          />
          <GlassSurface
            style={[
              styles.sendSurface,
              !isStreaming && !canSend && styles.sendButtonDisabled,
            ]}
            tintColor="#6E5FE5">
            <Pressable
              accessibilityLabel={isStreaming ? '停止回复' : '发送消息'}
              accessibilityRole="button"
              disabled={!isStreaming && !canSend}
              hitSlop={8}
              onPress={isStreaming ? cancel : submit}
              style={({ pressed }) => [
                styles.sendButton,
                pressed && styles.sendButtonPressed,
              ]}>
              <Ionicons
                color="#FFFFFF"
                name={isStreaming ? 'stop' : 'arrow-up'}
                size={18}
              />
            </Pressable>
          </GlassSurface>
        </GlassSurface>
      </View>
    </KeyboardStickyView>
  );
});

const styles = StyleSheet.create({
  sticky: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 20,
  },
  composerOuter: {
    paddingHorizontal: 14,
    paddingTop: 8,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    minHeight: 52,
    paddingLeft: 16,
    paddingRight: 7,
    paddingVertical: 6,
    borderRadius: 26,
    overflow: 'hidden',
    borderCurve: 'continuous',
  },
  input: {
    flex: 1,
    maxHeight: 120,
    minHeight: 40,
    paddingTop: 9,
    paddingBottom: 8,
    color: '#F4F4F6',
    fontSize: 16,
    lineHeight: 22,
  },
  sendSurface: {
    width: 40,
    height: 40,
    borderRadius: 20,
    overflow: 'hidden',
  },
  sendButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  sendButtonDisabled: {
    opacity: 0.35,
  },
  sendButtonPressed: {
    transform: [{ scale: 0.94 }],
  },
});
