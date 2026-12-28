import { app } from './app';

const server = Bun.serve({
  port: Number(Bun.env.PORT ?? 3000),
  hostname: Bun.env.HOST ?? '0.0.0.0',
  fetch: app.fetch,
});

console.log(`AI Travel Agent Server: ${server.url}`);
