import { useCallback, useEffect, useRef, useState } from 'react';
import { AbramsControlDock } from './components/AbramsControlDock';
import { AbramsViewport, type AbramsCameraPreset, type AbramsViewportHandle } from './components/AbramsViewport';
import { ApacheControlDock } from './components/ApacheControlDock';
import { ApacheViewport, type ApacheCameraPreset, type ApacheViewportHandle } from './components/ApacheViewport';
import { ControlDock } from './components/ControlDock';
import { F22Viewport, type CameraPreset, type F22ViewportHandle, type LightingTheme } from './components/F22Viewport';
import type { AbramsModelStats } from './model/abrams/buildAbrams';
import type { AbramsAnimationId } from './model/abrams/abramsAnimations';
import type { ApacheModelStats } from './model/apache/buildApache';
import type { ApacheAnimationId } from './model/apache/apacheAnimations';
import type { F22ModelStats } from './model/buildF22';
import type { F22AnimationId } from './model/f22Animations';

type ActiveAsset = 'apache' | 'abrams' | 'f22';

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function App() {
  const apacheRef = useRef<ApacheViewportHandle | null>(null);
  const abramsRef = useRef<AbramsViewportHandle | null>(null);
  const f22Ref = useRef<F22ViewportHandle | null>(null);

  const [asset, setAsset] = useState<ActiveAsset>('apache');
  const [lighting, setLighting] = useState<LightingTheme>('studioLight');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [wireframe, setWireframe] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [notice, setNotice] = useState<{ text: string; isError?: boolean } | null>(null);

  // AH-64E Apache Guardian state
  const [apachePreset, setApachePreset] = useState<ApacheCameraPreset>('threeQuarter');
  const [apacheAnim, setApacheAnim] = useState<ApacheAnimationId>('Rotor_Idle');
  const [apacheStats, setApacheStats] = useState<ApacheModelStats | null>(null);

  // M1 Abrams state
  const [abramsPreset, setAbramsPreset] = useState<AbramsCameraPreset>('threeQuarter');
  const [abramsAnim, setAbramsAnim] = useState<AbramsAnimationId>('Ralenti');
  const [abramsStats, setAbramsStats] = useState<AbramsModelStats | null>(null);

  // F-22 Raptor state
  const [f22Preset, setF22Preset] = useState<CameraPreset>('threeQuarter');
  const [f22Anim, setF22Anim] = useState<F22AnimationId>('Vuelo');
  const [canopyOpen, setCanopyOpen] = useState(false);
  const [baysOpen, setBaysOpen] = useState(false);
  const [gearDown, setGearDown] = useState(false);
  const [afterburner, setAfterburner] = useState(false);
  const [f22Stats, setF22Stats] = useState<F22ModelStats | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === ' ') {
        e.preventDefault();
        setIsPlaying((prev) => !prev);
      } else if (asset === 'apache') {
        if (e.key === '1') setApachePreset('front');
        else if (e.key === '2') setApachePreset('side');
        else if (e.key === '3') setApachePreset('top');
        else if (e.key === '4') setApachePreset('threeQuarter');
        else if (e.key === '5') setApachePreset('quad');
      } else if (asset === 'abrams') {
        if (e.key === '1') setAbramsPreset('front');
        else if (e.key === '2') setAbramsPreset('side');
        else if (e.key === '3') setAbramsPreset('top');
        else if (e.key === '4') setAbramsPreset('threeQuarter');
        else if (e.key === '5') setAbramsPreset('quad');
      } else {
        if (e.key === '1') setF22Preset('front');
        else if (e.key === '2') setF22Preset('side');
        else if (e.key === '3') setF22Preset('top');
        else if (e.key === '4') setF22Preset('threeQuarter');
        else if (e.key === '5') setF22Preset('quad');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [asset]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 4200);
    return () => window.clearTimeout(t);
  }, [notice]);

  const handleApacheAnimChange = useCallback((id: ApacheAnimationId) => {
    setApacheAnim(id);
    if (id !== 'none') setIsPlaying(true);
    if (id === 'Cockpit_Doors') setApachePreset('cockpit');
    else if (id === 'Cannon_Track') setApachePreset('sensors');
    else if (id === 'Rotor_Idle' || id === 'Rotor_Start' || id === 'Rotor_Flight') setApachePreset('threeQuarter');
    else if (id === 'Landing_Gear_Suspension') setApachePreset('side');
  }, []);

  const handleAbramsAnimChange = useCallback((id: AbramsAnimationId) => {
    setAbramsAnim(id);
    if (id !== 'none') setIsPlaying(true);
    if (id === 'Ciclo_Escotillas') setAbramsPreset('interior');
    else if (id === 'Movimiento_Orugas' || id === 'Suspension') setAbramsPreset('tracks');
    else if (id === 'Giro_Torreta' || id === 'Elevacion_Canon') setAbramsPreset('threeQuarter');
  }, []);

  const handleF22AnimChange = useCallback((id: F22AnimationId) => {
    setF22Anim(id);
    if (id !== 'none') setIsPlaying(true);
    if (id === 'Ciclo_Cabina') setF22Preset('cockpit');
    else if (id === 'Ciclo_Bahias') setF22Preset('underside');
    else if (id === 'Ciclo_Tren') setF22Preset('threeQuarter');
    else if (id === 'Toberas_Vector') setF22Preset('nozzles');
  }, []);

  const handleManualToggle = useCallback((setter: React.Dispatch<React.SetStateAction<boolean>>) => {
    setF22Anim('none');
    setter((v) => !v);
  }, []);

  const runExport = useCallback(
    async (fn: () => Promise<{ bytes: number; filename: string }>, tris?: number) => {
      if (exporting) return;
      setExporting(true);
      try {
        const { bytes, filename } = await fn();
        const triText = tris ? ` · ${tris.toLocaleString('es-ES')} triángulos · 6 animaciones` : '';
        setNotice({ text: `Exportado ${filename} (${formatBytes(bytes)}${triText})` });
      } catch (err) {
        setNotice({
          text: err instanceof Error ? err.message : 'No se pudo exportar el archivo GLB.',
          isError: true,
        });
      } finally {
        setExporting(false);
      }
    },
    [exporting],
  );

  const isLight = lighting === 'studioLight';
  const activeStats = asset === 'apache' ? apacheStats : asset === 'abrams' ? abramsStats : f22Stats;
  const activeTitle = asset === 'apache' ? 'AH-64E Apache Guardian' : asset === 'abrams' ? 'M1 Abrams' : 'F-22 Raptor';
  const activeMaterialLabel =
    asset === 'apache'
      ? 'PBR verde oliva'
      : asset === 'abrams'
        ? 'PBR blindaje arena'
        : 'PBR mate dos tonos';

  return (
    <main
      className={`relative h-screen w-screen overflow-hidden transition-colors duration-200 ${
        isLight ? 'bg-[#dbe1e8] text-[#111827]' : 'bg-[#161b22] text-[#f1f5f9]'
      }`}
    >
      {/* Active 3D Viewport */}
      {asset === 'apache' ? (
        <ApacheViewport
          ref={apacheRef}
          preset={apachePreset}
          lighting={lighting}
          activeAnimation={apacheAnim}
          isPlaying={isPlaying}
          wireframe={wireframe}
          onStatsReady={setApacheStats}
          onWebGLError={(msg) => setNotice({ text: msg, isError: true })}
        />
      ) : asset === 'abrams' ? (
        <AbramsViewport
          ref={abramsRef}
          preset={abramsPreset}
          lighting={lighting}
          activeAnimation={abramsAnim}
          isPlaying={isPlaying}
          wireframe={wireframe}
          onStatsReady={setAbramsStats}
          onWebGLError={(msg) => setNotice({ text: msg, isError: true })}
        />
      ) : (
        <F22Viewport
          ref={f22Ref}
          preset={f22Preset}
          lighting={lighting}
          activeAnimation={f22Anim}
          isPlaying={isPlaying}
          canopyOpen={canopyOpen}
          baysOpen={baysOpen}
          gearDown={gearDown}
          afterburner={afterburner}
          wireframe={wireframe}
          onStatsReady={setF22Stats}
          onWebGLError={(msg) => setNotice({ text: msg, isError: true })}
        />
      )}

      {/* Minimal top-left unboxed title & geometric metadata */}
      <header className="pointer-events-none fixed left-6 top-5 z-20 flex flex-col gap-0.5">
        <h1
          className="text-2xl font-bold leading-none tracking-tight sm:text-3xl"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {activeTitle}
        </h1>
        <p
          className={`flex flex-wrap items-center gap-x-2 text-xs tabular-nums ${
            isLight ? 'text-[#334155]' : 'text-[#94a3b8]'
          }`}
        >
          <span className="font-mono">
            {activeStats ? `${activeStats.triangles.toLocaleString('es-ES')} triángulos` : 'Generando geometría'}
          </span>
          <span aria-hidden="true">·</span>
          <span>6 animaciones GLB</span>
          <span aria-hidden="true">·</span>
          <span>Escala 1:1</span>
          <span aria-hidden="true">·</span>
          <span>{activeMaterialLabel}</span>
        </p>
      </header>

      {/* Compact top-right model switcher */}
      <nav
        aria-label="Selector de modelo 3D"
        className={`fixed right-6 top-5 z-20 flex items-center gap-1 rounded-lg border p-1 text-xs font-medium shadow-sm ${
          isLight
            ? 'border-[#111827]/12 bg-[#eef2f6]/95 text-[#334155]'
            : 'border-white/12 bg-[#1a2029]/95 text-[#cbd5e1]'
        }`}
      >
        <button
          type="button"
          onClick={() => setAsset('apache')}
          className={`whitespace-nowrap rounded-md px-2.5 py-1 transition-colors ${
            asset === 'apache'
              ? isLight
                ? 'bg-[#465138] text-white'
                : 'bg-[#8ea16a] text-[#111827]'
              : isLight
                ? 'hover:bg-[#111827]/8'
                : 'hover:bg-white/10'
          }`}
        >
          AH-64E Apache
        </button>
        <button
          type="button"
          onClick={() => setAsset('abrams')}
          className={`whitespace-nowrap rounded-md px-2.5 py-1 transition-colors ${
            asset === 'abrams'
              ? isLight
                ? 'bg-[#8f6835] text-white'
                : 'bg-[#d4a359] text-[#111827]'
              : isLight
                ? 'hover:bg-[#111827]/8'
                : 'hover:bg-white/10'
          }`}
        >
          M1 Abrams
        </button>
        <button
          type="button"
          onClick={() => setAsset('f22')}
          className={`whitespace-nowrap rounded-md px-2.5 py-1 transition-colors ${
            asset === 'f22'
              ? isLight
                ? 'bg-[#1e293b] text-white'
                : 'bg-[#f1f5f9] text-[#0f172a]'
              : isLight
                ? 'hover:bg-[#111827]/8'
                : 'hover:bg-white/10'
          }`}
        >
          F-22 Raptor
        </button>
      </nav>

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

      {/* Active collapsible bottom dock */}
      {asset === 'apache' ? (
        <ApacheControlDock
          preset={apachePreset}
          onPresetChange={setApachePreset}
          lighting={lighting}
          onToggleLighting={() => setLighting((l) => (l === 'studioLight' ? 'hangarDark' : 'studioLight'))}
          activeAnimation={apacheAnim}
          onAnimationChange={handleApacheAnimChange}
          isPlaying={isPlaying}
          onTogglePlay={() => setIsPlaying((p) => !p)}
          wireframe={wireframe}
          onToggleWireframe={() => setWireframe((v) => !v)}
          collapsed={dockCollapsed}
          onToggleCollapse={() => setDockCollapsed((v) => !v)}
          exporting={exporting}
          onExportGLB={() => apacheRef.current && runExport(apacheRef.current.exportGLB, apacheStats?.triangles)}
          onResetCamera={() => apacheRef.current?.resetCamera()}
        />
      ) : asset === 'abrams' ? (
        <AbramsControlDock
          preset={abramsPreset}
          onPresetChange={setAbramsPreset}
          lighting={lighting}
          onToggleLighting={() => setLighting((l) => (l === 'studioLight' ? 'hangarDark' : 'studioLight'))}
          activeAnimation={abramsAnim}
          onAnimationChange={handleAbramsAnimChange}
          isPlaying={isPlaying}
          onTogglePlay={() => setIsPlaying((p) => !p)}
          wireframe={wireframe}
          onToggleWireframe={() => setWireframe((v) => !v)}
          collapsed={dockCollapsed}
          onToggleCollapse={() => setDockCollapsed((v) => !v)}
          exporting={exporting}
          onExportGLB={() => abramsRef.current && runExport(abramsRef.current.exportGLB, abramsStats?.triangles)}
          onResetCamera={() => abramsRef.current?.resetCamera()}
        />
      ) : (
        <ControlDock
          preset={f22Preset}
          onPresetChange={setF22Preset}
          lighting={lighting}
          onToggleLighting={() => setLighting((l) => (l === 'studioLight' ? 'hangarDark' : 'studioLight'))}
          activeAnimation={f22Anim}
          onAnimationChange={handleF22AnimChange}
          isPlaying={isPlaying}
          onTogglePlay={() => setIsPlaying((p) => !p)}
          canopyOpen={canopyOpen}
          onToggleCanopy={() => handleManualToggle(setCanopyOpen)}
          baysOpen={baysOpen}
          onToggleBays={() => handleManualToggle(setBaysOpen)}
          gearDown={gearDown}
          onToggleGear={() => handleManualToggle(setGearDown)}
          afterburner={afterburner}
          onToggleAfterburner={() => setAfterburner((v) => !v)}
          wireframe={wireframe}
          onToggleWireframe={() => setWireframe((v) => !v)}
          collapsed={dockCollapsed}
          onToggleCollapse={() => setDockCollapsed((v) => !v)}
          exporting={exporting}
          onExportGLB={() => f22Ref.current && runExport(f22Ref.current.exportGLB, f22Stats?.triangles)}
          onResetCamera={() => f22Ref.current?.resetCamera()}
        />
      )}
    </main>
  );
}
