/**
 * 地址栏的页面种类：首页、三个栏目目录、三种详情、找不到页面。
 * 这里只做“地址字符串 → 页面”的映射，不读取窗口、不保存跨页面状态。
 */
export type Route =
  | { view: 'home' }
  | { view: 'charts' }
  | { view: 'chart'; id: string }
  | { view: 'expressions' }
  | { view: 'group'; id: string }
  | { view: 'contexts' }
  | { view: 'context'; id: string }
  | { view: 'missing' };

/**
 * 多出来的路径段仍按原来的宽容规则忽略；转义写错时落到“找不到页面”，
 * 不让整个页面因为一个坏链接变成空白。
 */
export function parseHash(hash: string): Route {
  const raw = hash.replace(/^#\/?/, '');
  const [section, rawId] = raw.split('/');
  let id = '';
  if (rawId) {
    try {
      id = decodeURIComponent(rawId);
    } catch {
      return { view: 'missing' };
    }
  }
  if (section === 'charts') return id ? { view: 'chart', id } : { view: 'charts' };
  if (section === 'expressions') return id ? { view: 'group', id } : { view: 'expressions' };
  if (section === 'contexts') return id ? { view: 'context', id } : { view: 'contexts' };
  if (!section) return { view: 'home' };
  return { view: 'missing' };
}
