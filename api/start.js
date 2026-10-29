// api/start.js

const TG_TOKEN = process.env.TG_TOKEN;
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;
const { procesarComandoEnlaces } = require('./enlaces-comandos');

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
  if(!update.message && !update.callback_query){
    return res.status(200).send('OK');
  }

  /* =========================================================
     CALLBACK QUERIES
     ========================================================= */
  if(update.callback_query){
    const cq = update.callback_query;
    const data = cq.data || '';
    const user = cq.from;
    const chatId = cq.message.chat.id;
    const messageId = cq.message.message_id;

    if(data.startsWith('verify_')){
      const code = data.replace('verify_', '');

      await sbRpc('tg_create_weblogin', {
        p_code: code,
        p_telegram_id: user.id,
        p_username: user.username || '',
        p_first_name: user.first_name || '',
        p_last_name: user.last_name || '',
        p_photo_url: user.photo_url || ''
      });

      await fetch(`https://api.telegram.org/bot${TG_TOKEN}/editMessageText`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          message_id: messageId,
          text:
            '✅ <b>¡Identidad verificada!</b>\n\n' +
            'Ya puedes volver al navegador. El juego se actualizará solo en unos segundos.',
          parse_mode: 'HTML'
        })
      });

      await fetch(`https://api.telegram.org/bot${TG_TOKEN}/answerCallbackQuery`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          callback_query_id: cq.id,
          text: '✅ Verificado'
        })
      });
    }

    return res.status(200).send('OK');
  }

  /* =========================================================
     MENSAJES DE TEXTO
     ========================================================= */
  const msg = update.message;
  const chatId = msg.chat.id;
  const texto = (msg.text || '').trim();
  const baseUrl = 'https://juegosneriumchannel.netlify.app';
  if (await procesarComandoEnlaces({
  texto,
  chatId,
  token: TG_TOKEN
})) {
  return res.status(200).send('OK');
}

  /* --------- /verificar CODIGO --------- */
  if(texto.startsWith('/verificar')){
    const parts = texto.split(' ');
    let webCode = null;

    if(parts.length >= 2){
      let param = parts[1];
      if(param.startsWith('verificar_web_')) param = param.replace('verificar_web_', '');
      else if(param.startsWith('web_'))      param = param.replace('web_', '');
      else param = null;
      webCode = param;
    }

    if(webCode){
      await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text:
            '🔐 <b>Verificación de identidad</b>\n\n' +
            'Pulsa el botón de abajo para verificar tu cuenta y seguir jugando desde el navegador.',
          parse_mode: 'HTML',
          reply_markup: {
            inline_keyboard: [[
              { text: '✅ Verificar mi identidad', callback_data: `verify_${webCode}` }
            ]]
          }
        })
      });
    } else {
      await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text:
            '🔐 <b>Verificación de identidad</b>\n\n' +
            'Este comando se usa para verificar tu cuenta desde el navegador.\n\n' +
            '👉 Ve a <b>juegosneriumchannel.netlify.app</b>, pulsa "Jugar con Telegram" y sigue las instrucciones.',
          parse_mode: 'HTML',
          disable_web_page_preview: true
        })
      });
    }
    return res.status(200).send('OK');
  }

  /* --------- /juegos --------- */
  if(texto === '/juegos' || texto.startsWith('/juegos ')){
    await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text:
          '🎮 <b>Juegos del Canal</b>\n\n' +
          'Elige tu aventura y empieza a jugar.',
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [[
            { text: '🎮 Abrir menú de juegos', web_app: { url: baseUrl } }
          ]]
        }
      })
    });
    return res.status(200).send('OK');
  }

  /* --------- /start (verificación o bienvenida) --------- */
  if(texto.startsWith('/start')){
    const parts = texto.split(' ');
    let webCode = null;

    /* Detecta "verificar_web_XXX" o "web_XXX" del deep link */
    if(parts.length >= 2){
      let param = parts[1];
      if(param.startsWith('verificar_web_')) param = param.replace('verificar_web_', '');
      else if(param.startsWith('web_'))      param = param.replace('web_', '');
      else param = null;
      webCode = param;
    }

    if(webCode){
      /* ✅ VERIFICACIÓN */
      await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text:
            '🔐 <b>Verificación de identidad</b>\n\n' +
            'Pulsa el botón de abajo para verificar tu cuenta y seguir jugando desde el navegador.',
          parse_mode: 'HTML',
          reply_markup: {
            inline_keyboard: [[
              { text: '✅ Verificar mi identidad', callback_data: `verify_${webCode}` }
            ]]
          }
        })
      });
    } else {
      /* ✅ BIENVENIDA */
      await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text:
            '🎮 <b>Bienvenido a los Juegos del Canal</b>\n\n' +
            'Aquí puedes jugar a <b>La Flor del Dinero</b> y a <b>La Mascota del Grupo</b>.\n\n' +
            'Pulsa el botón para abrir el menú y elegir tu aventura.\n\n' +
            '💡 También puedes escribir /juegos cuando quieras.',
          parse_mode: 'HTML',
          reply_markup: {
            inline_keyboard: [[
              { text: '🎮 Abrir menú de juegos', web_app: { url: baseUrl } }
            ]]
          }
        })
      });
    }
    return res.status(200).send('OK');
  }

  res.status(200).send('OK');
};
