import type { TravelUIMessage } from '@pocket-agent/shared';
import { create } from 'zustand';

export type ChatMessageStatus = 'completed' | 'thinking' | 'streaming' | 'cancelled' | 'error';

/**
 * 本地消息保留 AI SDK 的完整 parts，而不是只保存拼接后的 content。
 * text part 用于 Markdown，data-trip-plan part 用于行程卡片；未来加入工具调用时也能
 * 沿用相同结构。status、createdAt 和 errorMessage 是纯 UI 状态，不会发送给模型。
 */
export type ChatMessage = Pick<TravelUIMessage, 'id' | 'role' | 'parts'> & {
  status: ChatMessageStatus;
  createdAt: number;
  errorMessage?: string;
};

type ChatState = {
  messages: ChatMessage[];
  isStreaming: boolean;
  addUserMessage: (message: ChatMessage) => void;
  addAssistantMessage: (message: ChatMessage) => void;
  setAssistantParts: (id: string, parts: TravelUIMessage['parts']) => void;
  completeAssistantMessage: (id: string) => void;
  cancelAssistantMessage: (id: string) => void;
  failAssistantMessage: (id: string, errorMessage: string) => void;
  setStreaming: (isStreaming: boolean) => void;
};

const welcomeMessage: ChatMessage = {
  id: 'welcome',
  role: 'assistant',
  parts: [
    {
      type: 'text',
      text: '你好，我是你的 AI 旅行助手。\n\n告诉我目的地以及日期或旅行天数，我就能先生成一份可以继续修改的行程草案。',
    },
  ],
  status: 'completed',
  createdAt: 0,
};

export const useChatStore = create<ChatState>((set) => ({
  messages: [welcomeMessage],
  isStreaming: false,
  addUserMessage: (message) =>
    set((state) => ({
      messages: [...state.messages, message],
    })),
  addAssistantMessage: (message) =>
    set((state) => ({
      messages: [...state.messages, message],
    })),
  setAssistantParts: (id, parts) =>
    set((state) => ({
      messages: state.messages.map((message) =>
        message.id === id ? { ...message, parts, status: 'streaming' } : message
      ),
    })),
  completeAssistantMessage: (id) =>
    set((state) => ({
      messages: state.messages.map((message) =>
        message.id === id ? { ...message, status: 'completed' } : message
      ),
    })),
  cancelAssistantMessage: (id) =>
    set((state) => ({
      messages: state.messages.map((message) =>
        message.id === id ? { ...message, status: 'cancelled' } : message
      ),
    })),
  failAssistantMessage: (id, errorMessage) =>
    set((state) => ({
      messages: state.messages.map((message) =>
        message.id === id ? { ...message, status: 'error', errorMessage } : message
      ),
    })),
  setStreaming: (isStreaming) => set({ isStreaming }),
}));
