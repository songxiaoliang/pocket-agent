import { TrueSheet } from '@lodev09/react-native-true-sheet';
import { EnrichedMarkdownText } from 'react-native-enriched-markdown';
import { forwardRef } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { getUIMessageText } from '@/lib/chat-message';
import type { ChatMessage } from '@/stores/chat-store';

type MessageDetailSheetProps = {
  message: ChatMessage | null;
};

export const MessageDetailSheet = forwardRef<TrueSheet, MessageDetailSheetProps>(
  function MessageDetailSheet({ message }, ref) {
    const text = message ? getUIMessageText(message) : '';

    return (
      <TrueSheet
        ref={ref}
        backgroundColor="#1B1C22"
        cornerRadius={28}
        detents={['auto', 1]}
        grabber
        grabberOptions={{ color: '#646671' }}
        maxContentHeight={620}>
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}>
          <Text style={styles.eyebrow}>消息详情</Text>
          <Text style={styles.title}>助手回复</Text>
          <View style={styles.divider} />
          {text ? (
            <EnrichedMarkdownText
              markdown={text}
              md4cFlags={{ latexMath: false }}
              markdownStyle={{
                paragraph: {
                  color: '#ECECF0',
                  fontSize: 16,
                  lineHeight: 25,
                  marginBottom: 14,
                },
                strong: { color: '#FFFFFF' },
                list: {
                  color: '#ECECF0',
                  fontSize: 16,
                  lineHeight: 25,
                  bulletColor: '#8B7CFF',
                },
                code: { color: '#C7BEFF', backgroundColor: '#272832' },
              }}
              selectable
            />
          ) : (
            <Text style={styles.empty}>这条消息还没有内容。</Text>
          )}
        </ScrollView>
      </TrueSheet>
    );
  }
);

const styles = StyleSheet.create({
  content: {
    minHeight: 260,
    paddingHorizontal: 22,
    paddingTop: 16,
    paddingBottom: 44,
  },
  eyebrow: {
    color: '#8B7CFF',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  title: {
    marginTop: 7,
    color: '#FFFFFF',
    fontSize: 26,
    fontWeight: '700',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 18,
    backgroundColor: '#383942',
  },
  empty: {
    color: '#8C8E98',
    fontSize: 15,
  },
});
