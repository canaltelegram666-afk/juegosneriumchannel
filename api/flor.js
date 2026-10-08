// api/flor.js

const crypto = require('crypto');
const TG_TOKEN = process.env.TG_TOKEN;
const TG_CANAL = process.env.TG_CANAL;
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

module.exports = async (req, res) => {

  /* =========================================================
     ✅ PRIMERO: CORS + OPTIONS (ANTES DE TODO)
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
     ✅ DESPUÉS: TODO EL RESTO (dentro de try/catch)
     ========================================================= */
  try{
    const body = req.body || {};
    const { accion, initData, mensaje, telegram_id, nombre } = body;

    /* --------- RECORDATORIO AUTOMÁTICO (cron) --------- */
    if(accion === 'recordatorio'){
      const recordatorio =
        '💧 <b>¡Recuerda regar tu Flor del Dinero!</b>\n\n' +
        '🌱 Vuelve al juego y hazla crecer. Si mantienes la racha,\n' +
        'los puntos y niveles suben más rápido.\n\n' +
        '👉 Abre el bot y riega tu planta';
      return res.status(200).json(await tgSend(TG_CANAL, recordatorio));
    }

    /* --------- IDENTIDAD (initData o telegram_id) --------- */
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
        username: '',
        first_name: nombre || 'Usuario',
        last_name: '',
        photo_url: ''
      };
    }

    /* --------- AVISO MANUAL AL GRUPO --------- */
    if(accion === 'notificar'){
      if(!userId){
        return res.status(200).json({ ok: false, error: 'Identidad no verificada' });
      }

      const can = await sbRpc('tg_can_notify', { p_telegram_id: userId, p_tipo: 'flor' });
      if(can && !can.ok){
        return res.status(200).json({
          ok: false,
          reason: 'cooldown',
          next_ms: can.next_ms
        });
      }

      const users = await sbGet(`flor_users?telegram_id=eq.${userId}&select=riegos,racha`);
      if(!Array.isArray(users) || users.length === 0){
        return res.status(200).json({ ok: false, error: 'no_registered' });
      }

      const { riegos, racha } = users[0];
      const nivel = Math.floor(riegos / 5) + 1;

      const nombreUser = [userData.first_name, userData.last_name].filter(Boolean).join(' ') || 'Usuario';
      const usuario = userData.username ? '@' + userData.username : 'sin usuario';

      const texto =
        `👤 <b>${nombreUser}</b> (${usuario})\n` +
        `🏆 Nivel: <b>${nivel}</b>\n` +
        `💧 Riegos totales: <b>${riegos}</b>\n` +
        `🔥 Racha: <b>${racha} día${racha === 1 ? '' : 's'}</b>\n\n` +
        `¿Ya regaste tu flor hoy? 🌱`;

      const result = await tgSend(TG_CANAL, texto);
      await sbRpc('tg_mark_notified', { p_telegram_id: userId, p_tipo: 'flor' });

      return res.status(200).json({ ok: true, result });
    }

    /* --------- MENSAJE GENÉRICO --------- */
    if(mensaje){
      const result = await tgSend(TG_CANAL, mensaje);
      return res.status(200).json(result);
    }

    return res.status(200).json({ ok: false, error: 'Acción no reconocida' });

  }catch(e){
    console.error('Error general:', e);
    return res.status(200).json({ ok: false, error: e.message });
  }
};
