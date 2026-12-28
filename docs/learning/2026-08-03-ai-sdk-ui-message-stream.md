# 2026-08-03：AI SDK UI Message Stream 与 AI Travel 聊天

> 历史记录：本篇包含本地 Mock 运行方式。当前运行时已改为直接连接 OpenAI，最新实现和配置请以 [2026-08-04 学习记录](./2026-08-04-ai-sdk-7-openai-migration.md) 为准。

## 今天完成了什么

- 把聊天请求从单条 `message` 改成标准 UI Message 历史。
- 删除自定义 `start / text-delta / done / error` NDJSON 协议。
- 服务端使用 `streamText` 生成模型回复。
- 使用 `toUIMessageStreamResponse` 返回 AI SDK 标准 SSE。
- RN 使用 `expo/fetch` 读取 SSE。
- 使用 `parseJsonEventStream` 和 `readUIMessageStream` 还原生成中的助手消息。
- 当前会话历史会随请求发送，服务端不保存历史。
- 增加本地 AI SDK 测试模型，默认不需要 OpenAI 密钥即可运行。
- 增加 OpenAI 模式和服务端密钥配置。
- 将欢迎语、输入提示和占位 Tab 调整为 AI Travel 语境。
- 为停止请求增加 `cancelled` 状态。

## 为什么从自定义 NDJSON 改成 UI Message Stream

之前的协议由项目自己定义：

```text
start
text-delta
done
error
```

它可以工作，但服务端需要自己遍历模型流，再把每段文字包装成 JSON。后续加入 Tool Calling 时，还需要继续设计工具事件。

AI SDK 的 UI Message Stream 已经定义了聊天界面需要的标准事件，并且可以表达：

- 文本开始、增量和结束。
- 回复完成。
- 工具输入和工具结果。
- 错误。
- 自定义数据。

因此现在直接使用标准协议，后续添加旅行工具时不会重新设计网络层。

## 核心知识点

### `streamText`

`streamText` 向模型发起连续生成，返回的是一个流结果对象。它不是普通的 JSON，也不是已经准备好的 HTTP Response。

服务端还需要选择一种方式把结果发送给客户端。聊天场景使用：

```text
streamText
  → toUIMessageStreamResponse
  → SSE
```

### UI Message

UI Message 是 AI SDK 面向界面使用的消息格式：

```text
{
  id,
  role,
  parts: [{ type: 'text', text }]
}
```

它与模型实际需要的 Model Message 不完全相同，所以服务端要调用 `convertToModelMessages`。

### `toUIMessageStreamResponse`

这个方法负责把 AI SDK 的流转换成 SSE Response，并自动处理标准事件和结束标记。Hono 直接返回这个 Response，不需要自己使用 `hono/streaming` 写事件。

### SSE

SSE 建立在 HTTP 之上，适合“客户端发起一次请求，服务端持续返回数据”的聊天场景。当前不需要 WebSocket 或 Nitro。

### `parseJsonEventStream`

RN 收到的是字节流。这个方法负责读取 SSE 中的 JSON 事件，并输出解析结果。

### `readUIMessageStream`

它把多个 UI Message Chunk 合并成正在生成的助手消息快照。移动端不需要自己拼接文字增量，只需要读取每次快照并更新页面状态。

## 代码入口

### 服务端

- `apps/server/ai-todo-agent/src/model.ts`
  - 选择 Mock 或 OpenAI 模型。
  - 默认 `AI_MODE=mock`。
  - `AI_MODE=openai` 时读取 `OPENAI_API_KEY` 和 `OPENAI_MODEL`。

- `apps/server/ai-todo-agent/src/app.ts`
  - 校验聊天请求。
  - 调用 `validateUIMessages`。
  - 调用 `convertToModelMessages`。
  - 调用 `streamText`。
  - 返回标准 UI Message Stream。

- `apps/server/ai-todo-agent/src/app.test.ts`
  - 使用 `MockLanguageModelV4` 测试流协议。
  - 不访问真实 OpenAI。

### 移动端

- `apps/mobile/ai-todo-agent/lib/chat-api.ts`
  - 使用 `expo/fetch` 发起请求。
  - 解析 SSE。
  - 还原 UI Message。
  - 把消息快照交给 Hook。

- `apps/mobile/ai-todo-agent/hooks/use-send-chat-message.ts`
  - 把本地聊天消息转换为 UI Message。
  - 发送当前会话历史。
  - 把 AI SDK 的助手快照写入 Zustand。

- `apps/mobile/ai-todo-agent/stores/chat-store.ts`
  - 保存 thinking、streaming、completed、cancelled 和 error 状态。

## 模型模式

复制服务端环境文件：

```bash
cp apps/server/ai-todo-agent/.env.example apps/server/ai-todo-agent/.env
```

阶段 A：

```env
AI_MODE=mock
```

阶段 B：

```env
AI_MODE=openai
OPENAI_API_KEY=你的密钥
OPENAI_MODEL=gpt-5-mini
```

OpenAI 密钥只允许出现在服务端，移动端不需要也不能读取。

## 验证结果

- 服务端类型检查通过。
- 服务端测试通过：7 个测试、0 个失败。
- 共享模块类型检查通过。
- 移动端类型检查通过。
- Expo iOS JavaScript bundle 导出通过，确认 `ai` 客户端解析依赖可以被 Metro 打包。
- 使用默认 Mock 模式通过 Hono `app.request` 验证，响应状态为 `200`，包含标准 `[DONE]` 结束标记。
- 测试确认标准 SSE 事件能够通过 `uiMessageChunkSchema` 校验。
- 测试确认模型错误不会把底层错误内容返回给客户端。

完整检查命令：

```bash
pnpm check
```

## 当前遗留问题

- 还没有在 iOS 模拟器里重新编译包含 `ai` 移动端依赖的 Development Build；本次已先完成 Metro JavaScript bundle 验证。
- 还没有使用真实 OpenAI 密钥进行人工验证。
- 行程 Tab 仍然是占位页面。
- 还没有 Tool Calling。
- SSE 连接断开后的重连还没有实现。

## 学习练习

1. 从 `use-send-chat-message.ts` 追踪一次请求如何变成 `UIMessage[]`。
2. 对照 `app.ts` 解释为什么要先调用 `validateUIMessages`，再调用 `convertToModelMessages`。
3. 找出 `toUIMessageStreamResponse` 替代了上一阶段哪些自定义代码。
4. 解释为什么服务端返回的是 SSE，而不是普通 JSON。
5. 发送下面两条问题，观察当前 Mock 模式的完整流式效果：

```text
我计划国庆从上海去云南 7 天，预算 6000 元，怎么安排？
```

```text
我带一个三岁孩子去成都玩 4 天，行程不要太累。
```

下一步是在不改变 UI Message Stream 的前提下加入第一个只读旅行工具。
