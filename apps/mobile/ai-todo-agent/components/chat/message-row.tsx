import { EnrichedMarkdownText } from 'react-native-enriched-markdown';
import { memo } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  SlideInDown,
} from 'react-native-reanimated';

import { ThinkingIndicator } from '@/components/chat/thinking-indicator';
import { TripPlanCard } from '@/components/chat/trip-plan-card';
import { getUIMessageText } from '@/lib/chat-message';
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
  const text = getUIMessageText(message);
  const tripPlans = message.parts.flatMap((part) =>
    part.type === 'data-trip-plan' ? [part.data] : []
  );

  if (isUser) {
    return (
      <Animated.View
        entering={SlideInDown.easing(Easing.out(Easing.exp)).duration(700)}
        style={styles.userRow}>
        <View style={styles.userBubble}>
          <Text selectable style={styles.userText}>
            {text}
          </Text>
        </View>
      </Animated.View>
    );
  }

  return (
    <View style={styles.assistantRow}>
      <View style={styles.assistantMark}>
        <Text style={styles.assistantMarkText}>P</Text>
      </View>
      <View style={styles.assistantContent}>
        {message.status === 'thinking' ? (
          <Animated.View entering={FadeIn.delay(450).duration(300)}>
            <ThinkingIndicator />
          </Animated.View>
        ) : null}
        {text ? (
          <Pressable
            accessibilityHint="打开这条回复的详情"
            accessibilityRole="button"
            onPress={() => onOpenDetails(message)}
            style={({ pressed }) => pressed && styles.pressed}>
            <EnrichedMarkdownText
              markdown={text}
              md4cFlags={{ latexMath: false }}
              markdownStyle={markdownStyle}
              onLinkPress={({ url }) => {
                void Linking.openURL(url);
              }}
              selectable
              streamingAnimation={message.status === 'streaming'}
            />
          </Pressable>
        ) : null}
        {tripPlans.map((plan, index) => (
          <TripPlanCard key={`${message.id}-plan-${index}`} plan={plan} />
        ))}
        {message.status === 'error' ? (
          <View style={styles.errorBox}>
            <Text selectable style={styles.errorText}>
              {message.errorMessage ?? '回复失败，请稍后重试'}
            </Text>
          </View>
        ) : null}
        {message.status === 'cancelled' ? <Text style={styles.hint}>已停止生成</Text> : null}
        {message.status === 'completed' && message.id !== 'welcome' && text ? (
          <Text style={styles.hint}>点击查看详情</Text>
        ) : null}
      </View>
    </View>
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
