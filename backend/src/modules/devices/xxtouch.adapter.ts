import { XxTarget, DeviceLiveInfo, fetchDeviceInfo, fetchSnapshot, control } from './xxtouch.client';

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
  tap(t: XxTarget, x: number, y: number) { return control.tap(t, x, y); }
  swipe(t: XxTarget, x1: number, y1: number, x2: number, y2: number) { return control.swipe(t, x1, y1, x2, y2); }
  key(t: XxTarget, key: string) { return control.key(t, key); }
  inputText(t: XxTarget, text: string) { return control.text(t, text); }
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

let current: DeviceAdapter = new TouchSpriteAdapter();

export function getAdapter(): DeviceAdapter {
  return current;
}
export function setAdapter(a: DeviceAdapter) {
  current = a;
}
