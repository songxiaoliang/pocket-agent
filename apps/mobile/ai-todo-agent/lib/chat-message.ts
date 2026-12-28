import type { TravelUIMessage } from '@pocket-agent/shared';

/**
 * UIMessage 可以同时包含文字、行程数据和未来的工具状态。
 * Markdown 与详情面板只需要文字，因此统一通过这个纯函数提取，避免不同组件各自
 * 拼接后出现顺序或过滤规则不一致。行程卡片仍直接读取原始 parts，不会在这里丢失。
 */
export function getUIMessageText(message: Pick<TravelUIMessage, 'parts'>) {
  return message.parts
    .filter((part): part is Extract<TravelUIMessage['parts'][number], { type: 'text' }> => {
      return part.type === 'text';
    })
    .map((part) => part.text)
    .join('');
}
