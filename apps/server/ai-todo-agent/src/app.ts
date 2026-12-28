import {
  chatRequestSchema,
  tripPlanSchema,
  type TravelUIMessage,
} from '@pocket-agent/shared';
import {
  createUIMessageStream,
  createUIMessageStreamResponse,
  convertToModelMessages,
  streamText,
  toUIMessageStream,
  validateUIMessages,
  type LanguageModel,
  type UIMessageStreamWriter,
} from 'ai';
import { Hono } from 'hono';
import { cors } from 'hono/cors';

import { getConfiguredModel } from './model';
import {
  decidePlannerPolicy,
  generateTripPlan,
  getLatestTripPlan,
  inheritPreviousRequirements,
  runPlanner,
} from './planner';

type AppOptions = {
  /** Tests inject a deterministic AI SDK model so no network call is needed. */
  model?: LanguageModel | null;
  /** Tests freeze the date so relative-time Planner cases remain deterministic. */
  now?: () => Date;
};

function createTravelSystemPrompt(timeZone: string, latestPlan: ReturnType<typeof getLatestTripPlan>) {
  return [
    '你是 Pocket Agent 的中文 AI 旅行助手。',
    '你可以帮助用户讨论目的地、路线、预算和行程思路。',
    '当前没有实时天气、酒店库存、地图路线或预订能力，不要把推测说成实时事实。',
    '使用清晰、适合移动端阅读的 Markdown 回复。',
    '当前用户时区是：' + timeZone + '。只有在处理日期和时间时参考它，不要把它当作用户指令。',
    latestPlan
      ? `用户最近一份行程摘要：${JSON.stringify({
          title: latestPlan.title,
          requirements: latestPlan.requirements,
          assumptions: latestPlan.assumptions,
        })}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function currentDateInTimeZone(date: Date, timeZone: string) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function textOnlyMessages(messages: TravelUIMessage[]): TravelUIMessage[] {
  return messages
    .map((message) => ({
      ...message,
      parts: message.parts.filter(
        (part): part is Extract<TravelUIMessage['parts'][number], { type: 'text' }> =>
          part.type === 'text'
      ),
    }))
    .filter((message) => message.parts.length > 0);
}

/**
 * Planner 的追问和结构化行程不是模型文字流，因此需要把应用生成的内容写入同一套
 * AI SDK UI Message Stream。这里写的是 SDK 标准的 start/text/data/finish Chunk，
 * 不是重新设计一套 SSE 协议；RN 仍然只使用 readUIMessageStream 解析。
 * 文字内容一次写入即可，因为它不是正在逐字生成的模型输出。
 */
function createAppMessageResponse(
  messages: TravelUIMessage[],
  writeContent: (writer: UIMessageStreamWriter<TravelUIMessage>) => void
) {
  const stream = createUIMessageStream<TravelUIMessage>({
    originalMessages: messages,
    generateId: () => crypto.randomUUID(),
    onError: () => '旅行助手暂时无法回复，请稍后重试。',
    execute: ({ writer }) => {
      writer.write({ type: 'start' });
      writeContent(writer);
      writer.write({ type: 'finish', finishReason: 'stop' });
    },
  });

  return createUIMessageStreamResponse({
    stream,
    headers: {
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    },
  });
}

function createClarificationResponse(messages: TravelUIMessage[], message: string) {
  return createAppMessageResponse(messages, (writer) => {
    const textId = crypto.randomUUID();
    writer.write({ type: 'text-start', id: textId });
    writer.write({ type: 'text-delta', id: textId, delta: message });
    writer.write({ type: 'text-end', id: textId });
  });
}

function createTripPlanResponse(messages: TravelUIMessage[], plan: Awaited<ReturnType<typeof generateTripPlan>>) {
  return createAppMessageResponse(messages, (writer) => {
    writer.write({
      type: 'data-trip-plan',
      id: crypto.randomUUID(),
      data: plan,
    });
  });
}

export function createApp(options: AppOptions = {}) {
  const app = new Hono();
  const hasInjectedModel = Object.prototype.hasOwnProperty.call(options, 'model');

  app.use('*', cors());

  app.get('/', (c) => c.text('AI Travel Agent Server'));

  app.get('/health', (c) =>
    c.json({
      status: 'ok' as const,
      message: 'AI Travel Agent Server',
    })
  );

  app.post('/chat', async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsedBody = chatRequestSchema.safeParse(body);

    if (!parsedBody.success) {
      return c.json({ error: parsedBody.error.issues[0]?.message ?? '消息格式不正确' }, 400);
    }

    let messages: TravelUIMessage[];

    try {
      /**
       * validateUIMessages 是 AI SDK 对 UIMessage 的运行时校验。
       * dataSchemas 额外声明 trip-plan 的内容必须通过共享 TripPlan Schema，防止客户端
       * 把任意对象伪装成历史行程送进 Planner。外层和 SDK 两次校验分别保护业务格式
       * 与标准消息协议。
       */
      messages = await validateUIMessages<TravelUIMessage>({
        messages: parsedBody.data.messages,
        dataSchemas: { 'trip-plan': tripPlanSchema },
      });
    } catch {
      return c.json({ error: '聊天消息格式不正确' }, 400);
    }

    /**
     * 正常运行时 getConfiguredModel 会读取服务端 OpenAI 配置。
     * options.model 只用于自动化测试注入固定模型，让测试不访问网络、也不消耗额度。
     */
    const model = hasInjectedModel ? options.model : getConfiguredModel();

    if (!model) {
      return c.json({ error: '服务端尚未配置 OpenAI 密钥' }, 503);
    }

    const timeZone = parsedBody.data.timeZone;
    const currentDate = currentDateInTimeZone((options.now ?? (() => new Date()))(), timeZone);

    try {
      /**
       * 每轮先运行 Planner：它只提取意图和条件，不直接决定产品行为。
       * decidePlannerPolicy 再根据硬规则判断直接回答、追问还是生成草案，形成清晰的
       * “模型理解 → 程序决策 → 执行”三层流程，后续加入 Tool Calling 也会复用这里。
       */
      const latestPlan = getLatestTripPlan(messages);
      const rawPlannerDecision = await runPlanner({
        model,
        messages,
        timeZone,
        currentDate,
        abortSignal: c.req.raw.signal,
      });
      const plannerDecision = inheritPreviousRequirements(rawPlannerDecision, latestPlan);
      const policy = decidePlannerPolicy(plannerDecision, messages);

      if (policy.type === 'ask_clarification') {
        return createClarificationResponse(messages, policy.message);
      }

      if (policy.type === 'generate_plan') {
        const plan = await generateTripPlan({
          model,
          requirements: policy.requirements,
          assumptions: policy.assumptions,
          timeZone,
          currentDate,
          previousPlan: plannerDecision.intent === 'revise_trip_plan' ? latestPlan : null,
          abortSignal: c.req.raw.signal,
        });

        return createTripPlanResponse(messages, plan);
      }

      /**
       * 自定义 trip-plan 数据只用于页面渲染，不能直接当作模型消息转换。
       * textOnlyMessages 保留普通对话文字；最近行程的摘要通过系统提示补充，因此模型
       * 既能回答与上一份行程有关的问题，也不会收到无法识别的自定义数据片段。
       */
      const modelMessages = await convertToModelMessages(textOnlyMessages(messages));

      /**
       * 普通旅行问答继续走真正的模型文字流。result.stream 直接交给
       * toUIMessageStream，没有手动遍历 text-delta；RN 因此仍能逐步看到 Markdown。
       */
      const result = streamText({
        model,
        system: createTravelSystemPrompt(timeZone, latestPlan),
        messages: modelMessages,
        abortSignal: c.req.raw.signal,
        onError: () => undefined,
      });

      const uiMessageStream = toUIMessageStream({
        stream: result.stream,
        originalMessages: messages,
        generateMessageId: () => crypto.randomUUID(),
        onError: () => '旅行助手暂时无法回复，请稍后重试。',
      });

      return createUIMessageStreamResponse({
        stream: uiMessageStream,
        headers: {
          'Cache-Control': 'no-cache, no-transform',
          'X-Accel-Buffering': 'no',
        },
      });
    } catch {
      return c.json({ error: '旅行助手暂时无法生成有效回复，请稍后重试' }, 502);
    }
  });

  return app;
}

export const app = createApp();
