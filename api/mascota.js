// api/dragon.js — Endpoint del Dragón del Grupo
// Verifica miembros + publica mensajes + sube capturas al grupo

const TG_TOKEN = process.env.TG_TOKEN;
const TG_GROUP = process.env.TG_GROUP;

/* ---------- Helpers de Telegram ---------- */

async function tgSend(chat_id, text){
  const r = await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id,
      text,
      parse_mode: 'HTML',
      disable_web_page_preview: true
    })
  });
  return r.json();
}

async function tgSendPhoto(chat_id, photo, caption){
  const r = await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendPhoto`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id,
      photo,
      caption,
      parse_mode: 'HTML'
    })
  });
  return r.json();
}

async function esMiembro(user_id){
  try{
    const r = await fetch(
      `https://api.telegram.org/bot${TG_TOKEN}/getChatMember?chat_id=${TG_GROUP}&user_id=${user_id}`
    );
    const d = await r.json();
    if(!d.ok) return false;
    return ['member', 'administrator', 'creator', 'restricted'].includes(d.result.status);
  }catch(e){
    console.warn('Error getChatMember:', e);
    return false;
  }
}

/* ---------- Endpoint ---------- */

module.exports = async (req, res) => {
  // CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if(req.method === 'OPTIONS') return res.status(200).end();
  if(req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Método no permitido' });

  const { accion, telegram_id, nombre, imagen } = req.body || {};

  if(!telegram_id || !nombre){
    return res.status(400).json({ ok: false, error: 'Faltan datos (telegram_id, nombre)' });
  }

  try{
    /* ---------- Verificar que el usuario está en el grupo ---------- */
    const enGrupo = await esMiembro(telegram_id);
    if(!enGrupo){
      return res.status(200).json({ ok: false, error: 'no_en_grupo' });
    }

    /* ---------- Acciones ---------- */

    if(accion === 'verificar'){
      return res.json({ ok: true, enGrupo: true });
    }

    if(accion === 'captura'){
      const caption =
        `📸 <b>${nombre}</b> ha subido su captura del Dragón al grupo.\n\n` +
        `🐉 ¡Sigue participando para hacer crecer al dragón!`;

      if(imagen && typeof imagen === 'string' && imagen.startsWith('data:image')){
        const r = await tgSendPhoto(TG_GROUP, imagen, caption);
        return res.json(r);
      } else {
        const r = await tgSend(TG_GROUP, caption);
        return res.json(r);
      }
    }

    if(accion === 'compartir'){
      const r = await tgSend(TG_GROUP,
        `📤 <b>${nombre}</b> ha compartido el Dragón del Grupo.\n\n` +
        `👉 Invita a más gente y sube en el ranking.`
      );
      return res.json(r);
    }

    if(accion === 'quiz_acierto'){
      const r = await tgSend(TG_GROUP,
        `🎯 <b>${nombre}</b> ha acertado la adivinanza del día!\n\n` +
        `+5 puntos para el dragón. ¿Te atreves con la de hoy?`
      );
      return res.json(r);
    }

    if(accion === 'checkin'){
      const r = await tgSend(TG_GROUP,
        `📅 <b>${nombre}</b> ha hecho su check-in diario.\n\n` +
        `🔥 ¡Mantén la racha para hacer crecer al dragón!`
      );
      return res.json(r);
    }

    if(accion === 'regalo'){
      const r = await tgSend(TG_GROUP,
        `🎁 <b>${nombre}</b> ha abierto su regalo diario.\n\n` +
        `🪙 ¿Cuántos puntos habrá sacado?`
      );
      return res.json(r);
    }

    if(accion === 'subida_nivel'){
      const r = await tgSend(TG_GROUP,
        `🐉 <b>¡El dragón ha subido de nivel!</b>\n\n` +
        `Gracias a la participación de todos, el dragón ha evolucionado.\n` +
        `👉 Sigue sumando puntos para hacerlo crecer aún más.`
      );
      return res.json(r);
    }

    return res.status(400).json({ ok: false, error: 'Acción desconocida: ' + accion });
  }catch(e){
    console.error('Error (Dragón):', e);
    return res.status(500).json({ ok: false, error: e.message });
  }
};