import {
  Crown,

  Moon,
  Shield,
  Sparkles,
  Sword,
  Swords,
  Zap,
} from 'lucide-react';
import { AVATAR_FRAMES, AVATAR_ICONS } from '../data/gameData';
import { AvatarFrameId, AvatarIconId } from '../types/game';

interface AvatarBadgeProps {
  iconId: AvatarIconId;
  frameId: AvatarFrameId;
  photoDataUrl?: string | null;
  alt?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
}

const SIZE_CLASSES: Record<NonNullable<AvatarBadgeProps['size']>, string> = {
  xs: 'h-7 w-7 p-[2px]',
  sm: 'h-9 w-9 p-[2px]',
  md: 'h-11 w-11 p-[2.5px]',
  lg: 'h-16 w-16 p-[3px]',
  xl: 'h-20 w-20 p-[3.5px]',
};

const ICON_SIZES: Record<NonNullable<AvatarBadgeProps['size']>, string> = {
  xs: 'h-3.5 w-3.5',
  sm: 'h-4 w-4',
  md: 'h-5 w-5',
  lg: 'h-7 w-7',
  xl: 'h-9 w-9',
};

export function AvatarIconGraphic({
  iconId,
  className,
  color,
}: {
  iconId: AvatarIconId;
  className?: string;
  color?: string;
}) {
  const props = { className, style: color ? { color } : undefined, 'aria-hidden': true as const };
  switch (iconId) {
    case 'dragon':
      return <img className={className} alt="" src={import.meta.env.BASE_URL+"iconos/dragon/sello.webp"}/>;
    case 'phoenix':
      return <Sparkles {...props} />;
    case 'knight':
      return <Swords {...props} />;
    case 'mage':
      return <Zap {...props} />;
    case 'wolf':
      return <Moon {...props} />;
    case 'crown':
      return <Crown {...props} />;
    case 'blade':
      return <Sword {...props} />;
    case 'shield':
      return <Shield {...props} />;
  }
}

export function AvatarBadge({
  iconId,
  frameId,
  photoDataUrl,
  alt = 'Avatar del jugador',
  size = 'md',
}: AvatarBadgeProps) {
  const iconDef = AVATAR_ICONS.find((i) => i.id === iconId) || AVATAR_ICONS[0];
  const frameDef = AVATAR_FRAMES.find((f) => f.id === frameId) || AVATAR_FRAMES[0];

  return (
    <div
      className={`relative shrink-0 rounded-full ${SIZE_CLASSES[size]}`}
      style={{
        background: frameDef.borderGradient,
        boxShadow: `0 0 14px ${frameDef.glowHex}`,
      }}
    >
      <div
        className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-[#120A0D]"
        style={!photoDataUrl ? { backgroundColor: iconDef.bgHex } : undefined}
      >
        {photoDataUrl ? (
          <img
            src={photoDataUrl}
            alt={alt}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        ) : (
          <AvatarIconGraphic
            iconId={iconDef.id}
            className={ICON_SIZES[size]}
            color={iconDef.accentHex}
          />
        )}
      </div>
    </div>
  );
}
