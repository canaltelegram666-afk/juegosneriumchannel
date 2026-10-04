// api/mascota.js — Endpoint de la Mascota (con verificación segura)

const crypto = require('crypto');

const TG_TOKEN = process.env.TG_TOKEN;
const TG_GROUP = process.env.TG_GROUP;

/* =========================================================
   VERIFICACIÓN DE INITDATA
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

/* =========================================================
   HELPERS TELEGRAM
   ========================================================= */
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

/* =========================================================
   ENDPOINT
   ========================================================= */
module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if(req.method === 'OPTIONS') return res.status(200).end();
  if(req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Método no permitido' });

  const { accion, initData, imagen } = req.body || {};

  /* 1. Verificar identidad */
  const user = verifyTelegramInitData(initData);
  if(!user || !user.id){
    return res.status(401).json({ ok: false, error: 'Identidad no verificada' });
  }

  const telegram_id = user.id;
  const nombre = [user.first_name, user.last_name].filter(Boolean).join(' ') || 'Usuario';

  try{
    /* 2. Verificar que está en el grupo */
    const enGrupo = await esMiembro(telegram_id);
    if(!enGrupo) return res.status(200).json({ ok: false, error: 'no_en_grupo' });

    if(accion === 'verificar') return res.json({ ok: true, enGrupo: true });

    if(accion === 'captura'){
      const caption = `📸 <b>${nombre}</b> ha subido su captura del Dragón al grupo.`;
      if(imagen && imagen.startsWith('data:image')){
        return res.json(await tgSendPhoto(TG_GROUP, imagen, caption));
      }
      return res.json(await tgSend(TG_GROUP, caption));
    }

    if(accion === 'compartir'){
      return res.json(await tgSend(TG_GROUP,
        `📤 <b>${nombre}</b> ha compartido el Dragón del Grupo.`
      ));
    }

    if(accion === 'quiz_acierto'){
      return res.json(await tgSend(TG_GROUP,
        `🎯 <b>${nombre}</b> ha acertado la adivinanza del día!`
      ));
    }

    if(accion === 'checkin'){
      return res.json(await tgSend(TG_GROUP,
        `📅 <b>${nombre}</b> ha hecho check-in.`
      ));
    }

    return res.status(400).json({ ok: false, error: 'Acción desconocida' });
  }catch(e){
    return res.status(500).json({ ok: false, error: e.message });
  }
};