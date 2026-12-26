import {
  ChevronDown,
  ChevronUp,
  Download,
  Flame,
  Grid3X3,
  Layers,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Sun,
} from 'lucide-react';
import { F22_ANIMATION_LIST, type F22AnimationId } from '../model/f22Animations';
import type { CameraPreset, LightingTheme } from './F22Viewport';

interface ControlDockProps {
  preset: CameraPreset;
  onPresetChange: (preset: CameraPreset) => void;
  lighting: LightingTheme;
  onToggleLighting: () => void;
  activeAnimation: F22AnimationId;
  onAnimationChange: (id: F22AnimationId) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  canopyOpen: boolean;
  onToggleCanopy: () => void;
  baysOpen: boolean;
  onToggleBays: () => void;
  gearDown: boolean;
  onToggleGear: () => void;
  afterburner: boolean;
  onToggleAfterburner: () => void;
  wireframe: boolean;
  onToggleWireframe: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  exporting: boolean;
  onExportGLB: () => void;
  onResetCamera: () => void;
}

const CAMERA_OPTIONS: Array<{ id: CameraPreset; label: string }> = [
  { id: 'threeQuarter', label: '3/4' },
  { id: 'front', label: 'Frente' },
  { id: 'side', label: 'Lado' },
  { id: 'top', label: 'Arriba' },
  { id: 'rear', label: 'Atrás' },
  { id: 'underside', label: 'Inferior' },
  { id: 'cockpit', label: 'Cabina' },
  { id: 'nozzles', label: 'Toberas' },
  { id: 'quad', label: '4 vistas' },
];

export function ControlDock({
  preset,
  onPresetChange,
  lighting,
  onToggleLighting,
  activeAnimation,
  onAnimationChange,
  isPlaying,
  onTogglePlay,
  canopyOpen,
  onToggleCanopy,
  baysOpen,
  onToggleBays,
  gearDown,
  onToggleGear,
  afterburner,
  onToggleAfterburner,
  wireframe,
  onToggleWireframe,
  collapsed,
  onToggleCollapse,
  exporting,
  onExportGLB,
  onResetCamera,
}: ControlDockProps) {
  const isLight = lighting === 'studioLight';

  // Solid / semi-opaque rgba surfaces (zero backdrop-blur over WebGL canvas)
  const dockSurface = isLight
    ? 'bg-[#f4f6f9]/95 text-[#111827] border border-[#111827]/12 shadow-[0_8px_30px_rgba(15,23,42,0.10)]'
    : 'bg-[#1a2029]/95 text-[#f1f5f9] border border-white/12 shadow-[0_12px_36px_rgba(0,0,0,0.45)]';

  const dividerColor = isLight ? 'bg-[#111827]/12' : 'bg-white/12';

  const tabClass = (active: boolean) => {
    if (active) {
      return isLight
        ? 'bg-[#18202c] text-white'
        : 'bg-[#e2e8f0] text-[#0f172a]';
    }
    return isLight
      ? 'text-[#334155] hover:bg-[#111827]/8 hover:text-[#0f172a]'
      : 'text-[#cbd5e1] hover:bg-white/10 hover:text-white';
  };

  const toggleClass = (active: boolean) => {
    if (active) {
      return isLight
        ? 'bg-[#b45309] text-white'
        : 'bg-[#d97706] text-white';
    }
    return isLight
      ? 'text-[#334155] hover:bg-[#111827]/8 hover:text-[#0f172a]'
      : 'text-[#cbd5e1] hover:bg-white/10 hover:text-white';
  };

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-4 z-20 flex flex-col items-center px-3"
      style={{
        transform: collapsed ? 'translateY(calc(100% - 34px))' : 'translateY(0)',
        transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
      }}
    >
      {/* Collapse / Expand toggle tab anchored cleanly to dock top edge */}
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-expanded={!collapsed}
        className={`pointer-events-auto flex h-8 items-center gap-1.5 rounded-t-lg px-3.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b45309] ${dockSurface} border-b-0`}
      >
        {collapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        <span>{collapsed ? 'Mostrar controles' : 'Ocultar controles'}</span>
      </button>

      {/* Main unified horizontal dock (max-w 1040px, single-line controls, zero clutter) */}
      <div
        className={`pointer-events-auto flex max-w-[min(1040px,96vw)] flex-col gap-2 rounded-xl px-3 py-2.5 sm:px-4 ${dockSurface}`}
      >
        {/* Row 1: Camera Presets + Export Action */}
        <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1 shrink-0" role="tablist" aria-label="Vistas de cámara">
            {CAMERA_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={preset === opt.id}
                onClick={() => onPresetChange(opt.id)}
                className={`h-8 rounded-md px-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-[#b45309] ${tabClass(preset === opt.id)}`}
              >
                {opt.id === 'quad' ? (
                  <span className="inline-flex items-center gap-1">
                    <Grid3X3 className="h-3.5 w-3.5" />
                    {opt.label}
                  </span>
                ) : (
                  opt.label
                )}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className={`hidden h-5 w-px sm:block ${dividerColor}`} aria-hidden="true" />
            <button
              type="button"
              onClick={onResetCamera}
              title="Restablecer cámara"
              aria-label="Restablecer cámara"
              className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors shrink-0 ${tabClass(false)}`}
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onExportGLB}
              disabled={exporting}
              className="flex h-8 items-center gap-1.5 rounded-md bg-[#18202c] px-3.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#0f172a] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b45309]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{exporting ? 'Exportando...' : 'Exportar GLB'}</span>
            </button>
          </div>
        </div>

        {/* Hairline row separator */}
        <div className={`h-px w-full ${dividerColor}`} aria-hidden="true" />

        {/* Row 2: Animation Clips (GLB-embedded!) + Playback */}
        <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1 shrink-0" role="tablist" aria-label="Animaciones">
            <span className={`mr-1 text-xs font-medium shrink-0 ${isLight ? 'text-[#64748b]' : 'text-[#94a3b8]'}`}>
              Animación
            </span>
            <button
              type="button"
              role="tab"
              aria-selected={activeAnimation === 'none'}
              onClick={() => onAnimationChange('none')}
              className={`h-7 rounded-md px-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${tabClass(activeAnimation === 'none')}`}
            >
              Reposo
            </button>
            {F22_ANIMATION_LIST.map((anim) => (
              <button
                key={anim.id}
                type="button"
                role="tab"
                aria-selected={activeAnimation === anim.id}
                onClick={() => onAnimationChange(anim.id)}
                className={`h-7 rounded-md px-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${toggleClass(activeAnimation === anim.id)}`}
              >
                {anim.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={activeAnimation === 'none'}
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pausar animación' : 'Reproducir animación'}
            className={`inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors disabled:opacity-40 ${tabClass(false)}`}
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{isPlaying ? 'Pausar' : 'Reproducir'}</span>
          </button>
        </div>

        {/* Hairline row separator */}
        <div className={`h-px w-full ${dividerColor}`} aria-hidden="true" />

        {/* Row 3: Manual Articulations & Visual Inspection Switches */}
        <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onToggleCanopy}
              aria-pressed={canopyOpen}
              className={`h-7 rounded-md px-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${toggleClass(canopyOpen && activeAnimation === 'none')}`}
            >
              {canopyOpen ? 'Cerrar cabina' : 'Abrir cabina'}
            </button>
            <button
              type="button"
              onClick={onToggleBays}
              aria-pressed={baysOpen}
              className={`h-7 rounded-md px-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${toggleClass(baysOpen && activeAnimation === 'none')}`}
            >
              {baysOpen ? 'Cerrar bahías' : 'Abrir bahías'}
            </button>
            <button
              type="button"
              onClick={onToggleGear}
              aria-pressed={gearDown}
              className={`h-7 rounded-md px-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${toggleClass(gearDown && activeAnimation === 'none')}`}
            >
              {gearDown ? 'Guardar tren' : 'Desplegar tren'}
            </button>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onToggleAfterburner}
              aria-pressed={afterburner}
              className={`inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${toggleClass(afterburner)}`}
            >
              <Flame className="h-3.5 w-3.5" />
              <span>Toberas</span>
            </button>
            <button
              type="button"
              onClick={onToggleWireframe}
              aria-pressed={wireframe}
              className={`inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${tabClass(wireframe)}`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Malla</span>
            </button>
            <button
              type="button"
              onClick={onToggleLighting}
              className={`inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${tabClass(false)}`}
            >
              {isLight ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
              <span>{isLight ? 'Hangar' : 'Estudio'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
