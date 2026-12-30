/**
 * iOS 17+ 的页面级音频会话类别（`navigator.audioSession.type`）。
 *
 * 采集侧必须自己声明的理由：WebKit 只按调用 `getUserMedia` **当时**的类别做兼容判断。
 * 页面若已经被宿主钉成 `playback`（例如 H5 为了让 Web Audio 音效在静音开关打开时也出声），
 * `getUserMedia` 会在弹权限框之前直接 reject `InvalidStateError`
 * （AudioSession category is not compatible with audio capture），
 * 界面只能看到“没授权、没声音”。
 *
 * 所以录音前切到 `play-and-record`，录完恢复宿主原来的类别，宿主关于播放的策略不受影响。
 */

type AudioSessionType =
  | 'auto'
  | 'playback'
  | 'transient'
  | 'transient-solo'
  | 'ambient'
  | 'play-and-record';

interface AudioSessionLike {
  type: AudioSessionType;
}

function audioSession(): AudioSessionLike | null {
  if (typeof navigator === 'undefined') return null;
  const session = (navigator as Navigator & { audioSession?: AudioSessionLike }).audioSession;
  return session ?? null;
}

/** 浏览器是否暴露了会话类别 API（iOS 17+ Safari / 支持该提案的内核） */
export function supportsAudioSession(): boolean {
  return audioSession() !== null;
}

/**
 * 采集前把会话切到 `play-and-record`，返回幂等的「恢复原类别」函数。
 * 没有该 API（老版本 iOS、桌面浏览器）时是空操作，调用方无需判断。
 */
export function beginAudioCapture(): () => void {
  const session = audioSession();
  if (!session) return () => {};

  const previous = session.type;

  try {
    session.type = 'play-and-record';
  } catch {
    // 只读实现或该取值不被支持：退到 auto，同样允许采集
    try {
      session.type = 'auto';
    } catch {
      // 设置失败就保持原样：让 getUserMedia 自己去报错，别掩盖真实原因
    }
  }

  let released = false;
  return () => {
    if (released) return;
    released = true;
    try {
      session.type = previous;
    } catch {
      // 恢复失败不影响录音结果，静默降级
    }
  };
}
