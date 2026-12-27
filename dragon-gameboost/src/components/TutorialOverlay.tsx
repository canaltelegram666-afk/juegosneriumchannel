import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Compass, X } from 'lucide-react';

interface TutorialStep {
  targetId: string;
  title: string;
  description: string;
  tip: string;
}

const TUTORIAL_STEPS: TutorialStep[] = [
  {
    targetId: 'arena',
    title: '1. Arena del Dragón y Furia',
    description:
      'Aquí evoluciona el Dragón del Grupo desde Huevo de Magma hasta Dragón Ancestral. Toca al dragón para avivar su llama y cargar la barra de Furia.',
    tip: 'Cuando la Furia llega al 100%, tu siguiente victoria en minijuegos duplica los puntos (CRÍTICO ×2).',
  },
  {
    targetId: 'clasificacion',
    title: '2. Clasificación en Vivo y Duelos',
    description:
      'Consulta tu puesto frente al resto del grupo en Global, Semanal o Rachas. Puedes pulsar «Desafiar» en cualquier rival para retarlo.',
    tip: 'Abre la campana para ver los desafíos. Ambos podéis empezar en cuanto se envía el desafío. Tenéis hasta 12 horas para las cinco rondas, con el reinicio como límite. Cada modalidad puede repetirse. A igual número de aciertos gana el menor tiempo activo. Las pausas no amplían el plazo.',
  },
  {
    targetId: 'misiones',
    title: '3. Calendario de 7 Días y Misiones',
    description:
      'Cada día tiene un evento especial y una recompensa creciente en el calendario semanal. Completa las misiones diarias para ganar XP extra.',
    tip: 'Las misiones diarias también te regalan tiradas adicionales en el tragamonedas.',
  },
  {
    targetId: 'acciones',
    title: '4. Acciones del Día y tragamonedas',
    description:
      'Realiza tus cuidados diarios (Check-in, Regalo, Alimentar, Entrenar y Acariciar) y juega al tragamonedas para conseguir XP, cofres, giros ×2 o un duelo extra para hoy.',
    tip: 'Usa «Compartir mis logros» para publicar tu progreso en el tema Dinámicas.',
  },
  {
    targetId: 'retos',
    title: '5. Cuatro retos diarios',
    description:
      'Juega a Quiz Relámpago (con comodín 50/50), Memoria de Cristales, Caza de Runas y Cocina del Dragón.',
    tip: 'En Cocina, gira gratis para descubrir el juego del día. Lee su tutorial y pulsa «Empezar» cuando estés listo. Cada reto tiene siete niveles diarios.',
  },
  {
    targetId: 'ligas',
    title: '6. Ligas, Marcos y Perfil',
    description:
      'Subir de Liga multiplica todas tus ganancias de XP y desbloquea nuevas Auras Elementales y Marcos exclusivos para tu avatar.',
    tip: 'Pulsa tu alias arriba a la derecha cuando quieras cambiar tu foto, icono, marco o contraseña.',
  },
];

interface TutorialOverlayProps {
  open: boolean;
  onFinish: () => void;
}

export function TutorialOverlay({ open, onFinish }: TutorialOverlayProps) {
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    if (!open) {
      setStepIndex(0);
      return;
    }
    const step = TUTORIAL_STEPS[stepIndex];
    const el = document.getElementById(step.targetId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('ring-2', 'ring-[#F59E0B]', 'ring-offset-4', 'ring-offset-[#080607]', 'rounded-2xl');
      return () => {
        el.classList.remove('ring-2', 'ring-[#F59E0B]', 'ring-offset-4', 'ring-offset-[#080607]', 'rounded-2xl');
      };
    }
  }, [open, stepIndex]);

  if (!open) return null;

  const current = TUTORIAL_STEPS[stepIndex];
  const isLast = stepIndex === TUTORIAL_STEPS.length - 1;

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-3 sm:bottom-6 sm:px-6"
      role="dialog"
      aria-modal="false"
      aria-labelledby="tutorial-step-title"
    >
      <div className="pointer-events-auto w-full max-w-xl rounded-2xl border border-[#F59E0B]/70 bg-[#140B0E]/95 p-4 shadow-[0_20px_60px_rgba(0,0,0,0.9)] backdrop-blur-md sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-[#F59E0B]">
            <Compass className="h-4 w-4" aria-hidden="true" />
            <span className="font-mono-num">
              Tutorial · Paso {stepIndex + 1} de {TUTORIAL_STEPS.length}
            </span>
          </div>
          <button
            type="button"
            onClick={onFinish}
            aria-label="Saltar tutorial"
            className="flex items-center gap-1 rounded-lg border border-[#3C1D24] bg-[#1E1115] px-2.5 py-1 text-[11px] font-semibold text-[#C8B7BA] hover:text-white"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Saltar
          </button>
        </div>

        <h3 id="tutorial-step-title" className="font-display mt-2 text-lg font-bold text-white">
          {current.title}
        </h3>
        <p className="mt-1 text-sm leading-relaxed text-[#E4D5D8]">{current.description}</p>
        <p className="mt-2 rounded-lg border border-[#3C2914] bg-[#1D140B] px-3 py-2 text-xs font-medium text-[#FDE68A]">
          {current.tip}
        </p>

        {/* Progress dots + navigation */}
        <div className="mt-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            {TUTORIAL_STEPS.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setStepIndex(idx)}
                aria-label={`Ir al paso ${idx + 1}`}
                className={`h-2 rounded-full transition-all ${
                  idx === stepIndex ? 'w-6 bg-[#F59E0B]' : 'w-2 bg-[#47252C] hover:bg-[#783945]'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={stepIndex === 0}
              onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              className="flex items-center gap-1 rounded-lg border border-[#3C1D24] bg-[#1C1013] px-3 py-2 text-xs font-semibold text-white disabled:opacity-35"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Anterior
            </button>

            <button
              type="button"
              onClick={() => {
                if (isLast) onFinish();
                else setStepIndex((i) => Math.min(TUTORIAL_STEPS.length - 1, i + 1));
              }}
              className="flex items-center gap-1 rounded-lg bg-[#E62E3D] px-4 py-2 text-xs font-bold text-white hover:bg-[#F43F5E]"
            >
              {isLast ? '¡Empezar a jugar!' : 'Siguiente'}
              {!isLast && <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
