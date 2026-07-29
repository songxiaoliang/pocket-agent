import { chatRequestSchema, type ChatStreamEvent } from '@pocket-agent/shared';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { stream } from 'hono/streaming';
import { nanoid } from 'nanoid';

export const app = new Hono();

app.use('*', cors());

app.get('/', (c) => c.text('AI Todo Agent Server'));

app.get('/health', (c) =>
  c.json({
    status: 'ok' as const,
    message: 'AI Todo Agent Server',
  })
);

function createReply(message: string, timeZone: string) {
  return [
    `我收到了你的消息：**${message}**`,
    '',
    '这段内容由 Hono 服务逐段返回，并在 App 中实时显示。',
    '',
    `- 当前时区：\`${timeZone}\``,
    '- 传输方式：HTTP 流',
    '- 下一步：把这里的模拟内容替换成真实模型回复',
  ].join('\n');
}

function splitReply(reply: string) {
  const characters = Array.from(reply);
  const chunks: string[] = [];

  for (let index = 0; index < characters.length; index += 4) {
    chunks.push(characters.slice(index, index + 4).join(''));
  }

  return chunks;
}

app.post('/chat', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsedBody = chatRequestSchema.safeParse(body);

  if (!parsedBody.success) {
    return c.json({ error: parsedBody.error.issues[0]?.message ?? '消息格式不正确' }, 400);
  }

  const messageId = nanoid();
  const reply = createReply(parsedBody.data.message, parsedBody.data.timeZone);

  c.header('Content-Type', 'application/x-ndjson; charset=utf-8');
  c.header('Cache-Control', 'no-cache, no-transform');
  c.header('X-Accel-Buffering', 'no');

  return stream(c, async (writer) => {
    const writeEvent = async (event: ChatStreamEvent) => {
      await writer.write(`${JSON.stringify(event)}\n`);
    };

    await writeEvent({ type: 'start', messageId });
    await writer.sleep(350);

    for (const text of splitReply(reply)) {
      await writeEvent({ type: 'text-delta', messageId, text });
      await writer.sleep(24);
    }

    await writeEvent({ type: 'done', messageId });
  });
});
