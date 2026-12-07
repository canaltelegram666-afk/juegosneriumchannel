import React, { useState } from 'react';
import { ActiveCookieId, AvatarId, ElfSkinId, EnemyCosmeticId, LegendaryCookie, TowerType } from '../types/game';

const ASSET_IMAGES_BASE = `${import.meta.env.BASE_URL}src/assets/images/`;

export const ASSET_PATHS = {
  heroBanner: `${ASSET_IMAGES_BASE}hero_workshop_banner_1796668547547.jpg`,
  goldenCookie: `${ASSET_IMAGES_BASE}cookie_legendary_golden_1796668547050.jpg`,
  elfNinja: `${ASSET_IMAGES_BASE}elf_ninja_counterattack_1796668548671.jpg`,
};

export const ResilientArt: React.FC<{
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}> = ({ src, alt, className = '', fallbackLabel }) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex items-center justify-center bg-gradient-to-br from-[#122636] via-[#0c1a25] to-[#1a2e22] text-amber-300/80 text-xs font-medium p-4 text-center ${className}`}
      >
        <span>{fallbackLabel || alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

export const CookieArtSvg: React.FC<{ cookie: LegendaryCookie; size?: number }> = ({
  cookie,
  size = 56,
}) => {
  const { primaryColor, secondaryColor, icingColor, shape } = cookie;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-label={cookie.name}
      className="shrink-0"
    >
      <defs>
        <linearGradient id={`grad_${cookie.id}`} x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={primaryColor} />
          <stop offset="100%" stopColor={secondaryColor} />
        </linearGradient>
      </defs>

      {shape === 'star' && (
        <path
          d="M32 6L38.8 21.8L56 23.4L43 34.8L46.8 52L32 43L17.2 52L21 34.8L8 23.4L25.2 21.8L32 6Z"
          fill={`url(#grad_${cookie.id})`}
          stroke={icingColor}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      )}

      {shape === 'tree' && (
        <path
          d="M32 7L46 24H39L50 39H41L53 53H11L23 39H14L25 24H18L32 7Z"
          fill={`url(#grad_${cookie.id})`}
          stroke={icingColor}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      )}

      {shape === 'bell' && (
        <path
          d="M32 10C22 10 18 19 18 30C18 39 12 44 12 47H52C52 44 46 39 46 30C46 19 42 10 32 10ZM27 50C27 53 29.2 55 32 55C34.8 55 37 53 37 50"
          fill={`url(#grad_${cookie.id})`}
          stroke={icingColor}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      )}

      {shape === 'crown' && (
        <path
          d="M10 48L14 20L24 31L32 14L40 31L50 20L54 48H10Z"
          fill={`url(#grad_${cookie.id})`}
          stroke={icingColor}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      )}

      {shape === 'heart' && (
        <path
          d="M32 53C32 53 10 39 10 23C10 15.8 15.8 10 22.8 10C27 10 30.2 12 32 15C33.8 12 37 10 41.2 10C48.2 10 54 15.8 54 23C54 39 32 53 32 53Z"
          fill={`url(#grad_${cookie.id})`}
          stroke={icingColor}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      )}

      {shape === 'ghost' && (
        <path
          d="M14 52V28C14 17 22 9 32 9C42 9 50 17 50 28V52L43 46L37 52L32 46L27 52L21 46L14 52Z"
          fill={`url(#grad_${cookie.id})`}
          stroke={icingColor}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      )}

      {(shape === 'circle' || shape === 'rainbow') && (
        <circle
          cx="32"
          cy="32"
          r="22"
          fill={`url(#grad_${cookie.id})`}
          stroke={icingColor}
          strokeWidth="3"
        />
      )}

      {/* Sugar icing highlights */}
      <circle cx="25" cy="27" r="2.2" fill={icingColor} />
      <circle cx="39" cy="27" r="2.2" fill={icingColor} />
      <circle cx="32" cy="36" r="2.4" fill={icingColor} />
    </svg>
  );
};

export const TowerBadgeSvg: React.FC<{ type: TowerType; size?: number }> = ({ type, size = 34 }) => {
  switch (type) {
    case 'elf':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none">
          <circle cx="20" cy="20" r="17" fill="#064e3b" stroke="#10b981" strokeWidth="2" />
          <path d="M12 28C16 14 24 14 28 28" stroke="#fde68a" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M20 10V30" stroke="#e2e8f0" strokeWidth="2" />
          <path d="M17 14L20 9L23 14" stroke="#f43f5e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'dog':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none">
          <circle cx="20" cy="20" r="17" fill="#451a03" stroke="#f59e0b" strokeWidth="2" />
          <path d="M11 16L14 10L18 15H22L26 10L29 16L27 27H13L11 16Z" fill="#d97706" />
          <circle cx="16.5" cy="20" r="1.5" fill="#fff" />
          <circle cx="23.5" cy="20" r="1.5" fill="#fff" />
          <circle cx="20" cy="24" r="2" fill="#1e293b" />
        </svg>
      );
    case 'trap':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none">
          <circle cx="20" cy="20" r="17" fill="#4c0519" stroke="#f43f5e" strokeWidth="2" />
          <rect x="10" y="14" width="20" height="14" rx="2" fill="#9f1239" stroke="#fda4af" strokeWidth="1.5" />
          <path d="M12 18H28" stroke="#fde047" strokeWidth="2.5" />
          <circle cx="20" cy="23" r="3" fill="#fbbf24" />
        </svg>
      );
    case 'snowman':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none">
          <circle cx="20" cy="20" r="17" fill="#082f49" stroke="#38bdf8" strokeWidth="2" />
          <circle cx="20" cy="25" r="7" fill="#f8fafc" />
          <circle cx="20" cy="15" r="5" fill="#f8fafc" />
          <path d="M20 15L27 16.5L20 17.5" fill="#f97316" />
          <rect x="16" y="8" width="8" height="3" fill="#1e293b" />
        </svg>
      );
    case 'bell':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none">
          <circle cx="20" cy="20" r="17" fill="#451a03" stroke="#fbbf24" strokeWidth="2" />
          <path d="M20 9C14.5 9 13 15 13 21C13 24 10 26 10 28H30C30 26 27 24 27 21C27 15 25.5 9 20 9Z" fill="#f59e0b" />
          <circle cx="20" cy="30" r="2.2" fill="#fef3c7" />
        </svg>
      );
    case 'led':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none">
          <circle cx="20" cy="20" r="17" fill="#2e1065" stroke="#c084fc" strokeWidth="2" />
          <circle cx="14" cy="16" r="3" fill="#f43f5e" />
          <circle cx="26" cy="16" r="3" fill="#22d3ee" />
          <circle cx="20" cy="26" r="3.2" fill="#facc15" />
          <path d="M14 16L26 16L20 26Z" stroke="#e9d5ff" strokeWidth="1.5" />
        </svg>
      );
  }
};

export const GrinchThroneSvg: React.FC<{ size?: number }> = ({ size = 96 }) => (
  <svg width={size} height={size} viewBox="0 0 120 120" fill="none" aria-label="El Grinch en su Trono">
    <rect width="120" height="120" rx="14" fill="#101f17" />
    {/* Throne back */}
    <path d="M26 22L36 14H84L94 22V98H26V22Z" fill="#29352b" stroke="#4d7c0f" strokeWidth="2.5" />
    {/* Grinch body & head */}
    <ellipse cx="60" cy="82" rx="24" ry="20" fill="#4d7c0f" />
    <circle cx="60" cy="48" r="20" fill="#65a30d" stroke="#1a2e05" strokeWidth="2" />
    {/* Sunglasses */}
    <rect x="43" y="42" width="15" height="9" rx="2" fill="#090d16" stroke="#e2e8f0" strokeWidth="1.5" />
    <rect x="62" y="42" width="15" height="9" rx="2" fill="#090d16" stroke="#e2e8f0" strokeWidth="1.5" />
    <line x1="58" y1="46" x2="62" y2="46" stroke="#e2e8f0" strokeWidth="1.5" />
    {/* Smirk */}
    <path d="M50 58C55 62 66 62 72 56" stroke="#1a2e05" strokeWidth="2.5" strokeLinecap="round" />
    {/* Santa Hat */}
    <path d="M44 33C48 20 66 16 78 27L72 34H44Z" fill="#dc2626" />
    <rect x="42" y="31" width="34" height="6" rx="3" fill="#f8fafc" />
    <circle cx="80" cy="27" r="4" fill="#f8fafc" />
  </svg>
);

export const ChristmasAvatarSvg: React.FC<{ avatarId?: AvatarId; size?: number }> = ({
  avatarId = 'elf',
  size = 44,
}) => {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-label={`Avatar ${avatarId}`} className="shrink-0">
      {avatarId === 'elf' && (
        <>
          <rect width="64" height="64" rx="14" fill="#064e3b" />
          <circle cx="32" cy="38" r="14" fill="#fde68a" />
          <path d="M16 30L32 10L48 30H16Z" fill="#10b981" />
          <circle cx="32" cy="10" r="4" fill="#fbbf24" />
          <rect x="16" y="28" width="32" height="5" rx="2.5" fill="#dc2626" />
          <circle cx="27" cy="38" r="2.2" fill="#0f172a" />
          <circle cx="37" cy="38" r="2.2" fill="#0f172a" />
          <path d="M27 44C30 47 34 47 37 44" stroke="#92400e" strokeWidth="2.2" strokeLinecap="round" />
        </>
      )}

      {avatarId === 'santa' && (
        <>
          <rect width="64" height="64" rx="14" fill="#7f1d1d" />
          <circle cx="32" cy="34" r="14" fill="#fecaca" />
          <path d="M18 36C18 48 24 54 32 54C40 54 46 48 46 36C42 40 37 41 32 41C27 41 22 40 18 36Z" fill="#f8fafc" />
          <path d="M16 26C20 12 40 10 48 24L45 28H16Z" fill="#dc2626" />
          <rect x="15" y="25" width="34" height="6" rx="3" fill="#f8fafc" />
          <circle cx="50" cy="24" r="4" fill="#f8fafc" />
          <circle cx="27" cy="33" r="2" fill="#0f172a" />
          <circle cx="37" cy="33" r="2" fill="#0f172a" />
          <circle cx="32" cy="37" r="3" fill="#fb7185" />
        </>
      )}

      {avatarId === 'reindeer' && (
        <>
          <rect width="64" height="64" rx="14" fill="#78350f" />
          <path d="M20 22L14 10M18 16L10 15M44 22L50 10M46 16L54 15" stroke="#fde68a" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="32" cy="38" r="16" fill="#b45309" />
          <ellipse cx="32" cy="43" rx="10" ry="7" fill="#fde68a" />
          <circle cx="32" cy="41" r="5" fill="#ef4444" />
          <circle cx="26" cy="33" r="2.2" fill="#0f172a" />
          <circle cx="38" cy="33" r="2.2" fill="#0f172a" />
        </>
      )}

      {avatarId === 'snowman' && (
        <>
          <rect width="64" height="64" rx="14" fill="#0c4a6e" />
          <circle cx="32" cy="40" r="15" fill="#f8fafc" />
          <rect x="18" y="21" width="28" height="4" rx="2" fill="#0f172a" />
          <rect x="22" y="10" width="20" height="12" rx="2" fill="#1e293b" />
          <rect x="22" y="19" width="20" height="3" fill="#e11d48" />
          <path d="M32 38L44 41L32 43Z" fill="#f97316" />
          <circle cx="27" cy="34" r="2.2" fill="#0f172a" />
          <circle cx="37" cy="34" r="2.2" fill="#0f172a" />
        </>
      )}

      {avatarId === 'gingerbread' && (
        <>
          <rect width="64" height="64" rx="14" fill="#451a03" />
          <circle cx="32" cy="33" r="19" fill="#d97706" stroke="#fef3c7" strokeWidth="2.5" strokeDasharray="4 3" />
          <circle cx="25" cy="29" r="2.8" fill="#ffffff" />
          <circle cx="39" cy="29" r="2.8" fill="#ffffff" />
          <path d="M24 38C28 43 36 43 40 38" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M23 48L32 45L41 48L32 51Z" fill="#e11d48" />
        </>
      )}

      {avatarId === 'penguin' && (
        <>
          <rect width="64" height="64" rx="14" fill="#1e293b" />
          <circle cx="32" cy="36" r="18" fill="#0f172a" />
          <ellipse cx="32" cy="40" rx="12" ry="13" fill="#f8fafc" />
          <path d="M27 38L37 38L32 45Z" fill="#f97316" />
          <circle cx="26" cy="32" r="2.2" fill="#0f172a" />
          <circle cx="38" cy="32" r="2.2" fill="#0f172a" />
          <path d="M18 24C22 14 42 14 46 24" stroke="#38bdf8" strokeWidth="5" strokeLinecap="round" />
        </>
      )}

      {avatarId === 'tree' && (
        <>
          <rect width="64" height="64" rx="14" fill="#14532d" />
          <path d="M32 10L48 30H40L52 48H12L24 30H16L32 10Z" fill="#16a34a" stroke="#bbf7d0" strokeWidth="1.5" />
          <rect x="28" y="48" width="8" height="7" fill="#78350f" />
          <circle cx="32" cy="11" r="4" fill="#facc15" />
          <circle cx="28" cy="27" r="2.8" fill="#f43f5e" />
          <circle cx="37" cy="36" r="2.8" fill="#38bdf8" />
          <circle cx="24" cy="41" r="2.8" fill="#fbbf24" />
        </>
      )}

      {avatarId === 'grinch' && (
        <>
          <rect width="64" height="64" rx="14" fill="#1a2e05" />
          <circle cx="32" cy="36" r="17" fill="#65a30d" />
          <rect x="17" y="29" width="13" height="8" rx="2" fill="#090d16" stroke="#e2e8f0" strokeWidth="1.5" />
          <rect x="34" y="29" width="13" height="8" rx="2" fill="#090d16" stroke="#e2e8f0" strokeWidth="1.5" />
          <line x1="30" y1="33" x2="34" y2="33" stroke="#e2e8f0" strokeWidth="1.5" />
          <path d="M24 44C28 48 37 48 41 42" stroke="#1a2e05" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M19 24C22 14 38 11 46 20L42 25H19Z" fill="#dc2626" />
          <rect x="18" y="23" width="27" height="5" rx="2.5" fill="#f8fafc" />
        </>
      )}
    </svg>
  );
};

export const ElfSkinShowcaseSvg: React.FC<{ skinId: ElfSkinId; size?: number }> = ({
  skinId,
  size = 88,
}) => {
  return (
    <svg width={size} height={size} viewBox="0 0 96 96" fill="none" aria-label={`Skin ${skinId}`} className="shrink-0">
      {skinId === 'classic' && (
        <>
          <rect width="96" height="96" rx="14" fill="#062e24" stroke="#10b981" strokeWidth="2" />
          <ellipse cx="48" cy="80" rx="26" ry="7" fill="#041f18" />
          {/* Tunic */}
          <rect x="31" y="50" width="34" height="28" rx="8" fill="#059669" />
          <rect x="31" y="62" width="34" height="5" fill="#78350f" />
          <rect x="44" y="61" width="8" height="7" rx="1.5" fill="#fbbf24" />
          {/* Head */}
          <circle cx="46" cy="40" r="13" fill="#fde68a" />
          <circle cx="42" cy="39" r="2" fill="#0f172a" />
          <circle cx="50" cy="39" r="2" fill="#0f172a" />
          {/* Pointy Hat & Bell */}
          <path d="M30 33L48 10L62 33H30Z" fill="#10b981" />
          <rect x="29" y="30" width="34" height="5" rx="2.5" fill="#fef3c7" />
          <circle cx="48" cy="10" r="4" fill="#fbbf24" />
          {/* Recurve Bow & Arrow */}
          <path d="M64 26C76 38 76 58 64 70" stroke="#b45309" strokeWidth="4" strokeLinecap="round" />
          <line x1="64" y1="26" x2="64" y2="70" stroke="#e2e8f0" strokeWidth="1.5" />
          <line x1="56" y1="48" x2="84" y2="48" stroke="#fef08a" strokeWidth="2.5" />
          <path d="M84 48L77 44V52L84 48Z" fill="#f8fafc" />
        </>
      )}

      {skinId === 'ninja' && (
        <>
          <rect width="96" height="96" rx="14" fill="#3b0a14" stroke="#f43f5e" strokeWidth="2" />
          <ellipse cx="48" cy="80" rx="26" ry="7" fill="#21060b" />
          {/* Flowing Scarf */}
          <path d="M36 48C22 50 14 42 10 34C18 38 26 42 36 42Z" fill="#ef4444" />
          {/* Ninja Suit */}
          <rect x="30" y="48" width="34" height="29" rx="8" fill="#18181b" />
          <path d="M34 52L60 72" stroke="#e11d48" strokeWidth="3.5" />
          {/* Hood & Eyes */}
          <rect x="31" y="21" width="32" height="30" rx="11" fill="#991b1b" />
          <rect x="36" y="31" width="22" height="9" rx="4" fill="#fecaca" />
          <circle cx="42" cy="35.5" r="2.2" fill="#0f172a" />
          <circle cx="52" cy="35.5" r="2.2" fill="#0f172a" />
          <rect x="31" y="25" width="32" height="4" fill="#e11d48" />
          {/* Spinning Shuriken */}
          <g transform="translate(74, 48)">
            <path d="M0 -13L3.5 -3.5L13 0L3.5 3.5L0 13L-3.5 3.5L-13 0L-3.5 -3.5Z" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1" />
            <circle cx="0" cy="0" r="3" fill="#e11d48" />
          </g>
        </>
      )}

      {skinId === 'mage' && (
        <>
          <rect width="96" height="96" rx="14" fill="#261046" stroke="#a855f7" strokeWidth="2" />
          <ellipse cx="48" cy="80" rx="26" ry="7" fill="#16092b" />
          {/* Arcane Robe */}
          <path d="M27 78L46 44L65 78H27Z" fill="#6d28d9" />
          <path d="M39 78L46 46L53 78Z" fill="#c084fc" />
          {/* Face */}
          <circle cx="46" cy="39" r="11" fill="#fde68a" />
          <circle cx="42" cy="39" r="1.9" fill="#0f172a" />
          <circle cx="50" cy="39" r="1.9" fill="#0f172a" />
          {/* Wizard Hat */}
          <path d="M28 32L46 8L64 32H28Z" fill="#4c1d95" stroke="#fde047" strokeWidth="1.5" />
          <rect x="24" y="29" width="44" height="5" rx="2.5" fill="#5b21b6" />
          <circle cx="46" cy="21" r="2.2" fill="#fef08a" />
          {/* Staff & Magic Orb */}
          <line x1="74" y1="78" x2="74" y2="30" stroke="#92400e" strokeWidth="4" strokeLinecap="round" />
          <circle cx="74" cy="25" r="9" fill="#a855f7" opacity="0.45" />
          <circle cx="74" cy="25" r="6" fill="#e9d5ff" stroke="#c084fc" strokeWidth="2" />
        </>
      )}

      {skinId === 'mech' && (
        <>
          <rect width="96" height="96" rx="14" fill="#082f49" stroke="#22d3ee" strokeWidth="2" />
          <ellipse cx="48" cy="80" rx="26" ry="7" fill="#041b2b" />
          {/* Steel Chassis */}
          <rect x="27" y="45" width="38" height="32" rx="6" fill="#0e7490" stroke="#67e8f9" strokeWidth="1.5" />
          <circle cx="46" cy="61" r="6" fill="#22d3ee" />
          <circle cx="46" cy="61" r="3" fill="#ffffff" />
          {/* Helmet + Glowing Visor */}
          <rect x="30" y="20" width="32" height="25" rx="6" fill="#155e75" stroke="#67e8f9" strokeWidth="1.5" />
          <rect x="34" y="28" width="24" height="8" rx="3" fill="#22d3ee" />
          {/* Antenna */}
          <line x1="46" y1="20" x2="46" y2="11" stroke="#cbd5e1" strokeWidth="2.5" />
          <circle cx="46" cy="10" r="3" fill="#facc15" />
          {/* Twin Laser Cannons + Beam */}
          <rect x="64" y="47" width="16" height="6" rx="2" fill="#cbd5e1" />
          <rect x="64" y="57" width="16" height="6" rx="2" fill="#cbd5e1" />
          <line x1="80" y1="50" x2="93" y2="50" stroke="#22d3ee" strokeWidth="3" />
          <line x1="80" y1="60" x2="93" y2="60" stroke="#22d3ee" strokeWidth="3" />
        </>
      )}
    </svg>
  );
};

export const EnemyCosmeticShowcaseSvg: React.FC<{
  cosmeticId: EnemyCosmeticId;
  size?: number;
}> = ({ cosmeticId, size = 88 }) => {
  return (
    <svg width={size} height={size} viewBox="0 0 96 96" fill="none" aria-label={`Cosmético ${cosmeticId}`} className="shrink-0">
      {cosmeticId === 'top_hat_mice' && (
        <>
          <rect width="96" height="96" rx="14" fill="#291509" stroke="#f59e0b" strokeWidth="2" />
          {/* Tail */}
          <path d="M22 66C12 64 10 54 16 48" stroke="#fda4af" strokeWidth="4" strokeLinecap="round" />
          {/* Ears */}
          <circle cx="34" cy="40" r="10" fill="#78350f" />
          <circle cx="62" cy="40" r="10" fill="#78350f" />
          <circle cx="34" cy="40" r="5.5" fill="#f9a8d4" />
          <circle cx="62" cy="40" r="5.5" fill="#f9a8d4" />
          {/* Mouse Body */}
          <ellipse cx="48" cy="58" rx="24" ry="18" fill="#92400e" />
          <circle cx="41" cy="54" r="2.6" fill="#0f172a" />
          <circle cx="55" cy="54" r="2.6" fill="#0f172a" />
          <circle cx="48" cy="61" r="4" fill="#fb7185" />
          {/* Top Hat */}
          <rect x="28" y="34" width="40" height="5" rx="2" fill="#0f172a" />
          <rect x="35" y="13" width="26" height="22" rx="3" fill="#1e293b" stroke="#475569" strokeWidth="1.5" />
          <rect x="35" y="29" width="26" height="5" fill="#e11d48" />
        </>
      )}

      {cosmeticId === 'sunglasses_grinch' && (
        <>
          <rect width="96" height="96" rx="14" fill="#1a2e05" stroke="#84cc16" strokeWidth="2" />
          {/* Grinch Shoulders & Head */}
          <ellipse cx="48" cy="76" rx="24" ry="12" fill="#4d7c0f" />
          <circle cx="48" cy="48" r="22" fill="#65a30d" />
          {/* Santa Hat */}
          <path d="M28 32C34 15 56 12 68 25L63 33H28Z" fill="#dc2626" />
          <rect x="26" y="30" width="38" height="6" rx="3" fill="#f8fafc" />
          <circle cx="71" cy="25" r="4.5" fill="#f8fafc" />
          {/* Cool Sunglasses */}
          <rect x="29" y="42" width="17" height="10" rx="2.5" fill="#020617" stroke="#e2e8f0" strokeWidth="1.5" />
          <rect x="50" y="42" width="17" height="10" rx="2.5" fill="#020617" stroke="#e2e8f0" strokeWidth="1.5" />
          <line x1="46" y1="46" x2="50" y2="46" stroke="#e2e8f0" strokeWidth="2" />
          <line x1="32" y1="44" x2="37" y2="49" stroke="#38bdf8" strokeWidth="1.5" />
          <line x1="53" y1="44" x2="58" y2="49" stroke="#38bdf8" strokeWidth="1.5" />
          {/* Grin */}
          <path d="M36 60C42 66 56 66 62 58" stroke="#1a2e05" strokeWidth="3" strokeLinecap="round" />
        </>
      )}

      {cosmeticId === 'jetpack_goblin' && (
        <>
          <rect width="96" height="96" rx="14" fill="#1e293b" stroke="#fb923c" strokeWidth="2" />
          {/* Jetpack & Flames */}
          <rect x="17" y="40" width="14" height="24" rx="4" fill="#64748b" stroke="#cbd5e1" strokeWidth="1.5" />
          <path d="M19 64L29 64L24 84Z" fill="#f97316" />
          <path d="M21 64L27 64L24 76Z" fill="#fef08a" />
          {/* Goblin Ears */}
          <path d="M33 44L20 35L35 52Z" fill="#65a30d" />
          <path d="M68 44L82 35L66 52Z" fill="#65a30d" />
          {/* Goblin Head & Goggles */}
          <rect x="31" y="34" width="38" height="36" rx="13" fill="#84cc16" />
          <circle cx="43" cy="48" r="6" fill="#0f172a" stroke="#facc15" strokeWidth="2" />
          <circle cx="59" cy="48" r="6" fill="#0f172a" stroke="#facc15" strokeWidth="2" />
          <circle cx="43" cy="48" r="2.2" fill="#38bdf8" />
          <circle cx="59" cy="48" r="2.2" fill="#38bdf8" />
          <path d="M42 60H58" stroke="#1a2e05" strokeWidth="2.5" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
};

export const ElfMentorSvg: React.FC<{ size?: number }> = ({ size = 64 }) => (
  <svg width={size} height={size} viewBox="0 0 72 72" fill="none" aria-label="Maestro Elfo">
    <circle cx="36" cy="36" r="34" fill="#064e3b" stroke="#fbbf24" strokeWidth="2.5" />
    <circle cx="36" cy="43" r="15" fill="#fde68a" />
    {/* Pointy ears */}
    <path d="M21 41L13 37L21 46Z" fill="#fde68a" />
    <path d="M51 41L59 37L51 46Z" fill="#fde68a" />
    {/* Hat */}
    <path d="M18 34L36 10L54 34H18Z" fill="#10b981" />
    <rect x="17" y="31" width="38" height="6" rx="3" fill="#dc2626" />
    <circle cx="36" cy="10" r="4" fill="#fbbf24" />
    {/* Friendly eyes + beard/smile */}
    <circle cx="31" cy="42" r="2.2" fill="#0f172a" />
    <circle cx="41" cy="42" r="2.2" fill="#0f172a" />
    <path d="M30 49C33 53 39 53 42 49" stroke="#92400e" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);

export const ActiveCookieBadgeSvg: React.FC<{ id: ActiveCookieId; size?: number }> = ({
  id,
  size = 28,
}) => (
  <svg width={size} height={size} viewBox="0 0 36 36" fill="none" className="shrink-0">
    {id === 'gingerbread' && (
      <>
        <circle cx="18" cy="18" r="15" fill="#d97706" stroke="#fef3c7" strokeWidth="2" />
        <circle cx="13" cy="15" r="2" fill="#fff" />
        <circle cx="23" cy="15" r="2" fill="#fff" />
        <path d="M12 22C15 25 21 25 24 22" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
      </>
    )}
    {id === 'mint' && (
      <>
        <circle cx="18" cy="18" r="15" fill="#06b6d4" stroke="#e0f2fe" strokeWidth="2" />
        <path d="M18 7V29M7 18H29M11 11L25 25M25 11L11 25" stroke="#e0f2fe" strokeWidth="2" strokeLinecap="round" />
      </>
    )}
    {id === 'chocolate' && (
      <>
        <circle cx="18" cy="18" r="15" fill="#78350f" stroke="#fde68a" strokeWidth="2" />
        <circle cx="13" cy="14" r="2.5" fill="#451a03" />
        <circle cx="22" cy="15" r="2.2" fill="#451a03" />
        <circle cx="17" cy="23" r="2.7" fill="#451a03" />
      </>
    )}
    {id === 'golden' && (
      <>
        <path
          d="M18 4L21.8 12.6L31 13.6L24.2 20L26 29L18 24.4L10 29L11.8 20L5 13.6L14.2 12.6L18 4Z"
          fill="#facc15"
          stroke="#fef9c3"
          strokeWidth="2"
        />
      </>
    )}
  </svg>
);

