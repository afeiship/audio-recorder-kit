import { useEffect, useState } from 'react';
import AudioRecorder, { mapDOMExceptionToErrorCode } from '../../src/index';
import { Stage, ValuePanel } from './stage';

const CASES = [
  { label: 'NotAllowedError', name: 'NotAllowedError' },
  { label: 'SecurityError', name: 'SecurityError' },
  { label: 'NotFoundError', name: 'NotFoundError' },
  { label: 'OverconstrainedError', name: 'OverconstrainedError' },
  { label: 'AbortError', name: 'AbortError' },
  { label: 'null', name: '' }
];

export function PermissionDemo() {
  const [supported, setSupported] = useState<boolean | null>(null);
  const [permission, setPermission] = useState<string>('unknown');
  const [picked, setPicked] = useState('NotAllowedError');

  useEffect(() => {
    setSupported(AudioRecorder.isSupported());
  }, []);

  const mapped = picked
    ? mapDOMExceptionToErrorCode({ name: picked })
    : mapDOMExceptionToErrorCode(null);

  return (
    <Stage label="isSupported / checkPermission / mapDOMExceptionToErrorCode">
      <div className="demo-row">
        <button
          type="button"
          className="demo-btn"
          onClick={() => setSupported(AudioRecorder.isSupported())}
        >
          isSupported()
        </button>
        <button
          type="button"
          className="demo-btn demo-btn--primary"
          onClick={async () => setPermission(await AudioRecorder.checkPermission())}
        >
          checkPermission()
        </button>
      </div>

      <ValuePanel
        title="当前环境"
        value={{
          'AudioRecorder.isSupported()': supported,
          'AudioRecorder.checkPermission()': permission,
          'isSecureContext': typeof window === 'undefined' ? null : window.isSecureContext,
          'navigator.mediaDevices': typeof navigator === 'undefined' ? null : !!navigator.mediaDevices
        }}
      />

      <div className="demo-row demo-row--wrap">
        {CASES.map((item) => (
          <button
            key={item.label}
            type="button"
            className={`demo-btn ${picked === item.name ? 'demo-btn--primary' : ''}`}
            onClick={() => setPicked(item.name)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <ValuePanel
        title="mapDOMExceptionToErrorCode()"
        value={{
          input: picked || 'null',
          output: mapped
        }}
      />

      <div className="demo-hint">
        <code>checkPermission</code> 走的是 <code>navigator.permissions.query</code>，只反映
        「授权状态」，不会真的打开麦克风，<strong>首次</strong>用户还没被问过时永远是
        <code>prompt</code>。<code>isSupported</code> 同时要求 <code>isSecureContext</code> 和
        <code>navigator.mediaDevices.getUserMedia</code>，所以 http://192.168.x.x 会直接 false。
      </div>
    </Stage>
  );
}
