import React, { useState } from 'react';
import { BookOpen, CheckCircle2, HelpCircle, X } from 'lucide-react';
import { CORE_ACTIVE_COOKIES, SYNERGY_COMBOS, TOWERS } from '../data/gameData';
import { TowerBadgeSvg } from './IconsAndArt';

export type TutorialSectionId =
  | 'campaign'
  | 'cookies'
  | 'skills'
  | 'social'
  | 'ranking'
  | 'profile'
  | 'battle';

const SECTION_TUTORIALS: Record<
  TutorialSectionId,
  { title: string; subtitle: string; steps: string[] }
> = {
  campaign: {
    title: 'Tutorial: Campaña y Modos de Juego',
    subtitle: 'Elige cómo defender el taller navideño y progresa por los 50 niveles.',
    steps: [
      '1. Haz clic en "Jugar Nivel" o elige un nivel desbloqueado de los 5 mundos temáticos.',
      '2. Los 4 Eventos Semanales se desbloquean automáticamente uno por semana según la hora UTC del juego.',
      '3. Al superar 5 oleadas en partida, podrás lanzar el Contraataque Ninja contra la base del Grinch.',
    ],
  },
  cookies: {
    title: 'Tutorial: Galletas Activas y Combos de Defensa',
    subtitle: 'Aprende a combinar torres juntas y activar poderes sagrados en batalla.',
    steps: [
      '1. En el mapa, coloca torres de sinergia juntas (Elfo+Perro, Trampa+Muñeco, Campana+LED) para enlazar combos.',
      '2. Hornea o equipa 1 Galleta Legendaria aquí; su efecto pasivo se activará automáticamente en tus partidas.',
      '3. Durante el combate, pulsa las teclas 1, 2, 3 o 4 para activar las Galletas Activas y el láser de Rudolph.',
    ],
  },
  skills: {
    title: 'Tutorial: Árbol de Habilidades y Skins',
    subtitle: 'Invierte tu XP y Monedas de Chocolate en mejoras permanentes.',
    steps: [
      '1. Gasta XP en las 4 ramas del Árbol de Habilidades (Velocidad, Daño, Economía y Magia).',
      '2. Cambia la Skin del Elfo Arquero (Ninja, Mago o Mecánico) para modificar su tipo de ataque real.',
      '3. Activa skins cómicas para los enemigos (Sombrero de Copa, Gafas de Sol o Mochila Propulsora).',
    ],
  },
  social: {
    title: 'Tutorial: Retos Diarios, Regalos y Adviento',
    subtitle: 'Reclama recompensas gratuitas y desbloquea galletas misteriosas.',
    steps: [
      '1. Cada 500 puntos acumulados recibes un Regalo Sorpresa con monedas, galletas, skins o Daño Doble.',
      '2. Abre los días disponibles del Calendario de Adviento (1 al 25 de diciembre) para conseguir recompensas.',
      '3. Completa los 3 Retos Diarios para desbloquear una Galleta Misteriosa Legendaria.',
    ],
  },
  ranking: {
    title: 'Tutorial: Ranking Global y Semanal',
    subtitle: 'Compara tus mejores puntuaciones con guardianes de todo el mundo.',
    steps: [
      '1. Alterna entre la tabla Global (récords históricos) y la tabla Semanal.',
      '2. La clasificación Semanal se reinicia automáticamente cada lunes a las 00:00 UTC.',
      '3. Tu nombre e icono navideño de perfil aparecen junto a cada puntuación que registres en batalla.',
    ],
  },
  profile: {
    title: 'Tutorial: Tu Perfil de Guardián',
    subtitle: 'Personaliza cómo te ven los demás jugadores en el ranking.',
    steps: [
      '1. Escribe tu Nombre de Guardián (de 2 a 24 caracteres): ese nombre aparecerá en todas las tablas de ranking.',
      '2. Elige uno de los 8 iconos navideños de perfil para acompañarte en la clasificación.',
      '3. Pulsa "Guardar Perfil" para sincronizar tu nombre y avatar con tu cuenta en la nube.',
    ],
  },
  battle: {
    title: 'Cómo Jugar en la Arena de Defensa',
    subtitle: 'Guía rápida para defender el camino hacia el taller.',
    steps: [
      '1. En los niveles 1 al 6 desbloqueas una defensa nueva por nivel; selecciona tu torre y haz clic en el terreno.',
      '2. Las oleadas comienzan automáticamente tras unos segundos de preparación (o pulsa Adelantar arriba).',
      '3. Usa las teclas 1–4 para activar Galletas Sagradas y pulsa sobre una torre construida para mejorarla o venderla.',
    ],
  },
};

export const SectionTutorialBanner: React.FC<{
  section: TutorialSectionId;
  seenMap: Record<string, boolean>;
  onDismiss: (section: TutorialSectionId) => void;
  onReopen: (section: TutorialSectionId) => void;
}> = ({ section, seenMap, onDismiss, onReopen }) => {
  const info = SECTION_TUTORIALS[section];
  const dismissed = Boolean(seenMap[section]);

  if (dismissed) {
    return (
      <div className="mb-4 flex items-center justify-end">
        <button
          onClick={() => onReopen(section)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300 hover:text-amber-200 transition-colors"
        >
          <HelpCircle className="h-3.5 w-3.5" />
          Mostrar tutorial de este apartado
        </button>
      </div>
    );
  }

  return (
    <div className="mb-6 rounded-xl border border-amber-400/30 bg-[#132535] p-4 shadow-md">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-sm font-bold text-amber-300">{info.title}</div>
          <p className="mt-0.5 text-xs text-slate-300">{info.subtitle}</p>
        </div>
        <button
          onClick={() => onDismiss(section)}
          className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap"
        >
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
          Entendido
        </button>
      </div>
      <div className="mt-3 grid gap-2 md:grid-cols-3">
        {info.steps.map((st, idx) => (
          <div
            key={idx}
            className="rounded-lg border border-white/10 bg-slate-950/50 p-2.5 text-xs leading-relaxed text-slate-200"
          >
            {st}
          </div>
        ))}
      </div>
    </div>
  );
};

export const GameManualModal: React.FC<{
  open: boolean;
  onClose: () => void;
}> = ({ open, onClose }) => {
  const [tab, setTab] = useState<'basics' | 'towers' | 'cookies' | 'modes'>('basics');

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-amber-400/30 bg-[#0e1d2a] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 text-amber-400" />
            <h2 className="font-display text-xl font-bold text-white">
              Manual de Juego · Guardianes del Polo
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Cerrar manual"
            className="rounded-lg border border-white/10 bg-slate-900 p-2 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Manual Section Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-white/10 bg-slate-950/50 px-6 py-2.5">
          {(
            [
              ['basics', 'Cómo Jugar'],
              ['towers', 'Torres y Sinergias'],
              ['cookies', 'Galletas y Poderes'],
              ['modes', 'Modos y Contraataque'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === id ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto p-6 text-sm text-slate-200 space-y-5">
          {tab === 'basics' && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-white/10 bg-slate-900/70 p-4">
                  <h3 className="font-bold text-amber-300">1. Coloca tus Defensas</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                    Elige una torre en la columna derecha y haz clic sobre el terreno para
                    construirla. Las Trampas de Ratones se colocan directamente sobre o junto al
                    camino; el resto fuera de él.
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-900/70 p-4">
                  <h3 className="font-bold text-emerald-300">2. Oleadas Automáticas y Botín</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                    Tienes unos segundos de preparación antes de cada oleada y después comienza sola
                    (también puedes adelantarla). Al derrotar enemigos caerán Monedas de Chocolate:
                    pasa el cursor o haz clic sobre ellas para recogerlas al instante.
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-900/70 p-4">
                  <h3 className="font-bold text-sky-300">3. Mejora y Descongela</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                    Haz clic sobre cualquier torre ya construida para ver su alcance, mejorarla hasta
                    Nivel 3 o venderla. En el evento Tormenta de Nieve, haz clic en las torres
                    heladas para descongelarlas.
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-900/70 p-4">
                  <h3 className="font-bold text-rose-300">4. Cuenta en la Nube</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                    Inicia sesión con tu usuario y contraseña para guardar automáticamente monedas,
                    XP, galletas legendarias, calendario de Adviento y récords en la base de datos.
                  </p>
                </div>
              </div>
            </div>
          )}

          {tab === 'towers' && (
            <div className="space-y-6">
              <div className="grid gap-3 sm:grid-cols-2">
                {TOWERS.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-start gap-3 rounded-xl border border-white/10 bg-slate-900/70 p-3.5"
                  >
                    <TowerBadgeSvg type={t.id} size={38} />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-white">{t.name}</span>
                        <span className="font-mono-num text-xs text-amber-400">{t.cost} Monedas</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-300">{t.description}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <h3 className="font-bold text-amber-300 mb-2">Combos de Sinergia (colócalas cerca)</h3>
                <div className="grid gap-3 md:grid-cols-3">
                  {SYNERGY_COMBOS.map((c) => (
                    <div key={c.id} className="rounded-xl border border-white/10 bg-slate-900/70 p-3.5">
                      <div className="font-bold text-white text-xs">{c.name}</div>
                      <p className="mt-1 text-xs text-slate-300">{c.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'cookies' && (
            <div className="space-y-5">
              <div>
                <h3 className="font-bold text-amber-300 mb-2">Galletas Activas (Teclas 1–4)</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  {CORE_ACTIVE_COOKIES.map((c) => (
                    <div key={c.id} className="rounded-xl border border-white/10 bg-slate-900/70 p-3.5">
                      <div className="flex justify-between text-xs font-bold text-white">
                        <span>{c.name}</span>
                        <span className="font-mono-num text-amber-400">Tecla {c.hotkey}</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-300">{c.shortDesc}</p>
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-slate-900/70 p-4">
                <h3 className="font-bold text-white text-sm">20 Galletas Legendarias</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  Desbloquéalas en la pestaña "Galletas y Combos", abriendo Regalos Sorpresa o
                  completando los 3 Retos Diarios (Galleta Misteriosa). Equipa tu favorita para
                  activar su poder pasivo durante toda la partida (como la Galleta Fantasma que
                  revela enemigos ocultos o la Galleta Infinita que se regenera cada 30s).
                </p>
              </div>
            </div>
          )}

          {tab === 'modes' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-white/10 bg-slate-900/70 p-4">
                <h3 className="font-bold text-lime-300">Modo Contraataque (Elfo Ninja)</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  Tras defender 5 oleadas se habilita el botón "Contraataque Ninja". Controlas al
                  Elfo Ninja con WASD / Flechas, disparas shurikens con Clic o Espacio y esquivas
                  con Shift. Destruye cofres y la bóveda del Grinch en 45s para robar monedas extra
                  y desbloquear skins exclusivas.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-white/10 bg-slate-900/70 p-4">
                  <h4 className="font-bold text-cyan-300 text-xs">Modo Flash (3 Minutos)</h4>
                  <p className="mt-1 text-xs text-slate-300">
                    Oleadas infinitas cada 15s, máximo 3 galletas sagradas por partida y Jefes
                    Relámpago cada 30 segundos.
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-900/70 p-4">
                  <h4 className="font-bold text-amber-300 text-xs">Caos Total y Eventos en Vivo</h4>
                  <p className="mt-1 text-xs text-slate-300">
                    En Caos Total todo ocurre al doble de velocidad y las galletas tienen efectos
                    aleatorios. Los 4 Eventos de Diciembre añaden modificadores temáticos únicos.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
