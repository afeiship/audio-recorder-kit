# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目定位

`@jswork/audio-recorder-kit` 是一个已发布的 NPM 库：浏览器录音的**状态机封装**。仓库根即库本体，**没有 workspace 子包**；构建用 rslib，文档站用 Rspress v2，测试用 vitest。

核心边界：只管「环境探测 / 状态机 / 计时 / 波形回调 / 产物生成 / 资源清理」，不提供 UI，不碰上传与评测。

## 常用命令

- `pnpm typecheck` — TypeScript 类型检查（含 `__tests__`）
- `pnpm test` — vitest（jsdom + Testing Library），不是 bun test
- `pnpm build` — rslib 构建（`dist/index.*` + `dist/react.*`，ESM + CJS + 单文件 d.ts）
- `pnpm docs:dev` — Rspress 文档站（本地预览 demo）
- `pnpm docs:build` — 构建到 `doc_build/`，再由 `scripts/stamp.mjs` 写 SW 指纹
- `pnpm release` — release-it（用户自己执行）

## 架构

- `src/index.ts` — `AudioRecorder` 类：状态机、计时、定时器、底层 `Recorder` 生命周期；`_attachRecorderHooks` 挂 `onprogress` 回调
- `src/react.tsx` — `AudioRecorderProvider` + `useRecorderState` / `useWaveform` / `usePermission`
- `src/types.ts` — 公开类型（`RecorderState`、`StopResult`、`WavePayload`、`AudioRecorderOptions`）
- `src/errors.ts` — `AudioRecorderError` + `mapDOMExceptionToErrorCode`
- `src/shims.d.ts` — 给 `js-audio-recorder` / `media-devices` 的 ambient 声明（这两个包没有类型）

## 运行时要点（改代码前必读）

- 状态机：`idle → recording ⇄ paused → stopped → destroyed`；非法转移一律抛 `AudioRecorderError('INVALID_STATE')`
- `duration` 是**累计录音时长**（毫秒），暂停期间不增长；底层 `payload.duration` 是秒，要 ×1000
- 波形只在 `recording` 时推送，`pause` / `stop` / `destroy` 立刻清掉 interval
- `stop()` 把结果写进 `_lastResult`，并暴露 `get lastResult()`：`maxDuration` 自动停止后 state 已是 `stopped`，再调 `stop()` 会抛 `INVALID_STATE`，调用方只能靠 `lastResult` 拿音频
- 自动停止顺序：先 `this.stop()`（同步段写好 `lastResult`），再同步 `onMaxReach()` —— 老代码零参数签名不变
- Provider 有 StrictMode 双挂载防护：`destroyTimerRef = setTimeout(0)`，紧接着重挂载就取消；`onError` 用 `flushSync` 镜像进 state

## 构建配置（rslib.config.ts）

- 两个 entry：`index: src/index.ts`、`react: src/react.tsx` → `dist/{index,react}.{mjs,cjs,d.ts}`
- 包是 `"type": "module"`，CJS 必须 `.cjs` 后缀
- `dts` 只开在 esm 项，走 api-extractor 打成单文件；`dts: true`（非 bundle）会吐出整棵 `dist/src/**`，不可用
- `js-audio-recorder` / `media-devices` 保持外部化（在 `dependencies` 里）；`react` / `react-dom` 为可选 peer
- 不出 UMD

## 测试约定

- `__tests__/index.spec.ts`（核心）、`__tests__/react.spec.tsx`（hooks）、`__tests__/errors.spec.ts`
- 底层 `Recorder` 一律用 `__tests__/mock.ts` 的 `FakeRecorder` 经 `_createRecorder` 注入，不要在用例里直接 `new Recorder`
- 环境探测用 `_supportsMediaDevices: () => true` 覆盖，别去 stub `navigator.mediaDevices`
- `maxDuration` 用例断言 `recorder.lastResult` 有产物（这是自动停止唯一能拿到音频的通道）

## 文档站与 demo

- `rspress.config.ts` 在仓库根，`root: __site__`；**不要给包名加 alias**（rspack 会 panic），demo 用相对路径 `../../src`
- `_demos/stage.tsx` 的 `Stage` 用 `useMounted` 做「挂载后才渲染」，因为库依赖浏览器环境；`demo.css` 由 `stage.tsx` 统一引入
- demo 五个：`fake-demo`（注入假录音器，无需麦克风）、`live-demo`（真麦克风）、`waveform-demo`（合成波形）、`permission-demo`、`react-demo`
- 在 demo 里读自动停止的音频请走 `recorder.lastResult`，不要指望 `stop()` 的返回值
- PWA：`__site__/public/sw.js` + `__site__/_pwa-update.tsx`，SW 不调 `skipWaiting()`
