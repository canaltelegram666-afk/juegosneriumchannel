
const TG_TOKEN = process.env.TG_TOKEN;
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;

const GAMSGO_VIEW_ID = process.env.GAMSGO_VIEW_ID;
const GAMSGO_SUBSCRIPTION_ID = process.env.GAMSGO_SUBSCRIPTION_ID;
const GAMSGO_TOPIC_ID = process.env.GAMSGO_TOPIC_ID
  ? Number(process.env.GAMSGO_TOPIC_ID)
  : null;

const { procesarComandoEnlaces } = require('./enlaces-comandos');

const GAMSGO_BASE = 'https://delivery.gamsgo.pro/delivery_account';

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// =========================================================
// SUPABASE
// =========================================================

async function sbRpc(fn, params) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: {
      'apikey': SUPABASE_SERVICE_KEY,
      'Authorization': `Bearer ${SUPABASE_SERVICE_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(params)
  });

  const raw = await r.text();
  let data;

  try {
    data = raw ? JSON.parse(raw) : null;
  } catch {
    throw new Error('Respuesta inválida de Supabase');
  }

  if (!r.ok) {
    throw new Error(data?.message || 'Error de Supabase');
  }

  return data;
}

async function sbRest(path, options = {}) {
  const r = await fetch(
    `${SUPABASE_URL.replace(/\/+$/, '')}/rest/v1/${path}`,
    {
      ...options,
      headers: {
        'apikey': SUPABASE_SERVICE_KEY,
        'Authorization': `Bearer ${SUPABASE_SERVICE_KEY}`,
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    }
  );

  const raw = await r.text();
  let data;

  try {
    data = raw ? JSON.parse(raw) : null;
  } catch {
    throw new Error('Respuesta inválida de Supabase');
  }

  if (!r.ok) {
    throw new Error(data?.message || 'Error de Supabase');
  }

  return data;
}

async function getGamsgoRow() {
  const rows = await sbRest(
    'gamsgo_auth?id=eq.main&select=*&limit=1'
  );

  return rows?.[0] || null;
}

async function saveGamsgoRow(data) {
  return sbRest('gamsgo_auth?on_conflict=id', {
    method: 'POST',
    headers: {
      'Prefer': 'resolution=merge-duplicates,return=minimal'
    },
    body: JSON.stringify({
      id: 'main',
      ...data,
      updated_at: new Date().toISOString()
    })
  });
}

// =========================================================
// GAMSGO
// =========================================================

function validateGamsgoConfig() {
  if (!GAMSGO_VIEW_ID || !GAMSGO_SUBSCRIPTION_ID) {
    throw new Error('Faltan las variables de GamsGo en Vercel');
  }

  if (!/^[0-9A-HJKMNP-TV-Z]{20}$/i.test(GAMSGO_VIEW_ID)) {
    throw new Error('Identificador de entrega inválido');
  }

  if (!/^[0-9a-zA-Z]{10}$/.test(GAMSGO_SUBSCRIPTION_ID)) {
    throw new Error('ID de suscripción inválido');
  }
}

async function gamsgoRequest(path, options = {}) {
  const url = `${GAMSGO_BASE}${path}`;

  const r = await fetch(url, {
    ...options,
    headers: {
      'Accept': 'application/json',
      'Referer':
        `${GAMSGO_BASE}/v/${GAMSGO_VIEW_ID}?lang=es`,
      ...(options.headers || {})
    }
  });

  let json;

  try {
    json = await r.json();
  } catch {
    throw new Error('Respuesta inválida de GamsGo');
  }

  if (!r.ok || Number(json.code) !== 200) {
    const error = new Error(
      json.message || `Error HTTP ${r.status} de GamsGo`
    );

    error.gamsgoType = json.type || '';

    throw error;
  }

  return json.data || {};
}

// =========================================================
// AUTORIZACIÓN COMPARTIDA
// =========================================================

async function getGamsgoAuth(force = false) {
  const row = await getGamsgoRow();

  if (
    !force &&
    row?.order_verify_token &&
    Number(row.expires_at) * 1000 > Date.now() + 30000
  ) {
    return {
      token: row.order_verify_token,
      expiresAt: Number(row.expires_at)
    };
  }

  const data = await gamsgoRequest(
    `/api/view/${GAMSGO_VIEW_ID}/verify-order`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        order_sn: GAMSGO_SUBSCRIPTION_ID
      })
    }
  );

  if (!data.order_verify_token || !data.expires_at) {
    throw new Error('GamsGo no devolvió una autorización válida');
  }

  await saveGamsgoRow({
    order_verify_token: data.order_verify_token,
    expires_at: Number(data.expires_at),
    totp_code: null,
    totp_expires_at: null
  });

  return {
    token: data.order_verify_token,
    expiresAt: Number(data.expires_at)
  };
}

// =========================================================
// SOLICITAR CÓDIGO TOTP
// =========================================================

async function requestGamsgoTotp(token) {
  return gamsgoRequest(
    `/api/view/${GAMSGO_VIEW_ID}/totp?field=account&lang=es`,
    {
      method: 'GET',
      headers: {
        'X-Order-Verify-Token': token
      }
    }
  );
}

async function getGamsgoTotp() {
  const cached = await getGamsgoRow();

  // Reutilizar código mientras esté vigente.
  if (
    cached?.totp_code &&
    Number(cached.totp_expires_at) > Date.now() + 3000
  ) {
    return {
      code: cached.totp_code,
      expiresAt: Number(cached.totp_expires_at)
    };
  }

  let auth = await getGamsgoAuth();
  let data;

  try {
    data = await requestGamsgoTotp(auth.token);
  } catch (error) {
    if (error.gamsgoType !== 'verify_required') {
      throw error;
    }

    auth = await getGamsgoAuth(true);
    data = await requestGamsgoTotp(auth.token);
  }

  const period = Number(data.period) || 30;
  let expiresIn = Number(data.expires_in);
  let code = data.code;

  if (!Number.isFinite(expiresIn)) {
    expiresIn = period;
  }

  // Evitar entregar un código a punto de caducar.
  if (expiresIn <= 3) {
    if (data.next_code) {
      await sleep((Math.max(0, expiresIn) + 1) * 1000);

      code = data.next_code;
      expiresIn = Math.max(1, period - 1);
    } else {
      await sleep((Math.max(0, expiresIn) + 1) * 1000);

      data = await requestGamsgoTotp(auth.token);

      code = data.code;
      expiresIn = Number(data.expires_in) || period;
    }
  }

  code = String(code || '').replace(/\s/g, '');

  if (!/^\d{6}$/.test(code)) {
    throw new Error('GamsGo no devolvió un código válido');
  }

  const expiresAt = Date.now() + expiresIn * 1000;

  await saveGamsgoRow({
    order_verify_token: auth.token,
    expires_at: auth.expiresAt,
    totp_code: code,
    totp_expires_at: expiresAt
  });

  return {
    code,
    expiresAt
  };
}

// =========================================================
// TELEGRAM
// =========================================================

async function sendTelegram(chatId, text, extra = {}) {
  const payload = {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    ...extra
  };

  const r = await fetch(
    `https://api.telegram.org/bot${TG_TOKEN}/sendMessage`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    }
  );

  const result = await r.json();

  if (!r.ok || !result.ok) {
    throw new Error(result.description || 'Error enviando mensaje Telegram');
  }

  return result;
}

function threadOptions(threadId) {
  return threadId
    ? { message_thread_id: threadId }
    : {};
}

function getGamsgoError(error) {
  if (error.gamsgoType === 'verify_required') {
    return 'GamsGo requiere verificar nuevamente la suscripción.';
  }

  if (error.gamsgoType) {
    return error.message || 'GamsGo no pudo completar la operación.';
  }

  return 'No se pudo obtener el código. Inténtalo de nuevo más tarde.';
}

// =========================================================
// HANDLER PRINCIPAL
// =========================================================

module.exports = async (req, res) => {

  if (req.method !== 'POST') {
    return res.status(200).send('OK');
  }

  const update = req.body;

  if (!update.message && !update.callback_query) {
    return res.status(200).send('OK');
  }

  // =======================================================
  // CALLBACK QUERIES
  // =======================================================

  if (update.callback_query) {
    const cq = update.callback_query;
    const data = cq.data || '';
    const user = cq.from;
    const chatId = cq.message.chat.id;
    const messageId = cq.message.message_id;

    if (data.startsWith('verify_')) {
      const code = data.replace('verify_', '');

      await sbRpc('tg_create_weblogin', {
        p_code: code,
        p_telegram_id: user.id,
        p_username: user.username || '',
        p_first_name: user.first_name || '',
        p_last_name: user.last_name || '',
        p_photo_url: user.photo_url || ''
      });

      await fetch(
        `https://api.telegram.org/bot${TG_TOKEN}/editMessageText`,
        {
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
        }
      );

      await fetch(
        `https://api.telegram.org/bot${TG_TOKEN}/answerCallbackQuery`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            callback_query_id: cq.id,
            text: '✅ Verificado'
          })
        }
      );
    }

    return res.status(200).send('OK');
  }

  // =======================================================
  // MENSAJES
  // =======================================================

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

  const command = texto
    .split(/\s+/)[0]
    .split('@')[0]
    .toLowerCase();

  // =======================================================
  // /codigo GAMSGO
  // =======================================================

  if (command === '/codigo') {

    const threadId = msg.message_thread_id || null;

    // Solo permitir el comando dentro de un tema de grupo.
    if (
      msg.chat.type !== 'supergroup' ||
      !threadId
    ) {
      await sendTelegram(
        chatId,
        '🧵 Utiliza /codigo dentro del tema <b>SOLICITUDES DE CODIGOS</b>.'
      );

      return res.status(200).send('OK');
    }

    // Primera ejecución: descubrir el ID del tema.
    if (!GAMSGO_TOPIC_ID) {
      await sendTelegram(
        chatId,
        '⚙️ <b>Configuración del tema</b>\n\n' +
        'El ID de este tema es:\n' +
        '<code>' + threadId + '</code>\n\n' +
        'Añade este valor a Vercel como variable:\n' +
        '<code>GAMSGO_TOPIC_ID</code>\n\n' +
        'Después realiza un nuevo despliegue.'
      , threadOptions(threadId));

      return res.status(200).send('OK');
    }

    // No permitir códigos en otros temas.
    if (Number(threadId) !== GAMSGO_TOPIC_ID) {
      await sendTelegram(
        chatId,
        '⛔ Este comando solo está disponible en el tema <b>SOLICITUDES DE CODIGOS</b>.',
        threadOptions(threadId)
      );

      return res.status(200).send('OK');
    }

    try {
      validateGamsgoConfig();

      // Límite de una solicitud cada 15 segundos por usuario.
      const allowed = await sbRpc('tg_gamsgo_claim_request', {
        p_telegram_id: msg.from.id,
        p_cooldown_seconds: 15
      });

      if (allowed !== true) {
        await sendTelegram(
          chatId,
          '⏳ Espera unos segundos antes de volver a solicitar el código.',
          threadOptions(threadId)
        );

        return res.status(200).send('OK');
      }

      await sendTelegram(
        chatId,
        '🔐 <b>Solicitando código de autenticación...</b>',
        threadOptions(threadId)
      );

      const result = await getGamsgoTotp();

      const remaining = Math.max(
        1,
        Math.ceil((result.expiresAt - Date.now()) / 1000)
      );

      await sendTelegram(
        chatId,
        '✅ <b>Código de autenticación</b>\n\n' +
        '<code>' + result.code + '</code>\n\n' +
        '⏱ Válido durante aproximadamente ' +
        remaining + ' segundos.\n\n' +
        'Si caduca, escribe /codigo nuevamente.',
        threadOptions(threadId)
      );

    } catch (error) {
      console.error(
        '[GAMSGO]',
        error.message,
        error.gamsgoType || ''
      );

      await sendTelegram(
        chatId,
        '⚠️ ' + getGamsgoError(error),
        threadOptions(threadId)
      );
    }

    return res.status(200).send('OK');
  }

  // =======================================================
  // /verificar
  // =======================================================

  if (texto.startsWith('/verificar')) {
    const parts = texto.split(' ');
    let webCode = null;

    if (parts.length >= 2) {
      let param = parts[1];

      if (param.startsWith('verificar_web_')) {
        param = param.replace('verificar_web_', '');
      } else if (param.startsWith('web_')) {
        param = param.replace('web_', '');
      } else {
        param = null;
      }

      webCode = param;
    }

    if (webCode) {
      await sendTelegram(
        chatId,
        '🔐 <b>Verificación de identidad</b>\n\n' +
        'Pulsa el botón de abajo para verificar tu cuenta y seguir jugando.',
        {
          reply_markup: {
            inline_keyboard: [[
              {
                text: '✅ Verificar mi identidad',
                callback_data: `verify_${webCode}`
              }
            ]]
          }
        }
      );

    } else {
      await sendTelegram(
        chatId,
        '🔐 <b>Verificación de identidad</b>\n\n' +
        'Este comando se usa para verificar tu cuenta desde el navegador.\n\n' +
        '👉 Ve a <b>juegosneriumchannel.netlify.app</b>, pulsa "Jugar con Telegram" y sigue las instrucciones.',
        {
          disable_web_page_preview: true
        }
      );
    }

    return res.status(200).send('OK');
  }

  // =======================================================
  // /juegos
  // =======================================================

  if (texto === '/juegos' || texto.startsWith('/juegos ')) {
    await sendTelegram(
      chatId,
      '🎮 <b>Juegos del Canal</b>\n\n' +
      'Elige tu aventura y empieza a jugar.',
      {
        reply_markup: {
          inline_keyboard: [[
            {
              text: '🎮 Abrir menú de juegos',
              web_app: { url: baseUrl }
            }
          ]]
        }
      }
    );

    return res.status(200).send('OK');
  }

  // =======================================================
  // /start
  // =======================================================

  if (texto.startsWith('/start')) {
    const parts = texto.split(' ');
    let webCode = null;

    if (parts.length >= 2) {
      let param = parts[1];

      if (param.startsWith('verificar_web_')) {
        param = param.replace('verificar_web_', '');
      } else if (param.startsWith('web_')) {
        param = param.replace('web_', '');
      } else {
        param = null;
      }

      webCode = param;
    }

    if (webCode) {
      await sendTelegram(
        chatId,
        '🔐 <b>Verificación de identidad</b>\n\n' +
        'Pulsa el botón de abajo para verificar tu cuenta y seguir jugando.',
        {
          reply_markup: {
            inline_keyboard: [[
              {
                text: '✅ Verificar mi identidad',
                callback_data: `verify_${webCode}`
              }
            ]]
          }
        }
      );

    } else {
      await sendTelegram(
        chatId,
        '🎮 <b>Bienvenido a los Juegos del Canal</b>\n\n' +
        'Aquí puedes jugar a <b>La Flor del Dinero</b> y a <b>La Mascota del Grupo</b>.\n\n' +
        'Pulsa el botón para abrir el menú y elegir tu aventura.\n\n' +
        '💡 También puedes escribir /juegos cuando quieras.\n' +
        '🔐 Para obtener el código de autenticación, escribe /codigo en SOLICITUDES DE CODIGOS.',
        {
          reply_markup: {
            inline_keyboard: [[
              {
                text: '🎮 Abrir menú de juegos',
                web_app: { url: baseUrl }
              }
            ]]
          }
        }
      );
    }

    return res.status(200).send('OK');
  }

  return res.status(200).send('OK');
};
