(() => {
  'use strict';
  const KEY = 'nerium.language.v1';
  const LANGS = {
    es: {label:'Español',flag:'🇪🇸'},
    en: {label:'English',flag:'🇬🇧'},
    fr: {label:'Français',flag:'🇫🇷'},
    pt: {label:'Português',flag:'🇵🇹'},
    de: {label:'Deutsch',flag:'🇩🇪'},
    it: {label:'Italiano',flag:'🇮🇹'}
  };
  const BASE = {
    'Inicio':'Home','Perfil':'Profile','Clasificación':'Leaderboard','Clasificaciones':'Leaderboards',
    'Duelos':'Duels','Minijuegos':'Mini-games','Buzón':'Inbox','Recompensas':'Rewards',
    'Ajustes':'Settings','Configuración':'Settings','Guardar':'Save','Cancelar':'Cancel',
    'Cerrar':'Close','Volver':'Back','Continuar':'Continue','Aceptar':'OK','Confirmar':'Confirm',
    'Actualizar':'Refresh','Cargando...':'Loading...','Cargando':'Loading','Entrar':'Sign in',
    'Iniciar sesión':'Sign in','Cerrar sesión':'Sign out','Registrarse':'Create account',
    'Crear cuenta':'Create account','Usuario':'Username','Contraseña':'Password',
    'Nombre de jugador':'Player name','Nombre visible':'Display name','Cambiar contraseña':'Change password',
    'Recuperar contraseña':'Recover password','Puntos':'Points','Experiencia':'Experience',
    'Nivel':'Level','Liga':'League','Posición':'Rank','Global':'Global','Semanal':'Weekly',
    'Hoy':'Today','Ayer':'Yesterday','Mañana':'Tomorrow','Día':'Day','Días':'Days',
    'Victorias':'Wins','Derrotas':'Losses','Empates':'Draws','Partidas':'Matches',
    'Jugar':'Play','Jugar ahora':'Play now','Nuevo duelo':'New duel','Buscar rival':'Find opponent',
    'Esperando rival':'Waiting for opponent','Tu turno':'Your turn','Turno del rival':"Opponent's turn",
    'Resultado':'Result','Victoria':'Victory','Derrota':'Defeat','Empate':'Draw',
    'Pregunta':'Question','Preguntas':'Questions','Respuesta':'Answer','Respuestas':'Answers',
    'Tiempo':'Time','Tiempo agotado':'Time is up','Siguiente':'Next','Finalizar':'Finish',
    'Reclamar':'Claim','Reclamar recompensa':'Claim reward','Reclamado':'Claimed',
    'Disponible':'Available','Bloqueado':'Locked','Desbloqueado':'Unlocked',
    'Personalizar':'Customize','Avatar':'Avatar','Marco':'Frame','Forma del dragón':'Dragon form',
    'Icono':'Icon','Música y sonidos':'Music & sounds','Activar música':'Enable music',
    'Pausar música':'Pause music','Notificaciones':'Notifications','Avisos':'Announcements',
    'Sin mensajes':'No messages','No tienes mensajes':'You have no messages',
    'Todavía no tienes duelos finalizados.':'You have no completed duels yet.',
    'No se pudo conectar con NERIUM. Inténtalo de nuevo.':'Could not connect to NERIUM. Please try again.',
    'Usuario o contraseña incorrectos.':'Incorrect username or password.',
    'Tu sesión ha caducado. Vuelve a entrar en el juego.':'Your session has expired. Please sign in again.',
    'No se pudo reclamar la recompensa. Inténtalo de nuevo.':'Could not claim the reward. Please try again.',
    'Quiz Relámpago':'Lightning Quiz','Cocina del Dragón':'Dragon Kitchen',
    'Memoria de Cristales':'Crystal Memory','Caza Runas':'Rune Hunt',
    'Observa los cristales iluminarse con sonido y tócalos en orden.':'Watch the crystals light up and tap them in the correct order.',
    'Memoriza la secuencia luminosa y reprodúcela paso a paso.':'Memorize the glowing sequence and repeat it step by step.',
    'Añade los ingredientes exactos al caldero y sella el plato en el punto del fuego.':'Add the exact ingredients to the cauldron and seal the dish at the right moment.',
    'Contesta antes del límite y usa tu comodín 50/50 estratégico.':'Answer before time runs out and use your strategic 50/50 lifeline.',
    'Receta del día':"Today's recipe",'¡Encender el caldero!':'Light the cauldron!',
    '¡Tu turno! Toca los cristales en orden':'Your turn! Tap the crystals in order',
    '¡Nivel superado!':'Level complete!','Comodín 50/50':'50/50 lifeline',
    'Campaña diaria completada':'Daily challenge completed','Acciones del día':'Daily actions',
    'Calendario de Racha (7 días)':'Streak calendar (7 days)','Guía del reto':'Challenge guide',
    'En preparación':'Getting ready','Nueva actualización':'New update',
    'Hay una nueva actualización':'A new update is available','Más jugadores':'More players',
    'Dragón':'Dragon','Dragón Ancestral':'Ancient Dragon','Dragón Alado Alfa':'Alpha Winged Dragon',
    'Dragón Joven':'Young Dragon','Cría de Ceniza':'Ash Hatchling','Evolución del dragón':'Dragon evolution',
    'Gana retos rápido o toca al dragón para cargar el golpe crítico.':'Win challenges quickly or tap the dragon to charge a critical strike.',
    'Muy fácil':'Very easy','Fácil':'Easy','Clásica':'Classic',
    'Introduce tu contraseña actual para cambiarla.':'Enter your current password to change it.',
    'Las nuevas contraseñas no coinciden.':'The new passwords do not match.',
    'La contraseña actual no es correcta.':'The current password is incorrect.',
    'Nombre visible y título guardados en NERIUM.':'Display name and title saved in NERIUM.',
    'Puedes recibir desafíos de otros jugadores.':'You can receive challenges from other players.',
    'Inicia sesión con tu cuenta NERIUM para sincronizar.':'Sign in with your NERIUM account to sync.',
    'Comprueba tu conexión.':'Check your connection.',
    'Ya completaste esta acción hoy.':'You have already completed this action today.',
    '¡Bienvenido!':'Welcome!','Tutorial completado. ¡A competir!':'Tutorial complete. Let the competition begin!',
    'Sesión cerrada. Crea una cuenta nueva.':'Signed out. Create a new account.',
    'No se pudo sincronizar. Comprueba tu conexión e inténtalo de nuevo.':'Sync failed. Check your connection and try again.'
  };
  const DICTS = {
    en: BASE,
    fr: {
      'Home':'Accueil','Profile':'Profil','Leaderboard':'Classement','Leaderboards':'Classements','Duels':'Duels','Mini-games':'Mini-jeux','Inbox':'Messagerie','Rewards':'Récompenses','Settings':'Paramètres','Save':'Enregistrer','Cancel':'Annuler','Close':'Fermer','Back':'Retour','Continue':'Continuer','OK':'OK','Confirm':'Confirmer','Refresh':'Actualiser','Loading...':'Chargement...','Loading':'Chargement','Sign in':'Se connecter','Sign out':'Se déconnecter','Create account':'Créer un compte','Username':'Nom d’utilisateur','Password':'Mot de passe','Player name':'Nom du joueur','Display name':'Nom affiché','Change password':'Changer le mot de passe','Recover password':'Récupérer le mot de passe','Points':'Points','Experience':'Expérience','Level':'Niveau','League':'Ligue','Rank':'Rang','Global':'Global','Weekly':'Hebdomadaire','Today':'Aujourd’hui','Yesterday':'Hier','Tomorrow':'Demain','Day':'Jour','Days':'Jours','Wins':'Victoires','Losses':'Défaites','Draws':'Égalités','Matches':'Parties','Play':'Jouer','Play now':'Jouer maintenant','New duel':'Nouveau duel','Find opponent':'Trouver un adversaire',"Opponent's turn":"Tour de l’adversaire",'Your turn':'À vous de jouer','Result':'Résultat','Victory':'Victoire','Defeat':'Défaite','Draw':'Égalité','Question':'Question','Questions':'Questions','Answer':'Réponse','Answers':'Réponses','Time':'Temps','Time is up':'Temps écoulé','Next':'Suivant','Finish':'Terminer','Claim':'Réclamer','Claim reward':'Réclamer la récompense','Claimed':'Réclamé','Available':'Disponible','Locked':'Verrouillé','Unlocked':'Débloqué','Customize':'Personnaliser','Avatar':'Avatar','Frame':'Cadre','Dragon form':'Forme du dragon','Icon':'Icône','Music & sounds':'Musique et sons','Enable music':'Activer la musique','Pause music':'Mettre la musique en pause','Notifications':'Notifications','Announcements':'Annonces','No messages':'Aucun message','Lightning Quiz':'Quiz éclair','Dragon Kitchen':'Cuisine du dragon','Crystal Memory':'Mémoire des cristaux','Rune Hunt':'Chasse aux runes',"Today's recipe":"Recette du jour",'Light the cauldron!':'Allumer le chaudron !','Very easy':'Très facile','Easy':'Facile','Classic':'Classique','Check your connection.':'Vérifiez votre connexion.'
    },
    pt: {
      'Home':'Início','Profile':'Perfil','Leaderboard':'Classificação','Leaderboards':'Classificações','Duels':'Duelos','Mini-games':'Minijogos','Inbox':'Caixa de entrada','Rewards':'Recompensas','Settings':'Definições','Save':'Guardar','Cancel':'Cancelar','Close':'Fechar','Back':'Voltar','Continue':'Continuar','OK':'OK','Confirm':'Confirmar','Refresh':'Atualizar','Loading...':'A carregar...','Loading':'A carregar','Sign in':'Iniciar sessão','Sign out':'Terminar sessão','Create account':'Criar conta','Username':'Utilizador','Password':'Palavra-passe','Player name':'Nome do jogador','Display name':'Nome visível','Change password':'Alterar palavra-passe','Recover password':'Recuperar palavra-passe','Points':'Pontos','Experience':'Experiência','Level':'Nível','League':'Liga','Rank':'Posição','Global':'Global','Weekly':'Semanal','Today':'Hoje','Yesterday':'Ontem','Tomorrow':'Amanhã','Day':'Dia','Days':'Dias','Wins':'Vitórias','Losses':'Derrotas','Draws':'Empates','Matches':'Partidas','Play':'Jogar','Play now':'Jogar agora','New duel':'Novo duelo','Find opponent':'Procurar adversário',"Opponent's turn":"Vez do adversário",'Your turn':'É a tua vez','Result':'Resultado','Victory':'Vitória','Defeat':'Derrota','Draw':'Empate','Question':'Pergunta','Questions':'Perguntas','Answer':'Resposta','Answers':'Respostas','Time':'Tempo','Time is up':'O tempo terminou','Next':'Seguinte','Finish':'Terminar','Claim':'Reclamar','Claim reward':'Reclamar recompensa','Claimed':'Reclamado','Available':'Disponível','Locked':'Bloqueado','Unlocked':'Desbloqueado','Customize':'Personalizar','Avatar':'Avatar','Frame':'Moldura','Dragon form':'Forma do dragão','Icon':'Ícone','Music & sounds':'Música e sons','Enable music':'Ativar música','Pause music':'Pausar música','Notifications':'Notificações','Announcements':'Avisos','No messages':'Sem mensagens','Lightning Quiz':'Quiz Relâmpago','Dragon Kitchen':'Cozinha do Dragão','Crystal Memory':'Memória dos Cristais','Rune Hunt':'Caça às Runas',"Today's recipe":"Receita do dia",'Light the cauldron!':'Acender o caldeirão!','Very easy':'Muito fácil','Easy':'Fácil','Classic':'Clássica'
    },
    de: {
      'Home':'Startseite','Profile':'Profil','Leaderboard':'Rangliste','Leaderboards':'Ranglisten','Duels':'Duelle','Mini-games':'Minispiele','Inbox':'Postfach','Rewards':'Belohnungen','Settings':'Einstellungen','Save':'Speichern','Cancel':'Abbrechen','Close':'Schließen','Back':'Zurück','Continue':'Weiter','OK':'OK','Confirm':'Bestätigen','Refresh':'Aktualisieren','Loading...':'Wird geladen...','Loading':'Wird geladen','Sign in':'Anmelden','Sign out':'Abmelden','Create account':'Konto erstellen','Username':'Benutzername','Password':'Passwort','Player name':'Spielername','Display name':'Anzeigename','Change password':'Passwort ändern','Recover password':'Passwort wiederherstellen','Points':'Punkte','Experience':'Erfahrung','Level':'Level','League':'Liga','Rank':'Platz','Global':'Gesamt','Weekly':'Wöchentlich','Today':'Heute','Yesterday':'Gestern','Tomorrow':'Morgen','Day':'Tag','Days':'Tage','Wins':'Siege','Losses':'Niederlagen','Draws':'Unentschieden','Matches':'Spiele','Play':'Spielen','Play now':'Jetzt spielen','New duel':'Neues Duell','Find opponent':'Gegner suchen',"Opponent's turn":"Gegner ist am Zug",'Your turn':'Du bist am Zug','Result':'Ergebnis','Victory':'Sieg','Defeat':'Niederlage','Draw':'Unentschieden','Question':'Frage','Questions':'Fragen','Answer':'Antwort','Answers':'Antworten','Time':'Zeit','Time is up':'Zeit abgelaufen','Next':'Weiter','Finish':'Beenden','Claim':'Abholen','Claim reward':'Belohnung abholen','Claimed':'Abgeholt','Available':'Verfügbar','Locked':'Gesperrt','Unlocked':'Freigeschaltet','Customize':'Anpassen','Avatar':'Avatar','Frame':'Rahmen','Dragon form':'Drachenform','Icon':'Symbol','Music & sounds':'Musik und Töne','Enable music':'Musik aktivieren','Pause music':'Musik pausieren','Notifications':'Benachrichtigungen','Announcements':'Mitteilungen','No messages':'Keine Nachrichten','Lightning Quiz':'Blitzquiz','Dragon Kitchen':'Drachenküche','Crystal Memory':'Kristallgedächtnis','Rune Hunt':'Runenjagd',"Today's recipe":"Rezept des Tages",'Light the cauldron!':'Kessel entzünden!','Very easy':'Sehr einfach','Easy':'Einfach','Classic':'Klassisch'
    },
    it: {
      'Home':'Home','Profile':'Profilo','Leaderboard':'Classifica','Leaderboards':'Classifiche','Duels':'Duelli','Mini-games':'Minigiochi','Inbox':'Posta in arrivo','Rewards':'Ricompense','Settings':'Impostazioni','Save':'Salva','Cancel':'Annulla','Close':'Chiudi','Back':'Indietro','Continue':'Continua','OK':'OK','Confirm':'Conferma','Refresh':'Aggiorna','Loading...':'Caricamento...','Loading':'Caricamento','Sign in':'Accedi','Sign out':'Esci','Create account':'Crea account','Username':'Nome utente','Password':'Password','Player name':'Nome giocatore','Display name':'Nome visualizzato','Change password':'Cambia password','Recover password':'Recupera password','Points':'Punti','Experience':'Esperienza','Level':'Livello','League':'Lega','Rank':'Posizione','Global':'Globale','Weekly':'Settimanale','Today':'Oggi','Yesterday':'Ieri','Tomorrow':'Domani','Day':'Giorno','Days':'Giorni','Wins':'Vittorie','Losses':'Sconfitte','Draws':'Pareggi','Matches':'Partite','Play':'Gioca','Play now':'Gioca ora','New duel':'Nuovo duello','Find opponent':'Cerca avversario',"Opponent's turn":"Turno dell’avversario",'Your turn':'Tocca a te','Result':'Risultato','Victory':'Vittoria','Defeat':'Sconfitta','Draw':'Pareggio','Question':'Domanda','Questions':'Domande','Answer':'Risposta','Answers':'Risposte','Time':'Tempo','Time is up':'Tempo scaduto','Next':'Avanti','Finish':'Termina','Claim':'Riscatta','Claim reward':'Riscatta ricompensa','Claimed':'Riscattato','Available':'Disponibile','Locked':'Bloccato','Unlocked':'Sbloccato','Customize':'Personalizza','Avatar':'Avatar','Frame':'Cornice','Dragon form':'Forma del drago','Icon':'Icona','Music & sounds':'Musica e suoni','Enable music':'Attiva musica','Pause music':'Metti in pausa la musica','Notifications':'Notifiche','Announcements':'Avvisi','No messages':'Nessun messaggio','Lightning Quiz':'Quiz lampo','Dragon Kitchen':'Cucina del drago','Crystal Memory':'Memoria dei cristalli','Rune Hunt':'Caccia alle rune',"Today's recipe":"Ricetta del giorno",'Light the cauldron!':'Accendi il calderone!','Very easy':'Molto facile','Easy':'Facile','Classic':'Classica'
    }
  };
  let language = 'es';
  const originals = new WeakMap();
  const reverse = new Map();
  function loadLanguage() {
    try { const saved=localStorage.getItem(KEY); if(saved && LANGS[saved]) language=saved; } catch {}
  }
  const EXTRA = {
    'REINO DRAGÓN':'DRAGON KINGDOM','Dragón del Grupo':'Group Dragon','Perfil de jugador':'Player profile',
    'Clasificación global':'Global leaderboard','Clasificación semanal':'Weekly leaderboard',
    'Minijuegos':'Mini-games','Cocina Dragón':'Dragon Kitchen','Cocina del Dragón':'Dragon Kitchen',
    'Memoria de Cristales':'Crystal Memory','Caza Runas':'Rune Hunt','Quiz Relámpago':'Lightning Quiz',
    'Duelos finalizados':'Completed duels','No hay resultados':'No results','Sin resultados':'No results',
    'Sin conexión':'Offline','Conectando...':'Connecting...','Guardando...':'Saving...',
    '¡Perfecto!':'Perfect!','¡Genial!':'Great!','¡Bien hecho!':'Well done!',
    'Tu progreso':'Your progress','Progreso':'Progress','Estadísticas':'Statistics',
    'Misiones':'Missions','Recompensas':'Rewards','Tienda':'Shop','Colección':'Collection',
    'Volver al juego':'Return to game','Salir':'Exit','Aceptar':'Accept','Rechazar':'Decline',
    'Invitar':'Invite','Enviar':'Send','Eliminar':'Delete','Editar':'Edit','Detalles':'Details',
    'Desafíos':'Challenges','Desafio':'Challenge','Desafío':'Challenge','Racha':'Streak',
    'Récord':'Record','Mejor puntuación':'Best score','Puntuación':'Score','Completado':'Completed',
    'Pendiente':'Pending','En curso':'In progress','Disponible':'Available','No disponible':'Unavailable',
    'Nombre':'Name','Fecha':'Date','Hora':'Time','Estado':'Status','Premio':'Prize','Premios':'Prizes',
    'Experiencia':'Experience','Giros':'Spins','Cristales':'Crystals','Runas':'Runes',
    'Huevo':'Egg','Nacimiento':'Hatching','Bebé':'Baby','Joven':'Young','Adulto':'Adult',
    'Legendario':'Legendary','Fácil':'Easy','Normal':'Normal','Difícil':'Hard'
  };
  Object.assign(BASE, EXTRA);
  function translateText(value) {
    if(language==='es' || !value) return value;
    const dict=DICTS[language] || {};
    const keys=Object.keys(BASE).sort((a,b)=>b.length-a.length);
    let out=value;
    for(const key of keys) {
      if(key.length<2) continue;
      const english=BASE[key];
      const translated=language==='en' ? english : (dict[english] || english);
      const escaped=key.replace(/[.*+?^${}()|[\]\\]/g,'\\  function translateText(value) {
    if(language==='es' || !value) return value;
    const dict=DICTS[language] || {};
    const trimmed=value.trim();
    const direct=BASE[trimmed];
    const exact=language==='en' ? direct : (direct && dict[direct]) || direct || dict[trimmed];
    if(exact) return value.replace(trimmed,exact);
    // Translate known Spanish labels inside dynamic strings while preserving names, numbers and values.
    let out=value;
    const keys=Object.keys(BASE).sort((a,b)=>b.length-a.length);
    for(const key of keys) {
      if(key.length<4 || !out.includes(key)) continue;
      const english=BASE[key];
      const translated=language==='en' ? english : (dict[english] || english);
      out=out.split(key).join(translated);
    }
    return out;
  }');
      const re=new RegExp(escaped,'gi');
      out=out.replace(re,match=>{
        if(match===match.toUpperCase()) return translated.toUpperCase();
        if(match===match.toLowerCase()) return translated.toLowerCase();
        if(match[0]===match[0].toUpperCase()) return translated[0].toUpperCase()+translated.slice(1);
        return translated;
      });
    }
    return out;
  }
  function processText(node) {
    if(!node || node.nodeType!==Node.TEXT_NODE || !node.parentElement) return;
    if(node.parentElement.closest('#nerium-language-widget,script,style,textarea,[contenteditable="true"]')) return;
    let rec=originals.get(node);
    if(!rec) { rec={source:node.nodeValue,rendered:node.nodeValue}; originals.set(node,rec); }
    else if(node.nodeValue!==rec.rendered) rec.source=node.nodeValue;
    const next=translateText(rec.source);
    if(next!==node.nodeValue) { rec.rendered=next; node.nodeValue=next; }
    else rec.rendered=node.nodeValue;
  }
  function processElement(el) {
    if(!(el instanceof Element) || el.id==='nerium-language-widget' || el.closest('#nerium-language-widget')) return;
    for(const attr of ['placeholder','title','aria-label']) {
      if(!el.hasAttribute(attr)) continue;
      const key=el.dataset['neriumI18n'+attr] || el.getAttribute(attr);
      if(!el.dataset['neriumI18n'+attr]) el.dataset['neriumI18n'+attr]=key;
      const next=translateText(key);
      if(el.getAttribute(attr)!==next) el.setAttribute(attr,next);
    }
    el.childNodes.forEach(n=>{if(n.nodeType===Node.TEXT_NODE) processText(n);});
  }
  function scan(root=document.body) {
    if(!root) return;
    if(root.nodeType===Node.TEXT_NODE) {processText(root);return;}
    if(root instanceof Element) processElement(root);
    root.querySelectorAll?.('*').forEach(processElement);
  }
  function applyLanguage(next) {
    language=LANGS[next]?next:'es';
    try { localStorage.setItem(KEY,language); } catch {}
    document.documentElement.lang=language;
    scan();
    const select=document.querySelector('#nerium-language-select');
    if(select) select.value=language;
    const label=document.querySelector('#nerium-language-current');
    if(label) label.textContent=LANGS[language].label;
  }
  function mount() {
    if(document.getElementById('nerium-language-widget')) return;
    const style=document.createElement('style');
    style.textContent=`
      #nerium-language-widget{position:fixed;right:12px;bottom:calc(82px + env(safe-area-inset-bottom));z-index:140;display:flex;align-items:center;gap:7px;padding:7px 9px;border:1px solid #81515a;border-radius:13px;background:linear-gradient(145deg,#2b141b,#10090d);box-shadow:0 8px 26px #0009;color:#fff4e8;font:700 11px/1.2 system-ui,sans-serif}
      #nerium-language-widget label{white-space:nowrap;color:#e8c77d}
      #nerium-language-select{max-width:118px;min-height:32px;padding:5px 7px;border:1px solid #70434b;border-radius:8px;background:#1a0e12;color:#fff;font:700 11px system-ui,sans-serif}
      @media(min-width:900px){#nerium-language-widget{bottom:18px}}
      @media(max-width:380px){#nerium-language-widget{right:7px;bottom:calc(76px + env(safe-area-inset-bottom));padding:5px 7px}#nerium-language-widget label{display:none}}
    `;
    document.head.appendChild(style);
    const box=document.createElement('div');
    box.id='nerium-language-widget';
    box.innerHTML='<label for="nerium-language-select">🌐 <span id="nerium-language-current">Idioma</span></label><select id="nerium-language-select" aria-label="Seleccionar idioma"></select>';
    const select=box.querySelector('select');
    Object.entries(LANGS).forEach(([code,item])=>{const option=document.createElement('option');option.value=code;option.textContent=item.flag+' '+item.label;select.appendChild(option);});
    select.addEventListener('change',()=>applyLanguage(select.value));
    document.body.appendChild(box);
    select.value=language;
    box.querySelector('#nerium-language-current').textContent=LANGS[language].label;
  }
  loadLanguage();
  const start=()=>{mount();scan();};
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',start,{once:true}); else start();
  const observer=new MutationObserver(records=>{
    for(const record of records) {
      if(record.type==='characterData') processText(record.target);
      record.addedNodes?.forEach(node=>scan(node));
      if(record.type==='attributes') processElement(record.target);
    }
  });
  observer.observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['placeholder','title','aria-label']});
  window.NERIUM_I18N={setLanguage:applyLanguage,getLanguage:()=>language,languages:LANGS};
})();