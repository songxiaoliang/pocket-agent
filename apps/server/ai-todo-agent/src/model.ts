import { createOpenAI } from '@ai-sdk/openai';
import type { LanguageModel } from 'ai';

const defaultModelId = 'gpt-5-mini';

export function getConfiguredModel(): LanguageModel | null {
  const apiKey = Bun.env.OPENAI_API_KEY?.trim();

  if (!apiKey) {
    return null;
  }

  /**
   * createOpenAI 创建一个只在服务端使用的 OpenAI Provider。
   * apiKey 不会进入聊天请求体或移动端安装包；Provider 会在真正调用模型时
   * 使用它完成鉴权。这里显式传入密钥，也便于缺少配置时提前返回清楚的错误。
   */
  const provider = createOpenAI({ apiKey });
  const modelId = Bun.env.OPENAI_MODEL?.trim() || defaultModelId;

  /**
   * Provider 本身不是模型。调用 provider(modelId) 后才得到 streamText 可使用的
   * LanguageModel；模型名放在环境变量中，因此以后更换模型无需修改业务代码。
   */
  return provider(modelId);
}
