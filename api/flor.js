// api/flor.js — Endpoint de La Flor del Dinero (con verificación segura)

const crypto = require('crypto');

const TG_TOKEN = process.env.TG_TOKEN;
const TG_CANAL = process.env.TG_CANAL;

/* =========================================================
   VERIFICACIÓN DE INITDATA DE TELEGRAM
   ========================================================= */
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

    // Clave secreta: HMAC-SHA256("WebAppData", BOT_TOKEN)
    const secretKey = crypto
      .createHmac('sha256', 'WebAppData')
      .update(TG_TOKEN)
      .digest();

    const calculatedHash = crypto
      .createHmac('sha256', secretKey)
      .update(dataCheckString)
      .digest('hex');

    if(calculatedHash !== hash) return null;

    // Verificar que no es muy antiguo (24h)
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

/* =========================================================
   ENDPOINT
   ========================================================= */
module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if(req.method === 'OPTIONS') return res.status(200).end();
  if(req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Método no permitido' });

  const { initData, mensaje } = req.body || {};

  /* 1. Verificar identidad del usuario */
  const user = verifyTelegramInitData(initData);
  if(!user || !user.id){
    return res.status(401).json({ ok: false, error: 'Identidad no verificada' });
  }

  /* 2. Enviar al canal (solo si el mensaje viene de un usuario verificado) */
  if(!mensaje || typeof mensaje !== 'string' || mensaje.length > 1000){
    return res.status(400).json({ ok: false, error: 'Mensaje inválido' });
  }

  try{
    const r = await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: TG_CANAL,
        text: mensaje,
        parse_mode: 'HTML',
        disable_web_page_preview: true
      })
    });
    const data = await r.json();
    return res.status(200).json(data);
  }catch(e){
    return res.status(500).json({ ok: false, error: e.message });
  }
};