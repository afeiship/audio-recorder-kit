# rslib + Rspress 重构（2026-12-16）

把 `audio-recorder-kit` 从 `tsup + bun test + happy-dom 注册器` 迁到本系列仓库统一的骨架：**rslib 单包构建（ESM + CJS + 单文件 d.ts）+ vitest + Rspress v2 文档站（`__site__`）+ PWA + GitHub Pages**。

## 1. 动机

| 旧 | 问题 |
| --- | --- |
| `tsup` 双入口 + UMD | 与其它仓库产物不一致；UMD 已无人用；`noExternal` 把 `js-audio-recorder` / `media-devices` 打进 bundle，体积与重复实例风险 |
| `bun test` + `@happy-dom/global-registrator` | CI 需要 bun；`mock.ts` 里 `FakeRecorder` 与 happy-dom 全局注册耦合 |
| `demo/index.html` | 纯静态、指 `../dist/index.esm.js`，换产物后立刻失效，也没法讲状态机 |
| 无 CI | 文档站只能本地看 |

目标产物形态与 `react-modal-hub` / `howler-audio-manager` 保持一致：单包、双入口、文档站带可交互 demo、push 即发 Pages。

## 2. 工程结构

```text
src/            index.ts（核心类）/ react.tsx（Provider + hooks）/ types.ts / errors.ts / shims.d.ts
__tests__/      index.spec.ts / react.spec.tsx / errors.spec.ts / mock.ts
__site__/       _meta.json / 6 个 mdx / _demos/ / public/（sw.js、manifest、icons）/ _pwa-update.tsx
scripts/        stamp.mjs（给 sw.js 写内容指纹）
.github/        workflows/deploy-docs.yml
rslib.config.ts rspress.config.ts vitest.config.mts vitest.setup.ts
```

## 3. 构建（rslib）

- 入口两个：`index: src/index.ts`、`react: src/react.tsx` → `dist/index.{mjs,cjs,d.ts}`、`dist/react.{mjs,cjs,d.ts}`
- `format: ['esm', 'cjs']`，包是 `"type": "module"`，所以 CJS 产物扩展名必须是 `.cjs`
- `dts` 只在 esm 项开，走 api-extractor 打成**单文件** d.ts；不开就是整棵 `dist/src/**`，不可用
- 运行时依赖 `js-audio-recorder` / `media-devices` 改为默认外部化（它们本来在 `dependencies` 里，消费者会自动装）；`react` / `react-dom` 为可选 peer
- **不再出 UMD**
- 注意：rslib 出 d.ts 时会把 `__tests__` 一起纳入程序，测试里的隐式 any 会直接打断构建 —— `tsconfig.build.json` 把测试排除，测试类型交给 `pnpm typecheck`

## 4. 测试（vitest）

- `bun:test` → `vitest`，`__tests__/mock.ts` 的 `FakeRecorder` 原样保留（它形状对齐底层 `Recorder`，注入点不变）
- `bunfig.toml` / `__tests__/happy-dom-setup.ts` 删除；`vitest.setup.ts` 只保留 `IS_REACT_ACT_ENVIRONMENT = true` 与 jest-dom
- 环境 jsdom（原来 happy-dom）：`File` / `Blob` / `URL.createObjectURL` 在 jsdom 下可用，`stop()` 的产物断言不需要 polyfill
- 迁移中只需两处显式类型：`onTimeUpdate: (d: number)`、`onWaveDataUpdate: (p: WavePayload)`

## 5. 顺手修的一个真 bug：自动停止的音频会丢

`_attachRecorderHooks` 在 `duration >= maxDuration` 时直接丢弃 `this.stop()` 返回的 `Promise<StopResult>`，而 `stop()` 已经把 state 改为 `stopped` —— 调用方再调 `stop()` 会得到 `INVALID_STATE`，**那段录音就永远拿不到了**。写 demo 时暴露出来的。

修法（向后兼容，不改任何现有签名语义）：

- `stop()` 把结果同时写进 `this._lastResult`；
- 新增只读 getter `get lastResult(): StopResult | null`；
- 自动停止分支先 `this.stop()`（同步段就会写好 `lastResult`），再同步触发 `onMaxReach()`，所以回调里 `recorder.lastResult` 立刻可用；
- `__tests__/index.spec.ts` 的 `maxDuration` 用例补一条 `expect(recorder.lastResult!.blob.size).toBeGreaterThan(0)`。

`onMaxReach` 仍是零参数、仍在停止时同步触发，老代码不用改。

## 6. 文档站（Rspress v2）

- `rspress.config.ts` 在仓库根，`root: __site__`；`base` 取 `DOC_BASE`（CI 里是 `/audio-recorder-kit/`）
- **不要给包名加 alias**：rspack 处理「包名 → src 源码」的别名会在 SSG 阶段 panic（`should be ESMExportImportedSpecifierDependency`），demo 一律用相对路径 `../../src`
- 6 页：`index` / `state-machine` / `waveform` / `permission` / `react` / `api`
- 5 个 demo：
  - `fake-demo`（首页）—— 注入 `FakeRecorder`，无需麦克风即可跑完整状态机与 6 秒自动停止，能回放合成 WAV
  - `live-demo`（状态机页）—— 真麦克风，失败时展示 `AudioRecorderError.code`
  - `waveform-demo`（波形页）—— 自己合成 1024 点数据，讲 `waveData / vol / duration` 的关系
  - `permission-demo`（权限页）—— `isSupported` / `checkPermission` / `mapDOMExceptionToErrorCode`
  - `react-demo`（React 页）—— Provider + 三个 hooks
- `_demos/stage.tsx` 的 `Stage` 用 `useMounted` 保证挂载后才渲染（库需要浏览器环境）；`_demos/demo.css` 由 `stage.tsx` 引入
- PWA：`public/sw.js` + `_pwa-update.tsx`（SW 不 `skipWaiting()`，由用户点更新），`scripts/stamp.mjs` 在构建后写入内容指纹

## 7. CI

`.github/workflows/deploy-docs.yml`：`pnpm install --frozen-lockfile` → `pnpm docs:build`（带 `DOC_BASE`）→ 上传 `doc_build` → `actions/deploy-pages`。仓库需先启用 Pages（`build_type: workflow`）。`pnpm-lock.yaml` 必须入库。

## 8. 迁移步骤

1. `git mv` 源码，删除 `tsup.config.ts` / `bunfig.toml` / `happy-dom-setup.ts`
2. 写 `package.json`（exports 双入口、scripts：`build` / `test` / `typecheck` / `docs:dev` / `docs:build` / `release`）
3. 写 `rslib.config.ts` / `tsconfig.build.json` / `vitest.config.mts` / `vitest.setup.ts`，跑通 `test` + `build`
4. 搭 `__site__` 骨架（`_meta.json`、PWA、`rspress.config.ts`、workflow）
5. 写 demo → 写 6 页 mdx → `pnpm docs:build`
6. 更新 README / llms.txt / CLAUDE.md，删掉旧的 `demo/index.html`
7. devDeps 的 React 升到 19（与 Rspress v2 的 `react-render-to-markdown` 对齐，否则 SSG-MD 阶段报 `Cannot read properties of undefined (reading 'S')`）
