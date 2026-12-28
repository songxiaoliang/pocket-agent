# Pocket Agent 工程导读

## 1. 当前项目做到什么

Pocket Agent 当前是一个单用户 AI 旅行助手学习项目。

当前完成的是“标准 AI SDK 流式聊天 + Planner + 结构化行程”主链路：

- RN 可以发送一条旅行问题。
- 当前会话中的用户和助手消息会转换为 AI SDK UI Message。
- Hono 校验消息后调用 `streamText`。
- 服务端通过 `toUIMessageStream` 和 `createUIMessageStreamResponse` 返回标准 SSE。
- RN 使用 `expo/fetch` 读取 SSE，并使用 AI SDK 解析 UI Message Stream。
- 回复文字边生成边显示为 Markdown。
- 每轮对话先由 Planner 识别普通问答、创建行程或修改行程。
- 服务端只在缺少目的地、日期/天数等关键条件时追问。
- 信息足够时直接生成经过校验的结构化行程草案。
- RN 可以展示每日安排、预算、默认假设和注意事项卡片。
- 页面支持思考状态、生成中、完成、停止和失败状态。
- 运行时直接使用 OpenAI；自动化测试通过依赖注入使用测试模型。

当前没有 Tool Calling、实时旅行数据、结构化行程保存或数据库。

## 2. 工程分层

```text
apps/mobile/ai-todo-agent
  RN 页面、消息状态、SSE 读取和原生交互

packages/shared
  Planner、旅行条件、行程卡片、请求和 UI Message 的统一格式

apps/server/ai-todo-agent
  Hono 路由、UI Message 校验、模型选择和 AI SDK 流
```

目录名称暂时沿用初始化时的 `ai-todo-agent`，功能和界面按 AI Travel 维护。

## 3. RN 页面

### `app/(tabs)/index.tsx`

助手 Tab 的入口，只负责渲染 `ChatScreen`。

### `ChatScreen`

聊天页面的组织者，负责把这些部分组合起来：

- 顶部标题和连接状态。
- `KeyboardAwareLegendList` 消息列表。
- `ChatComposer` 输入区。
- `MessageDetailSheet` 回复详情。

它继续使用文章中的聊天布局方式：

- `anchoredEndSpace`：发送后让用户消息停在合适位置。
- `useKeyboardChatComposerInset`：把输入区高度同步给列表。
- `useKeyboardScrollToEnd`：发送后调整滚动位置。
- `KeyboardStickyView`：让输入区跟随键盘。
- `KeyboardGestureArea`：处理 iOS 键盘手势。

这些布局逻辑与模型协议无关，因此本次迁移没有改变。

### `ChatComposer`

负责：

- 保存未发送的输入文字。
- 判断是否允许发送。
- 调用 `useSendChatMessage`。
- 生成时把发送按钮变成停止按钮。
- 让输入区跟随键盘。

输入文字是组件内部状态；是否正在生成来自 Zustand，因为列表和输入区都需要知道这个状态。

### `MessageRow`

负责显示一条用户或助手消息：

- 用户消息显示为气泡。
- `thinking` 显示 Skia 思考动画。
- `streaming` 显示不断更新的 Markdown。
- `completed` 可以打开详情面板。
- `cancelled` 显示已停止。
- `error` 显示服务错误。
- `data-trip-plan` 交给 `TripPlanCard` 显示。

`react-native-enriched-markdown` 负责标题、列表、粗体、链接和代码块显示。

### `TripPlanCard`

负责展示已经通过服务端校验的结构化行程：

- 行程概述和默认假设。
- 每日早中晚安排、路线、交通和住宿区域。
- 每日费用与总预算拆分。
- 出行提示和数据限制。

它不请求网络、不解析模型文本，也不自行补全字段。较长卡片使用 `memo`，减少其他消息变化时的重复渲染。

### `ThinkingIndicator`

使用 `@shopify/react-native-skia` 绘制 Thinking 扫光效果，只负责视觉状态，不参与网络请求。

### `GlassSurface`

隔离输入区的玻璃外观。当前 Xcode 兼容基线使用普通半透明 View，业务组件不需要知道具体实现。

### `MessageDetailSheet`

使用 `@lodev09/react-native-true-sheet` 查看完整助手回复，内容仍使用原生 Markdown。

## 4. 共享请求格式

`packages/shared/src/index.ts` 当前定义：

```text
ChatRequest
  messages: TravelUIMessage[]
  timeZone: string
```

当前 `TravelUIMessage` 支持文字和结构化行程：

```text
id
role: system | user | assistant
parts:
  - { type: text, text, state? }
  - { type: data-trip-plan, data: TripPlan }
```

共享模块同时定义 `PlannerDecision`、`TripRequirements` 和 `TripPlan` 的 Zod Schema。移动端与服务端使用同一份类型和校验规则。

这里没有再定义自有流协议。文字事件和自定义数据事件都由 AI SDK 的 UI Message Stream 负责，后续工具类型也由 AI SDK 扩展。

Zod 只校验请求外层结构；服务端再使用 AI SDK 的 `validateUIMessages` 校验实际 UI Message 内容。

## 5. 服务端模型与环境

### `src/model.ts`

负责创建当前 OpenAI 模型：

```text
OPENAI_API_KEY
  → createOpenAI({ apiKey })
  → OPENAI_MODEL 或 gpt-5-mini
```

服务端 `.env`：

```env
OPENAI_API_KEY=...
OPENAI_MODEL=gpt-5-mini
```

没有密钥时返回 `null`，路由返回 `503` 配置错误。密钥只在服务端 `.env` 中读取，移动端环境变量中不允许出现它。

### `src/app.ts`

服务端路由：

| 路由 | 作用 |
| --- | --- |
| `GET /` | 返回服务名称 |
| `GET /health` | 返回服务可用状态 |
| `POST /chat` | 校验消息并返回 UI Message Stream |

`POST /chat` 的流程：

```text
读取 JSON
  → chatRequestSchema 校验外层
  → validateUIMessages 校验文字和 trip-plan 数据
  → generateText + Output.object 运行 Planner
  → 服务端产品规则决定下一步
  → 普通问答：streamText
  → 信息不足：标准文字消息
  → 信息完整：generateText + Output.object 生成 TripPlan
  → 文字片段或 data-trip-plan 片段
  → createUIMessageStreamResponse
  → SSE
```

Hono 不再手动调用 `stream()`，也不再逐段写自定义 JSON 事件。

`toUIMessageStream` 和 `createUIMessageStreamResponse` 共同处理：

- SSE 响应头。
- 消息开始。
- 文本开始、增量和结束。
- 模型完成。
- 错误事件。
- `[DONE]` 标记。

服务端把本次请求的消息作为 `originalMessages`，并使用 `crypto.randomUUID()` 生成助手回复编号，客户端不需要依赖自定义事件来关联消息。

服务端设置 `onError`，只把安全提示发送给客户端，不把 Provider 的原始错误、密钥或请求细节暴露出去。

### `src/planner.ts`

把 Agent 的判断拆成三层：

```text
模型理解自然语言
  → 程序检查关键条件与冲突
  → 回答、追问或生成结构化行程
```

Planner 本身只提取意图和条件。程序规则负责判断：

- 必须有目的地，以及日期或天数。
- 只有用户要求往返交通时才要求出发地。
- 只有用户明确限制预算时才要求预算金额。
- 人数、预算和偏好通常可以采用明示默认值。
- 日期冲突和地点歧义必须先澄清。

修改上一份行程时，`inheritPreviousRequirements` 用旧条件补齐本轮没有重复的字段，防止“预算改成 8000”丢掉目的地和天数。

系统提示词把模型限定为中文旅行助手：

- 讨论目的地、路线、预算和行程思路。
- 缺少关键信息时主动询问。
- 不声称有实时天气、酒店库存或地图预订能力。
- 输出适合移动端 Markdown 阅读的内容。

## 6. RN 标准流读取

### `lib/chat-api.ts`

只负责请求和标准流解析，不负责 Zustand 或界面。

请求时：

1. 接收当前 UI Message 历史。
2. 使用共享 Schema 校验请求。
3. 使用 `expo/fetch` 发送 `Accept: text/event-stream`。
4. 传入 `AbortSignal` 支持停止。

响应时：

1. 检查 HTTP 状态。
2. 使用 `parseJsonEventStream` 读取 SSE。
3. 使用 `uiMessageChunkSchema` 校验每个标准片段。
4. 使用 `readUIMessageStream` 还原生成中的助手消息。
5. 把每个完整快照交给 Hook。

移动端不再维护：

- NDJSON 行缓冲区。
- 自定义 `ChatStreamEvent`。
- 自定义 `messageId` 事件映射。
- 自己判断 `done` 事件。

流结束由 AI SDK 的完成事件和读取结束共同确定；异常由 HTTP 错误、SSE 解析错误或读取异常传给 Hook。

### `hooks/use-send-chat-message.ts`

负责一次发送动作：

1. 清理空白输入并防止并发发送。
2. 把当前本地消息转换成 UI Message。
3. 追加用户消息和助手占位消息。
4. 创建 `AbortController`。
5. 调用 `streamChat`。
6. 把 AI SDK 返回的完整助手 parts 写入 Zustand。
7. 文字和行程数据分别由对应组件渲染。
8. 成功、停止或失败后恢复可发送状态。

助手占位消息使用本地 ID；AI SDK 返回的服务端消息 ID只用于标准协议内部，页面不依赖自定义事件来关联消息。

### `stores/chat-store.ts`

保存：

```text
messages: ChatMessage[]
isStreaming: boolean
```

`ChatMessage` 保存完整 `parts`，不再保存一份容易与结构化数据失去同步的纯 `content`。

状态变化：

```text
thinking
  → 收到 UI Message 快照
streaming
  → AI SDK 流结束
completed
```

停止请求进入 `cancelled`，网络或模型错误进入 `error`。聊天记录只存在当前 App 会话中。

## 7. AI SDK 流协议知识点

### `streamText`

向模型发起连续文本生成，返回一个流结果对象。它本身不是 HTTP 响应。

### `toUIMessageStream`

接收 `streamText` 返回对象中的 `result.stream`，把模型流转换为 AI SDK UI Message Stream。错误提示也在这里配置。

### `createUIMessageStreamResponse`

把 UI Message Stream 转换为标准 SSE `Response`，并负责响应头和结束标记。它替代了 `result.toUIMessageStreamResponse()`。

### SSE

SSE 是建立在 HTTP 之上的服务端持续推送格式。它不是 WebSocket，当前 Hono 场景不需要额外网络层。

### UI Message Stream

UI Message Stream 不只传文字，还能表达：

- 文本片段。
- 推理内容。
- 工具输入。
- 工具结果。
- 来源和自定义数据。
- 错误和结束状态。

因此下一阶段加入 Tool Calling 时，不需要重新设计传输协议。

## 8. 完整数据流

```text
用户输入
  → ChatComposer
  → useSendChatMessage
  → 本地 ChatMessage 转 UIMessage
  → expo/fetch POST /chat
  → Hono CORS
  → chatRequestSchema
  → validateUIMessages
  → Planner 结构化提取
  → 服务端规则决策
  → streamText 或结构化 TripPlan
  → 文字或 data-trip-plan
  → createUIMessageStreamResponse
  → SSE
  → parseJsonEventStream
  → readUIMessageStream
  → Zustand
  → MessageRow
  → EnrichedMarkdownText 或 TripPlanCard
```

## 9. 测试

服务端 `src/app.test.ts` 通过 `createApp({ model })` 注入测试模型，不访问真实 OpenAI，覆盖：

- 健康检查。
- 空消息列表。
- 错误 UI Message。
- 未配置 OpenAI 密钥。
- 标准 SSE 响应头。
- AI SDK UI Message Chunk Schema。
- 文本开始、增量、结束和完成事件。
- Planner 只追问关键缺失项。
- 可选信息使用明确默认假设。
- 条件足够时返回合法 `data-trip-plan`。
- 多轮修改继承上一份行程条件。
- 预算、出发地和特殊人群的条件追问。
- 错误日期拦截。
- 模型错误的安全提示。

运行：

```bash
pnpm check
```

## 10. 主要依赖

| 依赖 | 当前作用 |
| --- | --- |
| Expo Router | 页面与 Tab |
| Zustand | 当前聊天状态 |
| `expo/fetch` | RN 流请求 |
| `ai` | AI SDK 核心、UI Message Stream、SSE 解析 |
| `@ai-sdk/openai` | OpenAI Provider |
| Hono | 服务端 HTTP 路由 |
| Zod | 请求外层运行时校验 |
| `@legendapp/list` | 键盘感知聊天列表 |
| `react-native-keyboard-controller` | 键盘同步 |
| `react-native-enriched-markdown` | 原生 Markdown |
| `@shopify/react-native-skia` | Thinking 动画 |
| `@lodev09/react-native-true-sheet` | 回复详情面板 |

## 11. 当前限制与下一步

当前限制：

1. 行程 Tab 仍然是占位页面。
2. 当前没有 Tool Calling。
3. 当前没有实时天气、地图或酒店数据。
4. 聊天记录退出 App 后丢失。
5. OpenAI 模式需要用户自行配置服务端密钥。

下一步：在不改变 UI Message Stream 的前提下，加入一个只读旅行工具，让结构化行程开始使用真实数据。

## 12. 推荐阅读顺序

1. `packages/shared/src/index.ts`
2. `apps/server/ai-todo-agent/src/model.ts`
3. `apps/server/ai-todo-agent/src/planner.ts`
4. `apps/server/ai-todo-agent/src/app.ts`
5. `apps/mobile/ai-todo-agent/lib/chat-api.ts`
6. `apps/mobile/ai-todo-agent/stores/chat-store.ts`
7. `apps/mobile/ai-todo-agent/hooks/use-send-chat-message.ts`
8. `MessageRow` 和 `TripPlanCard`
9. 当天学习日志
