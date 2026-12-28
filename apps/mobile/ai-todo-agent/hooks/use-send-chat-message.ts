import type { TravelUIMessage } from '@pocket-agent/shared';
import { useCallback, useRef } from 'react';

import { streamChat } from '@/lib/chat-api';
import { useChatStore } from '@/stores/chat-store';

function createLocalId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function isAbortError(error: unknown) {
  return error instanceof Error && error.name === 'AbortError';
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

    /**
     * AbortController 管理这一轮聊天请求的生命周期。
     * 点击输入区的停止按钮会调用 abort()，signal 会从 Hook 传到 expo/fetch；
     * HTTP 请求取消后，服务端请求信号也会停止 Planner、行程生成或文字流。
     */
    const controller = new AbortController();
    controllerRef.current = controller;

    /**
     * 服务端不保存聊天记录，因此每次请求都携带当前会话历史。
     * 这里直接保留 parts：文字帮助模型理解对话，上一份 data-trip-plan 帮助 Planner
     * 识别“预算改成 8000”这类修改；欢迎语和失败消息不属于真实会话，所以排除。
     */
    const previousMessages: TravelUIMessage[] = store.messages
      .filter((item) => item.id !== 'welcome' && item.parts.length > 0 && item.status !== 'error')
      .map(({ id, role, parts }) => ({ id, role, parts }));
    const userUIMessage: TravelUIMessage = {
      id: userMessageId,
      role: 'user',
      parts: [{ type: 'text', text: message }],
    };

    store.addUserMessage({
      ...userUIMessage,
      status: 'completed',
      createdAt: Date.now(),
    });
    store.addAssistantMessage({
      id: assistantMessageId,
      role: 'assistant',
      parts: [],
      status: 'thinking',
      createdAt: Date.now() + 1,
    });
    store.setStreaming(true);

    /**
     * readUIMessageStream 每次提供“截至当前的完整助手消息”，而不是单独 delta。
     * 因此 Zustand 直接覆盖整组 parts：文字会持续增长，最终的 trip-plan 数据也不会
     * 在转成纯字符串时丢失。这是网络协议进入页面状态的唯一入口。
     */
    const handleMessage = (responseMessage: TravelUIMessage) => {
      useChatStore.getState().setAssistantParts(assistantMessageId, responseMessage.parts);
    };

    try {
      await streamChat({
        messages: [...previousMessages, userUIMessage],
        signal: controller.signal,
        onMessage: handleMessage,
      });
      useChatStore.getState().completeAssistantMessage(assistantMessageId);
      return true;
    } catch (error) {
      if (isAbortError(error)) {
        useChatStore.getState().cancelAssistantMessage(assistantMessageId);
        return false;
      }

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
