import { readFileSync, writeFileSync } from 'node:fs';
import { brotliCompressSync, constants } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const root = process.cwd();
const leaderboard = path.join(root, 'dragon-gameboost/src/components/LeaderboardPanel.tsx');
let source = readFileSync(leaderboard, 'utf8');

const topOld = `className="flex items-center gap-1.5 rounded-lg bg-[#E62E3D] px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#F43F5E]"
              >
                <Swords className="h-3.5 w-3.5" aria-hidden="true" />
                {rivalAbove.duelsPaused ? 'En pausa' : 'Desafiar'}`;
const topNew = `className={` + "`" + `flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${rivalAbove.duelsPaused ? 'cursor-not-allowed border-[#51464A] bg-[#292326] text-[#81777A]' : 'border-[#472028] bg-[#231216] text-[#E62E3D] hover:border-[#E62E3D] hover:bg-[#3A141C] hover:text-[#F43F5E]'}` + "`" + `}
                title={rivalAbove.duelsPaused ? 'No recibe desafíos' : \\`Desafiar a ${rivalAbove.displayName}\\`}
                aria-label={rivalAbove.duelsPaused ? 'Desafíos desactivados' : \\`Desafiar a ${rivalAbove.displayName}\\`}
              >
                <Swords className="h-4 w-4" aria-hidden="true" />`;
if (source.includes(topOld)) source = source.replace(topOld, topNew);
else if (!source.includes('No recibe desafíos') || source.includes("rivalAbove.duelsPaused ? 'En pausa'")) throw new Error('No se pudo localizar el botón superior de duelos.');

const rowOld = `{!entry.isPlayer && entry.duelsPaused && <span className="text-xs text-[#dcbfa4]" title="No recibe desafíos">En pausa</span>}
                  {!entry.isPlayer && !entry.duelsPaused && (
                    <button
                      type="button"
                      onClick={() => onChallengeRival(entry)}
                      title={`Desafiar a ${entry.displayName}`}
                      aria-label={`Desafiar a ${entry.displayName}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#472028] bg-[#231216] text-[#F4D9DC] transition-colors hover:border-[#E62E3D] hover:bg-[#3A141C] hover:text-white"
                    >
                      <Swords className="h-3.5 w-3.5" />
                    </button>
                  )}`;
const rowNew = `{!entry.isPlayer && (
                    <button
                      type="button"
                      disabled={!!entry.duelsPaused}
                      onClick={() => onChallengeRival(entry)}
                      title={entry.duelsPaused ? 'No recibe desafíos' : \\`Desafiar a ${entry.displayName}\\`}
                      aria-label={entry.duelsPaused ? 'Desafíos desactivados' : \\`Desafiar a ${entry.displayName}\\`}
                      className={` + "`" + `flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${entry.duelsPaused ? 'cursor-not-allowed border-[#51464A] bg-[#292326] text-[#81777A]' : 'border-[#472028] bg-[#231216] text-[#E62E3D] hover:border-[#E62E3D] hover:bg-[#3A141C] hover:text-[#F43F5E]'}` + "`" + `}
                    >
                      <Swords className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}`;
if (source.includes(rowOld)) source = source.replace(rowOld, rowNew);
else if (!source.includes('disabled={!!entry.duelsPaused}')) throw new Error('No se pudo localizar el botón de duelos de la clasificación.');
writeFileSync(leaderboard, source);

const profile = path.join(root, 'dragon-gameboost/src/components/ProfileModal.tsx');
let profileSource = readFileSync(profile, 'utf8');
profileSource = profileSource.replace(
  "gameState.duelsPaused?'Retos pausados. Puedes seguir desafiando a otros jugadores.':'Puedes recibir desafíos. Activa la pausa si estás ocupado.'",
  "gameState.duelsPaused?'No recibirás desafíos de otros jugadores.':'Puedes recibir desafíos de otros jugadores.'"
);
writeFileSync(profile, profileSource);

execFileSync('tar', ['-cf', '/tmp/dragon-updated.tar', 'dragon-gameboost'], { cwd: root });
const packed = brotliCompressSync(readFileSync('/tmp/dragon-updated.tar'), { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).toString('base64');
writeFileSync(path.join(root, 'migration-source/dragon-gameboost.b64'), packed);
console.log('Dragon UI fixes applied and source archive rebuilt.');
