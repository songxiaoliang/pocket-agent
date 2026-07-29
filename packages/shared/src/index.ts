import { z } from 'zod';

export const chatRequestSchema = z.object({
  message: z.string().trim().min(1, '消息不能为空').max(2_000, '消息不能超过 2000 个字符'),
  clientMessageId: z.string().min(1),
  timeZone: z.string().min(1),
});

export const chatStreamEventSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('start'),
    messageId: z.string().min(1),
  }),
  z.object({
    type: z.literal('text-delta'),
    messageId: z.string().min(1),
    text: z.string().min(1),
  }),
  z.object({
    type: z.literal('done'),
    messageId: z.string().min(1),
  }),
  z.object({
    type: z.literal('error'),
    messageId: z.string().min(1),
    message: z.string().min(1),
  }),
]);

export const apiErrorSchema = z.object({
  error: z.string(),
});

export type ChatRequest = z.infer<typeof chatRequestSchema>;
export type ChatStreamEvent = z.infer<typeof chatStreamEventSchema>;
