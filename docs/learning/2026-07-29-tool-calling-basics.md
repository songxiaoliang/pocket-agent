# Tool Calling 入门与第一次 Mock 练习

## 学习目标

读完后，你应该能够解释：

- 模型为什么不能直接执行 JavaScript。
- Tool Call 和 Tool Result 有什么区别。
- `description`、`inputSchema`、`execute` 分别负责什么。
- 为什么工具执行完成后还可能继续调用模型。
- 为什么先用 Mock，再接真实模型。
- 为什么正式待办工具必须复用普通业务函数。

这一阶段只学习一个工具、一次执行和一次结果回传。不接 OpenAI，不修改 RN。

## 1. Tool Calling 不是模型执行函数

模型只会生成内容。所谓 Tool Calling，是模型生成一种特殊的结构化内容，表达：

```text
我想调用 getCurrentTime
参数是 { timeZone: "Asia/Shanghai" }
```

真正执行函数的是 Hono 服务端。

```text
用户
  → 模型
  → Tool Call
  → Hono 校验参数
  → Hono 执行普通函数
  → Tool Result
  → 模型
  → 最终回复
```

模型负责“选择什么动作”，程序负责“动作是否允许以及如何执行”。

## 2. 一个工具的四个部分

以 `getCurrentTime` 为例。

### 名称

```text
getCurrentTime
```

名称应该稳定、具体，使用动词表达行为。

### `description`

告诉模型什么时候使用：

```text
获取指定 IANA 时区的当前时间。用户询问现在几点或某地当前时间时使用。
```

它主要给模型看。说明模糊时，模型更容易选错工具。

### `inputSchema`

规定参数：

```text
timeZone: 非空 IANA 时区字符串
```

Schema 有两个作用：

- 把工具能力告诉模型。
- 在执行前校验模型生成的参数。

模型生成了 JSON，不代表 JSON 一定正确。

### `execute`

执行普通 TypeScript 业务函数，并返回可序列化结果：

```text
{
  timeZone,
  isoTime,
  displayTime
}
```

`execute` 运行在服务端，不能信任模型参数，也不能把密钥或数据库内部信息返回给模型。

## 3. AI SDK 7 中的对应关系

当前服务端已经安装 `ai`、`@ai-sdk/openai` 和 Zod。

第一轮会使用：

- `tool()`：定义工具。
- `inputSchema`：定义参数。
- `execute`：执行工具。
- `generateText()`：观察完整的调用步骤。
- `stepCountIs()`：限制最大步骤。
- `MockLanguageModelV3`：固定模型行为。

官方资料：

- [Tools and Tool Calling](https://ai-sdk.dev/docs/ai-sdk-core/tools-and-tool-calling)
- [Testing with Mock Models](https://ai-sdk.dev/docs/ai-sdk-core/testing)
- [Agent Loop Control](https://ai-sdk.dev/docs/agents/loop-control)

现在不使用 `ToolLoopAgent`。先看清单次调用和结果，再学习自动循环封装。

## 4. Tool Call、执行和 Tool Result

这三个步骤不要混为一谈。

### Tool Call

模型生成：

```text
toolName: getCurrentTime
input: { timeZone: "Asia/Shanghai" }
```

### 执行

AI SDK 校验参数并调用 `execute`。

### Tool Result

普通函数返回：

```text
{
  timeZone: "Asia/Shanghai",
  isoTime: "...",
  displayTime: "..."
}
```

模型需要再次看到 Tool Result，才能组织出“上海现在是……”这样的自然语言。

一次 Step 可能结束于 Tool Call；下一次 Step 才产生最终文字。

## 5. `toolChoice`

| 值 | 行为 | 适用场景 |
| --- | --- | --- |
| `auto` | 模型自行判断是否调用 | 正常聊天 |
| `required` | 必须调用某个工具 | 测试或强制结构化流程 |
| `none` | 禁止调用工具 | 只允许文字回答 |
| 指定工具 | 必须调用指定名称 | 单工具测试 |

第一次 Mock 练习可以指定工具，减少“模型为什么没选它”这一类干扰。接真实模型后再改为 `auto`。

## 6. 为什么需要步骤上限

工具结果会重新交给模型，模型可能继续调用另一个工具。如果没有限制，可能出现：

- 重复查询。
- 重复创建数据。
- 错误重试循环。
- 费用和响应时间不断增加。

项目最终规则是单次请求最多五步。第一个 Mock 练习只允许两步：

1. 产生并执行 `getCurrentTime`。
2. 根据结果生成最终文字。

## 7. 工具设计原则

### 一个工具只做一件事

推荐：

```text
createTodo
completeTodo
deleteTodo
```

不推荐：

```text
manageTodo(action, ...)
```

拆开后，描述、参数、权限和错误都更清楚。

### 查询和修改区别对待

查询通常可以直接执行。

创建、修改、完成和删除会产生副作用，需要考虑：

- 用户目标是否明确。
- 重复调用会不会重复写入。
- 是否需要确认。
- 是否有权限。
- 失败后是否能安全重试。

删除必须先确认。模型不能因为一句含糊的话直接删除数据。

### 工具不要包含全部业务逻辑

正确分层：

```text
createTodoTool
  → 校验模型参数
  → todoService.create()
  → 返回简化结果
```

普通 REST 接口和 Tool 应该复用同一个 `todoService`。否则会形成两套创建待办的规则。

### 返回小而明确的结果

工具结果只包含模型下一步需要的信息。不要直接返回数据库对象、内部错误堆栈或无关字段。

## 8. 错误分类

第一次就养成区分错误的习惯：

| 错误 | 示例 | 处理 |
| --- | --- | --- |
| 参数错误 | 缺少时区 | Schema 拒绝 |
| 业务错误 | 待办不存在 | 返回明确业务结果 |
| 目标含糊 | 两个“日报”待办 | 返回候选项，要求用户选择 |
| 需要确认 | 删除待办 | 暂不执行，返回确认信息 |
| 内部错误 | 数据库不可用 | 记录内部原因，对用户返回通用提示 |

不要让工具通过抛出一段模糊异常来代表所有失败。

## 9. 第一次 Mock 练习

### 练习范围

只修改 Hono 服务端，暂不连接 `/chat`，不修改 RN。

目标：

```text
固定的 Mock 模型
  → 调用 getCurrentTime
  → 工具执行
  → Mock 模型读取结果
  → 输出最终文字
```

### 你要创建的内容

建议拆成：

```text
src/tools/get-current-time.ts
src/tools/get-current-time.test.ts
src/tool-calling.mock.test.ts
```

职责：

- `get-current-time.ts`：参数 Schema、普通时间函数、Tool 定义。
- `get-current-time.test.ts`：测试普通函数和参数。
- `tool-calling.mock.test.ts`：测试 Tool Call → Tool Result → 最终文字。

### 实现顺序

#### 第一步：先写普通函数

输入：

```text
{ timeZone: string }
```

输出：

```text
{
  timeZone: string
  isoTime: string
  displayTime: string
}
```

要求：

- 不读取请求对象。
- 不依赖 RN。
- 时区非法时返回明确错误。
- 测试时允许注入固定的当前时间，避免结果随运行时间变化。

#### 第二步：包装成 Tool

使用 `tool()`：

- 写清 `description`。
- 用 Zod 定义 `inputSchema`。
- `execute` 只调用第一步的普通函数。

不要在 `execute` 里重新写时间逻辑。

#### 第三步：使用 Mock 模型

使用 `MockLanguageModelV3` 固定两次生成：

1. 第一次返回对 `getCurrentTime` 的 Tool Call。
2. 第二次返回包含工具结果的最终文字。

测试不应该访问互联网，也不需要 `OPENAI_API_KEY`。

#### 第四步：检查每一步

断言：

- 产生了一个 Tool Call。
- 工具名称正确。
- 输入为 `Asia/Shanghai`。
- 得到了一个 Tool Result。
- Tool Result 包含固定时间。
- 最终文字存在。
- 总步骤不超过两步。

### 完成标准

运行服务端测试后：

- 合法时区通过。
- 非法时区失败。
- 固定时间输出稳定。
- Mock Tool Call 被执行。
- Tool Result 被下一步使用。
- 没有真实模型请求。

## 10. 动手前的纸面练习

先不用写代码，回答下面问题：

1. 用户说“现在几点”，为什么模型自己回答不可靠？
2. `description` 写给谁看，`inputSchema` 又保护谁？
3. 如果模型传入 `Asia/Shangha`，错误应该在哪一步出现？
4. 为什么普通时间函数需要允许注入当前时间？
5. 为什么第一次练习不直接使用 `createTodo`？
6. 工具执行后为什么还需要第二次模型生成？
7. 如果工具被调用两次，会有什么风险？

能用自己的话回答后，再开始写第一步普通函数。

## 11. 完成后的讲解要求

你完成代码后，把下面内容发给我：

- 修改了哪些文件。
- 你理解的完整调用流程。
- 测试输出。
- 最不确定的一处实现。

我会先评审，不直接重写你的代码；通过后再进入待办共享格式和 SQLite。

