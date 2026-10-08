// api/mascota.js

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
  try{
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      headers: {
        'apikey': SUPABASE_SERVICE_KEY,
        'Authorization': `Bearer ${SUPABASE_SERVICE_KEY}`
      }
    });
    return await r.json();
  }catch(e){
    return [];
  }
}

async function sbRpc(fn, params){
  try{
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: {
        'apikey': SUPABASE_SERVICE_KEY,
        'Authorization': `Bearer ${SUPABASE_SERVICE_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(params)
    });
    return await r.json();
  }catch(e){
    return { ok: false, error: e.message };
  }
}

async function tgSend(chat_id, text){
  try{
    const r = await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id, text, parse_mode: 'HTML', disable_web_page_preview: true })
    });
    return await r.json();
  }catch(e){
    return { ok: false, error: e.message };
  }
}

async function tgSendPhoto(chat_id, photo, caption){
  try{
    const r = await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendPhoto`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id, photo, caption, parse_mode: 'HTML' })
    });
    return await r.json();
  }catch(e){
    return { ok: false, error: e.message };
  }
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

async function top5Mascota(){
  const users = await sbGet('pet_users?points=gt.0&select=first_name,username,points&order=points.desc&limit=5');
  if(!Array.isArray(users) || users.length === 0){
    return '🐣 <i>Nadie ha participado todavía.</i>\n¡Sé el primero!';
  }
  const medallas = ['🥇','🥈','🥉','4️⃣','5️⃣'];
  return users.map((u, i) => {
    const nombre = (u.first_name || u.username || 'Anónimo').trim();
    const usuario = u.username && u.username !== 'invitado' ? ` (@${u.username})` : '';
    return `${medallas[i]} <b>${nombre}</b>${usuario} — <b>${u.points}</b> pts`;
  }).join('\n');
}

module.exports = async (req, res) => {

  /* =========================================================
     ✅ PRIMERO: CORS + OPTIONS
     ========================================================= */
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Max-Age', '86400');

  if(req.method === 'OPTIONS'){
    res.status(200).end();
    return;
  }

  if(req.method !== 'POST'){
    res.status(405).json({ ok: false, error: 'Método no permitido' });
    return;
  }

  /* =========================================================
     ✅ DESPUÉS: RESTO
     ========================================================= */
  try{
    const body = req.body || {};
    const { accion, initData, imagen, puntos, clasificacion, accionTexto, puntosAccion, telegram_id, nombre, username } = body;

    /* --------- RECORDATORIO AUTOMÁTICO (cron) --------- */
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

    /* --------- IDENTIDAD --------- */
    let userId = null;
    let userData = null;

    if(initData){
      userData = verifyTelegramInitData(initData);
      if(userData && userData.id) userId = userData.id;
    }

    if(!userId && telegram_id){
      userId = telegram_id;
      userData = {
        id: userId,
        username: username || '',           /* ✅ ahora sí, con username */
        first_name: nombre || 'Usuario',
        last_name: '',
        photo_url: ''
      };
    }

    if(!userId){
      return res.status(200).json({ ok: false, error: 'Identidad no verificada' });
    }

    const nombreCompleto = [userData.first_name, userData.last_name].filter(Boolean).join(' ') || 'Usuario';
    const usuario = userData.username ? '@' + userData.username : 'sin usuario';

    /* --------- AVISO MANUAL AL GRUPO --------- */
    if(accion === 'notificar'){
      const can = await sbRpc('tg_can_notify', { p_telegram_id: userId, p_tipo: 'mascota' });
      if(can && !can.ok){
        return res.status(200).json({
          ok: false,
          reason: 'cooldown',
          next_ms: can.next_ms
        });
      }

      const users = await sbGet(`pet_users?telegram_id=eq.${userId}&select=points`);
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

      const texto =
        `👤 <b>${nombreCompleto}</b> (${usuario})\n` +
        `🏆 Puntos totales: <b>${miPuntos}</b>\n` +
        `📊 Ranking actual: <b>#${ranking}</b>\n\n` +
        `🐉 ¡Sigue haciendo crecer al dragón!`;

      const result = await tgSend(TG_GROUP, texto);
      await sbRpc('tg_mark_notified', { p_telegram_id: userId, p_tipo: 'mascota' });

      return res.status(200).json({ ok: true, result });
    }

    /* --------- ACCIONES NORMALES --------- */
    if(accion !== 'verificar'){
      const enGrupo = await esMiembro(userId);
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
      return res.status(200).json(await tgSend(TG_GROUP, texto));
    }

    if(accion === 'captura'){
      const caption =
        `📸 <b>Captura del Dragón</b>\n\n` +
        `👤 <b>${nombreCompleto}</b> (${usuario})\n` +
        `🏆 Puntos: <b>${puntos || 0}</b> · Ranking <b>#${clasificacion || '?'}</b>\n\n` +
        `🐉 ¡Sigue participando!`;
      if(imagen && imagen.startsWith('data:image')){
        return res.status(200).json(await tgSendPhoto(TG_GROUP, imagen, caption));
      }
      return res.status(200).json(await tgSend(TG_GROUP, caption));
    }

    if(accion === 'quiz_acierto'){
      const texto =
        `🎯 <b>¡Adivinanza acertada!</b>\n\n` +
        `👤 <b>${nombreCompleto}</b> (${usuario})\n` +
        `🏆 Puntos: <b>${puntos || 0}</b> · Ranking <b>#${clasificacion || '?'}</b>\n\n` +
        `🐉 ¡El dragón ha crecido un poco más!`;
      return res.status(200).json(await tgSend(TG_GROUP, texto));
    }

    return res.status(200).json({ ok: false, error: 'Acción desconocida' });

  }catch(e){
    console.error('Error general:', e);
    return res.status(200).json({ ok: false, error: e.message });
  }
};
