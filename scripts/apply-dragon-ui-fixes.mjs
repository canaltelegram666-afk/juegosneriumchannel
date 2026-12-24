import { readFileSync, writeFileSync } from 'node:fs';
import { brotliCompressSync, constants } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const root = process.cwd();
const file = path.join(root, 'dragon-gameboost/src/components/LeaderboardPanel.tsx');
let s = readFileSync(file, 'utf8');

// Compact challenge button above the ranking: one sword icon, red when active and grey when blocked.
const topButtonOld = \`<button
                type="button"
                disabled={rivalAbove.duelsPaused} onClick={() => onChallengeRival(rivalAbove)}
                className="flex items-center gap-1.5 rounded-lg bg-[#E62E3D] px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#F43F5E]"
              >
                <Swords className="h-3.5 w-3.5" aria-hidden="true" />
                <Swords className="h-4 w-4" aria-hidden="true" />
              </button>\`;
const topButtonNew = \`<button
                type="button"
                disabled={!!rivalAbove.duelsPaused}
                onClick={() => onChallengeRival(rivalAbove)}
                title={rivalAbove.duelsPaused ? 'No recibe desafíos' : 'Desafiar'}
                aria-label={rivalAbove.duelsPaused ? 'Desafíos desactivados' : 'Desafiar'}
                className={rivalAbove.duelsPaused ? "flex h-8 w-8 items-center justify-center rounded-lg border border-[#51464A] bg-[#292326] text-[#81777A] cursor-not-allowed" : "flex h-8 w-8 items-center justify-center rounded-lg border border-[#472028] bg-[#231216] text-[#E62E3D] hover:border-[#E62E3D] hover:bg-[#3A141C]"}
              >
                <Swords className="h-4 w-4" aria-hidden="true" />
              </button>\`;
if (s.includes(topButtonOld)) s = s.replace(topButtonOld, topButtonNew);

// Every player sees their own disabled-duel state; other players get the normal challenge control.
const rowOld = \`{!entry.isPlayer && (
                    <button
                      type="button"
                      disabled={!!entry.duelsPaused}
                      onClick={() => onChallengeRival(entry)}
                      title={\`Desafiar a \${entry.displayName}\`}
                      aria-label={\`Desafiar a \${entry.displayName}\`}
                      className={entry.duelsPaused ? "flex h-8 w-8 items-center justify-center rounded-lg border border-[#51464A] bg-[#292326] text-[#81777A] cursor-not-allowed" : "flex h-8 w-8 items-center justify-center rounded-lg border border-[#472028] bg-[#231216] text-[#E62E3D] transition-colors hover:border-[#E62E3D] hover:bg-[#3A141C] hover:text-[#F43F5E]"}
                    >
                      <Swords className="h-3.5 w-3.5" />
                    </button>
                  )}\`;
const rowNew = \`{entry.isPlayer ? (
                    entry.duelsPaused ? (
                      <span
                        title="Tus duelos están bloqueados"
                        aria-label="Tus duelos están bloqueados"
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#51464A] bg-[#292326] text-[#81777A] cursor-not-allowed"
                      >
                        <Swords className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    ) : null
                  ) : (
                    <button
                      type="button"
                      disabled={!!entry.duelsPaused}
                      onClick={() => onChallengeRival(entry)}
                      title={entry.duelsPaused ? 'No recibe desafíos' : \`Desafiar a \${entry.displayName}\`}
                      aria-label={entry.duelsPaused ? 'Desafíos desactivados' : \`Desafiar a \${entry.displayName}\`}
                      className={entry.duelsPaused ? "flex h-8 w-8 items-center justify-center rounded-lg border border-[#51464A] bg-[#292326] text-[#81777A] cursor-not-allowed" : "flex h-8 w-8 items-center justify-center rounded-lg border border-[#472028] bg-[#231216] text-[#E62E3D] transition-colors hover:border-[#E62E3D] hover:bg-[#3A141C] hover:text-[#F43F5E]"}
                    >
                      <Swords className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}\`;
if (!s.includes(rowOld)) throw new Error('No se encontró el bloque exacto del botón de la clasificación; no se modificará a ciegas.');
s = s.replace(rowOld, rowNew);
if (!s.includes('Tus duelos están bloqueados')) throw new Error('No se insertó el indicador de duelos propios.');
writeFileSync(file, s);

// Use Vite's base URL so the favicon resolves under /nerium-games-public/mascota/.
const publicDir = path.join(root, 'dragon-gameboost/public');
const htmlPath = path.join(root, 'dragon-gameboost/index.html');
let html = readFileSync(htmlPath, 'utf8');
html = html.replace(/<link rel="icon"[^>]*\/?>\s*/g, '');
if (!html.includes('</head>')) throw new Error('No se encontró </head> en el index.html del Dragón.');
html = html.replace('</head>', '    <link rel="icon" type="image/svg+xml" href="%BASE_URL%dragon-favicon.svg?v=2" />\n  </head>');
writeFileSync(htmlPath, html);
writeFileSync(path.join(publicDir, 'dragon-favicon.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#241015"/><circle cx="32" cy="32" r="27" fill="#3a141c" stroke="#e2a84a" stroke-width="2"/><text x="32" y="46" text-anchor="middle" font-size="42" font-family="Apple Color Emoji, Segoe UI Emoji, Noto Color Emoji, sans-serif">🐉</text></svg>\n');

const profile = path.join(root, 'dragon-gameboost/src/components/ProfileModal.tsx');
let p = readFileSync(profile, 'utf8');
p = p.replace('Retos pausados. Puedes seguir desafiando a otros jugadores.', 'No recibirás desafíos de otros jugadores.');
p = p.replace('Puedes recibir desafíos. Activa la pausa si estás ocupado.', 'Puedes recibir desafíos de otros jugadores.');
writeFileSync(profile, p);

execFileSync('tar', ['-cf', '/tmp/dragon-updated.tar', 'dragon-gameboost'], { cwd: root });
const packed = brotliCompressSync(readFileSync('/tmp/dragon-updated.tar'), { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).toString('base64');
writeFileSync(path.join(root, 'migration-source/dragon-gameboost.b64'), packed);
console.log('Fixed own-row disabled duel icon and base-aware Dragon favicon; archive rebuilt.');
