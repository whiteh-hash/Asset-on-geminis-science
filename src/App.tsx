import { useCallback, useEffect, useRef, useState } from 'react';
import { ControlDock } from './components/ControlDock';
import { F22Viewport, type CameraPreset, type F22ViewportHandle, type LightingTheme } from './components/F22Viewport';
import type { F22ModelStats } from './model/buildF22';

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function App() {
  const viewportRef = useRef<F22ViewportHandle | null>(null);

  const [preset, setPreset] = useState<CameraPreset>('threeQuarter');
  const [lighting, setLighting] = useState<LightingTheme>('studioLight');
  const [canopyOpen, setCanopyOpen] = useState(false);
  const [baysOpen, setBaysOpen] = useState(false);
  const [gearDown, setGearDown] = useState(false);
  const [afterburner, setAfterburner] = useState(false);
  const [wireframe, setWireframe] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [stats, setStats] = useState<F22ModelStats | null>(null);
  const [notice, setNotice] = useState<{ text: string; isError?: boolean } | null>(null);

  // Keyboard shortcut 'H' hides/shows controls for unobstructed inspection
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === '1') {
        setPreset('front');
      } else if (e.key === '2') {
        setPreset('side');
      } else if (e.key === '3') {
        setPreset('top');
      } else if (e.key === '4') {
        setPreset('threeQuarter');
      } else if (e.key === '5') {
        setPreset('quad');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Auto-dismiss transient export confirmation notice
  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 4200);
    return () => window.clearTimeout(t);
  }, [notice]);

  const handleExportGLB = useCallback(async () => {
    if (!viewportRef.current || exporting) return;
    setExporting(true);
    try {
      const { bytes, filename } = await viewportRef.current.exportGLB();
      const triText = stats ? ` · ${stats.triangles.toLocaleString('es-ES')} triángulos` : '';
      setNotice({ text: `Exportado ${filename} (${formatBytes(bytes)}${triText})` });
    } catch (err) {
      setNotice({
        text: err instanceof Error ? err.message : 'No se pudo exportar el archivo GLB.',
        isError: true,
      });
    } finally {
      setExporting(false);
    }
  }, [exporting, stats]);

  const isLight = lighting === 'studioLight';

  return (
    <main
      className={`relative h-screen w-screen overflow-hidden transition-colors duration-200 ${
        isLight ? 'bg-[#dce2ea] text-[#111827]' : 'bg-[#161b22] text-[#f1f5f9]'
      }`}
    >
      {/* Full-viewport 3D canvas */}
      <F22Viewport
        ref={viewportRef}
        preset={preset}
        lighting={lighting}
        canopyOpen={canopyOpen}
        baysOpen={baysOpen}
        gearDown={gearDown}
        afterburner={afterburner}
        wireframe={wireframe}
        onStatsReady={setStats}
        onWebGLError={(msg) => setNotice({ text: msg, isError: true })}
      />

      {/* Minimal top-left unboxed title & geometric metadata (zero pill badges) */}
      <header className="pointer-events-none fixed left-6 top-5 z-20 flex flex-col gap-0.5">
        <h1
          className="text-2xl font-bold leading-none tracking-tight sm:text-3xl"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          F-22 Raptor
        </h1>
        <p
          className={`flex flex-wrap items-center gap-x-2 text-xs tabular-nums ${
            isLight ? 'text-[#334155]' : 'text-[#94a3b8]'
          }`}
        >
          <span className="font-mono">
            {stats ? `${stats.triangles.toLocaleString('es-ES')} triángulos` : 'Generando geometría'}
          </span>
          <span aria-hidden="true">·</span>
          <span>Simetría mirror</span>
          <span aria-hidden="true">·</span>
          <span>PBR mate dos tonos</span>
          {stats && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{stats.meshes} mallas</span>
            </>
          )}
        </p>
      </header>

      {/* Brief non-blocking export/error confirmation */}
      {notice && (
        <div
          role="status"
          className={`pointer-events-none fixed left-1/2 top-5 z-30 -translate-x-1/2 rounded-lg border px-4 py-2 text-xs font-medium shadow-sm ${
            notice.isError
              ? 'border-red-500/40 bg-red-950/90 text-red-100'
              : isLight
                ? 'border-[#111827]/15 bg-[#18202c] text-white'
                : 'border-white/15 bg-[#f1f5f9] text-[#0f172a]'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Collapsible unified bottom dock */}
      <ControlDock
        preset={preset}
        onPresetChange={setPreset}
        lighting={lighting}
        onToggleLighting={() => setLighting((l) => (l === 'studioLight' ? 'hangarDark' : 'studioLight'))}
        canopyOpen={canopyOpen}
        onToggleCanopy={() => setCanopyOpen((v) => !v)}
        baysOpen={baysOpen}
        onToggleBays={() => setBaysOpen((v) => !v)}
        gearDown={gearDown}
        onToggleGear={() => setGearDown((v) => !v)}
        afterburner={afterburner}
        onToggleAfterburner={() => setAfterburner((v) => !v)}
        wireframe={wireframe}
        onToggleWireframe={() => setWireframe((v) => !v)}
        collapsed={dockCollapsed}
        onToggleCollapse={() => setDockCollapsed((v) => !v)}
        exporting={exporting}
        onExportGLB={handleExportGLB}
        onResetCamera={() => viewportRef.current?.resetCamera()}
      />
    </main>
  );
}
