import {
  ChevronDown,
  ChevronUp,
  Download,
  Grid,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Sun,
} from 'lucide-react';
import { ABRAMS_ANIMATION_LIST, type AbramsAnimationId } from '../model/abrams/abramsAnimations';
import type { AbramsCameraPreset, StudioTheme } from './AbramsViewport';

interface AbramsControlDockProps {
  preset: AbramsCameraPreset;
  onPresetChange: (p: AbramsCameraPreset) => void;
  lighting: StudioTheme;
  onToggleLighting: () => void;
  activeAnimation: AbramsAnimationId;
  onAnimationChange: (id: AbramsAnimationId) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  wireframe: boolean;
  onToggleWireframe: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  exporting: boolean;
  onExportGLB: () => void;
  onResetCamera: () => void;
}

const VIEW_BUTTONS: Array<{ id: AbramsCameraPreset; label: string }> = [
  { id: 'threeQuarter', label: '3/4' },
  { id: 'front', label: 'Frente' },
  { id: 'side', label: 'Lado' },
  { id: 'top', label: 'Arriba' },
  { id: 'rear', label: 'Atrás' },
  { id: 'turret', label: 'Torreta' },
  { id: 'tracks', label: 'Orugas' },
  { id: 'interior', label: 'Interior' },
  { id: 'quad', label: '4 vistas' },
];

export function AbramsControlDock({
  preset,
  onPresetChange,
  lighting,
  onToggleLighting,
  activeAnimation,
  onAnimationChange,
  isPlaying,
  onTogglePlay,
  wireframe,
  onToggleWireframe,
  collapsed,
  onToggleCollapse,
  exporting,
  onExportGLB,
  onResetCamera,
}: AbramsControlDockProps) {
  const isLight = lighting === 'studioLight';

  // Solid/semi-opaque panel (ZERO backdrop-filter over WebGL!)
  const surface = isLight
    ? 'border-[#111827]/12 bg-[#eef2f6]/95 text-[#111827]'
    : 'border-white/12 bg-[#1a2029]/95 text-[#f1f5f9]';

  const btnBase = isLight
    ? 'text-[#334155] hover:bg-[#111827]/8 hover:text-[#0f172a]'
    : 'text-[#cbd5e1] hover:bg-white/10 hover:text-white';

  const btnActive = isLight
    ? 'bg-[#8f6835] text-white'
    : 'bg-[#d4a359] text-[#111827]';

  if (collapsed) {
    return (
      <div className="fixed bottom-4 left-1/2 z-20 -translate-x-1/2">
        <button
          type="button"
          onClick={onToggleCollapse}
          className={`flex items-center gap-2 rounded-lg border px-4 py-1.5 text-xs font-medium shadow-sm transition-colors ${surface}`}
          title="Mostrar controles (H)"
        >
          <ChevronUp className="h-3.5 w-3.5" />
          <span>Controles</span>
        </button>
      </div>
    );
  }

  return (
    <section
      aria-label="Controles del M1 Abrams"
      className={`fixed bottom-4 left-1/2 z-20 flex w-fit max-w-[calc(100vw-24px)] -translate-x-1/2 flex-col gap-1.5 rounded-xl border px-3 py-2 shadow-lg ${surface}`}
    >
      {/* Row 1: Camera Views + Quick Utilities + Export GLB */}
      <div className="flex flex-wrap items-center justify-center gap-1">
        {VIEW_BUTTONS.map((v) => {
          const active = preset === v.id;
          return (
            <button
              key={v.id}
              type="button"
              onClick={() => onPresetChange(v.id)}
              className={`whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                active ? btnActive : btnBase
              }`}
            >
              {v.label}
            </button>
          );
        })}

        <span className={`mx-1 h-4 w-px ${isLight ? 'bg-[#111827]/15' : 'bg-white/15'}`} aria-hidden="true" />

        <button
          type="button"
          onClick={onToggleWireframe}
          className={`flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
            wireframe ? btnActive : btnBase
          }`}
          title="Alternar malla (wireframe)"
        >
          <Grid className="h-3 w-3" />
          <span>Malla</span>
        </button>

        <button
          type="button"
          onClick={onToggleLighting}
          className={`flex items-center justify-center rounded-md p-1.5 transition-colors ${btnBase}`}
          title={isLight ? 'Hangar oscuro' : 'Estudio claro'}
          aria-label="Cambiar iluminación"
        >
          {isLight ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
        </button>

        <button
          type="button"
          onClick={onResetCamera}
          className={`flex items-center justify-center rounded-md p-1.5 transition-colors ${btnBase}`}
          title="Restablecer cámara"
          aria-label="Restablecer cámara"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={onExportGLB}
          disabled={exporting}
          className={`ml-1 flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors disabled:opacity-60 ${
            isLight
              ? 'bg-[#111827] text-white hover:bg-[#1f2937]'
              : 'bg-[#f1f5f9] text-[#0f172a] hover:bg-white'
          }`}
        >
          <Download className="h-3 w-3" />
          <span>{exporting ? 'Exportando…' : 'Exportar GLB'}</span>
        </button>

        <button
          type="button"
          onClick={onToggleCollapse}
          className={`flex items-center justify-center rounded-md p-1.5 transition-colors ${btnBase}`}
          title="Ocultar controles (H)"
          aria-label="Ocultar controles"
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Row 2: 6 Embedded GLB Animations + Play/Pause */}
      <div className="flex flex-wrap items-center justify-center gap-1 border-t border-current/10 pt-1.5">
        <button
          type="button"
          onClick={onTogglePlay}
          className={`flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${btnBase}`}
          title="Reproducir / Pausar (Espacio)"
        >
          {isPlaying && activeAnimation !== 'none' ? (
            <Pause className="h-3 w-3" />
          ) : (
            <Play className="h-3 w-3" />
          )}
          <span>{isPlaying && activeAnimation !== 'none' ? 'Pausa' : 'Play'}</span>
        </button>

        <button
          type="button"
          onClick={() => onAnimationChange('none')}
          className={`whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
            activeAnimation === 'none' ? btnActive : btnBase
          }`}
        >
          Reposo
        </button>

        {ABRAMS_ANIMATION_LIST.map((anim) => {
          const active = activeAnimation === anim.id;
          return (
            <button
              key={anim.id}
              type="button"
              onClick={() => onAnimationChange(anim.id)}
              className={`whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                active ? btnActive : btnBase
              }`}
            >
              {anim.label}
            </button>
          );
        })}
      </div>
    </section>
  );
}
