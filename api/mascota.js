// api/mascota.js — Endpoint de la Mascota

const crypto = require('crypto');
const TG_TOKEN = process.env.TG_TOKEN;
const TG_GROUP = process.env.TG_GROUP;
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;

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
    return null;
  }
}

async function sbGet(path){
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    headers: {
      'apikey': SUPABASE_SERVICE_KEY,
      'Authorization': `Bearer ${SUPABASE_SERVICE_KEY}`
    }
  });
  return r.json();
}

async function sbRpc(fn, params){
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: {
      'apikey': SUPABASE_SERVICE_KEY,
      'Authorization': `Bearer ${SUPABASE_SERVICE_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(params)
  });
  return r.json();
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

/* Ranking top 5 formateado */
async function top5Mascota(){
  const users = await sbGet('pet_users?points=gt.0&select=first_name,username,points&order=points.desc&limit=5');
  if(!Array.isArray(users) || users.length === 0){
    return '🐣 <i>Nadie ha participado todavía.</i>\n¡Sé el primero!';
  }
  const medallas = ['🥇','🥈','🥉','4️⃣','5️⃣'];
  return users.map((u, i) => {
    const nombre = (u.first_name || u.username || 'Anónimo').trim();
    const usuario = u.username ? ` (@${u.username})` : '';
    return `${medallas[i]} <b>${nombre}</b>${usuario} — <b>${u.points}</b> pts`;
  }).join('\n');
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if(req.method === 'OPTIONS') return res.status(200).end();
  if(req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Método no permitido' });

  const { accion, initData, imagen, puntos, clasificacion, accionTexto, puntosAccion, tipo } = req.body || {};

  /* ------------ RECORDATORIO AUTOMÁTICO: TOP 5 ------------ */
  if(accion === 'recordatorio'){
    const top = await top5Mascota();
    const totalRow = await sbGet('pet_total?id=eq.1&select=total_points');
    const total = Array.isArray(totalRow) && totalRow.length ? totalRow[0].total_points : 0;

    const texto =
      '🐉 <b>Clasificación de la Mascota del Grupo</b>\n\n' +
      top + '\n\n' +
      `💠 Total del grupo: <b>${total} puntos</b>\n\n` +
      '👉 Abre el bot y sigue sumando puntos';
    return res.status(200).json(await tgSend(TG_GROUP, texto));
  }

  /* ------------ AVISO MANUAL DEL JUGADOR ------------ */
  if(accion === 'notificar'){
    const user = verifyTelegramInitData(initData);
    if(!user || !user.id) return res.status(401).json({ ok: false, error: 'Identidad no verificada' });

    const can = await sbRpc('tg_can_notify', { p_telegram_id: user.id, p_tipo: 'mascota' });
    if(!can.ok){
      return res.status(200).json({
        ok: false,
        reason: 'cooldown',
        next_ms: can.next_ms
      });
    }

    const users = await sbGet(`pet_users?telegram_id=eq.${user.id}&select=points`);
    if(!Array.isArray(users) || users.length === 0){
      return res.status(200).json({ ok: false, error: 'no_registered' });
    }
    const miPuntos = users[0].points || 0;

    const countR = await fetch(
      `${SUPABASE_URL}/rest/v1/pet_users?points=gt.${miPuntos}&select=count`,
      {
        headers: {
          'apikey': SUPABASE_SERVICE_KEY,
          'Authorization': `Bearer ${SUPABASE_SERVICE_KEY}`,
          'Prefer': 'count=exact'
        }
      }
    );
    const countHeader = countR.headers.get('content-range') || '';
    const ranking = parseInt((countHeader.split('/')[1] || '0'), 10) + 1;

    const nombre = [user.first_name, user.last_name].filter(Boolean).join(' ') || 'Usuario';
    const usuario = user.username ? '@' + user.username : 'sin usuario';

    const texto =
      `👤 <b>${nombre}</b> (${usuario})\n` +
      `🏆 Puntos totales: <b>${miPuntos}</b>\n` +
      `📊 Ranking actual: <b>#${ranking}</b>\n\n` +
      `🐉 ¡Sigue haciendo crecer al dragón!`;

    const result = await tgSend(TG_GROUP, texto);
    await sbRpc('tg_mark_notified', { p_telegram_id: user.id, p_tipo: 'mascota' });

    return res.status(200).json({ ok: true, result });
  }

  /* ------------ ACCIONES NORMALES ------------ */
  const user = verifyTelegramInitData(initData);
  if(!user || !user.id) return res.status(401).json({ ok: false, error: 'Identidad no verificada' });

  const telegram_id = user.id;
  const nombreCompleto = [user.first_name, user.last_name].filter(Boolean).join(' ') || 'Usuario';
  const usuario = user.username ? '@' + user.username : 'sin usuario';

  try{
    if(accion !== 'verificar'){
      const enGrupo = await esMiembro(telegram_id);
      if(!enGrupo) return res.status(200).json({ ok: false, error: 'no_en_grupo' });
    }

    if(accion === 'verificar'){
      return res.json({ ok: true, enGrupo: true });
    }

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
        `🐉 ¡Sigue participando!`;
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
