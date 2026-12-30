import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { beginAudioCapture, supportsAudioSession } from '../src/audio-session';
import AudioRecorder from '../src/index';
import { FakeRecorder } from './mock';

interface FakeSession {
  type: string;
}

function installSession(value: FakeSession | undefined) {
  Object.defineProperty(navigator, 'audioSession', {
    configurable: true,
    value,
  });
}

function fakeRecorder() {
  const fake = new FakeRecorder();
  const recorder = new AudioRecorder({
    _supportsMediaDevices: () => true,
    _createRecorder: () => fake as any,
  });

  return { fake, recorder };
}

describe('audio session capture guard', () => {
  const session: FakeSession = { type: 'playback' };

  beforeEach(() => {
    session.type = 'playback';
    installSession(session);
  });

  afterEach(() => {
    installSession(undefined);
  });

  it('reports whether the browser exposes the session api', () => {
    expect(supportsAudioSession()).toBe(true);
    installSession(undefined);
    expect(supportsAudioSession()).toBe(false);
  });

  it('switches to play-and-record and restores the previous type', () => {
    const release = beginAudioCapture();
    expect(session.type).toBe('play-and-record');

    release();
    expect(session.type).toBe('playback');

    // 幂等：重复调用不会把类别再改一次
    release();
    expect(session.type).toBe('playback');
  });

  it('falls back to auto when play-and-record is rejected', () => {
    let writes: string[] = [];
    Object.defineProperty(session, 'type', {
      configurable: true,
      get: () => 'playback',
      set: (next: string) => {
        if (next === 'play-and-record') throw new DOMException('nope', 'NotSupportedError');
        writes.push(next);
      },
    });

    const release = beginAudioCapture();
    expect(writes).toContain('auto');
    release();
    expect(writes[writes.length - 1]).toBe('playback');
    writes = [];
  });

  it('does nothing when the browser has no audioSession api', () => {
    installSession(undefined);
    const release = beginAudioCapture();
    expect(() => release()).not.toThrow();
  });
});

describe('AudioRecorder - session lifecycle', () => {
  const session: FakeSession = { type: 'playback' };

  beforeEach(() => {
    session.type = 'playback';
    installSession(session);
  });

  afterEach(() => {
    installSession(undefined);
  });

  it('captures in play-and-record and keeps it until stop()', async () => {
    const { fake, recorder } = fakeRecorder();

    await recorder.start();
    fake.emitProgress(1);
    // 录制中仍是采集类别，否则 iOS 会掐掉麦克风
    expect(session.type).toBe('play-and-record');

    await recorder.stop();
    expect(session.type).toBe('playback');
  });

  it('restores the host session when start() fails', async () => {
    const { fake, recorder } = fakeRecorder();
    fake.shouldThrowOnStart = new DOMException('denied', 'NotAllowedError');

    await expect(recorder.start()).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });
    expect(session.type).toBe('playback');
  });

  it('restores the host session when destroyed while recording', async () => {
    const { recorder } = fakeRecorder();
    await recorder.start();
    await recorder.destroy();
    expect(session.type).toBe('playback');
  });
});
