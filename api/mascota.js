// api/mascota.js — Endpoint de la Mascota (con datos de puntos y ranking)

const crypto = require('crypto');
const TG_TOKEN = process.env.TG_TOKEN;
const TG_GROUP = process.env.TG_GROUP;

function verifyTelegramInitData(initData){
  if(!initData) return null;
  try{
    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    if(!hash) return null;
    params.delete('hash');
    const dataCheckString = Array.from(params.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}=${v}`)
      .join('\n');
    const secretKey = crypto.createHmac('sha256', 'WebAppData').update(TG_TOKEN).digest();
    const calculatedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');
    if(calculatedHash !== hash) return null;
    const authDate = parseInt(params.get('auth_date') || '0', 10);
    const now = Math.floor(Date.now() / 1000);
    if(now - authDate > 86400) return null;
    const userStr = params.get('user');
    if(!userStr) return null;
    return JSON.parse(userStr);
  }catch(e){
    console.error('Error verificando initData:', e);
    return null;
  }
}

async function tgSend(chat_id, text){
  const r = await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id, text, parse_mode: 'HTML', disable_web_page_preview: true })
  });
  return r.json();
}

async function tgSendPhoto(chat_id, photo, caption){
  const r = await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendPhoto`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id, photo, caption, parse_mode: 'HTML' })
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
    return ['member','administrator','creator','restricted'].includes(d.result.status);
  }catch(e){ return false; }
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if(req.method === 'OPTIONS') return res.status(200).end();
  if(req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Método no permitido' });

  const { accion, initData, imagen, puntos, clasificacion, accionTexto, puntosAccion } = req.body || {};

  /* Verificar identidad */
  const user = verifyTelegramInitData(initData);
  if(!user || !user.id){
    return res.status(401).json({ ok: false, error: 'Identidad no verificada' });
  }

  const telegram_id = user.id;
  const nombreCompleto = [user.first_name, user.last_name].filter(Boolean).join(' ') || 'Usuario';
  const usuario = user.username ? '@' + user.username : 'sin usuario';

  try{
    /* Verificar que está en el grupo (excepto para el comando 'verificar') */
    if(accion !== 'verificar'){
      const enGrupo = await esMiembro(telegram_id);
      if(!enGrupo) return res.status(200).json({ ok: false, error: 'no_en_grupo' });
    }

    /* ============ ACCIONES ============ */

    if(accion === 'verificar'){
      return res.json({ ok: true, enGrupo: true });
    }

    /* Mensaje genérico de acción (checkin, alimentar, entrenar, mimar, quiz, gift, etc) */
    if(accion === 'accion'){
      const emojiAccion = accionTexto?.emoji || '✨';
      const nombreAccion = accionTexto?.nombre || 'Acción';
      const texto =
        `${emojiAccion} <b>${nombreAccion}</b>\n\n` +
        `👤 <b>${nombreCompleto}</b> (${usuario})\n` +
        `🏆 Puntos totales: <b>${puntos || 0}</b>\n` +
        `📊 Ranking actual: <b>#${clasificacion || '?'}</b>\n` +
        (puntosAccion ? `➕ Ganados ahora: <b>+${puntosAccion}</b>\n` : '') +
        `\n🐉 ¡Sigue haciendo crecer al dragón!`;
      return res.json(await tgSend(TG_GROUP, texto));
    }

    if(accion === 'captura'){
      const caption =
        `📸 <b>Captura del Dragón</b>\n\n` +
        `👤 <b>${nombreCompleto}</b> (${usuario})\n` +
        `🏆 Puntos: <b>${puntos || 0}</b> · Ranking <b>#${clasificacion || '?'}</b>\n\n` +
        `🐉 ¡Sigue participando para hacer crecer al dragón!`;
      if(imagen && imagen.startsWith('data:image')){
        return res.json(await tgSendPhoto(TG_GROUP, imagen, caption));
      }
      return res.json(await tgSend(TG_GROUP, caption));
    }

    if(accion === 'quiz_acierto'){
      const texto =
        `🎯 <b>¡Adivinanza acertada!</b>\n\n` +
        `👤 <b>${nombreCompleto}</b> (${usuario})\n` +
        `🏆 Puntos: <b>${puntos || 0}</b> · Ranking <b>#${clasificacion || '?'}</b>\n\n` +
        `🐉 ¡El dragón ha crecido un poco más!`;
      return res.json(await tgSend(TG_GROUP, texto));
    }

    return res.status(400).json({ ok: false, error: 'Acción desconocida' });
  }catch(e){
    return res.status(500).json({ ok: false, error: e.message });
  }
};