import { DragonAura } from '../types/game';

interface DragonArtworkProps {
  stageIndex: number; // 1..5
  progressPct: number;
  aura: DragonAura;
  hitTrigger: number;
  furyFull: boolean;
}

export function DragonArtwork({ stageIndex, progressPct, aura, hitTrigger, furyFull }: DragonArtworkProps) {
  // Align the visible base of each illustration, including transparent padding.
  const [height, inset, width] = [
    [66,0.5,87], [77,2.5,84], [88,8.75,80], [81,2.5,87], [85,5.25,85]
  ][stageIndex-1];
  const light = aura.id === 'crimson' ? '#ff7b26' : aura.secondaryHex;
  return <div className="dragon-ground" aria-hidden="true">
    <svg width="0" height="0" className="absolute" focusable="false">
      <defs>
        <filter id="obsidian-shade" colorInterpolationFilters="sRGB" x="-10%" y="-10%" width="120%" height="120%">
          {/* Compress pale highlights while retaining texture in the dark scales. */}
          <feComponentTransfer in="SourceGraphic" result="stone">
            <feFuncR type="table" tableValues="0 .22 .44 .625 .81"/>
            <feFuncG type="table" tableValues="0 .20 .40 .585 .745"/>
            <feFuncB type="table" tableValues="0 .18 .36 .525 .68"/>
          </feComponentTransfer>
          {/* Offset the softened silhouette so the lower edges fall into shade. */}
          <feGaussianBlur in="SourceAlpha" stdDeviation={stageIndex===1?7:5} result="soft"/>
          <feOffset in="soft" dx="-1" dy="-4" result="light"/>
          <feFlood floodColor="#130704" floodOpacity=".65" result="umber"/>
          <feComposite in="umber" in2="light" operator="out" result="shade"/>
          <feComposite in="shade" in2="stone" operator="atop" result="shaded"/>
          {/* Keep the hot orange fissures and flame luminous. */}
          <feColorMatrix in="SourceGraphic" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  1.8 -0.5 -1.3 0 -0.50" result="embers"/>
          <feComposite in="embers" in2="shaded" operator="atop"/>
        </filter>
      </defs>
    </svg>
    <div className="dragon-radiance" style={{color:light,opacity:furyFull?0.32:0.14+Math.min(100,progressPct)*0.0012}}/>
    <div className="dragon-body" style={{height:height+'%'}}>
      <div className="dragon-contact" style={{width:width+'%'}}/>
      <img key={hitTrigger} className={hitTrigger?'animate-dragon-hit':''} draggable={false} alt=""
        style={{transformOrigin:'50% '+(100-inset)+'%',transform:'translateY('+inset+'%)',
          filter:`url(#obsidian-shade) brightness(${furyFull?1.035:1}) drop-shadow(0 3px 3px #090300e0)`}}
        src={import.meta.env.BASE_URL+'iconos/dragon/'+stageIndex+'.webp'}/>
    </div>
  </div>;
}
