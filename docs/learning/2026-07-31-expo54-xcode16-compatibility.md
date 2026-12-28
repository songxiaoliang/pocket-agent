# 2026-07-31：Xcode 16.1 兼容降级与 iOS 运行验证

## 今天完成了什么

目标是在不升级本机 Xcode 16.1 的前提下，让当前 RN 聊天应用真正运行起来。

完成内容：

1. 将移动端从 Expo 57 降到 Expo 54。
2. 将 React Native 调整为 0.81.5，React 调整为 19.1。
3. 将 Expo 相关原生依赖对齐到 Expo 54 支持的版本。
4. 保留 `KeyboardAwareLegendList`、Enriched Markdown、True Sheet 和 Skia。
5. 移除当前 Xcode 无法编译的 `@callstack/liquid-glass`，保留统一的
   `GlassSurface` 备用外观。
6. 关闭 Markdown 中暂时用不到的 LaTeX 数学公式原生模块。
7. 将 Keyboard Controller 调整为 `KeyboardAwareLegendList` 要求的最低版本
   1.21.7。
8. 重新生成 iOS 工程、安装原生依赖、完成编译，并安装到 iPhone 16 Pro
   模拟器。

## 为什么需要这样处理

Expo、React Native、Xcode 和原生库不是四个互不相关的版本。

原生构建时，真正参与编译的是一整套组合：

```text
Xcode
  → Expo SDK
  → React Native
  → 第三方原生库
  → iOS App
```

Expo 57 和 Liquid Glass 使用了当前 Xcode 16.1 不具备的能力。只改其中一个
包的版本无法解决问题，所以需要先选择 Xcode 16.1 能支持的 Expo 基线，再
让其余依赖围绕这条基线对齐。

## 本次保留与暂缓的能力

### 保留

- `KeyboardAwareLegendList` 消息列表和发送停靠。
- 键盘跟随与交互式收起。
- 原生 Markdown 和流式文字动画。
- True Sheet 消息详情。
- Skia “Thinking” 扫光。
- Hono Mock 流和手机时区。

### 暂缓

- 系统原生 Liquid Glass。
- Markdown 中的 LaTeX 数学公式。

这两项都不是当前 Todo Agent 聊天主链路的必要能力。关闭它们不会影响普通
Markdown、消息发送或后续 Tool Calling 学习。

## 遇到的两个问题

### 1. RaTeX 重复链接

Enriched Markdown 默认开启数学公式能力。它会引入 RaTeX，而当前静态链接
方式会把相同内容放入应用两次，最终编译失败。

处理方式：

- 在 Expo 配置中关闭 Enriched Markdown 的数学公式原生模块。
- 在两个 Markdown 组件中关闭公式解析。

结果是标题、列表、粗体、代码和链接仍然可用，只是不渲染 LaTeX。

### 2. KeyboardAwareLegendList 运行时报错

Expo 54 默认建议的 Keyboard Controller 是 1.18.5，但当前
`KeyboardAwareLegendList` 需要至少 1.21.7。旧版本没有它依赖的聊天滚动
组件，所以页面中的列表会变成空组件。

处理方式是把这一项调整到 1.21.7，并重新同步 iOS 原生依赖。这个组合随后
通过了完整编译和模拟器运行验证。

## 代码入口

| 文件 | 本次变化 |
| --- | --- |
| `apps/mobile/ai-todo-agent/package.json` | Expo 54 原生依赖基线 |
| `apps/mobile/ai-todo-agent/app.json` | 关闭 Markdown 数学公式原生模块 |
| `components/chat/glass-surface.tsx` | Xcode 16.1 可运行的玻璃备用外观 |
| `components/chat/message-row.tsx` | 关闭消息行的公式解析 |
| `components/chat/message-detail-sheet.tsx` | 关闭详情页的公式解析 |
| `components/haptic-tab.tsx` | 使用公开的导航组件入口 |

## 实际验证结果

- 依赖版本检查通过。
- Expo 工程检查 18 项全部通过。
- 页面规范检查通过。
- 移动端、共享模块和服务端类型检查通过。
- Hono 自动测试 3 项全部通过。
- iOS 原生依赖安装成功，共 106 项。
- Xcode 16.1 完整编译成功。
- App 成功安装到 iOS 18.1 的 iPhone 16 Pro 模拟器。
- App 成功打开，首页、欢迎消息、输入框、底部导航正常显示。
- 页面显示 “Hono 已连接”。
- 清空页面缓存后，控制台没有新的运行错误。

## 当前运行方式

首次或原生依赖变化后：

```bash
pnpm install
pnpm prebuild:mobile
pnpm ios
```

原生 App 已经安装后，日常启动：

```bash
pnpm dev:server
pnpm dev:mobile
```

## 遗留问题

1. Liquid Glass 等升级 Xcode 26 后再恢复。
2. 如果未来真的需要公式回复，再单独验证动态链接方式。
3. 顶部连接状态目前仍是固定文案，需要后续接入真实健康检查状态。

## 下一步练习

先阅读现有 Tool Calling 入门文档，再从一个不修改数据的 Mock Tool 开始。
不要直接跳到删除或批量修改待办。
