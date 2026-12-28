# 2026-07-29：RN 聊天页面与 Hono Mock 流

## 今天完成了什么

- 将移动端升级到 Expo 57。
- 使用 Development Build 运行原生依赖。
- 完成助手聊天页面、输入框、消息列表和详情面板。
- Hono 可以把 Mock Markdown 分段返回 RN。
- RN 可以显示思考、生成中、完成和失败状态。
- 用户可以停止正在读取的回复。
- 发送后的消息列表会按聊天产品常见方式停靠。
- Markdown 新增文字在流式过程中淡入。
- Android 完整构建、安装和实际发送验证通过。

当前仍然没有连接真实模型，也没有实现待办存储。

## 为什么先做 Mock 流

如果页面、网络、状态和模型同时接入，出错时很难快速判断问题在哪一层。

Mock 流先固定了这些条件：

- 服务端一定会返回数据。
- 数据内容可以预测。
- 不消耗模型额度。
- 可以稳定测试开始、文字片段和完成事件。

以后接入模型时，主要替换 Hono 产生文字的部分，RN 的大部分链路可以继续使用。

## 今天涉及的知识

### Expo Prebuild 与 Development Build

Expo Go 只包含预先打包好的原生模块。本项目使用 Liquid Glass、True Sheet、Skia、Keyboard Controller 和原生 Markdown，因此需要生成并编译自己的原生 App。

日常修改 TypeScript 页面不需要每次 Prebuild；只有原生依赖或原生配置变化时才需要重新生成和构建。

### 键盘感知聊天列表

普通列表只知道“显示数组”。聊天列表还需要处理：

- 输入框变高。
- 键盘打开和关闭。
- 用户向上查看历史消息。
- 新消息持续变高。
- 发送后把用户消息停在合适位置。

当前使用 `KeyboardAwareLegendList`，并组合：

- `anchoredEndSpace`
- `useKeyboardChatComposerInset`
- `useKeyboardScrollToEnd`
- `KeyboardStickyView`
- `KeyboardGestureArea`

### HTTP 流与 NDJSON

当前传输格式是一行一个 JSON：

```text
{"type":"start","messageId":"server-id"}
{"type":"text-delta","messageId":"server-id","text":"你好"}
{"type":"done","messageId":"server-id"}
```

选择它的原因：

- 比一次返回整个 JSON 更早显示文字。
- 比自定义二进制协议更容易调试。
- 每行都能独立校验。
- 现阶段不需要 WebSocket。

### `TextDecoder` 与缓冲区

网络返回的是字节，不是完整字符串。`TextDecoder` 负责解码，`buffer` 负责保留尚未形成完整一行的数据。

这是流式读取里最重要的细节之一：一次网络分块不等于一次业务事件。

### `AbortController`

发送时为本次请求创建 `AbortController`，停止按钮执行 `abort()`。同一个 `signal` 传给 Fetch 后，正在等待的数据读取会被终止。

当前需要后续改进：主动停止应该成为单独的“已停止”结果，而不是普通错误。

### Zustand

Zustand 保存跨组件共享的消息与生成状态。输入框中还没发送的文字仍保留在组件本地，因为其他组件不需要它。

判断状态放在哪里的原则：

- 只有一个组件使用：优先组件内部状态。
- 多个相距较远的组件共同使用：考虑 Store。
- 来自服务端并需要缓存刷新：后续优先 React Query。

### Zod

TypeScript 只能在开发和编译时检查类型，无法保证手机真正收到的数据合法。Zod 会在运行时检查请求和每一条事件。

共享 Schema 同时解决：

- 两端格式一致。
- 错误数据尽早失败。
- 类型不重复维护。

### 原生 Markdown

助手回复使用 `react-native-enriched-markdown`，不是 WebView。生成期间打开 `streamingAnimation`，只让新增内容淡入；完成后关闭，避免每次渲染整段内容都重新动画。

### 平台降级

液态玻璃只在支持的平台生效。`GlassSurface` 把能力判断集中起来，不支持时使用普通深色表面。

这是一种常见设计：业务组件依赖统一外观组件，而不是到处判断系统版本。

## 代码阅读练习

### 练习一：手画发送流程

不要看工程导读，尝试画出：

```text
点击发送
  → ?
  → ?
  → Hono
  → ?
  → 页面更新
```

然后对照工程导读的“完整数据流”。

### 练习二：追踪第一段文字

从服务端的 `writer.write()` 开始，找到这段文字依次经过：

- 哪个 Schema。
- 哪个 Reader。
- 哪个回调。
- 哪个 Store 方法。
- 哪个组件。

### 练习三：解释停止按钮

回答：

1. `AbortController` 保存在哪里？
2. 为什么不能每次组件渲染都创建新的 Controller？
3. 停止后为什么 `finally` 仍然会执行？
4. 当前为什么会显示错误？

## 自测问题

1. 为什么当前场景不需要 WebSocket？
2. 为什么不能把一次 `reader.read()` 当成一个完整 JSON？
3. 为什么消息使用 Zustand，而输入文字使用 `useState`？
4. 为什么需要共享 Schema？
5. `thinking` 和 `streaming` 的分界点是什么？
6. 为什么 RN 不应该保存 OpenAI 密钥？

## 当前遗留问题

- 健康状态仍是固定文字。
- 主动取消与网络失败没有区分。
- `start.messageId` 没有用于本地消息。
- 缺少响应异常结束保护。
- 缺少重试。
- 待办页仍是占位内容。

这些问题已经记录，但不在学习 Tool Calling 前一起修改，避免一次引入过多变量。

## 下一步

先阅读 [Tool Calling 入门](./2026-07-29-tool-calling-basics.md)，完成其中的纸面练习。第一段代码将由你实现一个服务端 Mock 工具，不连接真实模型。

