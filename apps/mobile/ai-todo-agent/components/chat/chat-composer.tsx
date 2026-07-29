import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { KeyboardStickyView } from 'react-native-keyboard-controller';

import { GlassSurface } from '@/components/chat/glass-surface';
import { useSendChatMessage } from '@/hooks/use-send-chat-message';
import { useChatStore } from '@/stores/chat-store';

export function ChatComposer() {
  const [value, setValue] = useState('');
  const isStreaming = useChatStore((state) => state.isStreaming);
  const { sendMessage, cancel } = useSendChatMessage();
  const canSend = value.trim().length > 0 && !isStreaming;

  const submit = () => {
    if (!canSend) {
      return;
    }

    const message = value;
    setValue('');
    void sendMessage(message);
  };

  return (
    <KeyboardStickyView style={styles.sticky}>
      <View style={styles.composerOuter}>
        <View style={styles.composer}>
          <GlassSurface
            accessible={false}
            pointerEvents="none"
            style={styles.glassBackground}
          />
          <TextInput
            accessibilityLabel="输入消息"
            blurOnSubmit={false}
            maxLength={2_000}
            multiline
            onChangeText={setValue}
            onSubmitEditing={submit}
            placeholder="给助手发送消息…"
            placeholderTextColor="#777985"
            returnKeyType="send"
            style={styles.input}
            value={value}
          />
          <Pressable
            accessibilityLabel={isStreaming ? '停止回复' : '发送消息'}
            accessibilityRole="button"
            disabled={!isStreaming && !canSend}
            hitSlop={8}
            onPress={isStreaming ? cancel : submit}
            style={({ pressed }) => [
              styles.sendButton,
              !isStreaming && !canSend && styles.sendButtonDisabled,
              pressed && styles.sendButtonPressed,
            ]}>
            <Ionicons
              color="#FFFFFF"
              name={isStreaming ? 'stop' : 'arrow-up'}
              size={18}
            />
          </Pressable>
        </View>
      </View>
    </KeyboardStickyView>
  );
}

const styles = StyleSheet.create({
  sticky: {
    backgroundColor: '#111217',
  },
  composerOuter: {
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 10,
  },
  composer: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'flex-end',
    minHeight: 52,
    paddingLeft: 16,
    paddingRight: 7,
    paddingVertical: 6,
    borderRadius: 26,
    overflow: 'hidden',
  },
  glassBackground: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 26,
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
  sendButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#6E5FE5',
  },
  sendButtonDisabled: {
    opacity: 0.35,
  },
  sendButtonPressed: {
    transform: [{ scale: 0.94 }],
  },
});
