import { create } from 'zustand';

export type ChatMessageStatus = 'completed' | 'thinking' | 'streaming' | 'error';

export type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  status: ChatMessageStatus;
  createdAt: number;
  errorMessage?: string;
};

type ChatState = {
  messages: ChatMessage[];
  isStreaming: boolean;
  addUserMessage: (message: ChatMessage) => void;
  addAssistantMessage: (message: ChatMessage) => void;
  appendAssistantText: (id: string, text: string) => void;
  completeAssistantMessage: (id: string) => void;
  failAssistantMessage: (id: string, errorMessage: string) => void;
  setStreaming: (isStreaming: boolean) => void;
};

const welcomeMessage: ChatMessage = {
  id: 'welcome',
  role: 'assistant',
  content:
    '你好，我是你的待办助手。\n\n现在先验证聊天链路：发送一条消息，我会通过 **Hono 流式接口**逐段回复。',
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
  appendAssistantText: (id, text) =>
    set((state) => ({
      messages: state.messages.map((message) =>
        message.id === id
          ? { ...message, content: `${message.content}${text}`, status: 'streaming' }
          : message
      ),
    })),
  completeAssistantMessage: (id) =>
    set((state) => ({
      messages: state.messages.map((message) =>
        message.id === id ? { ...message, status: 'completed' } : message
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
