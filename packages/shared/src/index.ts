import { z } from 'zod';

/**
 * Planner 会把自然语言中的旅行条件整理成这个统一结构。
 * nullable 表示“用户尚未提供”，而不是让字段消失；这样模型每次都返回相同形状，
 * 服务端也能明确区分缺失信息、用户给出的信息和后续采用的默认假设。
 */
export const tripRequirementsSchema = z.object({
  origin: z.string().trim().min(1).max(80).nullable(),
  destination: z.string().trim().min(1).max(80).nullable(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  dayCount: z.number().int().min(1).max(30).nullable(),
  travelerCount: z.number().int().min(1).max(30).nullable(),
  travelerNotes: z.string().trim().max(200).nullable(),
  budgetAmount: z.number().positive().max(10_000_000).nullable(),
  currency: z.string().trim().min(1).max(12).nullable(),
  preferences: z.array(z.string().trim().min(1).max(80)).max(12),
});

export const plannerDecisionSchema = z.object({
  intent: z.enum(['travel_chat', 'create_trip_plan', 'revise_trip_plan']),
  requirements: tripRequirementsSchema,
  ambiguities: z.array(z.string().trim().min(1).max(160)).max(8),
});

const tripDaySchema = z.object({
  day: z.number().int().min(1).max(30),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  title: z.string().trim().min(1).max(100),
  route: z.string().trim().min(1).max(180),
  morning: z.array(z.string().trim().min(1).max(240)).min(1).max(5),
  afternoon: z.array(z.string().trim().min(1).max(240)).min(1).max(5),
  evening: z.array(z.string().trim().min(1).max(240)).min(1).max(5),
  transport: z.string().trim().min(1).max(240),
  stay: z.string().trim().min(1).max(240),
  estimatedDailyBudget: z.number().nonnegative().max(10_000_000),
});

/**
 * TripPlan 是服务端生成完毕并通过 Zod 校验后，发送给 RN 的行程卡片数据。
 * 当前没有实时工具，因此这里只允许“建议”和“估算”，不包含酒店库存、实时价格
 * 或天气等容易被误认为实时事实的数据。
 */
export const tripPlanSchema = z.object({
  title: z.string().trim().min(1).max(120),
  overview: z.string().trim().min(1).max(600),
  requirements: tripRequirementsSchema,
  assumptions: z.array(z.string().trim().min(1).max(200)).max(12),
  days: z.array(tripDaySchema).min(1).max(30),
  budget: z.object({
    currency: z.string().trim().min(1).max(12),
    transport: z.number().nonnegative().max(10_000_000),
    accommodation: z.number().nonnegative().max(10_000_000),
    food: z.number().nonnegative().max(10_000_000),
    tickets: z.number().nonnegative().max(10_000_000),
    other: z.number().nonnegative().max(10_000_000),
    estimatedTotal: z.number().nonnegative().max(10_000_000),
    note: z.string().trim().min(1).max(300),
  }),
  tips: z.array(z.string().trim().min(1).max(240)).min(1).max(12),
  limitations: z.string().trim().min(1).max(400),
});

export type TripRequirements = z.infer<typeof tripRequirementsSchema>;
export type PlannerDecision = z.infer<typeof plannerDecisionSchema>;
export type TripPlan = z.infer<typeof tripPlanSchema>;

export type TravelUIMessage = {
  id: string;
  role: 'system' | 'user' | 'assistant';
  parts: Array<
    | {
        type: 'text';
        text: string;
        state?: 'streaming' | 'done';
      }
    | {
        type: 'data-trip-plan';
        id?: string;
        data: TripPlan;
      }
    | {
        type: 'reasoning';
        text: string;
        state?: 'streaming' | 'done';
      }
    | {
        type: 'step-start';
      }
  >;
};

const travelUIMessageSchema: z.ZodType<TravelUIMessage> = z.object({
  id: z.string().min(1),
  role: z.enum(['system', 'user', 'assistant']),
  parts: z.array(
    z.discriminatedUnion('type', [
      z.object({
        type: z.literal('text'),
        text: z.string(),
        state: z.enum(['streaming', 'done']).optional(),
      }),
      z.object({
        type: z.literal('data-trip-plan'),
        id: z.string().optional(),
        data: tripPlanSchema,
      }),
      z.object({
        type: z.literal('reasoning'),
        text: z.string(),
        state: z.enum(['streaming', 'done']).optional(),
      }),
      z.object({
        type: z.literal('step-start'),
      }),
    ])
  ),
});

export const chatRequestSchema = z.object({
  messages: z.array(travelUIMessageSchema).min(1, '至少需要一条聊天消息'),
  timeZone: z.string().min(1),
});

export const apiErrorSchema = z.object({
  error: z.string(),
});

export type ChatRequest = z.infer<typeof chatRequestSchema>;
