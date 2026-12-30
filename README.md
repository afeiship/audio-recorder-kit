# audio-recorder-kit

> Browser microphone recorder with a strict state machine — `start / pause / resume / stop / destroy`, producing `{ blob, file, url, duration }`, with realtime waveform, volume and duration callbacks, plus React Provider + hooks.

[![version][version-image]][version-url]
[![license][license-image]][license-url]
[![download][download-image]][download-url]

## Features

- **Strict state machine**: `idle → recording ⇄ paused → stopped → destroyed`. Illegal transitions throw `AudioRecorderError('INVALID_STATE')` instead of failing silently.
- **Pause-aware duration**: `duration` is accumulated recording time (ms) — it freezes while paused and continues after `resume()`.
- **Realtime waveform**: `onWaveDataUpdate({ vol, waveData, duration })` every 100ms; `waveData` is 1024 time-domain points (0–255, 128 = silence midline).
- **Auto stop**: `maxDuration` stops the recording at the limit, and the audio stays reachable through `recorder.lastResult`.
- **No leaked timers or devices**: a single interval drives the analyser, and `pause` / `stop` / `destroy` all clear it; `destroy()` releases the MediaStream and AudioContext.
- **Typed errors**: `NOT_SUPPORTED` / `NO_DEVICE` / `PERMISSION_DENIED` / `INVALID_STATE` / `NOT_INITIALIZED` / `MAX_DURATION_INVALID` / `UNKNOWN`, with `rawError` kept for debugging.
- **React ready**: optional `@jswork/audio-recorder-kit/react` entry with `AudioRecorderProvider`, `useRecorderState`, `useWaveform`, `usePermission`; `react` is an optional peer dependency.

## Documentation

- 在线文档（含可直接点、能出声的 demo）：<https://afeiship.github.io/audio-recorder-kit/>
- 页面：概览 / 状态机 / 波形与音量 / 权限与错误 / React / API

## Installation

```shell
pnpm add @jswork/audio-recorder-kit
```

`js-audio-recorder` and `media-devices` install automatically; `react` / `react-dom` are optional peers, only needed for the `/react` entry.

## Quick Start

```typescript
import AudioRecorder from '@jswork/audio-recorder-kit';

if (!AudioRecorder.isSupported()) throw new Error('recording not supported');

const recorder = new AudioRecorder({
  sampleRate: 16000,
  sampleBits: 16,
  numChannels: 1,
  maxDuration: 60_000, // auto stop at 60s
  onTimeUpdate: (ms) => console.log(ms),
  onWaveDataUpdate: ({ vol, waveData }) => drawWaveform(vol, waveData),
  onMaxReach: () => console.log('auto stopped:', recorder.lastResult),
  onError: (err) => console.error(err.code, err.message)
});

await recorder.start();
recorder.pause();
recorder.resume();

const { blob, file, url, duration } = await recorder.stop({ filename: 'answer.wav' });
audio.src = url; // remember URL.revokeObjectURL(url) when done

await recorder.destroy(); // on unmount

const permission = await AudioRecorder.checkPermission(); // 'granted' | 'denied' | 'prompt'
```

## API

| member | description |
| --- | --- |
| `AudioRecorder.isSupported()` | secure context + `navigator.mediaDevices` available |
| `AudioRecorder.checkPermission()` | query mic permission without opening it |
| `recorder.start()` | start recording (`Promise`) |
| `recorder.pause()` / `recorder.resume()` | pause / resume, pause freezes duration |
| `recorder.stop(options?)` | stop, returns `{ blob, file, url, duration }` |
| `recorder.destroy()` | release MediaStream / AudioContext / timers |
| `recorder.state` | `idle \| recording \| paused \| stopped \| destroyed` |
| `recorder.duration` | accumulated recording duration in ms |
| `recorder.lastResult` | last `StopResult` (including auto stop) |

## React Hooks

```shell
pnpm add @jswork/audio-recorder-kit react react-dom
```

```tsx
import {
  AudioRecorderProvider,
  useRecorderState,
  useWaveform,
  usePermission
} from '@jswork/audio-recorder-kit/react';

function Recorder() {
  const { state, duration, error, start, pause, resume, stop, destroy } = useRecorderState();
  const { waveData, vol } = useWaveform({ state: true });
  const { status, refresh } = usePermission();

  return (
    <>
      <button disabled={state === 'recording'} onClick={() => start()}>start</button>
      <button disabled={state !== 'recording'} onClick={() => pause()}>pause</button>
      <button disabled={state !== 'paused'} onClick={() => resume()}>resume</button>
      <button onClick={() => stop({ filename: 'answer.wav' })}>stop</button>
      <button onClick={() => destroy()}>destroy</button>
      <span>{state} · {(duration / 1000).toFixed(1)}s · vol {vol}</span>
      {error ? <p>{error.code}: {error.message}</p> : null}
    </>
  );
}

export default function App() {
  return (
    <AudioRecorderProvider sampleRate={16000} sampleBits={16} numChannels={1} maxDuration={60_000}>
      <Recorder />
    </AudioRecorderProvider>
  );
}
```

`useWaveform()` without options returns `waveDataRef` and does **not** re-render — ideal for canvas + `requestAnimationFrame`; pass `{ state: true }` to lift the wave data into React state.

## Notes

- `getUserMedia` requires a secure context: `https://` or `localhost` / `127.0.0.1`. `isSupported()` returns `false` on `http://192.168.x.x`.
- `checkPermission()` only reads `navigator.permissions.query` and never opens the mic; first-time users always report `prompt`.
- iOS 17+ only judges capture by the page audio session type at the moment `getUserMedia` runs. If the host pinned `navigator.audioSession.type` to `playback` (e.g. to keep Web Audio audible with the Ring/Silent switch on), capture would be rejected with `InvalidStateError` and no permission prompt. This library switches to `play-and-record` before creating the recorder and restores the host's previous type on `stop()` / `destroy()` / failed `start()`, so hosts do not need to coordinate.
- The core entry has no React dependency; the `/react` entry needs `react >= 16.14`.

## License

Code released under [the MIT license](https://github.com/afeiship/audio-recorder-kit/blob/main/LICENSE.txt).

[version-image]: https://img.shields.io/npm/v/@jswork/audio-recorder-kit
[version-url]: https://npmjs.org/package/@jswork/audio-recorder-kit

[license-image]: https://img.shields.io/npm/l/@jswork/audio-recorder-kit
[license-url]: https://github.com/afeiship/audio-recorder-kit/blob/main/LICENSE.txt

[download-image]: https://img.shields.io/npm/dm/@jswork/audio-recorder-kit
[download-url]: https://www.npmjs.com/package/@jswork/audio-recorder-kit
