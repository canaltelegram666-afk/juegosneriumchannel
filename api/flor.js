// api/flor.js — Endpoint de La Flor del Dinero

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

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if(req.method === 'OPTIONS') return res.status(200).end();
  if(req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Método no permitido' });

  const { mensaje, initData, accion, tipo } = req.body || {};

  /* ------------ ACCIÓN: RECORDATORIO AUTOMÁTICO (cron) ------------ */
  if(accion === 'recordatorio'){
    const recordatorio =
      '💧 <b>¡Recuerda regar tu Flor del Dinero!</b>\n\n' +
      '🌱 Vuelve al juego y hazla crecer. Si mantienes la racha,\n' +
      'los puntos y niveles suben más rápido.\n\n' +
      '👉 Abre el bot y riega tu planta';
    return res.status(200).json(await tgSend(TG_CANAL, recordatorio));
  }

  /* ------------ ACCIÓN: AVISO MANUAL DEL JUGADOR ------------ */
  if(accion === 'notificar'){
    const user = verifyTelegramInitData(initData);
    if(!user || !user.id) return res.status(401).json({ ok: false, error: 'Identidad no verificada' });

    /* Comprobar cooldown de 6 horas */
    const can = await sbRpc('tg_can_notify', { p_telegram_id: user.id, p_tipo: 'flor' });
    if(!can.ok){
      return res.status(200).json({
        ok: false,
        reason: 'cooldown',
        next_ms: can.next_ms
      });
    }

    /* Obtener estado actual */
    const users = await sbGet(`flor_users?telegram_id=eq.${user.id}&select=riegos,racha`);
    if(!Array.isArray(users) || users.length === 0){
      return res.status(200).json({ ok: false, error: 'no_registered' });
    }
    const { riegos, racha } = users[0];
    const nivel = Math.floor(riegos / 5) + 1;

    const nombre = [user.first_name, user.last_name].filter(Boolean).join(' ') || 'Usuario';
    const usuario = user.username ? '@' + user.username : 'sin usuario';

    const texto =
      `👤 <b>${nombre}</b> (${usuario})\n\n` +
      `💧 Riego número: <b>${riegos}</b>\n` +
      `⭐️ Nivel actual: <b>${nivel}</b>\n` +
      `🔥 Racha: <b>${racha} día${racha===1?'':'s'}</b>\n\n` +
      `¿Ya regaste tu flor hoy? 🌱`;

    const result = await tgSend(TG_CANAL, texto);
    await sbRpc('tg_mark_notified', { p_telegram_id: user.id, p_tipo: 'flor' });

    return res.status(200).json({ ok: true, result });
  }

  /* ------------ ACCIÓN POR DEFECTO: enviar mensaje del juego ------------ */
  const user = verifyTelegramInitData(initData);
  if(!user || !user.id) return res.status(401).json({ ok: false, error: 'Identidad no verificada' });

  if(!mensaje || typeof mensaje !== 'string' || mensaje.length > 1000){
    return res.status(400).json({ ok: false, error: 'Mensaje inválido' });
  }

  const users = await sbGet(`flor_users?telegram_id=eq.${user.id}&select=riegos,racha`);
  let cabecera = '';
  if(Array.isArray(users) && users.length){
    const { riegos, racha } = users[0];
    const nivel = Math.floor(riegos / 5) + 1;
    const countR = await fetch(
      `${SUPABASE_URL}/rest/v1/flor_users?riegos=gt.${riegos}&select=count`,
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

    cabecera =
      `👤 <b>${nombre}</b> (${usuario})\n` +
      `🏆 Nivel: <b>${nivel}</b>\n` +
      `💧 Riegos totales: <b>${riegos}</b>\n` +
      `🔥 Racha: <b>${racha} día${racha===1?'':'s'}</b>\n` +;
  }

  const result = await tgSend(TG_CANAL, cabecera + mensaje);
  return res.status(200).json(result);
};
