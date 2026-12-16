// React 19 起 act() 需要在测试环境显式声明；React 18 + RTL 同样依赖这个标记。
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

// jsdom 缺失的浏览器 API：RTL 的 render 与常见组件都会用到 matchMedia。
if (!globalThis.matchMedia) {
  globalThis.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof globalThis.matchMedia;
}
