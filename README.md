# Pocket Agent

这是一个用 Expo 与 Hono 实现的单用户 AI 待办助手练习项目。

当前完成了原生聊天页面和本地流式链路。用户在 App 中发送消息后，Hono 会把模拟回复分段返回，页面边接收边显示。现在还没有连接任何 AI 模型，也没有实现待办数据存储。

## 当前已完成

- “助手”和“待办”两个主页面。
- Hono 服务连接状态。
- 消息发送、取消、失败提示和连续显示。
- 长消息列表与键盘跟随输入框。
- Markdown 回复显示。
- 思考中的动画。
- 点击助手回复打开原生底部详情面板。
- iOS 液态玻璃输入区；旧系统自动使用相近的备用样式。
- 手机时区随聊天请求发送给服务端。
- 移动端和服务端共用一份消息格式与校验规则。

## 为什么不用 Expo Go

项目使用了多项 Expo Go 没有内置的原生能力，因此采用 Development Build，并由 Expo Prebuild 生成 iOS 和 Android 工程。

第一次安装或原生依赖有变化时，需要重新执行 Prebuild 和原生构建。平时只修改页面代码时，直接启动开发服务即可。

## 环境要求

- Node.js 22 或更高版本
- pnpm 9
- Bun
- iOS：Xcode 与 iOS Simulator
- Android：Android Studio 与 Android Emulator

`@callstack/liquid-glass` 的完整液态玻璃效果需要 iOS 26 和 Xcode 26。较旧系统仍能运行，只会显示备用外观。

## 首次运行

1. 安装依赖：

   ```bash
   pnpm install
   ```

2. 复制移动端环境配置：

   ```bash
   cp apps/mobile/ai-todo-agent/.env.example apps/mobile/ai-todo-agent/.env.local
   ```

3. 设置服务端地址。

   iOS Simulator 或 Android Emulator 可先使用：

   ```env
   EXPO_PUBLIC_API_URL=http://127.0.0.1:3000
   ```

   真机必须把 `127.0.0.1` 换成电脑的局域网地址，并让手机与电脑连接同一个网络：

   ```env
   EXPO_PUBLIC_API_URL=http://192.168.1.10:3000
   ```

4. 启动 Hono：

   ```bash
   pnpm dev:server
   ```

5. 第一次生成并安装原生 App：

   ```bash
   pnpm prebuild:mobile
   pnpm ios
   ```

   Android 使用：

   ```bash
   pnpm android
   ```

6. 原生 App 已经安装后，日常开发只需：

   ```bash
   pnpm dev:mobile
   ```

## 常用命令

```bash
pnpm dev:server
pnpm dev:mobile
pnpm prebuild:mobile
pnpm ios
pnpm android
pnpm check
```

`pnpm check` 会依次检查页面规范、类型和服务端测试。

## 当前页面使用的库

| 库 | 当前用途 |
| --- | --- |
| `@legendapp/list` | 显示聊天消息，支撑长列表和连续更新 |
| `react-native-keyboard-controller` | 让输入区跟随系统键盘 |
| `react-native-reanimated` | 驱动思考状态动画 |
| `react-native-enriched-markdown` | 显示标题、列表、粗体、代码等回复格式 |
| `@shopify/react-native-skia` | 绘制思考中的渐变动画 |
| `@callstack/liquid-glass` | 绘制输入区的原生液态玻璃背景 |
| `@lodev09/react-native-true-sheet` | 点击回复后展示原生底部详情面板 |
| `zustand` | 管理当前聊天和生成状态 |
| `@tanstack/react-query` | 管理服务连接状态，后续管理待办数据 |
| `ky` | 普通接口请求 |
| `zod` | 校验移动端与服务端之间的数据 |

用户口中的 `react-native-true-sheet`，目前发布到 npm 的包名是 `@lodev09/react-native-true-sheet`。

## 聊天链路

```text
输入消息
  → App 携带手机时区请求 POST /chat
  → Hono 校验消息
  → Hono 逐段返回模拟 Markdown
  → App 持续追加到同一条助手回复
  → 回复结束，可点击打开详情
```

当前使用普通 HTTP 流，不需要 WebSocket，也不需要 Nitro 网络层。待以后接入真实模型并在真机上发现明确的性能问题，再评估是否增加额外网络方案。

## 当前接口

| 请求 | 用途 |
| --- | --- |
| `GET /health` | 检查 Hono 是否在线 |
| `POST /chat` | 发送消息并接收分段回复 |

`POST /chat` 返回按行分隔的事件，依次包含开始、文字片段、完成或错误。移动端会逐行读取并校验，遇到不完整数据时保留到下一次读取。

## 下一步

当前阶段只验证了 RN 页面与 Hono 流式链路。建议接下来按原计划继续：

1. 定义待办格式。
2. 使用 SQLite 保存待办。
3. 完成普通待办接口。
4. 完成不依赖 AI 的待办页面。
5. 最后再接入真实模型与待办操作能力。
