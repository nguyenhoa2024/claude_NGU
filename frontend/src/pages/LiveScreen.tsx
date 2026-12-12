import { useEffect, useRef, useState, PointerEvent as RPointerEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MonitorOff, RefreshCw, Home, Lock, Volume2, Volume1, X, Hand, Smartphone, ChevronLeft, ChevronRight } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { Device } from '../lib/types';
import { Card, Button, Spinner, EmptyState, useToast } from '../components/ui';
import { PageHeader, StatusBadge } from '../components/common';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../auth/AuthContext';

/** Poll the device snapshot (JPEG) into an object URL. Fast enough for live view. */
function useSnapshot(deviceId: string, intervalMs: number, enabled: boolean) {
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
  }, [deviceId, intervalMs, enabled]);
  return { url, error, loading };
}

/** Map a pointer event on an object-contain <img> to NORMALIZED device coords [0,1]. */
function toNorm(img: HTMLImageElement, clientX: number, clientY: number) {
  const rect = img.getBoundingClientRect();
  const nW = img.naturalWidth || 1, nH = img.naturalHeight || 1;
  const scale = Math.min(rect.width / nW, rect.height / nH);
  const offX = (rect.width - nW * scale) / 2, offY = (rect.height - nH * scale) / 2;
  const x = (clientX - rect.left - offX) / scale / nW;
  const y = (clientY - rect.top - offY) / scale / nH;
  return { nx: Math.max(0, Math.min(1, x)), ny: Math.max(0, Math.min(1, y)) };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function Fallback({ compact, label }: { compact?: boolean; label: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 p-4 text-center text-slate-400">
      <MonitorOff className={compact ? 'h-6 w-6' : 'h-10 w-10'} />
      <p className={compact ? 'text-xs' : 'text-sm'}>{label}</p>
    </div>
  );
}

/** Thumbnail tile in the multi-phone grid. Always tries to show a live snapshot. */
function GridTile({ device, onOpen }: { device: Device; onOpen: () => void }) {
  const { t } = useI18n();
  const { url, error, loading } = useSnapshot(device.id, 3000, device.status !== 'offline');
  return (
    <button onClick={onOpen} className="group text-left surface rounded-xl border hairline shadow-card overflow-hidden hover:ring-2 hover:ring-primary transition">
      <div className="relative bg-slate-900 aspect-[9/16] grid place-items-center overflow-hidden">
        {device.status === 'offline' ? <Fallback compact label={t('live.offline')} />
          : loading && !url ? <RefreshCw className="h-5 w-5 animate-spin text-slate-400" />
          : error && !url ? <Fallback compact label={t('live.offline')} />
          : <img src={url!} alt="" draggable={false} className="h-full w-full object-contain" />}
        <div className="absolute inset-0 grid place-items-center bg-black/0 group-hover:bg-black/30 transition">
          <span className="opacity-0 group-hover:opacity-100 transition inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-xs font-medium text-white shadow-lg">
            <Hand className="h-3.5 w-3.5" />{t('live.control')}
          </span>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 px-3 py-2.5">
        <div className="min-w-0"><p className="truncate text-sm font-medium">{device.name || device.deviceUid}</p><p className="truncate text-xs muted font-mono">{device.deviceUid}</p></div>
        <StatusBadge kind="device" value={device.status} />
      </div>
    </button>
  );
}

/** Floating live-control overlay. Shows the MJPEG screen instantly and
 *  auto-acquires the control lease so a click = control. */
function ControlOverlay({ device, onClose }: { device: Device; onClose: () => void }) {
  const { t } = useI18n();
  const { can } = useAuth();
  const toast = useToast();
  const [lease, setLease] = useState<'pending' | 'ok' | 'busy' | 'error'>('pending');
  const [screenErr, setScreenErr] = useState(false);
  const [srcNonce, setSrcNonce] = useState(0);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const dragging = useRef(false);
  const moveRaf = useRef<number | undefined>(undefined);
  const pendingMove = useRef<{ nx: number; ny: number } | null>(null);

  const acquire = async (takeover = false) => {
    setLease('pending');
    try {
      await api.post(`/live-screen/${device.id}/lease${takeover ? '?takeover=true' : ''}`);
      setLease('ok');
    } catch (e) {
      if (e instanceof ApiError && e.code === 'device_busy') setLease('busy');
      else { setLease('error'); toast.push('error', e instanceof ApiError ? e.message : t('common.error')); }
    }
  };

  // Acquire on open; release on close.
  useEffect(() => {
    acquire();
    return () => { api.del(`/live-screen/${device.id}/lease`).catch(() => {}); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [device.id]);

  // Open the live touch channel once we hold the lease.
  useEffect(() => {
    if (lease !== 'ok') return;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws/rc?device=${device.id}`);
    wsRef.current = ws;
    ws.onerror = () => {};
    return () => { try { ws.close(); } catch { /* */ } if (wsRef.current === ws) wsRef.current = null; };
  }, [lease, device.id]);

  const sendTouch = (phase: 'down' | 'move' | 'up', nx: number, ny: number) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ mode: `norm-touch-${phase}`, x: nx, y: ny, norm: true, finger: 1 }));
      return true;
    }
    return false;
  };

  // A normalized swipe (down → moves → up). Used for page flips via arrow keys /
  // the prev-next buttons. Falls back to the HTTP swipe if the WS is unavailable.
  const swiping = useRef(false);
  const swipeNorm = async (nx1: number, ny1: number, nx2: number, ny2: number) => {
    if (lease !== 'ok' || swiping.current) return;
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      swiping.current = true;
      try {
        sendTouch('down', nx1, ny1);
        const steps = 14;
        for (let i = 1; i <= steps; i++) { await sleep(13); sendTouch('move', nx1 + (nx2 - nx1) * i / steps, ny1 + (ny2 - ny1) * i / steps); }
        await sleep(13); sendTouch('up', nx2, ny2);
      } finally { setTimeout(() => { swiping.current = false; }, 100); }
    } else {
      const img = imgRef.current;
      const w = img?.naturalWidth || 750, h = img?.naturalHeight || 1334;
      api.post(`/live-screen/${device.id}/swipe`, { x1: Math.round(nx1 * w), y1: Math.round(ny1 * h), x2: Math.round(nx2 * w), y2: Math.round(ny2 * h) }).catch(() => {});
    }
  };
  const nextPage = () => swipeNorm(0.82, 0.55, 0.18, 0.55); // swipe left → next home page
  const prevPage = () => swipeNorm(0.18, 0.55, 0.82, 0.55); // swipe right → previous page

  // A transient stream error (device briefly offline, proxy hiccup) should not
  // blank the screen forever — retry the MJPEG connection after a short delay.
  useEffect(() => {
    if (!screenErr) return;
    const id = window.setTimeout(() => { setSrcNonce((n) => n + 1); setScreenErr(false); }, 2500);
    return () => window.clearTimeout(id);
  }, [screenErr]);

  // Keyboard: ←/→ flip home-screen pages, Esc closes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { onClose(); return; }
      if (lease !== 'ok') return;
      if (e.key === 'ArrowRight') { e.preventDefault(); nextPage(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); prevPage(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lease, device.id]);

  const onPointerDown = (e: RPointerEvent<HTMLImageElement>) => {
    if (lease !== 'ok' || !imgRef.current) return;
    imgRef.current.setPointerCapture?.(e.pointerId);
    const { nx, ny } = toNorm(imgRef.current, e.clientX, e.clientY);
    dragging.current = true;
    sendTouch('down', nx, ny);
  };
  const flushMove = () => {
    moveRaf.current = undefined;
    const m = pendingMove.current; pendingMove.current = null;
    if (m) sendTouch('move', m.nx, m.ny);
  };
  const onPointerMove = (e: RPointerEvent<HTMLImageElement>) => {
    if (!dragging.current || !imgRef.current) return;
    pendingMove.current = toNorm(imgRef.current, e.clientX, e.clientY);
    if (moveRaf.current === undefined) moveRaf.current = requestAnimationFrame(flushMove);
  };
  const endDrag = (e: RPointerEvent<HTMLImageElement>) => {
    if (!dragging.current || !imgRef.current) return;
    dragging.current = false;
    if (moveRaf.current !== undefined) { cancelAnimationFrame(moveRaf.current); moveRaf.current = undefined; }
    const { nx, ny } = toNorm(imgRef.current, e.clientX, e.clientY);
    if (!sendTouch('up', nx, ny)) {
      // WS unavailable → HTTP fallback tap (pixel coords from the live image).
      const img = imgRef.current;
      api.post(`/live-screen/${device.id}/tap`, { x: Math.round(nx * (img.naturalWidth || 1)), y: Math.round(ny * (img.naturalHeight || 1)) }).catch(() => {});
    }
  };

  const key = (k: string) => {
    if (lease !== 'ok') return;
    api.post(`/live-screen/${device.id}/key`, { key: k }).catch((e) => toast.push('error', e instanceof ApiError ? e.message : t('common.error')));
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-black/70 backdrop-blur-sm p-4" onClick={onClose}>
      <div className="flex w-full max-w-[380px] items-center justify-between text-white" onClick={(e) => e.stopPropagation()}>
        <div className="min-w-0 flex items-center gap-2">
          <Smartphone className="h-4 w-4 shrink-0" />
          <span className="truncate font-medium">{device.name || device.deviceUid}</span>
        </div>
        <button onClick={onClose} className="rounded-full p-2 hover:bg-white/15" aria-label="close"><X className="h-5 w-5" /></button>
      </div>

      <div className="relative w-full max-w-[380px]" onClick={(e) => e.stopPropagation()}>
        <div className="relative rounded-[2.2rem] border-[6px] border-slate-800 bg-slate-900 aspect-[9/16] overflow-hidden grid place-items-center shadow-2xl">
          {/* Live screen (MJPEG) — shown immediately; touch enabled once the lease is held. */}
          {screenErr
            ? <Fallback label={t('live.offline')} />
            : <img ref={imgRef} src={api.downloadUrl(`/devices/${device.id}/live.mjpeg?t=${srcNonce}`)} alt="device screen" draggable={false}
                onError={() => setScreenErr(true)}
                onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={endDrag} onPointerCancel={endDrag}
                className={`h-full w-full touch-none select-none object-contain ${lease === 'ok' ? 'cursor-crosshair' : ''}`} />}

          {/* Lease overlays on top of the screen */}
          {lease === 'pending' && !screenErr && (
            <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 bg-black/50 py-1.5 text-xs text-slate-200"><Spinner /><span>{t('live.connecting')}</span></div>
          )}
          {lease === 'busy' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/60 p-6 text-center text-slate-100">
              <Lock className="h-8 w-8" />
              <p className="text-sm">{t('live.busyOther')}</p>
              {can('live_screen.takeover') && <Button size="sm" onClick={() => acquire(true)}>{t('live.takeover')}</Button>}
            </div>
          )}
        </div>
      </div>

      {/* Floating control bar — hardware buttons only; screen itself is the touch surface. */}
      {lease === 'ok' && (
        <div className="flex items-center gap-2 rounded-full bg-slate-800/90 px-3 py-2 shadow-xl" onClick={(e) => e.stopPropagation()}>
          <button onClick={prevPage} className="rounded-full p-2.5 text-white hover:bg-white/15" title="← Trang trước"><ChevronLeft className="h-5 w-5" /></button>
          <button onClick={() => key('HOMEBUTTON')} className="rounded-full p-2.5 text-white hover:bg-white/15" title="Home"><Home className="h-5 w-5" /></button>
          <button onClick={() => key('LOCK')} className="rounded-full p-2.5 text-white hover:bg-white/15" title="Lock"><Lock className="h-5 w-5" /></button>
          <button onClick={() => key('VOLUME_UP')} className="rounded-full p-2.5 text-white hover:bg-white/15" title="Vol +"><Volume2 className="h-5 w-5" /></button>
          <button onClick={() => key('VOLUME_DOWN')} className="rounded-full p-2.5 text-white hover:bg-white/15" title="Vol -"><Volume1 className="h-5 w-5" /></button>
          <button onClick={nextPage} className="rounded-full p-2.5 text-white hover:bg-white/15" title="Trang sau →"><ChevronRight className="h-5 w-5" /></button>
        </div>
      )}
      {lease === 'ok' && <p className="text-xs text-slate-300" onClick={(e) => e.stopPropagation()}>{t('live.liveHint')}</p>}
    </div>
  );
}

export default function LiveScreen() {
  const { t } = useI18n();
  const [selected, setSelected] = useState<Device | null>(null);

  const { data, isLoading, refetch, isRefetching } = useQuery<{ items: Device[] }>({
    queryKey: ['devices', 'live'], queryFn: () => api.get('/devices'), refetchInterval: 30000,
  });

  return (
    <div>
      <PageHeader
        title={t('nav.liveScreen')}
        action={<Button variant="outline" size="sm" icon={<RefreshCw className={`h-4 w-4 ${isRefetching ? 'animate-spin' : ''}`} />} onClick={() => refetch()} />}
      />
      {isLoading ? <Spinner /> : !data?.items.length ? (
        <Card><EmptyState title={t('common.empty')} /></Card>
      ) : (
        <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}>
          {data.items.map((d) => <GridTile key={d.id} device={d} onOpen={() => setSelected(d)} />)}
        </div>
      )}
      {selected && <ControlOverlay device={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
