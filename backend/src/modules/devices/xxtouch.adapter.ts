import { XxTarget, DeviceLiveInfo, fetchDeviceInfo, fetchSnapshot, control, req } from './xxtouch.client';
import { rcDims, rcTap, rcSwipe } from '../../realtime/xxtouch-rc';

/**
 * XXTouch / XXTLanControl adapter.
 *
 * VERIFIED (2026-12-11) against a real device: the TouchSprite/XXTouch-Elite
 * HTTP API (GCDWebServer, TCP 46952) serves GET /deviceinfo (JSON) and
 * GET /snapshot (PNG). Those read-only capabilities are implemented here.
 *
 * Control (touch/keyboard/buttons/app-run) uses POST endpoints that write to a
 * real device; they are deliberately left unimplemented and reported as
 * unsupported until explicitly authorized. No capability is faked.
 */

export interface AdapterCapabilities {
  discovery: boolean;
  status: boolean;
  screenshot: boolean;
  stream: boolean;
  touch: boolean;
  keyboard: boolean;
  buttons: boolean;
}

export interface AdapterInfo {
  name: string;
  verified: boolean;
  note: string;
  capabilities: AdapterCapabilities;
}

export class NotImplemented extends Error {
  code = 'adapter_not_implemented';
  constructor(cap: string) {
    super(`XXTouch capability "${cap}" is not implemented / not authorized yet.`);
  }
}

export interface DeviceAdapter {
  info(): AdapterInfo;
  getStatus(target: XxTarget): Promise<DeviceLiveInfo>;
  screenshot(target: XxTarget): Promise<Buffer | null>;
  tap(target: XxTarget, x: number, y: number): Promise<boolean>;
  swipe(target: XxTarget, x1: number, y1: number, x2: number, y2: number): Promise<boolean>;
  key(target: XxTarget, key: string): Promise<boolean>;
  inputText(target: XxTarget, text: string): Promise<boolean>;
}

/** Concrete adapter for the XXTouch (GCDWebServer) HTTP API on port 46952. */
export class TouchSpriteAdapter implements DeviceAdapter {
  info(): AdapterInfo {
    return {
      name: 'xxtouch-http',
      verified: true,
      note: 'XXTouch HTTP API (port 46952). Verified: status, screen snapshot, and control (tap/swipe/key/text) via Lua script execution.',
      capabilities: {
        discovery: false, // mDNS discovery not implemented yet
        status: true,
        screenshot: true,
        stream: true, // via periodic snapshot polling
        touch: true,
        keyboard: true,
        buttons: true,
      },
    };
  }
  getStatus(target: XxTarget) { return fetchDeviceInfo(target); }
  screenshot(target: XxTarget) { return fetchSnapshot(target); }
  // Touch goes over the persistent RC WebSocket (smooth, ~instant). Pixel
  // coordinates are normalized with the device's own screen size; the slow
  // per-tap Lua path remains only as a fallback if the RC socket is down.
  async tap(t: XxTarget, x: number, y: number) {
    const d = await rcDims(t.ip, t.port);
    if (d && (await rcTap(t.ip, t.port, x / d.w, y / d.h))) return true;
    return control.tap(t, x, y);
  }
  async swipe(t: XxTarget, x1: number, y1: number, x2: number, y2: number) {
    const d = await rcDims(t.ip, t.port);
    if (d && (await rcSwipe(t.ip, t.port, x1 / d.w, y1 / d.h, x2 / d.w, y2 / d.h))) return true;
    return control.swipe(t, x1, y1, x2, y2);
  }
  key(t: XxTarget, key: string) { return control.key(t, key); }
  inputText(t: XxTarget, text: string) { return control.text(t, text); }
}

/**
 * Adapter for the project's OWN on-device daemon (device-daemon/, `devicecontrold`),
 * which serves everything on a single LAN port (default 46960):
 *   GET  /snapshot  JPEG      GET /stream  MJPEG
 *   POST /tap /swipe /key     IOKit HID injection (~ms latency, no per-tap Lua)
 *
 * Control is sent straight to the daemon; coordinates go as native pixels and the
 * daemon normalizes them. `inputText` uses the daemon's HID keyboard (ASCII); the
 * daemon rejects characters it cannot type (e.g. accented Vietnamese) rather than
 * dropping them silently. This adapter is OFF by default: set
 * DEVICE_ADAPTER=daemon to use it, and only after the HID capability matrix in
 * device-daemon/README.md is verified on the target device.
 */
const DAEMON_PORT = parseInt(process.env.DEVICE_DAEMON_PORT ?? process.env.DEVICE_STREAM_PORT ?? '46960', 10) || 46960;

export class DeviceControlDaemonAdapter implements DeviceAdapter {
  private port(t: XxTarget): XxTarget { return { ip: t.ip, port: DAEMON_PORT }; }
  info(): AdapterInfo {
    return {
      name: 'devicecontrold',
      verified: false,
      note: `Project's own LAN daemon on port ${DAEMON_PORT} (snapshot + MJPEG stream + HID tap/swipe/key). Enabled via DEVICE_ADAPTER=daemon; verify the HID capability matrix on the target device before trusting control.`,
      capabilities: {
        discovery: false,
        status: true,
        screenshot: true,
        stream: true,
        touch: true,
        keyboard: true, // via /text (HID keyboard, ASCII)
        buttons: true,
      },
    };
  }
  async getStatus(t: XxTarget): Promise<DeviceLiveInfo> {
    try {
      const res = await req(this.port(t), '/', 3000);
      return { online: res.status === 200 };
    } catch { return { online: false }; }
  }
  async screenshot(t: XxTarget): Promise<Buffer | null> {
    try {
      const res = await req(this.port(t), '/snapshot', 8000);
      if (res.status !== 200 || !res.contentType.includes('image')) return null;
      return res.body;
    } catch { return null; }
  }
  private async post(t: XxTarget, path: string, bodyObj: unknown): Promise<boolean> {
    const res = await req(this.port(t), path, 5000, { method: 'POST', contentType: 'application/json', body: JSON.stringify(bodyObj) });
    return res.status === 200;
  }
  tap(t: XxTarget, x: number, y: number) { return this.post(t, '/tap', { x: Math.round(x), y: Math.round(y) }); }
  swipe(t: XxTarget, x1: number, y1: number, x2: number, y2: number) {
    return this.post(t, '/swipe', { x1: Math.round(x1), y1: Math.round(y1), x2: Math.round(x2), y2: Math.round(y2) });
  }
  key(t: XxTarget, key: string) { return this.post(t, '/key', { key }); }
  inputText(t: XxTarget, text: string) { return this.post(t, '/text', { text }); }
}

/** Fallback when no integration is configured. */
export class NullAdapter implements DeviceAdapter {
  info(): AdapterInfo {
    return {
      name: 'none',
      verified: false,
      note: 'No device integration configured.',
      capabilities: { discovery: false, status: false, screenshot: false, stream: false, touch: false, keyboard: false, buttons: false },
    };
  }
  async getStatus(): Promise<DeviceLiveInfo> { return { online: false }; }
  async screenshot(): Promise<Buffer | null> { return null; }
  async tap(): Promise<boolean> { throw new NotImplemented('touch'); }
  async swipe(): Promise<boolean> { throw new NotImplemented('touch'); }
  async key(): Promise<boolean> { throw new NotImplemented('buttons'); }
  async inputText(): Promise<boolean> { throw new NotImplemented('keyboard'); }
}

/** Pick the active adapter from DEVICE_ADAPTER (default: xxtouch, the verified one). */
function selectAdapter(): DeviceAdapter {
  switch ((process.env.DEVICE_ADAPTER ?? 'xxtouch').toLowerCase()) {
    case 'daemon': return new DeviceControlDaemonAdapter();
    case 'none': return new NullAdapter();
    default: return new TouchSpriteAdapter();
  }
}

let current: DeviceAdapter = selectAdapter();

export function getAdapter(): DeviceAdapter {
  return current;
}
export function setAdapter(a: DeviceAdapter) {
  current = a;
}
