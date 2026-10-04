// api/flor.js — Endpoint de La Flor del Dinero (con nombre + usuario)

const crypto = require('crypto');
const TG_TOKEN = process.env.TG_TOKEN;
const TG_CANAL = process.env.TG_CANAL;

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

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if(req.method === 'OPTIONS') return res.status(200).end();
  if(req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Método no permitido' });

  const { mensaje, initData } = req.body || {};

  /* Verificar identidad */
  const user = verifyTelegramInitData(initData);
  if(!user || !user.id){
    return res.status(401).json({ ok: false, error: 'Identidad no verificada' });
  }

  const nombre = [user.first_name, user.last_name].filter(Boolean).join(' ') || 'Usuario';
  const usuario = user.username ? '@' + user.username : 'sin usuario';

  if(!mensaje || typeof mensaje !== 'string' || mensaje.length > 1000){
    return res.status(400).json({ ok: false, error: 'Mensaje inválido' });
  }

  /* Añadir al inicio del mensaje el nombre + usuario */
  const mensajeFinal = `👤 <b>${nombre}</b> (${usuario})\n\n${mensaje}`;

  try{
    const r = await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: TG_CANAL,
        text: mensajeFinal,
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