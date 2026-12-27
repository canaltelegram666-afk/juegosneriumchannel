import { seededShuffle } from './gameData'
const names='Tomate|Queso|Pan|Huevo|Leche|Fresa|Manzana|Plátano|Chocolate|Miel|Limón|Zanahoria|Patata|Pollo|Pescado|Arroz|Ajo|Champiñón|Aguacate|Maíz|Cebolla|Lechuga|Sal|Mantequilla|Uvas|Naranja|Pepino|Bacón|Cereza|Harina|Flor lunar|Cristal de hielo|Escama de fuego|Hoja ancestral|Polvo estelar|Lágrima marina|Fruto solar|Seta sombría|Pluma de fénix'.split('|')
const hints='Fruto rojo habitual en salsas|Lácteo que se funde al horno|Tiene miga y corteza|Tiene clara y yema|Líquido blanco de origen animal|Fruta roja con semillas por fuera|Con ella se elabora sidra|Fruta curva de piel amarilla|Procede del cacao|La producen las abejas|Cítrico amarillo|Raíz alargada de color naranja|Tubérculo con el que se hacen las clásicas patatas fritas|Carne de ave|Vive en el agua|Cereal de granos pequeños que se usa en la paella|Su cabeza se divide en dientes|Hongo comestible|Tiene pulpa verde y un gran hueso|Cereal de mazorca|Tiene capas y hace llorar|Hojas verdes de ensalada|Condimento mineral|Grasa que se obtiene de la nata|Crecen en racimos|Cítrico del color de su nombre|Hortaliza verde, alargada y refrescante|Panceta ahumada|Fruta roja con rabito y hueso|Se obtiene al moler cereales'.split('|')
const recipes:[string,number[]][]=[["Pizza del volcán", [29, 0, 1, 17]], ["Batido del bosque", [4, 5, 7, 9]], ["Tortilla de la cueva", [3, 12, 20, 22]], ["Ensalada del valle", [21, 0, 26, 18]], ["Bizcocho del reino", [29, 3, 23, 8]], ["Arroz del guerrero", [15, 13, 11, 16]], ["Tostada del amanecer", [2, 18, 3, 0]], ["Macedonia encantada", [6, 24, 25, 5]]]
const spells:[string,number[],string][]=[["Poción de hielo", [31, 35, 30], "Une una gema congelada, una gota del océano y una flor que se abre de noche."], ["Elixir de fuego", [32, 36, 38], "Combina el calor de un dragón, la luz del día y la pluma de un ave que renace."], ["Brebaje ancestral", [33, 37, 34], "Busca una hoja milenaria, un hongo de las sombras y polvo de las estrellas."], ["Néctar de la noche", [30, 34, 35], "Mezcla la flor de la luna, la luz de las estrellas y una lágrima del mar."], ["Bruma del alba", [30, 35, 36], "Reúne la flor nocturna, una gota marina y el fruto del sol."], ["Bosque helado", [31, 33, 37], "Busca una hoja antigua, una gema de hielo y una seta de las sombras."], ["Llama estelar", [32, 34, 38], "Mezcla la escama ardiente, la pluma del fénix y el polvo de las estrellas."], ["Aurora dorada", [36, 33, 34], "Une el fruto luminoso, la hoja milenaria y el polvo del cielo estrellado."]]
export const kitchenStart='2026-12-24'
export const games=[
  {icon:39,title:'Receta secreta',guide:'Mira los cuatro ingredientes durante 6 segundos. Cuando se oculten, elígelos entre nueve y pulsa «Comprobar receta». El orden da igual.'},
  {icon:40,title:'El ingrediente perdido',guide:'Verás tres ingredientes y una pista sobre el que falta. Toca una de las cuatro opciones para completar la receta.'},
  {icon:43,title:'Pedidos contrarreloj',guide:'Prepara cinco pedidos en 30 segundos. Toca los dos alimentos de cada pedido en cualquier orden. Si eliges uno equivocado, pierdes 3 segundos.'},
  {icon:44,title:'Cocina mágica',guide:'Lee la fórmula y elige sus tres ingredientes. Toca de nuevo para quitar uno. Pulsa «Preparar poción» cuando tengas los tres.'},
]
export const label=(id:number)=>names[id]
const common:Record<number,string>={8:'1f36b',32:'1f525',33:'1f33f',34:'2728',35:'1f4a7',43:'23f3'}
export const icon=(id:number)=>import.meta.env.BASE_URL+'iconos/'+(common[id]??'cocina/'+(id===37?17:id))+'.svg'

// Each four-day block has all games. Adjacent blocks cannot repeat a game at the boundary.
export function gameToday(day:string){
  const n=(Date.parse(day)-Date.parse(kitchenStart))/86400000
  const block=Math.floor(n/4)
  const deck=(i:number)=>seededShuffle([0,1,2,3],Math.imul(i+17,2654435761))
  const ids=deck(block)
  if(ids[0]===deck(block-1)[3]) [ids[0],ids[1]]=[ids[1],ids[0]]
  return ids[n%4]
}
const foods=Array.from({length:30},(_,i)=>i)
export function makeRound(day:string, game:number,level:number,order:number){
  const seed=Math.imul(Date.parse(day)/86400000,2654435761)
  const index=seededShuffle([0,1,2,3,4,5,6,7],seed)[level-1]
  const shuffle=(a:number[])=>seededShuffle(a,seed+level*7919+order*1031)
  if(game===2){
    const options=shuffle(foods).slice(0,6)
    const goal=seededShuffle(options,seed^Math.imul(level*5+order,1234567)).slice(0,2)
    return {title:'Pedido '+(order+1)+' de 5',hint:goal.map(label).join(' · '),goal,options}
  }
  if(game===3){
    const [title,goal,hint]=spells[index]
    return {title,hint,goal,options:shuffle([30,31,32,33,34,35,36,37,38])}
  }
  const [title,items]=recipes[index]
  const extra=shuffle(foods.filter(i=>!items.includes(i)))
  if(game===1){
    const [missing,...visible]=shuffle(items)
    return {title,hint:visible.map(label).join(' · ')+' · ? — '+hints[missing]+'.',goal:[missing],options:shuffle([missing,...extra.slice(0,3)])}
  }
  return {title,hint:'Selecciona los cuatro ingredientes que has visto.',goal:items,options:shuffle([...items,...extra.slice(0,5)])}
}
