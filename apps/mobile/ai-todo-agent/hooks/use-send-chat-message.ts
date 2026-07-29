import type { ChatStreamEvent } from '@pocket-agent/shared';
import { useCallback, useRef } from 'react';

import { streamChat } from '@/lib/chat-api';
import { useChatStore } from '@/stores/chat-store';

function createLocalId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function useSendChatMessage() {
  const controllerRef = useRef<AbortController | null>(null);

  const sendMessage = useCallback(async (rawMessage: string) => {
    const message = rawMessage.trim();
    const store = useChatStore.getState();

    if (!message || store.isStreaming) {
      return false;
    }

    const userMessageId = createLocalId('user');
    const assistantMessageId = createLocalId('assistant');
    const controller = new AbortController();
    controllerRef.current = controller;

    store.addUserMessage({
      id: userMessageId,
      role: 'user',
      content: message,
      status: 'completed',
      createdAt: Date.now(),
    });
    store.addAssistantMessage({
      id: assistantMessageId,
      role: 'assistant',
      content: '',
      status: 'thinking',
      createdAt: Date.now() + 1,
    });
    store.setStreaming(true);

    const handleEvent = (event: ChatStreamEvent) => {
      const currentStore = useChatStore.getState();

      if (event.type === 'text-delta') {
        currentStore.appendAssistantText(assistantMessageId, event.text);
      }

      if (event.type === 'done') {
        currentStore.completeAssistantMessage(assistantMessageId);
      }

      if (event.type === 'error') {
        currentStore.failAssistantMessage(assistantMessageId, event.message);
      }
    };

    try {
      await streamChat({
        message,
        clientMessageId: userMessageId,
        signal: controller.signal,
        onEvent: handleEvent,
      });
      return true;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : '连接服务失败';
      useChatStore.getState().failAssistantMessage(assistantMessageId, errorMessage);
      return false;
    } finally {
      useChatStore.getState().setStreaming(false);
      controllerRef.current = null;
    }
  }, []);

  const cancel = useCallback(() => {
    controllerRef.current?.abort();
  }, []);

  return { sendMessage, cancel };
}
