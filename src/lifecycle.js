/**
 * 统一 DOM/Window 事件生命周期作用域（基于 AbortController），
 * 确保秘境卸载、面板销毁或页面退出时一键清空全部监听器，彻底杜绝内存与回调泄漏。
 */
export function createEventScope() {
  const controller = new AbortController();
  const { signal } = controller;

  function on(target, type, listener, options) {
    if (!target || typeof target.addEventListener !== 'function') return;
    if (options && typeof options === 'object') {
      target.addEventListener(type, listener, { ...options, signal });
    } else if (typeof options === 'boolean') {
      target.addEventListener(type, listener, { capture: options, signal });
    } else {
      target.addEventListener(type, listener, { signal });
    }
  }

  return {
    signal,
    on,
    dispose() {
      if (!signal.aborted) controller.abort();
    },
  };
}
