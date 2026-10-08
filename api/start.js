// api/start.js

const crypto = require('crypto');
const TG_TOKEN = process.env.TG_TOKEN;
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;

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

module.exports = async (req, res) => {
  if(req.method !== 'POST') return res.status(200).send('OK');
  const update = req.body;
  if(!update.message) return res.status(200).send('OK');

  const msg = update.message;
  const chatId = msg.chat.id;
  const user = msg.from;
  const texto = (msg.text || '').trim();

  /* ---------------------------------------------------------
     CASO 1: usuario pulsa un enlace /web CODIGO desde el navegador
     --------------------------------------------------------- */
  if(texto.startsWith('/web')){
    const parts = texto.split(' ');
    if(parts.length < 2){
      await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: '⚠️ Código inválido. Vuelve al navegador y pulsa el botón "Jugar con Telegram" de nuevo.'
        })
      });
      return res.status(200).send('OK');
    }

    const code = parts[1].trim();

    /* Guardar datos del usuario en la fila del código */
    const r = await sbRpc('tg_create_weblogin', {
      p_code: code,
      p_telegram_id: user.id,
      p_username: user.username || '',
      p_first_name: user.first_name || '',
      p_last_name: user.last_name || '',
      p_photo_url: user.photo_url || ''
    });

    await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text:
          '✅ <b>¡Identidad verificada!</b>\n\n' +
          'Ya puedes volver al navegador y seguir jugando con tu cuenta.\n\n' +
          '👉 Vuelve a la pestaña donde tienes el juego abierto.',
        parse_mode: 'HTML'
      })
    });

    return res.status(200).send('OK');
  }

  /* ---------------------------------------------------------
     CASO 2: /start normal → mostrar botones del juego
     --------------------------------------------------------- */
  if(texto.startsWith('/start')){
    const baseUrl = 'https://juegosneriumchannel.netlify.app';
    const keyboard = {
      inline_keyboard: [
        [{ text: '🌱 Jugar Flor del Dinero', web_app: { url: `${baseUrl}/flor/` } }],
        [{ text: '🐉 Jugar Mascota del Grupo', web_app: { url: `${baseUrl}/mascota/` } }]
      ]
    };

    await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text:
          '🎮 <b>Juegos del Canal</b>\n\n' +
          'Elige tu aventura:',
        parse_mode: 'HTML',
        reply_markup: keyboard
      })
    });
  }

  res.status(200).send('OK');
};
