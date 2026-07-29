import type { TrueSheet } from '@lodev09/react-native-true-sheet';
import { LegendList } from '@legendapp/list/react-native';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChatComposer } from '@/components/chat/chat-composer';
import { MessageDetailSheet } from '@/components/chat/message-detail-sheet';
import { MessageRow } from '@/components/chat/message-row';
import { getServerHealth } from '@/lib/api';
import { type ChatMessage, useChatStore } from '@/stores/chat-store';

export function ChatScreen() {
  const messages = useChatStore((state) => state.messages);
  const healthQuery = useQuery({
    queryKey: ['server-health'],
    queryFn: getServerHealth,
    retry: 1,
  });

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

  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <View style={styles.header}>
        <View>
          <Text style={styles.eyebrow}>POCKET AGENT</Text>
          <Text style={styles.title}>助手</Text>
        </View>
        <View style={styles.livePill}>
          <View
            style={[
              styles.liveDot,
              healthQuery.data?.status !== 'ok' && styles.liveDotOffline,
            ]}
          />
          <Text style={styles.liveText}>
            {healthQuery.isPending
              ? '正在连接'
              : healthQuery.data?.status === 'ok'
                ? 'Hono 已连接'
                : 'Hono 未连接'}
          </Text>
        </View>
      </View>

      <LegendList
        contentContainerStyle={styles.listContent}
        data={messages}
        estimatedItemSize={100}
        keyExtractor={(item) => item.id}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        maintainScrollAtEnd={{
          animated: true,
          on: {
            dataChange: true,
            itemLayout: true,
            layout: true,
          },
        }}
        renderItem={renderMessage}
        recycleItems
        showsVerticalScrollIndicator={false}
      />

      <ChatComposer />
      <MessageDetailSheet ref={sheetRef} message={selectedMessage} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#111217',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 9,
    paddingBottom: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#2A2B32',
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
  liveDotOffline: {
    backgroundColor: '#D06A72',
  },
  liveText: {
    color: '#BFC1C9',
    fontSize: 12,
    fontWeight: '600',
  },
  listContent: {
    paddingHorizontal: 18,
    paddingTop: 22,
    paddingBottom: 20,
    gap: 24,
  },
});
