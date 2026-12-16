import { readFileSync } from 'node:fs';
import * as path from 'node:path';
import { pluginReact } from '@rsbuild/plugin-react';
import { defineConfig } from '@rslib/core';

const pkg = JSON.parse(readFileSync(path.join(process.cwd(), 'package.json'), 'utf8'));

// lib 级 banner：js 与 dts 各注入一次，替代原 tsup 默认行为。
const BANNER = [
  '/*!',
  ` * name: ${pkg.name}`,
  ` * description: ${pkg.description}`,
  ` * version: ${pkg.version}`,
  ' */',
].join('\n');

export default defineConfig({
  plugins: [pluginReact()],
  source: {
    entry: {
      // 两个入口：核心类 + React 绑定（对应 exports 里的 "." 与 "./react"）
      index: './src/index.ts',
      react: './src/react.tsx',
    },
  },
  banner: { js: BANNER, dts: BANNER },
  output: {
    target: 'web',
    sourceMap: true,
    // 库产物不压缩，方便排查
    minify: false,
  },
  lib: [
    {
      format: 'esm',
      // 声明文件用 api-extractor 打包，范围由 tsconfig.build.json 限定
      dts: { bundle: { tsconfigPath: './tsconfig.build.json' } },
      output: { filename: { js: '[name].mjs' } },
    },
    {
      format: 'cjs',
      // 声明文件两种格式共用同一批 .d.ts，只在 esm 项生成
      dts: false,
      // 包是 "type": "module"，cjs 产物必须用 .cjs 后缀
      output: { filename: { js: '[name].cjs' } },
    },
  ],
});
