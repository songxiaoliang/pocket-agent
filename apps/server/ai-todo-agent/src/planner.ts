import {
  plannerDecisionSchema,
  tripPlanSchema,
  type PlannerDecision,
  type TravelUIMessage,
  type TripPlan,
  type TripRequirements,
} from '@pocket-agent/shared';
import { generateText, Output, type LanguageModel } from 'ai';

export type PlannerPolicy =
  | { type: 'answer' }
  | { type: 'ask_clarification'; message: string }
  | { type: 'generate_plan'; requirements: TripRequirements; assumptions: string[] };

function getMessageText(message: TravelUIMessage) {
  return message.parts
    .filter((part): part is Extract<TravelUIMessage['parts'][number], { type: 'text' }> => {
      return part.type === 'text';
    })
    .map((part) => part.text)
    .join('');
}

export function getLatestTripPlan(messages: TravelUIMessage[]): TripPlan | null {
  for (let messageIndex = messages.length - 1; messageIndex >= 0; messageIndex -= 1) {
    const parts = messages[messageIndex]?.parts ?? [];

    for (let partIndex = parts.length - 1; partIndex >= 0; partIndex -= 1) {
      const part = parts[partIndex];

      if (part?.type === 'data-trip-plan') {
        return part.data;
      }
    }
  }

  return null;
}

/**
 * “预算改成 8000”这类修改只包含一个新字段，模型有时不会把旧字段完整抄回。
 * revise_trip_plan 分支因此由程序把 null/空数组补成上一份行程的条件；用户本轮明确
 * 提供的值始终优先。这样多轮修改不依赖模型是否记得复制所有历史字段。
 */
export function inheritPreviousRequirements(
  decision: PlannerDecision,
  previousPlan: TripPlan | null
): PlannerDecision {
  if (decision.intent !== 'revise_trip_plan' || !previousPlan) {
    return decision;
  }

  const previous = previousPlan.requirements;
  const current = decision.requirements;

  return {
    ...decision,
    requirements: {
      origin: current.origin ?? previous.origin,
      destination: current.destination ?? previous.destination,
      startDate: current.startDate ?? previous.startDate,
      endDate: current.endDate ?? previous.endDate,
      dayCount: current.dayCount ?? previous.dayCount,
      travelerCount: current.travelerCount ?? previous.travelerCount,
      travelerNotes: current.travelerNotes ?? previous.travelerNotes,
      budgetAmount: current.budgetAmount ?? previous.budgetAmount,
      currency: current.currency ?? previous.currency,
      preferences:
        current.preferences.length > 0 ? current.preferences : previous.preferences,
    },
  };
}

function isValidIsoDate(value: string | null) {
  if (!value) {
    return false;
  }

  const timestamp = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value;
}

function inclusiveDayCount(startDate: string, endDate: string) {
  const millisecondsPerDay = 24 * 60 * 60 * 1_000;
  return Math.floor((Date.parse(endDate) - Date.parse(startDate)) / millisecondsPerDay) + 1;
}

function addDays(startDate: string, dayCount: number) {
  const date = new Date(`${startDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + dayCount - 1);
  return date.toISOString().slice(0, 10);
}

function normalizeRequirements(requirements: TripRequirements): TripRequirements {
  let { startDate, endDate, dayCount } = requirements;

  if (startDate && dayCount && !endDate && isValidIsoDate(startDate)) {
    endDate = addDays(startDate, dayCount);
  }

  if (startDate && endDate && !dayCount && isValidIsoDate(startDate) && isValidIsoDate(endDate)) {
    const derivedDayCount = inclusiveDayCount(startDate, endDate);
    dayCount = derivedDayCount > 0 ? derivedDayCount : null;
  }

  return {
    ...requirements,
    startDate,
    endDate,
    dayCount,
    currency: requirements.currency ?? 'CNY',
  };
}

function getLatestUserText(messages: TravelUIMessage[]) {
  return [...messages]
    .reverse()
    .find((message) => message.role === 'user')
    ?.parts.filter(
      (part): part is Extract<TravelUIMessage['parts'][number], { type: 'text' }> =>
        part.type === 'text'
    )
    .map((part) => part.text)
    .join('') ?? '';
}

/**
 * 模型负责理解自然语言，服务端负责执行产品规则。
 * 这层不会直接采用模型给出的“下一步动作”，而是根据已经提取出的字段再次判断：
 * 只有真正影响行程的缺失或冲突才追问；人数、预算和偏好等低风险信息可以使用
 * 明示的默认假设。这样既利用模型的语言理解能力，又避免产品流程被一次不稳定输出控制。
 */
export function decidePlannerPolicy(
  decision: PlannerDecision,
  messages: TravelUIMessage[]
): PlannerPolicy {
  if (decision.intent === 'travel_chat') {
    return { type: 'answer' };
  }

  const requirements = normalizeRequirements(decision.requirements);
  const latestUserText = getLatestUserText(messages);
  const missing: string[] = [];

  if (!requirements.destination) {
    missing.push('目的地');
  }

  if (!requirements.dayCount && !(requirements.startDate && requirements.endDate)) {
    missing.push('具体日期或旅行天数');
  }

  if (
    requirements.startDate &&
    requirements.endDate &&
    (!isValidIsoDate(requirements.startDate) ||
      !isValidIsoDate(requirements.endDate) ||
      Date.parse(requirements.endDate) < Date.parse(requirements.startDate))
  ) {
    missing.push('有效且前后顺序正确的旅行日期');
  }

  const needsOrigin = /往返|机票|火车|高铁|自驾|大交通|从.+(?:去|到|出发)/.test(latestUserText);
  if (needsOrigin && !requirements.origin) {
    missing.push('出发地（用于规划往返交通）');
  }

  const needsBudget = /预算|控制在|不超过|以内|省钱|花费|费用/.test(latestUserText);
  if (needsBudget && !requirements.budgetAmount) {
    missing.push('预算金额');
  }

  const needsTravelerDetails = /亲子|孩子|儿童|老人|长辈|孕妇|婴儿|宝宝|无障碍/.test(
    latestUserText
  );
  if (needsTravelerDetails && (!requirements.travelerCount || !requirements.travelerNotes)) {
    missing.push('同行人数和需要照顾的成员情况');
  }

  const questions = [...decision.ambiguities, ...missing];
  if (questions.length > 0) {
    const uniqueQuestions = [...new Set(questions)];
    return {
      type: 'ask_clarification',
      message: `为了避免行程方向偏差，还需要你确认：\n\n${uniqueQuestions
        .map((item) => `- ${item}`)
        .join('\n')}\n\n你可以一次把这些信息都告诉我。`,
    };
  }

  const assumptions: string[] = [];
  if (!requirements.origin) {
    assumptions.push('默认你已自行抵达目的地，本次不规划往返大交通。');
  }
  if (!requirements.travelerCount) {
    assumptions.push('默认按 1 位成人规划。');
  }
  if (!requirements.budgetAmount) {
    assumptions.push('默认采用中等预算，并只提供费用估算范围。');
  }
  if (requirements.preferences.length === 0) {
    assumptions.push('默认选择经典景点和适中节奏。');
  }

  return { type: 'generate_plan', requirements, assumptions };
}

function serializeConversation(messages: TravelUIMessage[]) {
  return messages
    .slice(-12)
    .map((message) => {
      const text = getMessageText(message);
      const planPart = message.parts.find((part) => part.type === 'data-trip-plan');
      const planContext = planPart
        ? `\n[最近生成的行程：${JSON.stringify({
            title: planPart.data.title,
            requirements: planPart.data.requirements,
            assumptions: planPart.data.assumptions,
          })}]`
        : '';

      return `${message.role}: ${text}${planContext}`;
    })
    .join('\n');
}

/**
 * generateText + Output.object 是 AI SDK 7 生成结构化结果的标准组合。
 * prompt 输入最近的会话和上一份行程摘要；result.output 返回已经通过
 * plannerDecisionSchema 校验的对象。模型输出缺字段、类型错误或非法 JSON 时，
 * AI SDK 会直接抛错，调用方只会把安全错误发送给客户端。
 */
export async function runPlanner(options: {
  model: LanguageModel;
  messages: TravelUIMessage[];
  timeZone: string;
  currentDate: string;
  abortSignal: AbortSignal;
}) {
  const latestPlan = getLatestTripPlan(options.messages);
  const result = await generateText({
    model: options.model,
    output: Output.object({
      schema: plannerDecisionSchema,
      name: 'travelPlannerDecision',
      description: '判断旅行对话下一步，并提取或更新旅行条件',
    }),
    system: [
      '你是旅行产品的 Planner，只负责分类和提取条件，不生成最终行程。',
      '普通知识咨询使用 travel_chat；明确要求规划使用 create_trip_plan；修改上一份行程使用 revise_trip_plan。',
      '多轮对话中要继承上一轮已经明确的信息，只更新用户本轮修改的字段。',
      '没有提到的字段使用 null 或空数组，绝不能自行编造用户输入。',
      '相对日期结合当前日期和用户时区转换为 YYYY-MM-DD；无法唯一确定时写入 ambiguities。',
    ].join('\n'),
    prompt: [
      `当前日期：${options.currentDate}`,
      `用户时区：${options.timeZone}`,
      latestPlan ? `现有行程条件：${JSON.stringify(latestPlan.requirements)}` : '当前没有已有行程。',
      '最近对话：',
      serializeConversation(options.messages),
    ].join('\n'),
    abortSignal: options.abortSignal,
  });

  return result.output;
}

/**
 * 行程生成仍然使用 Output.object，但 Schema 换成 TripPlan。
 * 与文字流不同，这里必须等待完整对象校验成功后再发送卡片，因为生成到一半的 JSON
 * 既不能可靠渲染，也可能缺少预算或某一天安排。assumptions 明确告诉模型哪些条件
 * 来自系统默认值，并要求原样放入结果，避免用户把推测误认为自己提供的信息。
 */
export async function generateTripPlan(options: {
  model: LanguageModel;
  requirements: TripRequirements;
  assumptions: string[];
  timeZone: string;
  currentDate: string;
  previousPlan: TripPlan | null;
  abortSignal: AbortSignal;
}) {
  const result = await generateText({
    model: options.model,
    output: Output.object({
      schema: tripPlanSchema,
      name: 'travelPlan',
      description: '适合移动端按天展示的中文旅行行程草案',
    }),
    system: [
      '你是中文旅行规划师，请生成可执行但仍可修改的旅行草案。',
      '必须严格使用给定条件和默认假设，不得声称拥有实时天气、酒店库存、精确票价或实时路况。',
      '住宿只建议区域和类型，不编造可预订酒店；预算必须说明是估算。',
      '每日安排保持现实节奏，早中晚都要有内容，day 数量必须与 dayCount 一致。',
      '如果用户提供预算，总估算不得明显超过预算；无法满足时在 tips 中明确说明取舍。',
    ].join('\n'),
    prompt: [
      `当前日期：${options.currentDate}`,
      `用户时区：${options.timeZone}`,
      `旅行条件：${JSON.stringify(options.requirements)}`,
      `默认假设：${JSON.stringify(options.assumptions)}`,
      options.previousPlan
        ? `这是对现有行程的修改，请保持未被新条件影响的合理安排：${JSON.stringify(options.previousPlan)}`
        : '这是第一次生成该行程。',
    ].join('\n'),
    abortSignal: options.abortSignal,
  });

  return result.output;
}
