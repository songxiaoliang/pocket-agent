# 2026-08-04：AI SDK 7 响应迁移与 OpenAI 直连

## 今天完成了什么

- 移除服务端运行时的本地 Mock 模型。
- 服务端统一从 `OPENAI_API_KEY` 创建 OpenAI 模型。
- 保留 `OPENAI_MODEL` 配置，默认使用 `gpt-5-mini`。
- 将已弃用的 `result.toUIMessageStreamResponse()` 改为 AI SDK 7 的顶层响应辅助方法。
- 保留 UI Message Stream、SSE、RN 解析和当前旅行聊天页面。
- 自动化测试继续通过注入测试模型验证协议，但不会访问真实 OpenAI。
- 在新 API 调用代码块上方补充学习型注释，说明输入、输出、职责和错误行为。

## 为什么要迁移

AI SDK 7 仍然支持 `streamText` 结果对象上的 `toUIMessageStreamResponse`，但该方法已经标记为弃用，未来版本会移除。

旧写法：

```text
streamText
  → result.toUIMessageStreamResponse()
```

当前写法：

```text
streamText
  → toUIMessageStream({ stream: result.stream })
  → createUIMessageStreamResponse({ stream })
```

新的写法把“模型流转换”和“HTTP Response 创建”拆开，后续可以继续组合工具事件、自定义数据和多步 Agent 流程。

## 代码入口

### 服务端模型

`apps/server/ai-todo-agent/src/model.ts`

- 读取 `OPENAI_API_KEY`。
- 使用 `createOpenAI` 创建 Provider。
- 读取 `OPENAI_MODEL`。
- 没有密钥时返回空模型，由路由返回配置错误。

### 服务端路由

`apps/server/ai-todo-agent/src/app.ts`

请求流程：

```text
UIMessage[]
  → validateUIMessages
  → convertToModelMessages
  → streamText(OpenAI)
  → toUIMessageStream
  → createUIMessageStreamResponse
  → SSE
```

`toUIMessageStream` 负责把模型流转换成 UI Message Chunk，并提供安全的错误文本；`createUIMessageStreamResponse` 负责返回标准 SSE Response。

### 移动端

`apps/mobile/ai-todo-agent/lib/chat-api.ts` 不需要改变：

- `expo/fetch` 继续发送请求。
- `parseJsonEventStream` 继续解析 SSE。
- `readUIMessageStream` 继续还原助手消息。
- Zustand 继续接收完整消息快照。

## 环境配置

复制服务端环境文件：

```bash
cp apps/server/ai-todo-agent/.env.example apps/server/ai-todo-agent/.env
```

填写：

```env
OPENAI_API_KEY=你的服务端密钥
OPENAI_MODEL=gpt-5-mini
```

OpenAI 密钥只能放在服务端，不能出现在移动端环境变量或客户端代码中。

## 测试边界

生产运行路径只使用 OpenAI。

自动化测试通过 `createApp({ model })` 注入测试模型，验证：

- 请求校验。
- SSE 响应头。
- UI Message Chunk 格式。
- 文本开始、增量、结束和完成事件。
- 模型错误的安全提示。

测试不读取真实密钥、不请求互联网，也不会消耗 OpenAI 额度。

## 验证结果

- 服务端类型检查通过。
- 服务端测试通过：7 个测试、0 个失败。
- 测试确认标准 SSE 响应头和 UI Message Chunk 都符合 AI SDK 格式。
- 无服务端密钥时，默认 `/chat` 返回 `503` 和配置提示。
- 源码中已没有调用 `result.toUIMessageStreamResponse()`。
- 当前环境没有配置真实 OpenAI 密钥，因此还没有进行真实模型人工验证。

## 下一步练习

在不改变 UI Message Stream 的情况下加入第一个只读旅行工具，例如“查询目的地基础信息”，观察工具输入、工具结果和最终文字如何沿同一条 SSE 流传递。
