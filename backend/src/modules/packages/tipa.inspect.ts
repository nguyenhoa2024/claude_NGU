import { spawnSync } from 'child_process';
import { createHash } from 'crypto';
import fs from 'fs';

/**
 * Inspect a .tipa (an IPA-style zip) and extract REAL metadata from
 * Payload/<App>.app/Info.plist. No installation, no execution of the package —
 * we only read the archive with Python's safe zipfile + plistlib parsers.
 */

export interface TipaMeta {
  ok: boolean;
  error?: string; // machine code: not_a_zip | no_info_plist | bad_plist | inspector_failed
  bundleId?: string;
  name?: string;
  version?: string;
  build?: string;
  minOs?: string;
  platforms?: string;
  executable?: string;
}

// Trusted inspector source. The untrusted value is only the file PATH (argv),
// never code; zipfile/plistlib do not execute package contents.
const PY = `
import sys, json, zipfile, plistlib
def run():
    p = sys.argv[1]
    try:
        zf = zipfile.ZipFile(p)
    except Exception:
        print(json.dumps({"ok": False, "error": "not_a_zip"})); return
    info = None; appdir = None
    for n in zf.namelist():
        parts = n.split('/')
        if len(parts) == 3 and parts[0] == 'Payload' and parts[1].endswith('.app') and parts[2] == 'Info.plist':
            info = n; appdir = parts[1]; break
    if info is None:
        print(json.dumps({"ok": False, "error": "no_info_plist"})); return
    try:
        d = plistlib.loads(zf.read(info))
    except Exception:
        print(json.dumps({"ok": False, "error": "bad_plist"})); return
    name = d.get('CFBundleDisplayName') or d.get('CFBundleName') or (appdir[:-4] if appdir else '')
    plats = d.get('CFBundleSupportedPlatforms', [])
    if not isinstance(plats, list): plats = [plats]
    print(json.dumps({
        "ok": True,
        "bundleId": str(d.get('CFBundleIdentifier', '')),
        "name": str(name or ''),
        "version": str(d.get('CFBundleShortVersionString', '')),
        "build": str(d.get('CFBundleVersion', '')),
        "minOs": str(d.get('MinimumOSVersion', '')),
        "platforms": ",".join(str(x) for x in plats),
        "executable": str(d.get('CFBundleExecutable', '')),
    }))
run()
`;

export function inspectTipa(filePath: string): TipaMeta {
  const res = spawnSync('python3', ['-I', '-c', PY, filePath], {
    encoding: 'utf8',
    timeout: 30_000,
    maxBuffer: 16 * 1024 * 1024,
  });
  if (res.status !== 0 || !res.stdout) {
    return { ok: false, error: 'inspector_failed' };
  }
  try {
    return JSON.parse(res.stdout.trim()) as TipaMeta;
  } catch {
    return { ok: false, error: 'inspector_failed' };
  }
}

/** Streamed SHA-256 + byte size of a file on disk. */
export function hashFile(filePath: string): { sha256: string; size: number } {
  const buf = fs.readFileSync(filePath);
  const sha256 = createHash('sha256').update(buf).digest('hex');
  return { sha256, size: buf.length };
}
