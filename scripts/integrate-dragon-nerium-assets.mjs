import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const appRoot = path.join(root, 'dragon-gameboost');
const publicRoot = path.join(appRoot, 'public');
const archivePath = path.join(root, 'migration-source', 'dragon_nerium_assets_combinados.zip');
const tempRoot = path.join(root, '.tmp-dragon-nerium-assets');

if (!existsSync(archivePath)) {
  throw new Error('Missing migration-source/dragon_nerium_assets_combinados.zip.');
}
if (!existsSync(path.join(appRoot, 'src/components/DragonArtwork.tsx'))) {
  throw new Error('Dragon GameBoost source was not restored before visual integration.');
}

rmSync(tempRoot, { recursive: true, force: true });
mkdirSync(tempRoot, { recursive: true });
execFileSync('unzip', ['-q', '-o', archivePath, '-d', tempRoot], { stdio: 'inherit' });

try {
  const bundleManifest = JSON.parse(readFileSync(path.join(tempRoot, 'manifest.json'), 'utf8'));
  if (!Array.isArray(bundleManifest.stages) || bundleManifest.stages.length !== 12) {
    throw new Error('The visual bundle must contain exactly 12 numbered growth stages.');
  }

  const dragonPublic = path.join(publicRoot, 'iconos', 'dragon');
  const stageDirectory = path.join(dragonPublic, 'stages');
  mkdirSync(stageDirectory, { recursive: true });

  const backgroundPartsDir = path.join(root, 'migration-source', 'dragon-lair-hq-parts');
  if (!existsSync(backgroundPartsDir)) throw new Error('Missing final illustrated Dragon lair background parts.');
  const backgroundParts = readdirSync(backgroundPartsDir).filter((name) => /^part-\d+\.b64$/.test(name)).sort();
  if (backgroundParts.length !== 3) throw new Error('Expected six parts for the final illustrated Dragon lair background.');
  const backgroundBase64 = backgroundParts.map((name) => readFileSync(path.join(backgroundPartsDir, name), 'utf8').trim()).join('');
  const backgroundBytes = Buffer.from(backgroundBase64, 'base64');
  if (backgroundBytes.toString('ascii', 0, 4) !== 'RIFF' || backgroundBytes.toString('ascii', 8, 12) !== 'WEBP') {
    throw new Error('The final illustrated Dragon lair background is not a valid WebP image.');
  }
  writeFileSync(path.join(dragonPublic, 'dragon-lair-volcanic.webp'), backgroundBytes);

  const copiedStageNumbers = new Set();
  for (const stage of bundleManifest.stages) {
    const number = Number(stage.number);
    if (!Number.isInteger(number) || number < 1 || number > 12 || copiedStageNumbers.has(number)) {
      throw new Error('Invalid or duplicate dragon stage number: ' + stage.number);
    }
    const sourcePath = path.join(tempRoot, stage.file);
    if (!existsSync(sourcePath)) throw new Error('Missing dragon stage image: ' + stage.file);
    copyFileSync(sourcePath, path.join(stageDirectory, path.basename(stage.file)));
    copiedStageNumbers.add(number);
  }
  if (copiedStageNumbers.size !== 12) {
    throw new Error('Not all 12 dragon growth illustrations were copied.');
  }

  const rootAssets = [
    'favicon.ico',
    'favicon-16.png',
    'favicon-32.png',
    'favicon-48.png',
    'apple-touch-icon.png',
    'icon-192.png',
    'icon-512.png',
    'vista-previa.jpg',
  ];
  for (const name of rootAssets) {
    const sourcePath = path.join(tempRoot, name);
    if (!existsSync(sourcePath)) throw new Error('Missing visual bundle asset: ' + name);
    copyFileSync(sourcePath, path.join(publicRoot, name));
  }

  const logoName = bundleManifest.logo || 'logo-nacimiento.png';
  const logoPath = path.join(tempRoot, logoName);
  if (!existsSync(logoPath)) throw new Error('Missing selected birth logo: ' + logoName);
  copyFileSync(logoPath, path.join(publicRoot, 'logo-nacimiento.png'));
  writeFileSync(
    path.join(publicRoot, 'dragon-assets-manifest.json'),
    JSON.stringify(bundleManifest, null, 2) + '\n',
  );

  const artworkPath = path.join(appRoot, 'src/components/DragonArtwork.tsx');
  const previousArtwork = readFileSync(artworkPath, 'utf8');
  if (!previousArtwork.includes("src={import.meta.env.BASE_URL+'iconos/dragon/'+stageIndex+'.webp'}")) {
    throw new Error('DragonArtwork.tsx does not match the expected source version; refusing an unsafe replacement.');
  }

  const artwork = [
    "import { DragonAura } from '../types/game';",
    '',
    'interface DragonArtworkProps {',
    '  stageIndex: number; // Existing group stage, 1..5',
    '  level: number;',
    '  progressPct: number; // Progress within the current XP level, 0..2000',
    '  aura: DragonAura;',
    '  hitTrigger: number;',
    '  furyFull: boolean;',
    '}',
    '',
    'const DRAGON_STAGE_FILES = [',
    "  'stage-01-huevo.png',",
    "  'stage-02-huevo-fisurado.png',",
    "  'stage-03-huevo-agrietado.png',",
    "  'stage-04-eclosion.png',",
    "  'stage-05-nacimiento.png',",
    "  'stage-06-cria.png',",
    "  'stage-07-bebe.png',",
    "  'stage-08-bebe-alado.png',",
    "  'stage-09-pequeno.png',",
    "  'stage-10-joven.png',",
    "  'stage-11-adulto.png',",
    "  'stage-12-legendario.png',",
    '] as const;',
    '',
    'const STAGE_IMAGE_RANGES = [[1, 3], [4, 6], [7, 8], [9, 10], [11, 12]] as const;',
    '',
    '// [image height, transparent-bottom correction, contact-shadow width]',
    'const IMAGE_LAYOUTS = [',
    '  [54, 7.7, 66], [55, 7.7, 66], [58, 7.7, 66],',
    '  [66, 7.7, 78], [72, 7.7, 72], [76, 7.8, 78],',
    '  [80, 7.7, 78], [84, 7.7, 82], [86, 7.7, 70],',
    '  [90, 7.7, 76], [94, 7.7, 78], [100, 13.8, 86],',
    '] as const;',
    '',
    'export function DragonArtwork({ stageIndex, level, progressPct, aura, hitTrigger, furyFull }: DragonArtworkProps) {',
    '  const safeStageIndex = Math.min(5, Math.max(1, Math.floor(stageIndex || 1)));',
    '  const [firstImage, lastImage] = STAGE_IMAGE_RANGES[safeStageIndex - 1];',
    '  // Five XP levels belong to each existing group stage; this avoids visual resets.',
    '  const firstLevelInStage = (safeStageIndex - 1) * 5 + 1;',
    '  const completedLevels = Math.min(4, Math.max(0, Math.floor(level || firstLevelInStage) - firstLevelInStage));',
    '  const progressWithinLevel = Math.max(0, Math.min(1, progressPct / 2000));',
    '  const stageProgress = Math.max(0, Math.min(1, (completedLevels + progressWithinLevel) / 5));',
    '  const imageNumber = firstImage + Math.round((lastImage - firstImage) * stageProgress);',
    '  const imageFile = DRAGON_STAGE_FILES[imageNumber - 1];',
    '  const [height, inset, contactWidth] = IMAGE_LAYOUTS[imageNumber - 1];',
    "  const light = aura.id === 'crimson' ? '#ff7b26' : aura.secondaryHex;",
    '',
    '  return (',
    "    <div className='dragon-ground' aria-hidden='true'>",
    "      <svg width='0' height='0' className='absolute' focusable={false}>",
    "        <defs>",
    "          <filter id='obsidian-shade' colorInterpolationFilters='sRGB' x='-15%' y='-15%' width='130%' height='130%'>",
    "            <feGaussianBlur in='SourceAlpha' stdDeviation='2.5' result='soft' />",
    "            <feOffset in='soft' dx='0' dy='3' result='shadow' />",
    "            <feFlood floodColor='#090300' floodOpacity='.55' result='dark' />",
    "            <feComposite in='dark' in2='shadow' operator='in' result='shade' />",
    "            <feMerge><feMergeNode in='shade' /><feMergeNode in='SourceGraphic' /></feMerge>",
    "          </filter>",
    "        </defs>",
    "      </svg>",
    "      <div className='dragon-radiance' style={{ color: light, opacity: furyFull ? 0.32 : 0.14 + Math.min(100, progressPct) * 0.0012 }} />",
    "      <div className='dragon-body' style={{ height: String(height) + '%' }}>",
    "        <div className='dragon-contact' style={{ width: String(contactWidth) + '%' }} />",
    '        <img',
    '          key={hitTrigger}',
    "          className={hitTrigger ? 'animate-dragon-hit' : ''}",
    '          draggable={false}',
    "          alt={''}",
    "          style={{ transformOrigin: '50% 100%', transform: 'translateY(' + inset + '%)', filter: 'url(#obsidian-shade)' }}",
    "          src={import.meta.env.BASE_URL + 'iconos/dragon/stages/' + imageFile}",
    '        />',
    '      </div>',
    '    </div>',
    '  );',
    '}',
  ].join('\n');
  writeFileSync(artworkPath, artwork);

  const dragonStagePath = path.join(appRoot, 'src/components/DragonStage.tsx');
  let dragonStage = readFileSync(dragonStagePath, 'utf8');
  const oldLair = `<div aria-hidden="true" className="dragon-lair" style={{backgroundImage:'url('+import.meta.env.BASE_URL+'iconos/dragon/guarida.webp)'}}/>`;
  const newLair = `<div aria-hidden="true" className="dragon-lair" style={{ backgroundColor: '#110a15', backgroundImage: 'linear-gradient(180deg, rgba(9,4,14,.26) 0%, rgba(9,4,14,.08) 28%, rgba(9,4,8,.10) 62%, rgba(5,2,7,.48) 100%), radial-gradient(ellipse at 50% 70%, rgba(255,73,28,.24), transparent 48%), radial-gradient(ellipse at 50% 100%, rgba(255,91,36,.25), transparent 42%), radial-gradient(ellipse at 50% 54%, transparent 42%, rgba(4,1,8,.50) 100%), url(' + import.meta.env.BASE_URL + 'iconos/dragon/dragon-lair-volcanic.webp?v=3)', backgroundSize: 'cover', backgroundPosition: 'center 55%' }} />`;
  if (dragonStage.includes(oldLair)) {
    dragonStage = dragonStage.replace(oldLair, newLair);
    writeFileSync(dragonStagePath, dragonStage);
  } else if (!dragonStage.includes(newLair)) {
    throw new Error('Could not locate the existing Dragon lair background for the volcanic scene refresh.');
  }
  const lairStylesPath = path.join(appRoot, 'src/index.css');
  let lairStyles = readFileSync(lairStylesPath, 'utf8');
  const lairFx = `
/* NERIUM VOLCANIC LAIR ATMOSPHERE */
.dragon-lair {
  background-size: cover !important;
  background-position: center 55% !important;
  filter: saturate(1.12) contrast(1.06);
}
.dragon-lair::after {
  content: "";
  position: absolute;
  inset: 0;
  pointer-events: none;
  background:
    radial-gradient(circle at 13% 69%, rgba(255,127,62,.9) 0 1px, transparent 2px),
    radial-gradient(circle at 23% 82%, rgba(255,75,35,.76) 0 1px, transparent 2px),
    radial-gradient(circle at 79% 74%, rgba(255,145,69,.82) 0 1px, transparent 2px),
    radial-gradient(circle at 89% 84%, rgba(255,79,34,.72) 0 1px, transparent 2px),
    radial-gradient(ellipse at 50% 96%, rgba(255,75,28,.2), transparent 45%);
  mix-blend-mode: screen;
  opacity: .46;
  animation: nerium-lair-embers 9s ease-in-out infinite alternate;
}
@keyframes nerium-lair-embers {
  from { opacity: .28; filter: brightness(.92); }
  to { opacity: .66; filter: brightness(1.1); }
}
@media (max-width: 640px) {
  .dragon-lair { background-position: center 55% !important; }
}
@media (prefers-reduced-motion: reduce) {
  .dragon-lair::after { animation: none; }
}
`;
  if (!lairStyles.includes('/* NERIUM VOLCANIC LAIR ATMOSPHERE */')) {
    lairStyles += '\n' + lairFx + '\n';
    writeFileSync(lairStylesPath, lairStyles);
  }

  const stageCall = '          stageIndex={stage.stageIndex}\n          progressPct={stage.progressPct}';
  const updatedStageCall = '          stageIndex={stage.stageIndex}\n          level={stage.level}\n          progressPct={stage.progressPct}';
  if (!dragonStage.includes(updatedStageCall)) {
    if (dragonStage.split(stageCall).length - 1 !== 1) {
      throw new Error('Could not locate the single DragonArtwork call to pass the current XP level.');
    }
    dragonStage = dragonStage.replace(stageCall, updatedStageCall);
    writeFileSync(dragonStagePath, dragonStage);
  }

  const avatarPath = path.join(appRoot, 'src/components/AvatarBadge.tsx');
  let avatarSource = readFileSync(avatarPath, 'utf8');
  const oldAvatar = 'src={import.meta.env.BASE_URL+"iconos/dragon/sello.webp"}';
  const newAvatar = 'src={import.meta.env.BASE_URL+"dragon-crest.svg"}';
  if (!avatarSource.includes(newAvatar)) {
    if (avatarSource.split(oldAvatar).length - 1 !== 1) {
      throw new Error('Could not locate the Dragon avatar badge image reference.');
    }
    avatarSource = avatarSource.replace(oldAvatar, newAvatar);
    writeFileSync(avatarPath, avatarSource);
  }

  const htmlPath = path.join(appRoot, 'index.html');
  let html = readFileSync(htmlPath, 'utf8');
  const oldFavicon = /<link rel="icon" type="image\/webp" href="%BASE_URL%iconos\/dragon\/sello\.webp\?v=\d+"\s*\/?>/;
  if (!html.includes('favicon-32.png')) {
    if (!oldFavicon.test(html)) throw new Error('Could not locate the current Dragon favicon declaration.');
    const faviconLinks = [
      '<link rel="icon" type="image/svg+xml" href="%BASE_URL%dragon-crest.svg?v=1" />',
      '<link rel="icon" type="image/png" sizes="16x16" href="%BASE_URL%favicon-16.png?v=6" />',
      '<link rel="icon" type="image/png" sizes="32x32" href="%BASE_URL%favicon-32.png?v=6" />',
      '<link rel="icon" type="image/png" sizes="48x48" href="%BASE_URL%favicon-48.png?v=6" />',
      '<link rel="apple-touch-icon" sizes="180x180" href="%BASE_URL%apple-touch-icon.png?v=6" />',
      '<meta property="og:image" content="%BASE_URL%logo-nacimiento.png?v=6" />',
      '<meta name="twitter:image" content="%BASE_URL%logo-nacimiento.png?v=6" />',
    ].join('\n    ');
    html = html.replace(oldFavicon, faviconLinks);
    writeFileSync(htmlPath, html);
  }

  const webManifestPath = path.join(publicRoot, 'manifest.webmanifest');
  let webManifest = {};
  try {
    webManifest = JSON.parse(readFileSync(webManifestPath, 'utf8'));
  } catch {
    webManifest = {};
  }
  webManifest = {
    ...webManifest,
    name: 'Dragón del Grupo · NERIUM',
    short_name: 'Dragón NERIUM',
    description: 'Cuida y acompaña la evolución de tu dragón.',
    start_url: './',
    scope: './',
    display: 'standalone',
    background_color: '#080607',
    theme_color: '#110C0E',
    icons: [
      { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
      { src: 'dragon-crest.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
    ],
  };
  writeFileSync(webManifestPath, JSON.stringify(webManifest, null, 2) + '\n');

  for (let number = 1; number <= 12; number += 1) {
    const stage = bundleManifest.stages.find(function (item) { return Number(item.number) === number; });
    if (!stage || !existsSync(path.join(stageDirectory, path.basename(stage.file)))) {
      throw new Error('Dragon stage asset ' + number + ' failed its post-copy check.');
    }
  }
  for (const name of ['logo-nacimiento.png', 'favicon.ico', 'favicon-16.png', 'favicon-32.png', 'favicon-48.png', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png']) {
    if (!existsSync(path.join(publicRoot, name))) throw new Error('Dragon branding asset ' + name + ' is missing.');
  }

  if (!existsSync(path.join(dragonPublic, 'dragon-lair-volcanic.webp'))) {
    throw new Error('The illustrated volcanic Dragon lair background was not installed.');
  }

  const sourceRoot = path.join(appRoot, 'src');
  const inspectFiles = (directory) => readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const target = path.join(directory, entry.name);
    return entry.isDirectory() ? inspectFiles(target) : /\.(css|tsx|ts)$/.test(entry.name) ? [target] : [];
  });
  const sceneTerms = /background|radial-gradient|linear-gradient|dragon-orbit|dragon-ground|dragon-body|scene|arena/i;
  for (const file of inspectFiles(sourceRoot)) {
    const lines = readFileSync(file, 'utf8').split('\n');
    const matches = lines.map((line, index) => sceneTerms.test(line) ? (index + 1) + ': ' + line.trim().slice(0, 260) : null).filter(Boolean);
    if (matches.length) console.log('SCENE STYLE ' + path.relative(appRoot, file) + '\n' + matches.slice(0, 45).join('\n'));
  }
  console.log('Integrated all 12 Dragon growth stages, selected birth logo, browser favicons and PWA icons.');
} finally {
  rmSync(tempRoot, { recursive: true, force: true });
}
