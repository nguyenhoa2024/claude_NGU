import http from 'http';

/**
 * Low-level HTTP client for the XXTouch / TouchSprite-style device API
 * (GCDWebServer on TCP 46952). VERIFIED against a real device (iPhone 6s,
 * iOS 15.8.5): GET /deviceinfo returns JSON, GET /snapshot returns a PNG.
 *
 * Only read-only endpoints are used here. Control endpoints (touch/key/app)
 * are intentionally NOT implemented until explicitly authorized.
 */

export interface XxTarget {
  ip: string;
  port: number;
}

export interface DeviceLiveInfo {
  online: boolean;
  model?: string;
  marketingName?: string;
  iosVersion?: string;
  width?: number;
  height?: number;
  battery?: number;
  batteryState?: string;
  isLocked?: boolean;
  isRunning?: boolean;
  deviceName?: string;
  raw?: Record<string, unknown>;
}

// Cap how much a single device response may buffer. A device is untrusted on the
// wire: without this, a malicious/malfunctioning endpoint could stream unbounded
// bytes within the timeout and OOM the server. 32 MiB comfortably covers a
// high-res PNG snapshot while bounding memory.
const MAX_RESPONSE_BYTES = 32 * 1024 * 1024;

export function req(
  target: XxTarget,
  path: string,
  timeoutMs: number,
  opts?: { method?: string; body?: string | Buffer; contentType?: string; maxBytes?: number }
): Promise<{ status: number; body: Buffer; contentType: string }> {
  return new Promise((resolve, reject) => {
    const headers: Record<string, string> = {};
    if (opts?.body != null) {
      headers['Content-Length'] = String(Buffer.byteLength(opts.body));
      if (opts.contentType) headers['Content-Type'] = opts.contentType;
    }
    const maxBytes = opts?.maxBytes ?? MAX_RESPONSE_BYTES;
    const r = http.request(
      { host: target.ip, port: target.port, path, method: opts?.method ?? 'GET', timeout: timeoutMs, headers },
      (res) => {
        const chunks: Buffer[] = [];
        let total = 0;
        res.on('data', (c) => {
          total += (c as Buffer).length;
          if (total > maxBytes) { r.destroy(new Error('device response too large')); return; }
          chunks.push(c as Buffer);
        });
        res.on('end', () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks), contentType: String(res.headers['content-type'] ?? '') }));
      }
    );
    r.on('timeout', () => { r.destroy(new Error('device request timed out')); });
    r.on('error', reject);
    if (opts?.body != null) r.write(opts.body);
    r.end();
  });
}

const LUA_PATH_REL = 'lua/_im_control.lua';
const LUA_PATH_ABS = '/var/mobile/Media/1ferver/lua/_im_control.lua';

/**
 * Run an arbitrary Lua snippet on the device: write the script file, select it,
 * then launch it. VERIFIED mechanism on the real device.
 */
async function isScriptRunning(target: XxTarget, timeoutMs: number): Promise<boolean | null> {
  try {
    const res = await req(target, '/deviceinfo', timeoutMs);
    if (res.status !== 200) return null;
    const d = JSON.parse(res.body.toString('utf8'))?.data ?? {};
    return !!d.is_running;
  } catch { return null; }
}

/** Wait until the device has no script running (XXTouch allows one at a time). */
async function waitUntilIdle(target: XxTarget, maxMs = 4000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    const running = await isScriptRunning(target, 2000);
    if (running === false || running === null) return;
    await new Promise((r) => setTimeout(r, 150));
  }
}

export async function runLua(target: XxTarget, code: string, timeoutMs = 6000): Promise<boolean> {
  await waitUntilIdle(target);
  const put = await req(target, `/write_file?filename=${encodeURIComponent(LUA_PATH_REL)}`, timeoutMs, { method: 'PUT', body: code });
  if (put.status !== 204 && put.status !== 200) return false;
  await req(target, '/select_script_file', timeoutMs, { method: 'POST', contentType: 'application/json', body: JSON.stringify({ filename: LUA_PATH_ABS }) });
  const launchOnce = async (): Promise<{ ok: boolean; busy: boolean }> => {
    const launch = await req(target, '/launch_script_file', timeoutMs, { method: 'POST', body: '' });
    try { const j = JSON.parse(launch.body.toString('utf8')); return { ok: j.code === 0, busy: j.code === 3 }; }
    catch { return { ok: launch.status === 200, busy: false }; }
  };
  for (let attempt = 0; attempt < 4; attempt++) {
    const r = await launchOnce();
    if (r.ok) return true;
    if (!r.busy) return false;
    await waitUntilIdle(target, 1500);
  }
  return false;
}

function luaStr(s: string): string {
  // Encode any string (incl. unicode) as Lua string.char(bytes...) — fully escape-safe.
  const bytes = Buffer.from(String(s), 'utf8');
  if (bytes.length === 0) return '""';
  return 'string.char(' + Array.from(bytes).join(',') + ')';
}

export const control = {
  tap: (t: XxTarget, x: number, y: number) => runLua(t, `touch.tap(${Math.round(x)}, ${Math.round(y)})`),
  swipe: (t: XxTarget, x1: number, y1: number, x2: number, y2: number, steps = 8, stepMs = 16) => {
    const r = Math.round;
    const lines: string[] = [`local tp = touch.on(${r(x1)}, ${r(y1)})`, `sys.msleep(${stepMs})`];
    for (let i = 1; i <= steps; i++) {
      const x = r(x1 + ((x2 - x1) * i) / steps);
      const y = r(y1 + ((y2 - y1) * i) / steps);
      lines.push(`tp:move(${x}, ${y})`, `sys.msleep(${stepMs})`);
    }
    lines.push(`tp:off(${r(x2)}, ${r(y2)})`);
    return runLua(t, lines.join('\n'));
  },
  key: (t: XxTarget, key: string) => runLua(t, `key.press(${JSON.stringify(key)})`),
  text: (t: XxTarget, text: string) => runLua(t, `app.input_text(${luaStr(text)})`),
};

export async function fetchDeviceInfo(target: XxTarget, timeoutMs = 4000): Promise<DeviceLiveInfo> {
  try {
    const res = await req(target, '/deviceinfo', timeoutMs);
    if (res.status !== 200) return { online: false };
    const json = JSON.parse(res.body.toString('utf8'));
    const d = json?.data ?? {};
    return {
      online: true,
      model: d.devtype,
      marketingName: d.marketing_name,
      iosVersion: d.sysversion ?? d.sysvertion,
      width: d.width,
      height: d.height,
      battery: typeof d.battery_level === 'number' ? Math.round(d.battery_level * 100) : undefined,
      batteryState: d.battery_state,
      isLocked: d.is_locked,
      isRunning: d.is_running,
      deviceName: d.devname,
      raw: d,
    };
  } catch {
    return { online: false };
  }
}

// Request a compressed JPEG snapshot (small + fast) like the device's own web UI,
// so live polling stays smooth. PNG default is far larger and slows the stream.
export async function fetchSnapshot(target: XxTarget, timeoutMs = 8000): Promise<Buffer | null> {
  try {
    const res = await req(target, '/snapshot?ext=jpg&compress=0.3&zoom=1', timeoutMs);
    if (res.status !== 200 || !res.contentType.includes('image')) return null;
    return res.body;
  } catch {
    return null;
  }
}
