export const durations = [10000,12000,15000]
export const difficulty = ['Muy fácil','Fácil','Reto suave']
type Card = {category:string; fact:number; tier:number; kind:string; prompt:string; answer:string; others:string[]}
export const cards:Card[]=[]
let nextId=0

function group(category:string, question:string, reverse:string, source:string){
  const rows=source.split('|').map(s=>s.split('='))
  rows.forEach(([clue,answer],i)=>{
    const fact=++nextId
    const others=rows.filter((_,index)=>index!==i)
    const wrong=others[(i*7+3)%others.length][1]
    const valid=i%2===0
    function add(kind:string,tier:number,prompt:string,answer:string,others:string[]){
      cards.push({category,fact,kind,tier,prompt,answer,others})
    }
    add('Verdadero o falso',0,'¿Es correcta esta pareja? '+clue+' — '+(valid?answer:wrong),valid?'Verdadero':'Falso',[valid?'Falso':'Verdadero'])
    for(const tier of [0,1,2]){
      add(category==='Acertijos'?'Acertijo':'Clásica',tier,question.replace('@',clue),answer,others.map(r=>r[1]))
    }
    for(const tier of [1,2]){
      add('Pistas',tier,reverse.replace('@',answer),clue,others.map(r=>r[0]))
    }
    const pairs=others.filter(([a,b])=>b!==wrong && a.length+b.length<=25)
    if(clue.length+wrong.length<=25 && pairs.length>=3){
      add('Intruso',2,'¿Qué pareja está mal?',clue+' — '+wrong,pairs.map(([a,b])=>a+' — '+b))
    }
  })
}
group('Animales','¿Qué animal @?','¿Qué hace este animal? @',
  'maúlla=Gato|ladra=Perro|relincha=Caballo|muge=Vaca|croa=Rana|rebuzna=Burro|aúlla en manada=Lobo|hace miel=Abeja|teje redes de seda para cazar moscas=Araña|cambia de color y tiene una lengua muy larga=Camaleón|lleva a su cría en una bolsa y salta=Canguro|come bambú y es blanco y negro=Panda|extiende una gran cola de colores=Pavo real|construye presas con ramas=Castor|usa la trompa para beber=Elefante|duerme colgado boca abajo y vuela=Murciélago')
group('Comida','¿Qué alimento se usa para hacer @?','¿Qué se prepara con este ingrediente? @',
  'chocolate=Cacao|palomitas=Maíz|guacamole=Aguacate|limonada=Limón|queso de vaca=Leche|patatas fritas=Patata|pasas=Uva|kétchup clásico=Tomate|tortilla francesa=Huevo|zumo de naranja=Naranja|puré de manzana=Manzana|aceite de oliva=Aceituna|hummus clásico=Garbanzo|mermelada de fresa=Fresa|tofu tradicional=Soja|paella valenciana=Arroz')
group('Deportes','¿Qué deporte asocias con esta pista? @','¿Qué pista corresponde a este deporte? @',
  'canastas y triples=Baloncesto|goles con el pie=Fútbol|raqueta y pelota amarilla en Wimbledon=Tenis|pedales y manillar=Ciclismo|piscina y estilo mariposa=Natación|guantes y ring=Boxeo|bate y bases=Béisbol|tabla y olas=Surf|hoyos y palos=Golf|cancha de arena y remates sobre la red con las manos=Vóley playa|disco y patines sobre hielo=Hockey sobre hielo|rocódromo=Escalada|derribar diez piezas con una bola=Bolos|arco y flechas=Tiro con arco|esquís y nieve=Esquí|kimono y llaves en el tatami=Judo')
group('Lugares','¿En qué país está @?','¿Qué ciudad está en este país? @',
  'Madrid=España|París=Francia|Roma=Italia|Londres=Reino Unido|Lisboa=Portugal|Tokio=Japón|Nueva York=Estados Unidos|Buenos Aires=Argentina|Río de Janeiro=Brasil|Berlín=Alemania|Pekín=China|El Cairo=Egipto|Bogotá=Colombia|Lima=Perú|Atenas=Grecia|Sídney=Australia')
group('Cuentos','¿En qué cuento aparece esta pista? @','¿Qué pista pertenece a este cuento? @',
  'zapatito de cristal=Cenicienta|manzana envenenada y siete enanitos=Blancanieves|nariz que crece al mentir=Pinocho|cesta para la abuela y capa roja=Caperucita Roja|casas de paja, madera y ladrillo=Los tres cerditos|conejo blanco con reloj=Alicia en el país de las maravillas|casa de dulces en el bosque=Hansel y Gretel|lámpara con un genio=Aladino|torre y larguísima trenza=Rapunzel|niño que vuela y no quiere crecer=Peter Pan|cría que resulta ser un cisne=El patito feo|tres osos y tres platos de sopa=Ricitos de Oro|botas y un felino muy listo=El gato con botas|princesa dormida tras pincharse con un huso=La bella durmiente|camino de baldosas amarillas=El mago de Oz|niño que cuida una rosa en un pequeño planeta=El principito')
group('Cuerpo humano','¿Qué parte del cuerpo usas para @?','¿Qué función corresponde a esta parte del cuerpo? @',
  'ver=Ojos|oír=Oídos|oler=Nariz|saborear=Lengua|masticar=Dientes|bombear sangre=Corazón|llenarte de aire al inspirar=Pulmones|pensar=Cerebro|doblar el brazo por la mitad=Codo|doblar la pierna por la mitad=Rodilla|agarrar un lápiz=Mano|proteger el cerebro con hueso=Cráneo|girar la cabeza de lado a lado=Cuello|unir el pie a la pierna=Tobillo|unir la mano al antebrazo=Muñeca|cubrir y proteger todo el cuerpo=Piel')
group('Tecnología','¿Qué usas para @?','¿Para qué sirve este objeto? @',
  'escribir con teclas=Teclado|mover el cursor al deslizarlo por la mesa=Ratón|pasar un dibujo del ordenador al papel=Impresora|grabar tu voz=Micrófono|escuchar música sin molestar=Auriculares|recargar el móvil=Cargador|ver la imagen del ordenador=Monitor|hacer una foto=Cámara|cambiar de canal a distancia=Mando a distancia|guardar archivos en una memoria USB portátil=Pendrive|digitalizar una hoja en una bandeja de cristal=Escáner|proyectar una película en la pared=Proyector|dar conexión wifi en casa=Router|jugar con botones y palancas en las manos=Mando de juego|amplificar música para toda la sala=Altavoz|leer códigos de barras en la caja del súper=Lector de códigos')
group('Música','¿Qué instrumento reconoces por esta pista? @','¿Qué pista encaja con este instrumento? @',
  'teclas blancas y negras con pedales=Piano|cuerdas y arco bajo la barbilla=Violín|seis cuerdas y una púa=Guitarra|parches y platillos con baquetas=Batería|se sopla y se tapan agujeros con los dedos=Flauta dulce|se agitan y suenan las semillas de dentro=Maracas|aro con sonajas=Pandereta|barras de madera que se golpean=Xilófono|fuelle y botones=Acordeón|cuerdas en un gran marco triangular=Arpa|tubo de metal con vara deslizante=Trombón|metal con tres pistones y forma de campana=Trompeta|pequeñas piezas de madera que chasquean en los dedos=Castañuelas|se sopla y se aspira en pequeñas celdas=Armónica|tubo curvo dorado con una caña=Saxofón|bolsa de aire y varios tubos=Gaita')
group('Acertijos','¿Qué soy? @','¿Qué pista me describe? @',
  'Tengo dientes y desenredo el pelo=Peine|Tengo agujas y doy la hora=Reloj|Tengo hojas y cuento historias=Libro|Tengo patas y respaldo para sentarte=Silla|Cuanta más tierra me quitas, más grande soy=Agujero|Tengo ciudades y ríos de papel=Mapa|Vuelo atada a un hilo con el viento=Cometa|Tengo dientes y corto madera=Sierra|Abro cerraduras con mis dientes=Llave|Subo y bajo sin mover mis peldaños=Escalera|Repito tu voz entre montañas=Eco|Te sigo con el sol y desaparezco a oscuras=Sombra|Me enciendes y me derrito dando luz=Vela|Me abres para protegerte de la lluvia=Paraguas|Me mojo mientras te seco=Toalla|Te devuelvo tu reflejo al mirarme=Espejo')
group('Naturaleza','¿Qué es? @','¿Qué pista corresponde a «@»?',
  'agua que cae en gotas del cielo=Lluvia|agua congelada en cubitos=Hielo|copos blancos que caen del cielo=Nieve|arco de colores tras la lluvia=Arcoíris|montaña que expulsa lava=Volcán|tierra rodeada de agua=Isla|aire en movimiento=Viento|ruido de la tormenta=Trueno|destello de la tormenta=Relámpago|nube a ras del suelo=Niebla|estrella que nos da luz de día=Sol|satélite natural de la Tierra=Luna|planeta rojo=Marte|gran zona llena de árboles=Bosque|río que cae desde lo alto=Cascada|gran masa de agua entre montañas=Lago')
group('Profesiones','¿Quién se dedica a @?','¿Qué tarea corresponde a esta profesión? @',
  'apagar incendios=Bombero|cuidar animales enfermos=Veterinaria|hacer pan=Panadero|cortar el pelo=Peluquera|pilotar aviones=Piloto|arreglar tuberías=Fontanera|repartir cartas=Cartero|cuidar los dientes=Dentista|arreglar motores=Mecánica|enseñar en el colegio=Profesor|cultivar el campo=Agricultora|diseñar edificios=Arquitecto|atender mesas en un restaurante=Camarera|hacer muebles de madera=Carpintero|informar en las noticias=Periodista|viajar al espacio=Astronauta')
group('Videojuegos','¿Qué juego o saga reconoces? @','¿Qué pista corresponde a este juego? @',
  'bloques de tierra y creepers=Minecraft|autobús de batalla y tormenta=Fortnite|capturar criaturas con Poké Balls=Pokémon|fontanero de gorra roja y tuberías verdes=Super Mario|erizo azul que recoge anillos=Sonic|tripulantes e impostores en una nave=Among Us|encajar piezas que caen para completar líneas=Tetris|comecocos amarillo y fantasmas=Pac-Man|coches que juegan al fútbol=Rocket League|lanzar pájaros contra cerdos verdes=Angry Birds|plantas que defienden el jardín de zombis=Plants vs. Zombies|correr por las vías esquivando trenes=Subway Surfers|combinar caramelos de colores=Candy Crush|muñecos con forma de judía en carreras de obstáculos=Fall Guys|vecinos animales y casas que pagas con bayas=Animal Crossing|Link y la princesa Zelda=The Legend of Zelda')
group('Inglés básico','¿Qué significa «@» en español?','¿Cómo se dice «@» en inglés?',
  'hello=hola|goodbye=adiós|thanks=gracias|yes=sí|red=rojo|blue=azul|green=verde|yellow=amarillo|water=agua|milk=leche|apple=manzana|bread=pan|house=casa|school=colegio|friend=amigo|family=familia')
type History={day:string; today:number[]; recent:number[]; last:string; kind:string}
const session=new Map<string,History>()
function pick<T>(items:T[]){return items[Math.floor(Math.random()*items.length)]}
export function draw(player:string,tier:number,avoid:string[]=[]){
  const key='nerium.trivia.2.'+player.toLowerCase()
  const day=new Date().toISOString().slice(0,10)
  let h=session.get(key)
  try {
    const raw=localStorage.getItem(key)
    if(raw){
      const saved=JSON.parse(raw)
      if(Array.isArray(saved.today)&&Array.isArray(saved.recent)) h=saved
    }
  } catch { /* Storage may be disabled in embedded browsers. */ }
  if(!h) h={day,today:[],recent:[],last:'',kind:''}
  if(h.day!==day){ h.day=day; h.today=[] }
  const blocked=new Set([...h.recent,...h.today])
  let pool=cards.filter(q=>q.tier===tier&&!blocked.has(q.fact))
  if(!pool.length) pool=cards.filter(q=>!blocked.has(q.fact))
  if(!pool.length) pool=cards.filter(q=>q.tier===tier&&!h!.recent.includes(q.fact))
  if(!pool.length) pool=cards.filter(q=>!h!.recent.includes(q.fact))
  const fresh=pool.filter(q=>!avoid.includes(q.category)&&q.category!==h!.last)
  const distinct=pool.filter(q=>!avoid.includes(q.category))
  const choices=fresh.length?fresh:distinct.length?distinct:pool
  const category=pick([...new Set(choices.map(q=>q.category))])
  const topic=choices.filter(q=>q.category===category)
  const varied=topic.filter(q=>q.kind!==h!.kind)
  const formats=varied.length?varied:topic
  const kind=pick([...new Set(formats.map(q=>q.kind))])
  const q=pick(formats.filter(c=>c.kind===kind))
  const options:string[]=[]
  const alternatives=q.others.slice()
  while(options.length<3&&alternatives.length) options.push(...alternatives.splice(Math.floor(Math.random()*alternatives.length),1))
  const correct=Math.floor(Math.random()*(options.length+1))
  options.splice(correct,0,q.answer)
  h.last=category
  h.kind=kind
  h.recent=[...h.recent,q.fact].slice(-150)
  if(!h.today.includes(q.fact)) h.today.push(q.fact)
  session.set(key,h)
  try{localStorage.setItem(key,JSON.stringify(h))}catch{ /* Keep the session history. */ }
  return {category,kind,prompt:q.prompt,options,correct,fact:q.fact}
}
