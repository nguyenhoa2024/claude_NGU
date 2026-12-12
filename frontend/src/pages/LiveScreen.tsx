import { useEffect, useRef, useState, PointerEvent as RPointerEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { LayoutGrid, Square, MonitorOff, ArrowLeft, RefreshCw, Play, Pause, Home, Lock, Volume2, Volume1, Hand } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { Device, AdapterInfo } from '../lib/types';
import { Card, Button, Select, Spinner, EmptyState, useToast } from '../components/ui';
import { PageHeader, StatusBadge } from '../components/common';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../auth/AuthContext';

function useSnapshot(deviceId: string, intervalMs: number, enabled: boolean, nonce = 0) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const urlRef = useRef<string | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    let timer: number | undefined;
    const tick = async () => {
      if (!enabled) return;
      try {
        const res = await fetch(api.downloadUrl(`/devices/${deviceId}/snapshot?t=${Date.now()}`), { credentials: 'include' });
        if (!alive.current) return;
        if (!res.ok) { setError(true); setLoading(false); }
        else {
          const blob = await res.blob();
          if (!alive.current) return;
          const next = URL.createObjectURL(blob);
          if (urlRef.current) URL.revokeObjectURL(urlRef.current);
          urlRef.current = next; setUrl(next); setError(false); setLoading(false);
        }
      } catch { if (alive.current) { setError(true); setLoading(false); } }
      finally { if (alive.current && enabled) timer = window.setTimeout(tick, intervalMs); }
    };
    tick();
    return () => { alive.current = false; if (timer) clearTimeout(timer); if (urlRef.current) { URL.revokeObjectURL(urlRef.current); urlRef.current = null; } };
  }, [deviceId, intervalMs, enabled, nonce]);
  return { url, error, loading };
}

function Fallback({ compact, label }: { compact?: boolean; label: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 p-4 text-center text-slate-400">
      <MonitorOff className={compact ? 'h-6 w-6' : 'h-10 w-10'} />
      <p className={compact ? 'text-xs' : 'text-sm'}>{label}</p>
    </div>
  );
}

function GridTile({ device, enabled }: { device: Device; enabled: boolean }) {
  const { t } = useI18n();
  const { url, error, loading } = useSnapshot(device.id, 4000, enabled);
  return (
    <div className="relative bg-slate-950 h-40 sm:h-44 xl:h-48 grid place-items-center overflow-hidden">
      {!enabled ? <Fallback compact label={t('live.noStream')} />
        : loading && !url ? <RefreshCw className="h-5 w-5 animate-spin text-slate-400" />
        : error && !url ? <Fallback compact label={t('live.noStream')} />
        : <img src={url!} alt="" className="h-full w-full object-contain" />}
    </div>
  );
}

/** Map a pointer event on the <img> to device pixel coordinates (object-contain aware). */
/** Map pointer coordinates through the visible object-contain image box to device pixels.
 * Returns null for letterbox/outside-image touches rather than clamping them onto an edge.
 */
export function toDeviceCoords(img: HTMLImageElement, clientX: number, clientY: number) {
  const rect = img.getBoundingClientRect();
  const nW = img.naturalWidth, nH = img.naturalHeight;
  if (!nW || !nH || !rect.width || !rect.height) return null;
  const scale = Math.min(rect.width / nW, rect.height / nH);
  const dispW = nW * scale, dispH = nH * scale;
  const offX = (rect.width - dispW) / 2, offY = (rect.height - dispH) / 2;
  const localX = clientX - rect.left - offX;
  const localY = clientY - rect.top - offY;
  if (localX < 0 || localY < 0 || localX > dispW || localY > dispH) return null;
  return { x: localX / scale, y: localY / scale };
}

function SingleView({ device, streamOn, onBack }: { device: Device; streamOn: boolean; onBack: () => void }) {
  const { t } = useI18n();
  const { can } = useAuth();
  const toast = useToast();
  const [playing, setPlaying] = useState(true);
  const [hasLease, setHasLease] = useState(false);
  const [nonce, setNonce] = useState(0);
  // Prefer the low-latency MJPEG stream; fall back to snapshot polling if it fails.
  const [streamFailed, setStreamFailed] = useState(false);
  const [streamNonce, setStreamNonce] = useState(0);
  const mjpeg = streamOn && !streamFailed;
  const { url, error, loading } = useSnapshot(device.id, 900, playing && !mjpeg, nonce);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const down = useRef<{ x: number; y: number; pointerId: number } | null>(null);
  const suppressClick = useRef(false);
  const canControl = can('live_screen.control');
  // Reset the stream/snapshot choice whenever the selected device changes.
  useEffect(() => { setStreamFailed(false); setStreamNonce((n) => n + 1); }, [device.id]);

  const refreshSoon = () => setTimeout(() => setNonce((n) => n + 1), 350);

  const acquire = async () => {
    try { await api.post(`/live-screen/${device.id}/lease`); setHasLease(true); toast.push('success', t('live.takeControl') + ' ✓'); }
    catch (e) { toast.push('error', e instanceof ApiError ? e.message : t('common.error')); }
  };
  const release = async () => { try { await api.del(`/live-screen/${device.id}/lease`); } catch {} setHasLease(false); };
  useEffect(() => () => { if (hasLease) api.del(`/live-screen/${device.id}/lease`).catch(() => {}); }, [hasLease, device.id]);

  const act = async (fn: () => Promise<any>) => {
    if (!hasLease) { toast.push('info', t('live.takeControl')); return; }
    try { await fn(); refreshSoon(); } catch (e) { toast.push('error', e instanceof ApiError ? e.message : t('common.error')); }
  };

  const onPointerDown = (e: RPointerEvent<HTMLImageElement>) => {
    if (!hasLease || !imgRef.current || down.current) return;
    const p = toDeviceCoords(imgRef.current, e.clientX, e.clientY);
    if (!p) return;
    e.preventDefault();
    down.current = { x: p.x, y: p.y, pointerId: e.pointerId };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* capture may be unavailable */ }
  };
  const onPointerUp = (e: RPointerEvent<HTMLImageElement>) => {
    const d = down.current;
    if (!hasLease || !imgRef.current || !d || d.pointerId !== e.pointerId) return;
    e.preventDefault();
    down.current = null;
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* already released */ }
    const p = toDeviceCoords(imgRef.current, e.clientX, e.clientY);
    if (!p) return;
    const dist = Math.hypot(p.x - d.x, p.y - d.y);
    if (dist < 12) {
      suppressClick.current = true;
      act(() => api.post(`/live-screen/${device.id}/tap`, { x: Math.round(p.x), y: Math.round(p.y) }));
      window.setTimeout(() => { suppressClick.current = false; }, 0);
    } else {
      act(() => api.post(`/live-screen/${device.id}/swipe`, {
        x1: Math.round(d.x), y1: Math.round(d.y), x2: Math.round(p.x), y2: Math.round(p.y),
      }));
    }
  };
  const onPointerCancel = (e: RPointerEvent<HTMLImageElement>) => {
    if (down.current?.pointerId === e.pointerId) down.current = null;
  };


  const key = (k: string) => act(() => api.post(`/live-screen/${device.id}/key`, { key: k }));

  return (
    <div>
      <PageHeader
        title={device.name || device.deviceUid}
        action={
          <div className="flex gap-2">
            <Button variant="outline" size="sm" icon={playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />} onClick={() => setPlaying((p) => { if (!p) setStreamNonce((n) => n + 1); return !p; })} />
            <Button variant="outline" icon={<ArrowLeft className="h-4 w-4" />} onClick={async () => { await release(); onBack(); }}>{t('live.grid')}</Button>
          </div>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Card className="p-4">
          <div className="mx-auto w-full max-w-[360px]">
            <div className="relative rounded-[2rem] border-4 border-slate-800 dark:border-slate-600 bg-slate-900 aspect-[9/16] overflow-hidden grid place-items-center">
              {mjpeg ? (
                !playing ? <Fallback label={t('live.paused')} />
                  : <img ref={imgRef} src={api.downloadUrl(`/devices/${device.id}/stream`) + `?t=${streamNonce}`} alt="device screen" draggable={false}
                      onError={() => setStreamFailed(true)}
                      onPointerDown={onPointerDown} onPointerUp={onPointerUp}
                      className={`h-full w-full object-contain select-none ${hasLease ? 'cursor-crosshair' : ''}`} />
              ) : loading && !url ? <RefreshCw className="h-8 w-8 animate-spin text-slate-400" />
                : error && !url ? <Fallback label={t('live.streamUnavailable')} />
                : <img ref={imgRef} src={url!} alt="device screen" draggable={false}
                    onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel}
                    onClick={(e) => { if (suppressClick.current) { e.preventDefault(); e.stopPropagation(); } }}
                    style={{ touchAction: 'none', WebkitUserSelect: 'none' }}
                    className={`h-full w-full object-contain select-none ${hasLease ? 'cursor-crosshair' : ''}`} />}
            </div>
            {canControl && (
              <div className="mt-3 flex items-center justify-center gap-2">
                {!hasLease
                  ? <Button icon={<Hand className="h-4 w-4" />} onClick={acquire}>{t('live.takeControl')}</Button>
                  : <>
                      <Button variant="outline" size="sm" icon={<Home className="h-4 w-4" />} onClick={() => key('HOMEBUTTON')}>Home</Button>
                      <Button variant="outline" size="sm" icon={<Lock className="h-4 w-4" />} onClick={() => key('LOCK')} />
                      <Button variant="outline" size="sm" icon={<Volume2 className="h-4 w-4" />} onClick={() => key('VOLUME_UP')} />
                      <Button variant="outline" size="sm" icon={<Volume1 className="h-4 w-4" />} onClick={() => key('VOLUME_DOWN')} />
                      <Button variant="ghost" size="sm" onClick={release}>{t('live.release')}</Button>
                    </>}
              </div>
            )}
            {hasLease && <p className="mt-2 text-center text-xs muted">{t('live.single')}: {/* hint */}Chạm = tap · Kéo = vuốt</p>}
          </div>
        </Card>
        <div className="space-y-4">
          <Card className="p-5 space-y-3">
            <div className="flex justify-between text-sm"><span className="muted">{t('dev.deviceId')}</span><span className="font-mono text-xs">{device.deviceUid}</span></div>
            <div className="flex justify-between text-sm"><span className="muted">{t('common.status')}</span><StatusBadge kind="device" value={device.status} /></div>
            <div className="flex justify-between text-sm"><span className="muted">Model</span><span>{device.model ?? t('common.notAvailable')}</span></div>
            {device.screenW && <div className="flex justify-between text-sm"><span className="muted">Resolution</span><span>{device.screenW}×{device.screenH}</span></div>}
            {device.battery != null && <div className="flex justify-between text-sm"><span className="muted">Battery</span><span>{device.battery}%</span></div>}
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function LiveScreen() {
  const { t } = useI18n();
  const [view, setView] = useState<'grid' | 'single'>('grid');
  const [selected, setSelected] = useState<Device | null>(null);
  const [density, setDensity] = useState('auto');
  const [playing, setPlaying] = useState(true);

  const { data: adapter } = useQuery<AdapterInfo>({ queryKey: ['adapter'], queryFn: () => api.get('/devices/adapter') });
  const { data, isLoading } = useQuery<{ items: Device[] }>({ queryKey: ['devices', 'live'], queryFn: () => api.get('/devices'), refetchInterval: 30000 });
  const streamOn = !!adapter?.capabilities?.stream;

  if (selected) return <SingleView device={selected} streamOn={streamOn} onBack={() => setSelected(null)} />;

  return (
    <div>
      <PageHeader
        title={t('nav.liveScreen')}
        action={
          <div className="flex gap-2">
            <div className="inline-flex rounded-lg border hairline overflow-hidden">
              <button onClick={() => setView('grid')} className={`px-3 py-2 text-sm flex items-center gap-1.5 ${view === 'grid' ? 'bg-primary text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-700'}`}><LayoutGrid className="h-4 w-4" />{t('live.grid')}</button>
              <button onClick={() => setView('single')} className={`px-3 py-2 text-sm flex items-center gap-1.5 ${view === 'single' ? 'bg-primary text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-700'}`}><Square className="h-4 w-4" />{t('live.single')}</button>
            </div>
            <Button variant="outline" size="sm" icon={playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />} onClick={() => setPlaying((p) => !p)} />
            <Select value={density} onChange={(e) => setDensity(e.target.value)}>
              <option value="auto">Tự động</option>
              <option value="2">2 cột</option>
              <option value="3">3 cột</option>
              <option value="4">4 cột</option>
              <option value="5">5 cột</option>
              <option value="6">6 cột</option>
            </Select>
          </div>
        }
      />
      {isLoading ? <Spinner /> : !data?.items.length ? (
        <Card><EmptyState title={t('common.empty')} /></Card>
      ) : (
        <div className={`grid items-start gap-3 ${density === '2' ? 'grid-cols-1 sm:grid-cols-2' : density === '3' ? 'grid-cols-2 md:grid-cols-3' : density === '4' ? 'grid-cols-2 md:grid-cols-3 xl:grid-cols-4' : density === '5' ? 'grid-cols-2 md:grid-cols-3 xl:grid-cols-5' : density === '6' ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6'}`}>
          {data.items.map((d) => (
            <button key={d.id} onClick={() => setSelected(d)} className="min-w-0 text-left surface rounded-xl border hairline shadow-card overflow-hidden hover:ring-2 hover:ring-primary transition">
              <GridTile device={d} enabled={streamOn && playing && d.status !== 'offline'} />
              <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                <div className="min-w-0"><p className="truncate text-sm font-medium">{d.name || d.deviceUid}</p><p className="truncate text-xs muted font-mono">{d.deviceUid}</p></div>
                <StatusBadge kind="device" value={d.status} />
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
