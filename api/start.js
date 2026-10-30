
const TG_TOKEN = process.env.TG_TOKEN;
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;

const GAMSGO_VIEW_ID = process.env.GAMSGO_VIEW_ID;
const GAMSGO_SUBSCRIPTION_ID = process.env.GAMSGO_SUBSCRIPTION_ID;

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

  return r.json();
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

  let data = null;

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
// GAMSGO API
// =========================================================

function validateGamsgoConfig() {
  if (!GAMSGO_VIEW_ID || !GAMSGO_SUBSCRIPTION_ID) {
    throw new Error('Falta configurar GamsGo en Vercel');
  }

  if (!/^[0-9A-HJKMNP-TV-Z]{20}$/i.test(GAMSGO_VIEW_ID)) {
    throw new Error('Identificador de entrega inválido');
  }

  if (!/^[0-9a-zA-Z]{10}$/.test(GAMSGO_SUBSCRIPTION_ID)) {
    throw new Error('Identificador de suscripción inválido');
  }
}

async function gamsgoRequest(path, options = {}) {
  const referer =
    `${GAMSGO_BASE}/v/${GAMSGO_VIEW_ID}?lang=es`;

  const r = await fetch(`${GAMSGO_BASE}${path}`, {
    ...options,
    headers: {
      'Accept': 'application/json',
      'Referer': referer,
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
      json.message || 'Error al solicitar información a GamsGo'
    );

    error.gamsgoType = json.type || '';

    throw error;
  }

  return json.data || {};
}

// =========================================================
// AUTORIZACIÓN COMPARTIDA GAMSGO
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
// OBTENER TOTP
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

  // Reutilizar el código mientras siga siendo válido.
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
    // Renovar autorización si GamsGo la ha invalidado.
    if (error.gamsgoType !== 'verify_required') {
      throw error;
    }

    auth = await getGamsgoAuth(true);
    data = await requestGamsgoTotp(auth.token);
  }

  const period = Number(data.period) || 30;
  let expiresIn = Number(data.expires_in);
  let code = data.code;

  // Evitar entregar un código a punto de caducar.
  if (Number.isFinite(expiresIn) && expiresIn <= 5) {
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
  } else if (!Number.isFinite(expiresIn)) {
    expiresIn = period;
  }

  code = String(code || '').replace(/\s/g, '');

  if (!/^\d{6}$/.test(code)) {
    throw new Error('GamsGo no devolvió un código válido');
  }

  const expiresAt = Date.now() + expiresIn * 1000;

  // Guardar el código temporal para todos los usuarios.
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
  const r = await fetch(
    `https://api.telegram.org/bot${TG_TOKEN}/sendMessage`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        ...extra
      })
    }
  );

  return r.json();
}

function getGamsgoError(error) {
  switch (error.gamsgoType) {
    case 'order_sn_mismatch':
      return 'El ID de suscripción no coincide con la entrega de GamsGo.';

    case 'rate_limit':
      return 'GamsGo ha limitado temporalmente las solicitudes. Inténtalo más tarde.';

    case 'service_expired':
      return 'La suscripción de GamsGo ha caducado.';

    case 'totp_secret_missing':
      return 'Esta suscripción no tiene configurado el código de autenticación.';

    case 'verify_required':
      return 'GamsGo requiere una nueva verificación de la suscripción.';

    default:
      return 'No se ha podido obtener el código. Inténtalo de nuevo más tarde.';
  }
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
  // MENSAJES DE TEXTO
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

  // =======================================================
  // /codigo GAMSGO
  // =======================================================

  const command = texto.split(/\s+/)[0].split('@')[0].toLowerCase();

  if (command === '/codigo') {

    // Nunca enviar códigos de autenticación a grupos.
    if (msg.chat.type !== 'private') {
      await sendTelegram(
        chatId,
        '🔐 Por seguridad, utiliza /codigo en el chat privado del bot.'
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
          '⏳ Espera unos segundos antes de volver a solicitar el código.'
        );

        return res.status(200).send('OK');
      }

      await sendTelegram(
        chatId,
        '🔐 <b>Solicitando código de autenticación...</b>'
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
        'Si caduca, escribe /codigo nuevamente.'
      );

    } catch (error) {
      console.error(
        '[GAMSGO]',
        error.message,
        error.gamsgoType || ''
      );

      await sendTelegram(
        chatId,
        '⚠️ ' + getGamsgoError(error)
      );
    }

    return res.status(200).send('OK');
  }

  // =======================================================
  // /verificar CODIGO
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
        '🔐 Para obtener el código de autenticación, escribe /codigo.',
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
