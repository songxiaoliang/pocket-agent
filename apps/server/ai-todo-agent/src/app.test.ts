import { chatStreamEventSchema } from '@pocket-agent/shared';
import { describe, expect, test } from 'bun:test';

import { app } from './app';

describe('server routes', () => {
  test('health route reports ready', async () => {
    const response = await app.request('/health');

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      status: 'ok',
      message: 'AI Todo Agent Server',
    });
  });

  test('chat rejects an empty message', async () => {
    const response = await app.request('/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: '',
        clientMessageId: 'client-1',
        timeZone: 'Asia/Shanghai',
      }),
    });

    expect(response.status).toBe(400);
  });

  test('chat returns a validated NDJSON stream', async () => {
    const response = await app.request('/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: '明天下午三点提醒我发日报',
        clientMessageId: 'client-1',
        timeZone: 'Asia/Shanghai',
      }),
    });

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/x-ndjson');

    const lines = (await response.text()).trim().split('\n');
    const events = lines.map((line) => chatStreamEventSchema.parse(JSON.parse(line)));
    const reply = events
      .filter((event) => event.type === 'text-delta')
      .map((event) => event.text)
      .join('');

    expect(events[0]?.type).toBe('start');
    expect(events.at(-1)?.type).toBe('done');
    expect(reply).toContain('明天下午三点提醒我发日报');
    expect(reply).toContain('Asia/Shanghai');
  });
});
