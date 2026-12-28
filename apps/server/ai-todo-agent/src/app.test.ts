import {
  parseJsonEventStream,
  simulateReadableStream,
  uiMessageChunkSchema,
} from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { describe, expect, test } from 'bun:test';

import { createApp } from './app';

const chatBody = {
  messages: [
    {
      id: 'user-1',
      role: 'user' as const,
      parts: [{ type: 'text' as const, text: '成都有哪些值得去的地方？' }],
    },
  ],
  timeZone: 'Asia/Shanghai',
};

const emptyRequirements = {
  origin: null,
  destination: null,
  startDate: null,
  endDate: null,
  dayCount: null,
  travelerCount: null,
  travelerNotes: null,
  budgetAmount: null,
  currency: null,
  preferences: [],
};

const plannerChatDecision = {
  intent: 'travel_chat' as const,
  requirements: emptyRequirements,
  ambiguities: [],
};

const plannerPlanDecision = {
  intent: 'create_trip_plan' as const,
  requirements: {
    ...emptyRequirements,
    destination: '成都',
    dayCount: 4,
  },
  ambiguities: [],
};

const tripPlan = {
  title: '成都四日经典慢游',
  overview: '以城市文化、美食和轻松节奏为主的四日行程草案。',
  requirements: {
    ...plannerPlanDecision.requirements,
    currency: 'CNY',
  },
  assumptions: [
    '默认你已自行抵达目的地，本次不规划往返大交通。',
    '默认按 1 位成人规划。',
    '默认采用中等预算，并只提供费用估算范围。',
    '默认选择经典景点和适中节奏。',
  ],
  days: Array.from({ length: 4 }, (_, index) => ({
    day: index + 1,
    date: null,
    title: `成都第 ${index + 1} 天`,
    route: '成都市区内活动',
    morning: ['游览一处城市文化景点'],
    afternoon: ['体验街区与本地生活'],
    evening: ['品尝成都特色餐食'],
    transport: '以地铁和步行为主',
    stay: '建议住在市中心地铁站附近',
    estimatedDailyBudget: 500,
  })),
  budget: {
    currency: 'CNY',
    transport: 200,
    accommodation: 1000,
    food: 500,
    tickets: 200,
    other: 100,
    estimatedTotal: 2000,
    note: '价格为规划阶段估算，实际以出行时为准。',
  },
  tips: ['热门景点建议提前预约。'],
  limitations: '当前未接入实时天气、酒店库存、票价和路况数据。',
};

const usage = {
  inputTokens: {
    total: 10,
    noCache: 10,
    cacheRead: undefined,
    cacheWrite: undefined,
  },
  outputTokens: {
    total: 20,
    text: 20,
    reasoning: undefined,
  },
};

/**
 * 一个真实请求可能先调用 Planner，再调用文字流或结构化行程生成。
 * 这个测试模型按顺序返回结构化对象，并用 doStream 模拟普通回答，因此测试覆盖完整
 * AI SDK 流程但不会访问网络。结构化结果仍会经过 Output.object 的 Zod 校验。
 */
function createMockModel(options: {
  generatedObjects: unknown[];
  reply?: string;
}) {
  let generationIndex = 0;
  const reply = options.reply ?? '成都适合从历史街区、美食和熊猫主题开始了解。';

  return new MockLanguageModelV4({
    doGenerate: async () => {
      const value = options.generatedObjects[generationIndex];
      generationIndex += 1;

      return {
        content: [{ type: 'text' as const, text: JSON.stringify(value) }],
        finishReason: { unified: 'stop' as const, raw: undefined },
        usage,
        warnings: [],
      };
    },
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          { type: 'text-start' as const, id: 'text-1' },
          { type: 'text-delta' as const, id: 'text-1', delta: reply.slice(0, 10) },
          { type: 'text-delta' as const, id: 'text-1', delta: reply.slice(10) },
          { type: 'text-end' as const, id: 'text-1' },
          {
            type: 'finish' as const,
            finishReason: { unified: 'stop' as const, raw: undefined },
            usage,
          },
        ],
      }),
    }),
  });
}

async function readChunks(response: Response) {
  if (!response.body) {
    throw new Error('Expected a streaming response body');
  }

  const parsedStream = parseJsonEventStream({
    stream: response.body,
    schema: uiMessageChunkSchema,
  });
  const reader = parsedStream.getReader();
  const chunks = [];

  while (true) {
    const result = await reader.read();
    if (result.done) {
      break;
    }
    expect(result.value.success).toBe(true);
    if (result.value.success) {
      chunks.push(result.value.value);
    }
  }

  return chunks;
}

describe('server routes', () => {
  test('health route reports the travel server is ready', async () => {
    const response = await createApp({ model: null }).request('/health');

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      status: 'ok',
      message: 'AI Travel Agent Server',
    });
  });

  test('chat rejects an empty message list', async () => {
    const response = await createApp({ model: null }).request('/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [], timeZone: 'Asia/Shanghai' }),
    });

    expect(response.status).toBe(400);
  });

  test('chat rejects malformed UI messages', async () => {
    const response = await createApp({ model: null }).request('/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: [{ id: 'user-1', role: 'user', parts: [{ type: 'unknown' }] }],
        timeZone: 'Asia/Shanghai',
      }),
    });

    expect(response.status).toBe(400);
  });

  test('chat explains that the OpenAI key is not configured', async () => {
    const response = await createApp({ model: null }).request('/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(chatBody),
    });

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: '服务端尚未配置 OpenAI 密钥' });
  });

  test('ordinary travel chat still returns a standard streaming answer', async () => {
    const response = await createApp({
      model: createMockModel({ generatedObjects: [plannerChatDecision] }),
    }).request('/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(chatBody),
    });

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/event-stream');
    expect(response.headers.get('x-vercel-ai-ui-message-stream')).toBe('v1');

    const chunks = await readChunks(response);
    expect(chunks.some((chunk) => chunk.type === 'text-start')).toBe(true);
    expect(chunks.some((chunk) => chunk.type === 'text-delta')).toBe(true);
    expect(chunks.some((chunk) => chunk.type === 'text-end')).toBe(true);
    expect(chunks.some((chunk) => chunk.type === 'finish')).toBe(true);
  });

  test('chat accepts step markers restored by readUIMessageStream on the next turn', async () => {
    const response = await createApp({
      model: createMockModel({ generatedObjects: [plannerChatDecision] }),
    }).request('/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...chatBody,
        messages: [
          {
            id: 'assistant-1',
            role: 'assistant',
            parts: [
              { type: 'step-start' },
              { type: 'text', text: '上一轮回答', state: 'done' },
            ],
          },
          {
            id: 'user-2',
            role: 'user',
            parts: [{ type: 'text', text: '再介绍一下当地美食' }],
          },
        ],
      }),
    });

    expect(response.status).toBe(200);
    const chunks = await readChunks(response);
    expect(chunks.some((chunk) => chunk.type === 'text-delta')).toBe(true);
  });

  test('planner asks only for critical missing information', async () => {
    const response = await createApp({
      model: createMockModel({
        generatedObjects: [
          {
            intent: 'create_trip_plan',
            requirements: emptyRequirements,
            ambiguities: [],
          },
        ],
      }),
    }).request('/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...chatBody,
        messages: [
          {
            id: 'user-1',
            role: 'user',
            parts: [{ type: 'text', text: '帮我规划一趟旅行' }],
          },
        ],
      }),
    });

    const chunks = await readChunks(response);
    const text = chunks
      .flatMap((chunk) => (chunk.type === 'text-delta' ? [chunk.delta] : []))
      .join('');

    expect(text).toContain('目的地');
    expect(text).toContain('具体日期或旅行天数');
    expect(text).not.toContain('预算金额');
  });

  test('destination and day count are enough to generate a validated trip plan', async () => {
    const response = await createApp({
      model: createMockModel({ generatedObjects: [plannerPlanDecision, tripPlan] }),
      now: () => new Date('2026-08-05T00:00:00Z'),
    }).request('/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...chatBody,
        messages: [
          {
            id: 'user-1',
            role: 'user',
            parts: [{ type: 'text', text: '帮我规划成都 4 天游' }],
          },
        ],
      }),
    });

    const chunks = await readChunks(response);
    const planChunk = chunks.find((chunk) => chunk.type === 'data-trip-plan');

    expect(planChunk?.type).toBe('data-trip-plan');
    if (planChunk?.type === 'data-trip-plan') {
      expect((planChunk.data as typeof tripPlan).days).toHaveLength(4);
      expect((planChunk.data as typeof tripPlan).assumptions).toContain(
        '默认按 1 位成人规划。'
      );
    }
    expect(chunks.some((chunk) => chunk.type === 'finish')).toBe(true);
  });

  test('planner failures are masked before reaching the client', async () => {
    const model = new MockLanguageModelV4({
      doGenerate: async () => {
        throw new Error('provider secret should not be sent to the client');
      },
    });
    const response = await createApp({ model }).request('/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(chatBody),
    });

    expect(response.status).toBe(502);
    const raw = await response.text();
    expect(raw).toContain('旅行助手暂时无法生成有效回复');
    expect(raw).not.toContain('provider secret');
  });
});
