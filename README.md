# Pocket Agent

这是一个用 Expo、React Native、Hono 和 AI SDK 学习构建的单用户 AI 旅行助手。

当前已经完成：

- 原生聊天页面和键盘感知消息列表。
- Hono 服务端。
- AI SDK UI Message Stream 标准 SSE 链路。
- OpenAI Provider 流式回复。
- 中文旅行助手系统提示词。
- Planner 意图识别、条件提取和程序规则决策。
- 目的地与日期/天数满足后直接生成结构化行程草案。
- RN 每日行程、预算、假设和提示卡片。
- 当前会话历史随请求发送，服务端不保存聊天记录。

## 文档

- [工程导读](./docs/PROJECT_GUIDE.md)：当前 RN、共享模块、Hono 和 AI SDK 的结构与数据流。
- [2026-08-04：AI SDK 7 与 OpenAI 迁移](./docs/learning/2026-08-04-ai-sdk-7-openai-migration.md)：弃用 API 调整、OpenAI 配置和测试边界。
- [2026-08-05：Planner 与结构化行程](./docs/learning/2026-08-05-agent-planner-and-trip-plan.md)：需求判断、默认假设、结构化生成和 RN 卡片。
- [2026-08-03：AI SDK UI Message Stream（历史）](./docs/learning/2026-08-03-ai-sdk-ui-message-stream.md)：标准流协议的初版学习记录。
- [RN 聊天页面与 Mock 流历史记录](./docs/learning/2026-07-29-chat-streaming.md)：最初的页面和自定义流实现，作为历史学习资料保留。
- [Tool Calling 入门](./docs/learning/2026-07-29-tool-calling-basics.md)：下一阶段工具调用学习材料。
- [Xcode 16.1 兼容记录](./docs/learning/2026-07-31-expo54-xcode16-compatibility.md)：当前原生运行环境说明。
- [文档索引](./docs/README.md)：阅读顺序和维护规则。

## 工程结构

```text
apps/mobile/ai-todo-agent
  React Native 页面、消息状态、SSE 读取

apps/server/ai-todo-agent
  Hono 路由、AI SDK、模型配置和系统提示词

packages/shared
  移动端与服务端共用的请求格式和 UI Message 类型
```

目录名称暂时保留历史的 `ai-todo-agent`，产品和界面已经按 AI Travel 维护。

## 环境要求

- Node.js 22.13 或更高版本
- pnpm 9.15
- Bun
- iOS：Xcode 16.1 与 iOS 18 Simulator
- Android：Android Studio 与 Android Emulator

移动端使用 Expo 54、React Native 0.81.5 和 React 19.1，采用 Prebuild 与 Development Build，不使用 Expo Go。

## 首次运行

### 安装依赖

```bash
pnpm install
```

### 配置移动端服务地址

```bash
cp apps/mobile/ai-todo-agent/.env.example apps/mobile/ai-todo-agent/.env.local
```

模拟器可以使用：

```env
EXPO_PUBLIC_API_URL=http://127.0.0.1:3000
```

真机需要换成电脑局域网地址。

### 配置服务端模型

```bash
cp apps/server/ai-todo-agent/.env.example apps/server/ai-todo-agent/.env
```

```env
OPENAI_API_KEY=你的服务端密钥
OPENAI_MODEL=gpt-5-mini
```

OpenAI 密钥只能放在服务端 `.env`，不能写进移动端 `.env.local`。
如果没有配置密钥，服务端会返回清楚的配置错误，不会启动任何本地替代模型。

### 启动

```bash
pnpm dev:server
pnpm dev:mobile
```

第一次运行或原生依赖变化时：

```bash
pnpm prebuild:mobile
pnpm ios
```

## 当前聊天数据流

```text
ChatComposer
  → useSendChatMessage
  → 当前消息转换为 UIMessage
  → expo/fetch POST /chat
  → Hono 校验 UIMessage
  → Planner 提取意图和条件
  → 服务端判断回答、追问或生成
  → streamText 或 Output.object
  → 文字片段或 trip-plan 数据片段
  → createUIMessageStreamResponse
  → SSE
  → parseJsonEventStream
  → readUIMessageStream
  → Zustand
  → MessageRow
  → EnrichedMarkdownText
```

服务端不再自己包装 `start / text-delta / done / error`，而是使用 AI SDK 的标准 UI Message Stream。它已经为后续 Tool Calling 预留了工具输入、工具结果和错误事件。

## 当前接口

| 请求 | 用途 |
| --- | --- |
| `GET /health` | 检查服务端是否可用 |
| `POST /chat` | 接收 UI Message 历史并返回标准 SSE 回复 |

`POST /chat` 请求包含：

- `messages`：当前会话的 UI Message 数组。
- `timeZone`：手机当前时区。

## 常用命令

```bash
pnpm dev:server
pnpm dev:mobile
pnpm prebuild:mobile
pnpm ios
pnpm android
pnpm check
```

`pnpm check` 会依次运行移动端 lint、所有项目类型检查和服务端测试。

## 当前依赖职责

| 库 | 用途 |
| --- | --- |
| Expo Router | 页面和 Tab 导航 |
| `KeyboardAwareLegendList` | 键盘感知的聊天列表 |
| `react-native-keyboard-controller` | 键盘动画和输入区同步 |
| Zustand | 当前会话消息状态 |
| `expo/fetch` | RN 读取服务端 SSE |
| `ai` | `streamText`、UI Message Stream 和客户端解析 |
| `@ai-sdk/openai` | 服务端 OpenAI Provider |
| Hono | 服务端路由和 CORS |
| Zod | 请求外层格式校验 |
| `react-native-enriched-markdown` | 原生 Markdown 显示 |
| `@shopify/react-native-skia` | Thinking 扫光动画 |
| `@lodev09/react-native-true-sheet` | 回复详情面板 |

## 当前范围

已经完成标准流式聊天和结构化行程草案，但尚未加入：

- Tool Calling
- 天气、地图、酒店等外部数据
- 数据库和登录
- 系统通知

下一阶段可以在当前 UI Message Stream 上加入第一个只读旅行工具。
