// api/start.js — Responde al comando /start creando una sesión verificada

const crypto = require('crypto');
const TG_TOKEN = process.env.TG_TOKEN;
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;

module.exports = async (req, res) => {
  if(req.method !== 'POST') return res.status(200).send('OK');
  const update = req.body;
  if(!update.message) return res.status(200).send('OK');

  const msg = update.message;
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  const texto = (msg.text || '').trim();

  if(texto.startsWith('/start')){
    /* Generar token de sesión único */
    const sessionToken = crypto.randomBytes(32).toString('hex');

    /* Guardar la sesión en Supabase */
    try{
      await fetch(`${SUPABASE_URL}/rest/v1/tg_sessions`, {
        method: 'POST',
        headers: {
          'apikey': SUPABASE_SERVICE_KEY,
          'Authorization': `Bearer ${SUPABASE_SERVICE_KEY}`,
          'Content-Type': 'application/json',
          'Prefer': 'return=minimal'
        },
        body: JSON.stringify({
          token: sessionToken,
          telegram_id: userId
        })
      });
    }catch(e){
      console.error('Error guardando sesión:', e);
    }

    /* Enviar mensaje con botones a los 2 juegos */
    const baseUrl = 'https://juegosneriumchannel.netlify.app';
    const keyboard = {
      inline_keyboard: [
        [{ text: '🌱 Jugar Flor del Dinero', web_app: { url: `${baseUrl}/flor/?t=${sessionToken}` } }],
        [{ text: '🐉 Jugar Mascota del Grupo', web_app: { url: `${baseUrl}/mascota/?t=${sessionToken}` } }]
      ]
    };

    await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text:
          '🎮 <b>Juegos del Canal</b>\n\n' +
          'Elige tu aventura. Tu identidad está verificada ✅\n\n' +
          '🌱 <b>Flor del Dinero</b>\n' +
          '🐉 <b>Mascota del Grupo</b>',
        parse_mode: 'HTML',
        reply_markup: keyboard
      })
    });
  }

  res.status(200).send('OK');
};