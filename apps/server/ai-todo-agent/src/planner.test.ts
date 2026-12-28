import type { PlannerDecision, TravelUIMessage, TripPlan } from '@pocket-agent/shared';
import { describe, expect, test } from 'bun:test';

import { decidePlannerPolicy, inheritPreviousRequirements } from './planner';

const baseDecision: PlannerDecision = {
  intent: 'create_trip_plan',
  requirements: {
    origin: null,
    destination: '成都',
    startDate: null,
    endDate: null,
    dayCount: 4,
    travelerCount: null,
    travelerNotes: null,
    budgetAmount: null,
    currency: null,
    preferences: [],
  },
  ambiguities: [],
};

function userMessage(text: string): TravelUIMessage[] {
  return [{ id: 'user-1', role: 'user', parts: [{ type: 'text', text }] }];
}

describe('planner product policy', () => {
  test('uses explicit assumptions instead of requiring every optional field', () => {
    const policy = decidePlannerPolicy(baseDecision, userMessage('帮我规划成都 4 天游'));

    expect(policy.type).toBe('generate_plan');
    if (policy.type === 'generate_plan') {
      expect(policy.assumptions).toContain('默认按 1 位成人规划。');
      expect(policy.assumptions).toContain('默认采用中等预算，并只提供费用估算范围。');
      expect(policy.assumptions).toContain('默认选择经典景点和适中节奏。');
    }
  });

  test('requires an origin only when the user asks for long-distance transport', () => {
    const policy = decidePlannerPolicy(
      baseDecision,
      userMessage('帮我规划从出发到成都的往返交通和 4 天游')
    );

    expect(policy.type).toBe('ask_clarification');
    if (policy.type === 'ask_clarification') {
      expect(policy.message).toContain('出发地');
    }
  });

  test('requires a number when the user explicitly sets a budget constraint', () => {
    const policy = decidePlannerPolicy(
      baseDecision,
      userMessage('帮我规划成都 4 天游，预算要控制一下')
    );

    expect(policy.type).toBe('ask_clarification');
    if (policy.type === 'ask_clarification') {
      expect(policy.message).toContain('预算金额');
    }
  });

  test('rejects reversed dates even if the model accepted them', () => {
    const policy = decidePlannerPolicy(
      {
        ...baseDecision,
        requirements: {
          ...baseDecision.requirements,
          startDate: '2026-10-08',
          endDate: '2026-10-01',
        },
      },
      userMessage('帮我规划 10 月 8 日到 10 月 1 日的成都旅行')
    );

    expect(policy.type).toBe('ask_clarification');
    if (policy.type === 'ask_clarification') {
      expect(policy.message).toContain('前后顺序正确');
    }
  });

  test('ordinary travel questions bypass trip-plan requirements', () => {
    const policy = decidePlannerPolicy(
      { ...baseDecision, intent: 'travel_chat' },
      userMessage('成都有哪些值得去的地方？')
    );

    expect(policy).toEqual({ type: 'answer' });
  });

  test('a revision inherits fields that were not repeated by the user', () => {
    const previousPlan = {
      requirements: {
        ...baseDecision.requirements,
        origin: '上海',
        travelerCount: 3,
        preferences: ['亲子', '轻松'],
      },
    } as TripPlan;
    const revised = inheritPreviousRequirements(
      {
        ...baseDecision,
        intent: 'revise_trip_plan',
        requirements: {
          ...baseDecision.requirements,
          destination: null,
          dayCount: null,
          budgetAmount: 8000,
        },
      },
      previousPlan
    );

    expect(revised.requirements.destination).toBe('成都');
    expect(revised.requirements.dayCount).toBe(4);
    expect(revised.requirements.origin).toBe('上海');
    expect(revised.requirements.travelerCount).toBe(3);
    expect(revised.requirements.preferences).toEqual(['亲子', '轻松']);
    expect(revised.requirements.budgetAmount).toBe(8000);
  });
});
