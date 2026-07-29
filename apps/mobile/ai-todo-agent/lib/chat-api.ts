import {
  apiErrorSchema,
  chatRequestSchema,
  chatStreamEventSchema,
  type ChatStreamEvent,
} from '@pocket-agent/shared';
import { fetch as expoFetch } from 'expo/fetch';

import { serverUrl } from '@/lib/api';

type StreamChatOptions = {
  message: string;
  clientMessageId: string;
  signal?: AbortSignal;
  onEvent: (event: ChatStreamEvent) => void;
};

export async function streamChat({
  message,
  clientMessageId,
  signal,
  onEvent,
}: StreamChatOptions) {
  const request = chatRequestSchema.parse({
    message,
    clientMessageId,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  });

  const response = await expoFetch(`${serverUrl}/chat`, {
    method: 'POST',
    headers: {
      Accept: 'application/x-ndjson',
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

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const consumeLine = (line: string) => {
    if (!line.trim()) {
      return;
    }

    const event = chatStreamEventSchema.parse(JSON.parse(line));
    onEvent(event);
  };

  while (true) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });

    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    lines.forEach(consumeLine);

    if (done) {
      break;
    }
  }

  consumeLine(buffer);
}
