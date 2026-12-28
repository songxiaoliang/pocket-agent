# 2026-08-05：Agent Planner 与结构化行程草案

## 今天完成了什么

聊天现在不再把每条消息都直接交给模型回答，而是先判断用户想做什么：

```text
用户消息
  → Planner 理解意图和旅行条件
  → 服务端检查关键条件
  → 普通问答、继续追问或生成行程
```

已经完成：

- 区分普通旅行问答、创建行程和修改行程。
- 从多轮对话中提取目的地、日期、天数、人数、预算和偏好。
- 只在缺少真正关键的信息时追问。
- 信息足够时直接生成结构化行程，不增加重复确认。
- 人数、预算、偏好等可选信息使用明确的默认假设。
- RN 展示每日安排、预算、默认假设和提示卡片。
- “预算改成 8000”可以继承上一份行程的其他条件。

本阶段没有接入天气、地图、酒店或预订工具。

## 1. Planner 到底是什么

Planner 是执行动作之前的理解层。它回答的是：

```text
用户现在是在咨询旅行知识？
想创建一份行程？
还是在修改上一份行程？

已经提供了哪些条件？
哪些内容仍然有歧义？
```

Planner 不直接操作页面，也不调用外部服务。当前项目把职责分成三层：

1. 模型负责理解自然语言。
2. 服务端代码负责产品规则。
3. 具体执行层负责回答或生成行程。

这样设计是因为模型输出具有不确定性。比如模型可能认为“预算”缺失就一定要追问，但产品规则允许使用中等预算假设。最终流程必须由程序控制。

## 2. 为什么不用 `generateObject`

当前工程使用 AI SDK 7。旧版本常见的：

```ts
generateObject({ model, schema, prompt });
```

已经不再是推荐入口。现在结构化生成统一放在 `generateText` 中：

```ts
const result = await generateText({
  model,
  output: Output.object({
    schema: plannerDecisionSchema,
  }),
  prompt,
});

const decision = result.output;
```

各部分职责：

- `generateText`：调用语言模型。
- `Output.object`：声明这次不要普通文字，而要一个对象。
- `schema`：规定对象必须包含哪些字段以及字段类型。
- `result.output`：已经完成解析和校验的最终对象。

模型返回非法 JSON、缺少字段或类型不正确时，AI SDK 会抛出错误，不会把错误对象继续交给业务层。

## 3. 为什么 Planner 和 TripPlan 使用两个 Schema

`PlannerDecision` 很小，只负责理解：

```text
intent
requirements
ambiguities
```

`TripPlan` 则是最终页面数据：

```text
title
overview
assumptions
days
budget
tips
limitations
```

如果让 Planner 一次生成完整行程，会出现两个问题：

1. 信息不够时仍然生成大量无效内容。
2. 很难分辨“判断错了”还是“行程内容写错了”。

拆开后可以分别测试理解阶段和生成阶段。

## 4. 哪些信息是真正必需的

当前规则只把下面内容作为生成门槛：

- 目的地。
- 日期或旅行天数。

其他字段采用条件规则：

- 用户要求规划往返交通，但没有出发地：追问出发地。
- 用户明确要求控制预算，但没有金额：追问金额。
- 用户提到亲子、老人等特殊成员，但情况不清楚：追问人数构成。
- 地点或日期存在冲突：先澄清。

普通缺失项可以使用假设：

- 未提供人数：按 1 位成人。
- 未提供预算：使用中等预算估算。
- 未提供偏好：经典景点和适中节奏。
- 未提供出发地：只规划到达目的地后的部分。

默认假设必须展示给用户，并允许用户继续修改。默认值的意义是降低输入成本，不是偷偷替用户决定。

## 5. 为什么生成草案不需要确认按钮

生成草案是低风险、可撤销的操作。用户说“帮我规划成都 4 天游”已经表达了执行意图，再确认一次只会增加步骤。

确认应该留给：

- 预订酒店或机票。
- 支付。
- 取消订单。
- 删除或覆盖重要数据。
- 明显昂贵且用户未明确要求的操作。

以后接入这些 Tool Calling 时，再使用工具确认流程更合理。

## 6. 行程对象如何到达 RN

服务端没有把行程对象拼进 Markdown，也没有新建自定义网络协议。

它通过 AI SDK 标准 UI Message Stream 写入：

```text
data-trip-plan
```

完整过程：

```text
TripPlan 通过 Zod 校验
  → createUIMessageStream 写入 data-trip-plan
  → createUIMessageStreamResponse 编码为 SSE
  → expo/fetch 读取响应
  → parseJsonEventStream 校验消息片段
  → readUIMessageStream 还原完整 UIMessage
  → Zustand 保存全部 parts
  → MessageRow 选择 TripPlanCard
```

这里最重要的变化是 Zustand 不再只保存 `content`。如果只保存文字，结构化行程会在进入页面状态时永久丢失。

## 7. 为什么结构化行程不能逐字显示

普通文本可以边生成边显示，因为半句话仍然可以阅读。

结构化对象生成到一半时可能只有：

```json
{
  "days": [
```

它还不是合法数据，也没有通过 Schema。页面如果提前渲染，可能出现缺少日期、预算或每日安排的卡片。

因此当前体验是：

```text
显示思考状态
  → 服务端生成完整对象
  → 校验成功
  → 一次显示完整卡片
```

将来可以额外流式显示“正在规划第几天”等状态，但最终卡片仍应在校验完成后提交。

## 8. 多轮修改如何保留旧条件

用户可能只说：

```text
预算改成 8000
```

本轮没有重复目的地、天数和人数。Planner 的提示词会要求继承旧值，但工程不能只依赖模型记住复制。

`inheritPreviousRequirements` 会执行确定性的合并：

```text
本轮提供的新值优先
  → 本轮为 null 的字段使用上一份行程
  → 得到完整的新条件
```

这是一条重要的 Agent 工程原则：模型负责理解变化，程序负责可靠地应用变化。

## 9. 代码阅读入口

推荐按下面顺序阅读：

1. `packages/shared/src/index.ts`
   - Planner、旅行条件和行程 Schema。
2. `apps/server/ai-todo-agent/src/planner.ts`
   - 结构化生成、条件判断、默认假设和历史继承。
3. `apps/server/ai-todo-agent/src/app.ts`
   - Hono 如何组织 Planner、回答和行程生成。
4. `apps/mobile/ai-todo-agent/lib/chat-api.ts`
   - RN 如何读取标准消息流。
5. `apps/mobile/ai-todo-agent/stores/chat-store.ts`
   - 为什么保存完整 parts。
6. `apps/mobile/ai-todo-agent/hooks/use-send-chat-message.ts`
   - 一轮请求如何更新本地消息。
7. `apps/mobile/ai-todo-agent/components/chat/trip-plan-card.tsx`
   - 结构化对象如何变成页面。

## 10. 验证结果

自动测试覆盖：

- 普通问答仍然返回标准文字流。
- 缺少目的地和时间时追问。
- “成都 4 天游”直接生成行程。
- 可选信息生成明确默认假设。
- 往返交通缺少出发地时追问。
- 明确限制预算但没有金额时追问。
- 日期顺序错误时不生成。
- 多轮修改继承旧条件。
- 模型错误不会泄漏原始信息。

交付前执行：

```bash
pnpm check
```

## 11. 下一步练习

可以选择一个只读工具进入 Tool Calling：

- 天气查询：学习时间、地点和外部数据来源。
- 路线距离：学习工具结果如何影响每日安排。
- 景点搜索：学习多个候选项和来源展示。

建议先从天气开始，但不要把天气 Tool 直接塞进 Planner。Planner 判断是否需要生成或修改行程，模型在执行行程时再决定是否调用天气工具，两层职责不同。
