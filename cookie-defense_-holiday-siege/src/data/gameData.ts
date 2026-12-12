import {
  ActiveCookieId,
  AvatarId,
  BadgeDefinition,
  DailyChallenge,
  ElfSkinId,
  EnemyCosmeticId,
  EnemyKind,
  GameMode,
  LeaderboardEntry,
  LegendaryCookie,
  SkillBranchId,
  SynergyCombo,
  TowerDefinition,
  TowerType,
  WorldConfig,
} from '../types/game';

export const TOWERS: TowerDefinition[] = [
  {
    id: 'elf',
    name: 'Elfo Arquero',
    cost: 60,
    range: 148,
    damage: 24,
    fireRate: 1.4,
    color: '#10b981',
    accent: '#a7f3d0',
    role: 'Tirador de precisión',
    description: 'Tensa el arco antes de disparar flechas veloces. Cambia de estilo con Skins.',
    synergyWith: 'dog',
    synergyName: 'Aullido Certero',
  },
  {
    id: 'dog',
    name: 'Perro Guardián',
    cost: 75,
    range: 108,
    damage: 10,
    fireRate: 0.9,
    color: '#d97706',
    accent: '#fde68a',
    role: 'Control y susto',
    description: 'Ladra en área para asustar y ralentizar enemigos cercanos.',
    synergyWith: 'elf',
    synergyName: 'Aullido Certero',
  },
  {
    id: 'trap',
    name: 'Trampa de Ratones',
    cost: 55,
    range: 86,
    damage: 62,
    fireRate: 0.65,
    color: '#e11d48',
    accent: '#fecdd3',
    role: 'Ejecución puntual',
    description: 'Golpe crítico masivo. Elimina al instante enemigos congelados por Muñeco.',
    synergyWith: 'snowman',
    synergyName: 'Trampa Glacial',
  },
  {
    id: 'snowman',
    name: 'Muñeco de Nieve',
    cost: 80,
    range: 122,
    damage: 16,
    fireRate: 1.0,
    color: '#38bdf8',
    accent: '#e0f2fe',
    role: 'Congelación',
    description: 'Lanza bolas de nieve heladas que congelan y frenan la marcha enemiga.',
    synergyWith: 'trap',
    synergyName: 'Trampa Glacial',
  },
  {
    id: 'bell',
    name: 'Campana Navideña',
    cost: 95,
    range: 131,
    damage: 28,
    fireRate: 0.75,
    color: '#f59e0b',
    accent: '#fef3c7',
    role: 'Aturdimiento sónico',
    description: 'Emite ondas doradas que aturden en área y potencian golpes sobre cegados.',
    synergyWith: 'led',
    synergyName: 'Deslumbramiento Festivo',
  },
  {
    id: 'led',
    name: 'Luces LED',
    cost: 85,
    range: 135,
    damage: 14,
    fireRate: 1.6,
    color: '#a855f7',
    accent: '#f3e8ff',
    role: 'Ceguera y vulnerabilidad',
    description: 'Destellos rítmicos que ciegan enemigos y los hacen vulnerables al aturdimiento.',
    synergyWith: 'bell',
    synergyName: 'Deslumbramiento Festivo',
  },
];

export const SYNERGY_COMBOS: SynergyCombo[] = [
  {
    id: 'howl_aim',
    pair: ['elf', 'dog'],
    name: 'Aullido Certero',
    description: 'El Perro asusta y frena 50% a enemigos; el Elfo cercano inflige +35% daño crítico.',
    badgeColor: '#f59e0b',
  },
  {
    id: 'glacial_trap',
    pair: ['trap', 'snowman'],
    name: 'Trampa Glacial',
    description: 'El Muñeco congela enemigos y la Trampa los elimina al instante (x4 daño a jefes).',
    badgeColor: '#38bdf8',
  },
  {
    id: 'festive_dazzle',
    pair: ['bell', 'led'],
    name: 'Deslumbramiento Festivo',
    description: 'Las Luces ciegan objetivos y la Campana los aturde 2.5s con +40% de daño recibido.',
    badgeColor: '#c084fc',
  },
];

export const CORE_ACTIVE_COOKIES: Array<{
  id: ActiveCookieId;
  name: string;
  shortDesc: string;
  cooldownSec: number;
  durationSec: number;
  color: string;
  hotkey: string;
}> = [
  {
    id: 'gingerbread',
    name: 'Galleta de Jengibre',
    shortDesc: 'Acelera x2 todas las torres durante 10s.',
    cooldownSec: 20,
    durationSec: 10,
    color: '#d97706',
    hotkey: '1',
  },
  {
    id: 'mint',
    name: 'Galleta de Menta',
    shortDesc: 'Congela a todos los enemigos en su lugar.',
    cooldownSec: 24,
    durationSec: 6,
    color: '#06b6d4',
    hotkey: '2',
  },
  {
    id: 'chocolate',
    name: 'Galleta de Chocolate',
    shortDesc: 'Duplica el daño de todas tus torres.',
    cooldownSec: 26,
    durationSec: 10,
    color: '#92400e',
    hotkey: '3',
  },
  {
    id: 'golden',
    name: 'Galleta Dorada',
    shortDesc: 'Invoca a Rudolph con un láser que barre toda la pantalla.',
    cooldownSec: 36,
    durationSec: 3,
    color: '#eab308',
    hotkey: '4',
  },
];

export const LEGENDARY_COOKIES: LegendaryCookie[] = [
  {
    id: 'cookie_rainbow',
    name: 'Galleta Arcoíris',
    subtitle: 'Espectro Festivo',
    effectSummary: 'Cambia de color y activa un efecto aleatorio extremo al usarse.',
    rarity: 'Legendaria',
    primaryColor: '#ec4899',
    secondaryColor: '#38bdf8',
    icingColor: '#fef08a',
    shape: 'rainbow',
    mechanicTag: 'rainbow_random',
  },
  {
    id: 'cookie_ghost',
    name: 'Galleta Fantasma',
    subtitle: 'Susurro Invernal',
    effectSummary: 'Las torres atraviesan blindajes y detectan enemigos ocultos.',
    rarity: 'Legendaria',
    primaryColor: '#94a3b8',
    secondaryColor: '#e2e8f0',
    icingColor: '#38bdf8',
    shape: 'ghost',
    mechanicTag: 'ghost_pierce',
  },
  {
    id: 'cookie_giant',
    name: 'Galleta Gigante',
    subtitle: 'Horneado Colosal',
    effectSummary: 'Aumenta +25% el alcance y poder de las torres principales.',
    rarity: 'Épica',
    primaryColor: '#b45309',
    secondaryColor: '#f59e0b',
    icingColor: '#fef3c7',
    shape: 'circle',
    mechanicTag: 'giant_aura',
  },
  {
    id: 'cookie_infinite',
    name: 'Galleta Infinita',
    subtitle: 'Masa Eterna',
    effectSummary: 'Se regenera sola cada 30 segundos otorgando monedas y recarga.',
    rarity: 'Legendaria',
    primaryColor: '#6366f1',
    secondaryColor: '#22d3ee',
    icingColor: '#ffffff',
    shape: 'star',
    mechanicTag: 'infinite_regen',
  },
  {
    id: 'cookie_cinnamon',
    name: 'Galleta Canela Volcánica',
    subtitle: 'Especia Ardiente',
    effectSummary: 'Los proyectiles aplican quemadura cálida por 3 segundos.',
    rarity: 'Rara',
    primaryColor: '#dc2626',
    secondaryColor: '#f97316',
    icingColor: '#fde68a',
    shape: 'circle',
    mechanicTag: 'fire_burn',
  },
  {
    id: 'cookie_star',
    name: 'Polvorón Estelar',
    subtitle: 'Brillo de Belén',
    effectSummary: 'Otorga +18% probabilidad de impacto crítico a todas las torres.',
    rarity: 'Épica',
    primaryColor: '#eab308',
    secondaryColor: '#fef08a',
    icingColor: '#ffffff',
    shape: 'star',
    mechanicTag: 'star_crit',
  },
  {
    id: 'cookie_candycane',
    name: 'Galleta Bastón Dulce',
    subtitle: 'Glaseado Pegajoso',
    effectSummary: 'Ralentiza un 15% adicional a todos los enemigos en el mapa.',
    rarity: 'Rara',
    primaryColor: '#ef4444',
    secondaryColor: '#ffffff',
    icingColor: '#fecdd3',
    shape: 'bell',
    mechanicTag: 'candy_slow',
  },
  {
    id: 'cookie_truffle',
    name: 'Trufa del Grinch',
    subtitle: 'Botín Verde',
    effectSummary: 'Los enemigos derrotados sueltan +25% más Monedas de Chocolate.',
    rarity: 'Épica',
    primaryColor: '#16a34a',
    secondaryColor: '#4d7c0f',
    icingColor: '#bef264',
    shape: 'heart',
    mechanicTag: 'truffle_gold',
  },
  {
    id: 'cookie_marzipan',
    name: 'Mazapán Blindado',
    subtitle: 'Corteza de Almendra',
    effectSummary: 'Amplía el alcance de todas las torres en +15 píxeles.',
    rarity: 'Rara',
    primaryColor: '#d6d3d1',
    secondaryColor: '#a8a29e',
    icingColor: '#fef3c7',
    shape: 'circle',
    mechanicTag: 'armor_range',
  },
  {
    id: 'cookie_nougat',
    name: 'Turrón Relámpago',
    subtitle: 'Chispa Festiva',
    effectSummary: 'Cada 5 disparos libera una descarga eléctrica encadenada.',
    rarity: 'Épica',
    primaryColor: '#0284c7',
    secondaryColor: '#facc15',
    icingColor: '#e0f2fe',
    shape: 'star',
    mechanicTag: 'lightning_chain',
  },
  {
    id: 'cookie_eternal_snow',
    name: 'Galleta Nieve Eterna',
    subtitle: 'Escarcha Ártica',
    effectSummary: 'Extiende en +2 segundos la congelación de Galleta de Menta.',
    rarity: 'Épica',
    primaryColor: '#0ea5e9',
    secondaryColor: '#bae6fd',
    icingColor: '#ffffff',
    shape: 'tree',
    mechanicTag: 'eternal_frost',
  },
  {
    id: 'cookie_ancestral_cocoa',
    name: 'Cacao Ancestral',
    subtitle: 'Reserva del Polo',
    effectSummary: 'Incrementa +12% el daño base de todas las defensas.',
    rarity: 'Épica',
    primaryColor: '#78350f',
    secondaryColor: '#451a03',
    icingColor: '#fbbf24',
    shape: 'crown',
    mechanicTag: 'cocoa_power',
  },
  {
    id: 'cookie_silver_bell',
    name: 'Campana de Plata',
    subtitle: 'Eco Cristalino',
    effectSummary: 'Las Campanas Navideñas aturden 0.8s más tiempo.',
    rarity: 'Rara',
    primaryColor: '#64748b',
    secondaryColor: '#cbd5e1',
    icingColor: '#f8fafc',
    shape: 'bell',
    mechanicTag: 'silver_stun',
  },
  {
    id: 'cookie_turbo_sleigh',
    name: 'Galleta Trineo Turbo',
    subtitle: 'Velocidad Supersónica',
    effectSummary: 'Reduce un 15% el tiempo de recarga de todas las Galletas Activas.',
    rarity: 'Legendaria',
    primaryColor: '#b91c1c',
    secondaryColor: '#f59e0b',
    icingColor: '#fef08a',
    shape: 'star',
    mechanicTag: 'turbo_haste',
  },
  {
    id: 'cookie_jingle',
    name: 'Galleta Cascabel',
    subtitle: 'Ritmo Alegre',
    effectSummary: 'Aumenta +12% la cadencia de disparo de Luces LED y Perros.',
    rarity: 'Rara',
    primaryColor: '#f59e0b',
    secondaryColor: '#10b981',
    icingColor: '#fef3c7',
    shape: 'bell',
    mechanicTag: 'jingle_aoe',
  },
  {
    id: 'cookie_pinata',
    name: 'Galleta Piñata',
    subtitle: 'Lluvia de Confeti',
    effectSummary: 'Probabilidad de soltar monedas dobles al explotar enemigos.',
    rarity: 'Épica',
    primaryColor: '#db2777',
    secondaryColor: '#f59e0b',
    icingColor: '#a7f3d0',
    shape: 'heart',
    mechanicTag: 'pinata_loot',
  },
  {
    id: 'cookie_holly',
    name: 'Acebo Venenoso',
    subtitle: 'Espina Invernal',
    effectSummary: 'Las Trampas de Ratones dejan veneno continuo sobre sobrevivientes.',
    rarity: 'Rara',
    primaryColor: '#15803d',
    secondaryColor: '#dc2626',
    icingColor: '#dcfce7',
    shape: 'tree',
    mechanicTag: 'holly_poison',
  },
  {
    id: 'cookie_coal',
    name: 'Carbón Ardiente',
    subtitle: 'Castigo Dulce',
    effectSummary: 'Al llegar un enemigo cerca de la meta, estalla una onda protectora.',
    rarity: 'Rara',
    primaryColor: '#27272a',
    secondaryColor: '#ea580c',
    icingColor: '#fdba74',
    shape: 'circle',
    mechanicTag: 'coal_blast',
  },
  {
    id: 'cookie_royal_crown',
    name: 'Corona Real del Polo',
    subtitle: 'Soberana Navideña',
    effectSummary: 'Combina +10% daño, +10% velocidad y +10% monedas en cada partida.',
    rarity: 'Legendaria',
    primaryColor: '#ca8a04',
    secondaryColor: '#7c3aed',
    icingColor: '#fef9c3',
    shape: 'crown',
    mechanicTag: 'royal_all',
  },
  {
    id: 'cookie_reindeer_beam',
    name: 'Emblema de Rudolph',
    subtitle: 'Faro Escarlata',
    effectSummary: 'La Galleta Dorada inflige un 50% más de daño con el láser de Rudolph.',
    rarity: 'Legendaria',
    primaryColor: '#991b1b',
    secondaryColor: '#fbbf24',
    icingColor: '#ffffff',
    shape: 'crown',
    mechanicTag: 'reindeer_beam',
  },
];

export const WORLDS: WorldConfig[] = [
  {
    id: 1,
    name: 'Bosque Encantado',
    subtitle: 'Senderos nevados entre pinos centenarios',
    levelsRange: [1, 10],
    enemies: ['squirrel', 'fox', 'goblin'],
    boss: 'goblin',
    groundColor: '#0b2219',
    pathColor: '#2c3e35',
    pathBorder: '#4e6b5c',
    accentColor: '#10b981',
    waypoints: [
      { x: 0.0, y: 0.25 },
      { x: 0.28, y: 0.25 },
      { x: 0.28, y: 0.72 },
      { x: 0.62, y: 0.72 },
      { x: 0.62, y: 0.3 },
      { x: 1.0, y: 0.3 },
    ],
  },
  {
    id: 2,
    name: 'Ciudad de Juguete',
    subtitle: 'Engranajes de hojalata y nieve mecánica',
    levelsRange: [11, 20],
    enemies: ['robot', 'mech_snowman', 'goblin'],
    boss: 'mech_snowman',
    groundColor: '#111b2e',
    pathColor: '#32425e',
    pathBorder: '#576f96',
    accentColor: '#38bdf8',
    waypoints: [
      { x: 0.0, y: 0.72 },
      { x: 0.22, y: 0.72 },
      { x: 0.22, y: 0.22 },
      { x: 0.52, y: 0.22 },
      { x: 0.52, y: 0.78 },
      { x: 0.8, y: 0.78 },
      { x: 0.8, y: 0.35 },
      { x: 1.0, y: 0.35 },
    ],
  },
  {
    id: 3,
    name: 'Fábrica de Chocolate',
    subtitle: 'Ríos de cacao y dulces vivientes',
    levelsRange: [21, 30],
    enemies: ['choco_mouse', 'gummy', 'squirrel'],
    boss: 'gummy',
    groundColor: '#211310',
    pathColor: '#4c2c22',
    pathBorder: '#855342',
    accentColor: '#f59e0b',
    waypoints: [
      { x: 0.0, y: 0.18 },
      { x: 0.72, y: 0.18 },
      { x: 0.72, y: 0.5 },
      { x: 0.24, y: 0.5 },
      { x: 0.24, y: 0.82 },
      { x: 1.0, y: 0.82 },
    ],
  },
  {
    id: 4,
    name: 'Polo Norte',
    subtitle: 'Glaciares brillantes bajo la aurora boreal',
    levelsRange: [31, 40],
    enemies: ['penguin', 'polar_bear', 'mech_snowman'],
    boss: 'polar_bear',
    groundColor: '#0b1e29',
    pathColor: '#254a60',
    pathBorder: '#5792b5',
    accentColor: '#22d3ee',
    waypoints: [
      { x: 0.0, y: 0.5 },
      { x: 0.2, y: 0.2 },
      { x: 0.45, y: 0.8 },
      { x: 0.7, y: 0.2 },
      { x: 0.85, y: 0.65 },
      { x: 1.0, y: 0.65 },
    ],
  },
  {
    id: 5,
    name: 'Guarida del Grinch',
    subtitle: 'La fortaleza helada del ladrón de la Navidad',
    levelsRange: [41, 50],
    enemies: ['goblin', 'robot', 'polar_bear', 'choco_mouse'],
    boss: 'grinch_boss',
    groundColor: '#131d16',
    pathColor: '#2f3d28',
    pathBorder: '#658547',
    accentColor: '#84cc16',
    waypoints: [
      { x: 0.0, y: 0.22 },
      { x: 0.35, y: 0.22 },
      { x: 0.35, y: 0.78 },
      { x: 0.15, y: 0.78 },
      { x: 0.15, y: 0.5 },
      { x: 0.68, y: 0.5 },
      { x: 0.68, y: 0.24 },
      { x: 1.0, y: 0.24 },
    ],
  },
];

export const ENEMY_STATS: Record<
  EnemyKind,
  {
    name: string;
    hp: number;
    speed: number;
    reward: number;
    color: string;
    radius: number;
    isBoss?: boolean;
  }
> = {
  squirrel: { name: 'Ardilla Traviesa', hp: 55, speed: 92, reward: 12, color: '#d97706', radius: 13 },
  fox: { name: 'Zorro Invernal', hp: 90, speed: 108, reward: 16, color: '#ea580c', radius: 15 },
  goblin: { name: 'Duende del Bosque', hp: 135, speed: 78, reward: 20, color: '#65a30d', radius: 16 },
  robot: { name: 'Robot de Juguete', hp: 190, speed: 65, reward: 24, color: '#64748b', radius: 17 },
  mech_snowman: { name: 'Muñeco Mecánico', hp: 260, speed: 58, reward: 30, color: '#93c5fd', radius: 19 },
  choco_mouse: { name: 'Ratón Chocolatero', hp: 80, speed: 122, reward: 15, color: '#78350f', radius: 13 },
  gummy: { name: 'Gominola Viviente', hp: 210, speed: 70, reward: 25, color: '#ec4899', radius: 18 },
  penguin: { name: 'Pingüino Travieso', hp: 145, speed: 96, reward: 22, color: '#334155', radius: 15 },
  polar_bear: { name: 'Oso Polar Blindado', hp: 420, speed: 48, reward: 42, color: '#e2e8f0', radius: 22 },
  lightning_boss: { name: 'Jefe Relámpago', hp: 1150, speed: 56, reward: 140, color: '#facc15', radius: 28, isBoss: true },
  grinch_boss: { name: 'El Grinch en su Trono', hp: 1900, speed: 44, reward: 250, color: '#4d7c0f', radius: 32, isBoss: true },
};

export const SKILL_BRANCHES: Array<{
  id: SkillBranchId;
  name: string;
  perRankLabel: string;
  description: string;
  color: string;
  costs: [number, number, number];
}> = [
  {
    id: 'speed',
    name: 'Rama de Velocidad',
    perRankLabel: '+10% cadencia por nivel',
    description: 'Tus torres disparan un 10% más rápido en cada nivel desbloqueado.',
    color: '#38bdf8',
    costs: [100, 220, 400],
  },
  {
    id: 'damage',
    name: 'Rama de Daño',
    perRankLabel: '+15% daño por nivel',
    description: 'Aumenta un 15% el daño directo a todos los enemigos.',
    color: '#f43f5e',
    costs: [110, 240, 440],
  },
  {
    id: 'economy',
    name: 'Rama de Economía',
    perRankLabel: '+20% generación por nivel',
    description: 'Las monedas de chocolate se generan y recolectan un 20% más rápido.',
    color: '#f59e0b',
    costs: [90, 200, 380],
  },
  {
    id: 'magic',
    name: 'Rama de Magia',
    perRankLabel: '+5s duración por nivel',
    description: 'Las galletas sagradas permanecen activas 5 segundos más por rango.',
    color: '#a855f7',
    costs: [120, 250, 460],
  },
];

export const ELF_SKINS: Array<{
  id: ElfSkinId;
  name: string;
  costCoins: number;
  summary: string;
  color: string;
  fireRateMult: number;
  damageMult: number;
  special: string;
}> = [
  {
    id: 'classic',
    name: 'Elfo Clásico',
    costCoins: 0,
    summary: 'Equilibrio tradicional de arco y flechas navideñas.',
    color: '#10b981',
    fireRateMult: 1,
    damageMult: 1,
    special: 'Disparo preciso estándar',
  },
  {
    id: 'ninja',
    name: 'Elfo Ninja',
    costCoins: 240,
    summary: 'Más rápido lanzando shurikens festivos, con algo menos de daño por golpe.',
    color: '#e11d48',
    fireRateMult: 1.55,
    damageMult: 0.78,
    special: 'Shurikens ultra rápidos',
  },
  {
    id: 'mage',
    name: 'Elfo Mago',
    costCoins: 360,
    summary: 'Lanza hechizos navideños en área que dañan grupos enteros.',
    color: '#8b5cf6',
    fireRateMult: 0.9,
    damageMult: 1.15,
    special: 'Explosión arcana en área',
  },
  {
    id: 'mech',
    name: 'Elfo Mecánico',
    costCoins: 520,
    summary: 'Dispara rayos láser instantáneos de alta precisión.',
    color: '#06b6d4',
    fireRateMult: 1.25,
    damageMult: 1.2,
    special: 'Haz láser instantáneo',
  },
];

export const ENEMY_COSMETICS: Array<{
  id: EnemyCosmeticId;
  name: string;
  costCoins: number;
  description: string;
}> = [
  {
    id: 'top_hat_mice',
    name: 'Ratón con Sombrero de Copa',
    costCoins: 120,
    description: 'Los ratones chocolateros marchan con un elegante sombrero de copa.',
  },
  {
    id: 'sunglasses_grinch',
    name: 'Grinch con Gafas de Sol',
    costCoins: 180,
    description: 'El Grinch aparece con gafas oscuras de actitud imparable.',
  },
  {
    id: 'jetpack_goblin',
    name: 'Duende con Mochila Propulsora',
    costCoins: 150,
    description: 'Los duendes llevan mochilas propulsoras con estela de chispas.',
  },
];

export const AVATAR_OPTIONS: Array<{ id: AvatarId; label: string; bg: string }> = [
  { id: 'elf', label: 'Elfo Guardián', bg: '#064e3b' },
  { id: 'santa', label: 'Papá Noel', bg: '#7f1d1d' },
  { id: 'reindeer', label: 'Reno Rudolph', bg: '#78350f' },
  { id: 'snowman', label: 'Muñeco de Nieve', bg: '#0c4a6e' },
  { id: 'gingerbread', label: 'Galleta Jengibre', bg: '#92400e' },
  { id: 'penguin', label: 'Pingüino Polar', bg: '#1e293b' },
  { id: 'tree', label: 'Árbol Festivo', bg: '#14532d' },
  { id: 'grinch', label: 'Grinch Estelar', bg: '#365314' },
];

export const LIVE_EVENTS = [
  {
    id: 'event_mice' as const,
    weekNumber: 1,
    week: 'Semana 1',
    unlockDayUtc: 1,
    title: 'Invasión de Ratones',
    description: 'Solo aparecen ratones chocolateros, pero corren al triple de velocidad.',
    accent: '#f59e0b',
  },
  {
    id: 'event_blizzard' as const,
    weekNumber: 2,
    week: 'Semana 2',
    unlockDayUtc: 8,
    title: 'Tormenta de Nieve',
    description: 'Cada 10 segundos una ráfaga congela tus torres. Haz clic en ellas para descongelarlas.',
    accent: '#38bdf8',
  },
  {
    id: 'event_grinch' as const,
    weekNumber: 3,
    week: 'Semana 3',
    unlockDayUtc: 15,
    title: 'El Grinch Ataca',
    description: 'Aparecen jefes finales implacables cada 3 oleadas.',
    accent: '#84cc16',
  },
  {
    id: 'event_epic' as const,
    weekNumber: 4,
    week: 'Semana 4',
    unlockDayUtc: 22,
    title: 'Navidad Épica',
    description: 'Todos los enemigos y mecánicas especiales combinadas en una batalla definitiva.',
    accent: '#e11d48',
  },
];

export function getUtcEventStatus(unlockDayUtc: number, now = new Date()): {
  unlocked: boolean;
  unlockDateLabel: string;
  countdownLabel: string;
} {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const unlockMs = Date.UTC(year, month, unlockDayUtc, 0, 0, 0);
  const diffMs = unlockMs - now.getTime();
  const monthNames = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const unlockDateLabel = `${unlockDayUtc} ${monthNames[month]} · 00:00 UTC`;

  if (diffMs <= 0) {
    return { unlocked: true, unlockDateLabel, countdownLabel: 'Disponible ahora (UTC)' };
  }

  const totalSec = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const countdownLabel =
    days > 0
      ? `Faltan ${days}d ${hours}h (UTC)`
      : `Faltan ${hours}h ${mins}m (UTC)`;

  return { unlocked: false, unlockDateLabel, countdownLabel };
}

export const INITIAL_DAILY_CHALLENGES: DailyChallenge[] = [
  {
    id: 'daily_trap_mice',
    title: 'Cazador de Ratones',
    description: 'Elimina 50 ratones o roedores usando Trampas de Ratones.',
    target: 50,
    progress: 0,
    metric: 'trap_mice',
    completed: false,
  },
  {
    id: 'daily_no_cookies',
    title: 'Guardia Pura',
    description: 'Sobrevive 120 segundos acumulados sin activar galletas sagradas.',
    target: 120,
    progress: 0,
    metric: 'no_cookie_seconds',
    completed: false,
  },
  {
    id: 'daily_forest_score',
    title: 'Guardián del Bosque',
    description: 'Consigue 10,000 puntos totales en el Bosque Encantado.',
    target: 10000,
    progress: 0,
    metric: 'forest_score',
    completed: false,
  },
];

export const INITIAL_GLOBAL_LEADERBOARD: LeaderboardEntry[] = [
  { id: 'g1', playerName: 'CapitanaPolvorón', avatarId: 'gingerbread', badgeTitle: 'Taller Intocable', modeLabel: 'Modo Infinito', score: 48200, wave: 34, dateLabel: 'Dic 2026' },
  { id: 'g2', playerName: 'ElfoSombra_99', avatarId: 'elf', badgeTitle: 'Asaltante Ninja', modeLabel: 'Supervivencia Flash', score: 36950, wave: 24, dateLabel: 'Dic 2026' },
  { id: 'g3', playerName: 'RudolphLaser', avatarId: 'reindeer', badgeTitle: 'Coleccionista Estelar', modeLabel: 'Modo Caos Total', score: 29400, wave: 19, dateLabel: 'Dic 2026' },
  { id: 'g4', playerName: 'NieveEterna', avatarId: 'snowman', badgeTitle: 'Maestro de Sinergias', modeLabel: 'Campaña Nv.50', score: 24100, wave: 12, dateLabel: 'Dic 2026' },
  { id: 'g5', playerName: 'MaestroJengibre', avatarId: 'santa', badgeTitle: 'Maestro Galletero', modeLabel: 'Navidad Épica', score: 19850, wave: 15, dateLabel: 'Dic 2026' },
];

export const INITIAL_WEEKLY_LEADERBOARD: LeaderboardEntry[] = [
  { id: 'w1', playerName: 'DuendeVeloz', avatarId: 'grinch', badgeTitle: 'Retador del Grinch', modeLabel: 'Supervivencia Flash', score: 22400, wave: 16, dateLabel: 'Esta semana' },
  { id: 'w2', playerName: 'GalletaDorada', avatarId: 'tree', badgeTitle: 'Fiel al Polo', modeLabel: 'Bosque Encantado', score: 17600, wave: 12, dateLabel: 'Esta semana' },
  { id: 'w3', playerName: 'TrineoTurbo', avatarId: 'reindeer', badgeTitle: 'Primer Guardián', modeLabel: 'Modo Caos Total', score: 14200, wave: 10, dateLabel: 'Esta semana' },
  { id: 'w4', playerName: 'MentaHelada', avatarId: 'penguin', badgeTitle: 'Taller Intocable', modeLabel: 'Invasión de Ratones', score: 11850, wave: 9, dateLabel: 'Esta semana' },
];

export const ADVENT_REWARDS: Array<{ day: number; label: string; coins: number; bonusCookieIndex?: number }> = Array.from(
  { length: 25 },
  (_, idx) => {
    const day = idx + 1;
    if (day % 5 === 0) {
      return {
        day,
        label: `Cofre Especial +${120 + day * 8} Monedas`,
        coins: 120 + day * 8,
        bonusCookieIndex: (day / 5) * 3,
      };
    }
    return {
      day,
      label: `${65 + day * 6} Monedas de Chocolate`,
      coins: 65 + day * 6,
    };
  }
);

export const TOWER_UNLOCK_LEVEL: Record<TowerType, number> = {
  elf: 1,
  dog: 2,
  trap: 3,
  snowman: 4,
  bell: 5,
  led: 6,
};

export function getUnlockedTowersForMatch(mode: GameMode, levelNumber: number): TowerType[] {
  const all: TowerType[] = ['elf', 'dog', 'trap', 'snowman', 'bell', 'led'];
  if (mode !== 'campaign') return all;
  return all.filter((id) => levelNumber >= TOWER_UNLOCK_LEVEL[id]);
}

export interface LevelCoachStep {
  title: string;
  dialogue: string;
  spotlight: 'dock_tower' | 'canvas_grass' | 'canvas_path' | 'cookies' | 'hud_wave' | 'none';
  actionHint?: string;
}

export interface CampaignLevelTutorial {
  level: number;
  newTower: TowerType;
  unlockBannerTitle: string;
  comboTip?: string;
  steps: LevelCoachStep[];
}

export const CAMPAIGN_LEVEL_TUTORIALS: Record<number, CampaignLevelTutorial> = {
  1: {
    level: 1,
    newTower: 'elf',
    unlockBannerTitle: '¡Tu Primera Defensa: Elfo Arquero!',
    steps: [
      {
        title: '1. Conoce al Elfo Arquero',
        dialogue:
          '¡Hola! Soy el Maestro Elfo. En este Nivel 1 empezarás con el Elfo Arquero: dispara flechas rápidas a larga distancia para proteger el Taller.',
        spotlight: 'dock_tower',
        actionHint: 'Ya está seleccionado en el panel derecho.',
      },
      {
        title: '2. Coloca tu defensa en el terreno',
        dialogue:
          'Haz clic sobre el terreno verde (fuera del camino de tierra) para construir tu primer Elfo Arquero antes de que lleguen las ardillas.',
        spotlight: 'canvas_grass',
        actionHint: '¡Haz clic en el mapa para colocar 1 Elfo Arquero y avanzar!',
      },
      {
        title: '3. Oleadas automáticas y Monedas',
        dialogue:
          '¡Perfecto! Las oleadas empiezan solas tras unos segundos de preparación. Pasa el ratón por las Monedas de Chocolate que caigan para recogerlas, y pulsa las teclas 1–4 para usar Galletas Activas.',
        spotlight: 'cookies',
        actionHint: 'Pulsa "¡A defender!" para iniciar la cuenta atrás.',
      },
    ],
  },
  2: {
    level: 2,
    newTower: 'dog',
    unlockBannerTitle: '¡Nueva Defensa: Perro Guardián!',
    comboTip: 'Combo Aullido Certero: Elfo Arquero + Perro Guardián juntos (+35% daño crítico).',
    steps: [
      {
        title: '¡Desbloqueaste al Perro Guardián!',
        dialogue:
          'El Perro Guardián ladra en área y asusta a los enemigos, reduciendo su velocidad a la mitad para que no se escapen.',
        spotlight: 'dock_tower',
        actionHint: 'Cuesta 75 Monedas y se coloca fuera del camino.',
      },
      {
        title: 'Activa tu primer Combo de Defensa',
        dialogue:
          '¡Truco especial! Si colocas al Perro Guardián cerca de un Elfo Arquero (verás una línea dorada entre ambos), el Elfo infligirá +35% de daño crítico.',
        spotlight: 'canvas_grass',
        actionHint: 'Coloca ambos juntos y espera la oleada automática.',
      },
    ],
  },
  3: {
    level: 3,
    newTower: 'trap',
    unlockBannerTitle: '¡Nueva Defensa: Trampa de Ratones!',
    steps: [
      {
        title: '¡Desbloqueaste la Trampa de Ratones!',
        dialogue:
          'La Trampa de Ratones inflige un golpe crítico enorme a enemigos individuales. Ideal contra ladrones rápidos y duendes.',
        spotlight: 'dock_tower',
        actionHint: 'Cuesta solo 55 Monedas.',
      },
      {
        title: 'Importante: va SOBRE el camino',
        dialogue:
          'A diferencia de las torres normales, la Trampa de Ratones debes colocarla directamente sobre o muy pegada al camino por donde pasan los enemigos.',
        spotlight: 'canvas_path',
        actionHint: 'Apunta sobre la ruta marrón hasta ver el aro verde.',
      },
    ],
  },
  4: {
    level: 4,
    newTower: 'snowman',
    unlockBannerTitle: '¡Nueva Defensa: Muñeco de Nieve!',
    comboTip: 'Combo Trampa Glacial: Muñeco congela + Trampa elimina al instante (x4 a jefes).',
    steps: [
      {
        title: '¡Desbloqueaste al Muñeco de Nieve!',
        dialogue:
          'Lanza bolas de nieve heladas que congelan y ralentizan a todos los enemigos que alcanza.',
        spotlight: 'dock_tower',
      },
      {
        title: 'Combo Letal: Trampa Glacial',
        dialogue:
          'Coloca un Muñeco de Nieve junto a una Trampa de Ratones en el camino: cualquier enemigo congelado que pise la trampa será eliminado al instante.',
        spotlight: 'canvas_grass',
      },
    ],
  },
  5: {
    level: 5,
    newTower: 'bell',
    unlockBannerTitle: '¡Nueva Defensa: Campana Navideña!',
    steps: [
      {
        title: '¡Desbloqueaste la Campana Navideña!',
        dialogue:
          'Emite ondas doradas que aturden en área, deteniendo por completo a grupos enteros de enemigos.',
        spotlight: 'dock_tower',
      },
      {
        title: 'Contraataque en la Oleada 5',
        dialogue:
          'Recuerda que al llegar a la Oleada 5 se habilitará arriba el botón "Contraataque Ninja" para invadir la base del Grinch con tu elfo.',
        spotlight: 'hud_wave',
      },
    ],
  },
  6: {
    level: 6,
    newTower: 'led',
    unlockBannerTitle: '¡Nueva Defensa: Luces LED!',
    comboTip: 'Combo Deslumbramiento Festivo: Luces LED ciegan + Campana aturde 2.5s (+40% daño).',
    steps: [
      {
        title: '¡Desbloqueaste las Luces LED!',
        dialogue:
          'Disparan destellos rápidos que ciegan enemigos y revelan a los zorros sigilosos ocultos.',
        spotlight: 'dock_tower',
      },
      {
        title: '¡Arsenal Completo Desbloqueado!',
        dialogue:
          'Combina Luces LED junto a la Campana Navideña para activar "Deslumbramiento Festivo". ¡Ya dominas las 6 defensas del Polo Norte!',
        spotlight: 'canvas_grass',
      },
    ],
  },
};

export const BADGES: BadgeDefinition[] = [
  {
    id: 'first_blood',
    title: 'Primer Guardián',
    description: 'Completa tu primera partida defendiendo el taller.',
    color: '#10b981',
  },
  {
    id: 'untouchable',
    title: 'Taller Intocable',
    description: 'Gana un nivel de Campaña con 20/20 vidas intactas (3 estrellas).',
    color: '#f59e0b',
  },
  {
    id: 'star_collector',
    title: 'Coleccionista Estelar',
    description: 'Reúne al menos 15 estrellas en la Campaña Navideña.',
    color: '#fbbf24',
  },
  {
    id: 'combo_master',
    title: 'Maestro de Sinergias',
    description: 'Desbloquea las 6 defensas alcanzando el Nivel 6 de Campaña.',
    color: '#38bdf8',
  },
  {
    id: 'ninja_raider',
    title: 'Asaltante Ninja',
    description: 'Gana 3 incursiones de Contraataque contra la base del Grinch.',
    color: '#84cc16',
  },
  {
    id: 'cookie_baker',
    title: 'Maestro Galletero',
    description: 'Colecciona 6 o más Galletas Legendarias en tu horno.',
    color: '#f43f5e',
  },
  {
    id: 'streak_hero',
    title: 'Fiel al Polo',
    description: 'Mantén una racha diaria de al menos 3 días seguidos.',
    color: '#c084fc',
  },
  {
    id: 'daily_champion',
    title: 'Retador del Grinch',
    description: 'Supera un Desafío Diario del Grinch en condiciones igualadas.',
    color: '#22d3ee',
  },
];

export function getBadgeTitle(badgeId?: string): string {
  if (!badgeId) return '';
  return BADGES.find((b) => b.id === badgeId)?.title || '';
}

export const STREAK_REWARDS: Array<{
  day: number;
  coins: number;
  xp: number;
  bonusCookie?: boolean;
  label: string;
}> = [
  { day: 1, coins: 60, xp: 30, label: '+60 Monedas · +30 XP' },
  { day: 2, coins: 90, xp: 45, label: '+90 Monedas · +45 XP' },
  { day: 3, coins: 130, xp: 60, label: '+130 Monedas · +60 XP' },
  { day: 4, coins: 170, xp: 80, label: '+170 Monedas · +80 XP' },
  { day: 5, coins: 220, xp: 100, label: '+220 Monedas · +100 XP' },
  { day: 6, coins: 280, xp: 130, label: '+280 Monedas · +130 XP' },
  { day: 7, coins: 350, xp: 200, bonusCookie: true, label: '+350 Monedas · Galleta Legendaria' },
];

export const WORLD_CHEST_THRESHOLDS = [
  { stars: 15, keySuffix: '15', coins: 200, xp: 120, gift: 0, label: '+200 Monedas · +120 XP' },
  { stars: 25, keySuffix: '25', coins: 350, xp: 180, gift: 1, label: '+350 Monedas · +1 Regalo Sorpresa' },
];

export function getDailyGrinchChallengeConfig(now = new Date()): {
  utcDateKey: string;
  displayDate: string;
  worldIndex: number;
  worldName: string;
  startCoins: number;
  twistLabel: string;
  speedMult: number;
  enemyHpMult: number;
  bossWaves: number[];
} {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth() + 1;
  const d = now.getUTCDate();
  const utcDateKey = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const displayDate = `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')} UTC`;
  const seed = y * 372 + m * 31 + d;

  const variants = [
    {
      worldIndex: 0,
      startCoins: 240,
      twistLabel: 'Embosacada Veloz: enemigos +25% velocidad, jefe Grinch en oleadas 4 y 8.',
      speedMult: 1.25,
      enemyHpMult: 1.05,
      bossWaves: [4, 8],
    },
    {
      worldIndex: 2,
      startCoins: 260,
      twistLabel: 'Asalto Chocolatero: enemigos +25% vida, monedas limitadas al inicio.',
      speedMult: 1.05,
      enemyHpMult: 1.25,
      bossWaves: [5, 8],
    },
    {
      worldIndex: 3,
      startCoins: 250,
      twistLabel: 'Frío Extremo: ráfagas heladas periódicas y Grinch blindado.',
      speedMult: 1.15,
      enemyHpMult: 1.15,
      bossWaves: [4, 8],
    },
    {
      worldIndex: 4,
      startCoins: 280,
      twistLabel: 'Trono del Grinch: oleadas densas en la guarida con doble jefe final.',
      speedMult: 1.2,
      enemyHpMult: 1.2,
      bossWaves: [3, 6, 8],
    },
  ];

  const picked = variants[seed % variants.length];
  return {
    utcDateKey,
    displayDate,
    worldIndex: picked.worldIndex,
    worldName: WORLDS[picked.worldIndex].name,
    startCoins: picked.startCoins,
    twistLabel: picked.twistLabel,
    speedMult: picked.speedMult,
    enemyHpMult: picked.enemyHpMult,
    bossWaves: picked.bossWaves,
  };
}
