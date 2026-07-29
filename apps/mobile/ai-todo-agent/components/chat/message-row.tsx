import { EnrichedMarkdownText } from 'react-native-enriched-markdown';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ThinkingIndicator } from '@/components/chat/thinking-indicator';
import type { ChatMessage } from '@/stores/chat-store';

type MessageRowProps = {
  message: ChatMessage;
  onOpenDetails: (message: ChatMessage) => void;
};

const markdownStyle = {
  paragraph: {
    color: '#EDEDF1',
    fontSize: 16,
    lineHeight: 24,
    marginBottom: 12,
  },
  strong: {
    color: '#FFFFFF',
  },
  code: {
    color: '#C7BEFF',
    backgroundColor: '#252631',
  },
  codeBlock: {
    color: '#EDEDF1',
    backgroundColor: '#202127',
    borderColor: '#353640',
    borderRadius: 12,
    padding: 12,
  },
  list: {
    color: '#EDEDF1',
    fontSize: 16,
    lineHeight: 24,
    bulletColor: '#8B7CFF',
  },
  link: {
    color: '#8FD9D1',
    underline: true,
  },
} as const;

export const MessageRow = memo(function MessageRow({
  message,
  onOpenDetails,
}: MessageRowProps) {
  const isUser = message.role === 'user';

  if (isUser) {
    return (
      <View style={styles.userRow}>
        <View style={styles.userBubble}>
          <Text selectable style={styles.userText}>
            {message.content}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <Pressable
      accessibilityHint="打开这条回复的详情"
      accessibilityRole="button"
      onPress={() => onOpenDetails(message)}
      style={({ pressed }) => [styles.assistantRow, pressed && styles.pressed]}>
      <View style={styles.assistantMark}>
        <Text style={styles.assistantMarkText}>P</Text>
      </View>
      <View style={styles.assistantContent}>
        {message.status === 'thinking' ? <ThinkingIndicator /> : null}
        {message.content ? (
          <EnrichedMarkdownText
            markdown={message.content}
            markdownStyle={markdownStyle}
            selectable
          />
        ) : null}
        {message.status === 'error' ? (
          <View style={styles.errorBox}>
            <Text selectable style={styles.errorText}>
              {message.errorMessage ?? '回复失败，请稍后重试'}
            </Text>
          </View>
        ) : null}
        {message.status === 'completed' && message.id !== 'welcome' ? (
          <Text style={styles.hint}>点击查看详情</Text>
        ) : null}
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  userRow: {
    alignItems: 'flex-end',
    paddingLeft: 54,
  },
  userBubble: {
    maxWidth: '92%',
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 20,
    borderBottomRightRadius: 6,
    backgroundColor: '#6E5FE5',
  },
  userText: {
    color: '#FFFFFF',
    fontSize: 16,
    lineHeight: 22,
  },
  assistantRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    paddingRight: 20,
  },
  assistantMark: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 28,
    height: 28,
    marginTop: 1,
    borderRadius: 9,
    backgroundColor: '#2D2A47',
  },
  assistantMarkText: {
    color: '#BEB6FF',
    fontSize: 13,
    fontWeight: '800',
  },
  assistantContent: {
    flex: 1,
    minHeight: 28,
    paddingTop: 2,
  },
  pressed: {
    opacity: 0.72,
  },
  errorBox: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#3B2529',
  },
  errorText: {
    color: '#FFB7BE',
    fontSize: 14,
    lineHeight: 20,
  },
  hint: {
    marginTop: 3,
    color: '#656772',
    fontSize: 11,
  },
});
