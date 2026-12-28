import {
  parseJsonEventStream,
  readUIMessageStream,
  uiMessageChunkSchema,
} from 'ai';
import {
  apiErrorSchema,
  chatRequestSchema,
  type TravelUIMessage,
} from '@pocket-agent/shared';
import { fetch as expoFetch } from 'expo/fetch';

import { serverUrl } from '@/lib/api';

type StreamChatOptions = {
  messages: TravelUIMessage[];
  signal?: AbortSignal;
  onMessage: (message: TravelUIMessage) => void;
};

/**
 * 发起一次标准 UI Message Stream 聊天请求。
 * 这个函数只负责网络和协议解析：它不操作 Zustand，也不知道页面如何展示消息。
 * 每当 AI SDK 还原出新的助手消息快照时，就通过 onMessage 交给上层更新界面。
 */
export async function streamChat({ messages, signal, onMessage }: StreamChatOptions) {
  const request = chatRequestSchema.parse({
    messages,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  });

  /**
   * expo/fetch 提供 React Native 环境中的流式 Response.body。
   * 普通 React Native fetch 在不同版本下对字节流支持并不一致，因此这里明确使用
   * Expo 实现；AbortSignal 同时负责用户点击停止和组件主动取消请求。
   */
  const response = await expoFetch(`${serverUrl}/chat`, {
    method: 'POST',
    headers: {
      Accept: 'text/event-stream',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(request),
    signal,
  });

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const parsedError = apiErrorSchema.safeParse(body);
    throw new Error(parsedError.success ? parsedError.data.error : `服务返回错误（${response.status}）`);
  }

  if (!response.body) {
    throw new Error('服务没有返回可读取的内容');
  }

  /**
   * 服务端返回的是 SSE 字节流，不是一次性 JSON。
   * parseJsonEventStream 会持续读取每条 data 事件，并用 uiMessageChunkSchema
   * 校验它是否是合法的 AI SDK UI Message Chunk。
   */
  const parsedChunks = parseJsonEventStream({
    stream: response.body as ReadableStream<Uint8Array>,
    schema: uiMessageChunkSchema,
  });

  /**
   * parseJsonEventStream 的每次输出都是“解析成功或失败”的 Result。
   * 这层 TransformStream 只把成功的 Chunk 继续传递；一旦协议损坏就抛出错误，
   * 让上层把当前助手消息切换为 error，而不是展示一条不完整的回复。
   */
  const chunks = parsedChunks.pipeThrough(
    new TransformStream({
      transform(result, controller) {
        if (!result.success) {
          throw result.error;
        }

        controller.enqueue(result.value);
      },
    })
  );

  /**
   * readUIMessageStream 将 start、text-delta、finish 等多个 Chunk 合并成同一条
   * 助手消息的连续快照。页面拿到的是“截至当前的完整消息”，无需自己追加文字片段。
   */
  const messageStream = readUIMessageStream<TravelUIMessage>({
    stream: chunks,
    terminateOnError: true,
  });

  /**
   * 模型每产生一批新内容，这个异步循环就收到一个更新后的消息快照。
   * onMessage 会把最新完整文本同步给 Zustand，循环结束代表服务端流正常完成。
   */
  for await (const message of messageStream) {
    onMessage(message);
  }
}
