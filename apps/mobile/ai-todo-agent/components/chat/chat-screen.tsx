import type { TrueSheet } from '@lodev09/react-native-true-sheet';
import {
  KeyboardAwareLegendList,
  useKeyboardChatComposerInset,
  useKeyboardScrollToEnd,
} from '@legendapp/list/keyboard';
import type { LegendListRef } from '@legendapp/list/react-native';
import { useCallback, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { KeyboardGestureArea } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChatComposer } from '@/components/chat/chat-composer';
import { MessageDetailSheet } from '@/components/chat/message-detail-sheet';
import { MessageRow } from '@/components/chat/message-row';
import { type ChatMessage, useChatStore } from '@/stores/chat-store';

export function ChatScreen() {
  const messages = useChatStore((state) => state.messages);
  const insets = useSafeAreaInsets();
  const listRef = useRef<LegendListRef>(null);
  const composerRef = useRef<View>(null);

  const [anchorIndex, setAnchorIndex] = useState<number | undefined>();
  const { contentInsetEndAdjustment, onComposerLayout } =
    useKeyboardChatComposerInset(listRef, composerRef, 80);
  const { freeze, scrollMessageToEnd } = useKeyboardScrollToEnd({ listRef });

  const sheetRef = useRef<TrueSheet>(null);
  const [selectedMessage, setSelectedMessage] = useState<ChatMessage | null>(null);

  const openDetails = useCallback((message: ChatMessage) => {
    setSelectedMessage(message);
    void sheetRef.current?.present();
  }, []);

  const renderMessage = useCallback(
    ({ item }: { item: ChatMessage }) => (
      <MessageRow message={item} onOpenDetails={openDetails} />
    ),
    [openDetails]
  );

  const prepareMessageAnchor = useCallback(() => {
    setAnchorIndex(messages.length);
  }, [messages.length]);

  const scrollCommittedMessage = useCallback(() => {
    if (process.env.EXPO_OS === 'ios') {
      void scrollMessageToEnd({ animated: true, closeKeyboard: false });
    }
  }, [scrollMessageToEnd]);

  const handleAnchorSizeChanged = useCallback((size: number) => {
    if (size <= 0) {
      setAnchorIndex(undefined);
    }
  }, []);

  return (
    <View style={styles.container}>
      <KeyboardGestureArea interpolator="ios" offset={60} style={styles.container}>
        <KeyboardAwareLegendList
          alignItemsAtEnd
          anchoredEndSpace={
            anchorIndex !== undefined
              ? {
                  anchorIndex,
                  anchorMaxSize: 640,
                  anchorOffset: insets.top + 82,
                  onSizeChanged: handleAnchorSizeChanged,
                }
              : undefined
          }
          contentContainerStyle={[
            styles.listContent,
            { paddingTop: insets.top + 82 },
          ]}
          contentInsetEndAdjustment={contentInsetEndAdjustment}
          data={messages}
          drawDistance={500}
          estimatedItemSize={100}
          freeze={freeze}
          getItemType={(item) => item.role}
          initialScrollAtEnd
          keyExtractor={(item) => item.id}
          keyboardDismissMode="interactive"
          keyboardOffset={insets.bottom}
          keyboardShouldPersistTaps="handled"
          maintainScrollAtEnd
          maintainVisibleContentPosition
          recycleItems
          ref={listRef}
          renderItem={renderMessage}
          showsVerticalScrollIndicator={false}
          style={styles.list}
        />
      </KeyboardGestureArea>

      <View style={[styles.header, { paddingTop: insets.top + 9 }]}>
        <View>
          <Text style={styles.eyebrow}>POCKET AGENT</Text>
          <Text style={styles.title}>旅行助手</Text>
        </View>
        <View style={styles.livePill}>
          <View style={styles.liveDot} />
          <Text style={styles.liveText}>AI SDK 已连接</Text>
        </View>
      </View>
      <ChatComposer
        ref={composerRef}
        onBeforeSend={prepareMessageAnchor}
        onComposerLayout={onComposerLayout}
        onMessageCommitted={scrollCommittedMessage}
      />
      <MessageDetailSheet ref={sheetRef} message={selectedMessage} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#111217',
  },
  list: {
    flex: 1,
  },
  header: {
    position: 'absolute',
    top: 0,
    right: 0,
    left: 0,
    zIndex: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#2A2B32',
    backgroundColor: '#111217',
  },
  eyebrow: {
    color: '#777986',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.6,
  },
  title: {
    marginTop: 2,
    color: '#FFFFFF',
    fontSize: 27,
    fontWeight: '800',
    letterSpacing: -0.7,
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#202127',
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#61D6A0',
  },
  liveText: {
    color: '#BFC1C9',
    fontSize: 12,
    fontWeight: '600',
  },
  listContent: {
    paddingHorizontal: 18,
    paddingBottom: 20,
    gap: 24,
  },
});
