import * as path from 'node:path';
import { defineConfig } from '@rspress/core';

const BASE = process.env.DOC_BASE || '/';
// 配置文件在仓库根，文档源（mdx / 静态资源 / PWA 组件）仍在 __site__/
const SITE_ROOT = path.join(__dirname, '__site__');

export default defineConfig({
  root: SITE_ROOT,
  title: 'audio-recorder-kit',
  description: 'Browser audio recorder with realtime waveform callback.',
  lang: 'zh',
  base: BASE,
  head: [
    ['link', { rel: 'manifest', href: `${BASE}manifest.webmanifest` }],
    ['link', { rel: 'icon', type: 'image/png', href: `${BASE}icon-192.png` }],
    ['link', { rel: 'apple-touch-icon', href: `${BASE}icon-192.png` }],
    ['meta', { name: 'theme-color', content: '#0b1020' }],
    ['meta', { name: 'mobile-web-app-capable', content: 'yes' }],
    ['meta', { name: 'apple-mobile-web-app-capable', content: 'yes' }],
    ['meta', { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' }],
    ['meta', { name: 'apple-mobile-web-app-title', content: 'audio-recorder-kit' }],
  ],
  globalUIComponents: [path.join(SITE_ROOT, '_pwa-update.tsx')],
  builderConfig: {
    source: {
      define: {
        __DOC_BASE__: JSON.stringify(BASE),
      },
    },
    // 不要给包名加 alias：rspack 处理「包名 -> src 源码」时会在 SSG 阶段 panic，
    // demo 直接用相对路径 ../../src 引源码。
  },
  themeConfig: {
    socialLinks: [
      {
        icon: 'github',
        mode: 'link',
        content: 'https://github.com/afeiship/audio-recorder-kit',
      },
    ],
  },
});
