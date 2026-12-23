import { readFileSync, writeFileSync } from 'node:fs';
import { brotliCompressSync, constants } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const root = process.cwd();
const file = path.join(root, 'dragon-gameboost/src/components/LeaderboardPanel.tsx');
let s = readFileSync(file, 'utf8');

s = s.replace(
  /className="flex items-center gap-1\.5 rounded-lg bg\[#E62E3D\] px-3 py-1\.5 text-xs font-bold text-white transition-colors hover:bg\[#F43F5E\]"/,
  "className={rivalAbove.duelsPaused ? 'flex h-8 w-8 items-center justify-center rounded-lg border border-[#51464A] bg-[#292326] text-[#81777A] cursor-not-allowed' : 'flex h-8 w-8 items-center justify-center rounded-lg border border-[#472028] bg-[#231216] text-[#E62E3D] hover:border-[#E62E3D] hover:bg-[#3A141C]'}"
);
s = s.replace(
  "{rivalAbove.duelsPaused ? 'En pausa' : 'Desafiar'}",
  '<Swords className="h-4 w-4" aria-hidden="true" />'
);

const oldRow = '{!entry.isPlayer && entry.duelsPaused && <span className="text-xs text-[#dcbfa4]" title="No recibe desafíos">En pausa</span>}\n                  {!entry.isPlayer && !entry.duelsPaused && (';
const newRow = '{!entry.isPlayer && (';
if (s.includes(oldRow)) s = s.replace(oldRow, newRow);
s = s.replace(
  'type="button"\n                      onClick={() => onChallengeRival(entry)}',
  'type="button"\n                      disabled={!!entry.duelsPaused}\n                      onClick={() => onChallengeRival(entry)}'
);
s = s.replace(
  'className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#472028] bg-[#231216] text-[#F4D9DC] transition-colors hover:border-[#E62E3D] hover:bg-[#3A141C] hover:text-white"',
  'className={entry.duelsPaused ? "flex h-8 w-8 items-center justify-center rounded-lg border border-[#51464A] bg-[#292326] text-[#81777A] cursor-not-allowed" : "flex h-8 w-8 items-center justify-center rounded-lg border border-[#472028] bg-[#231216] text-[#E62E3D] transition-colors hover:border-[#E62E3D] hover:bg-[#3A141C] hover:text-[#F43F5E]"}'
);
if (s.includes("'En pausa'") || s.includes('>En pausa</span>')) throw new Error('Quedó texto En pausa en la clasificación.');
if (!s.includes('disabled={!!entry.duelsPaused}')) throw new Error('No se pudo aplicar el bloqueo visual de la clasificación.');
writeFileSync(file, s);

const profile = path.join(root, 'dragon-gameboost/src/components/ProfileModal.tsx');
let p = readFileSync(profile, 'utf8');
p = p.replace('Retos pausados. Puedes seguir desafiando a otros jugadores.', 'No recibirás desafíos de otros jugadores.');
p = p.replace('Puedes recibir desafíos. Activa la pausa si estás ocupado.', 'Puedes recibir desafíos de otros jugadores.');
writeFileSync(profile, p);

execFileSync('tar', ['-cf', '/tmp/dragon-updated.tar', 'dragon-gameboost'], { cwd: root });
const packed = brotliCompressSync(readFileSync('/tmp/dragon-updated.tar'), { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).toString('base64');
writeFileSync(path.join(root, 'migration-source/dragon-gameboost.b64'), packed);
console.log('Dragon duel icons patched and archive rebuilt.');
