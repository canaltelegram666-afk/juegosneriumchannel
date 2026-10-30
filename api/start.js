
const TG_TOKEN = process.env.TG_TOKEN;
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;

const GAMSGO_VIEW_ID = process.env.GAMSGO_VIEW_ID;
const GAMSGO_SUBSCRIPTION_ID = process.env.GAMSGO_SUBSCRIPTION_ID;
const GAMSGO_TOPIC_ID = Number(process.env.GAMSGO_TOPIC_ID || 9324);

const { procesarComandoEnlaces } = require('./enlaces-comandos');

const GAMSGO_BASE = 'https://delivery.gamsgo.pro/delivery_account';

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// =========================================================
// UTILIDADES
// =========================================================

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

function truncate(value, max = 300) {
  const text = String(value || '').trim();
  return text.length > max
    ? text.slice(0, max - 3) + '...'
    : text;
}

function threadOptions(threadId) {
  return threadId
    ? { message_thread_id: threadId }
    : {};
}

// =========================================================
// SUPABASE
// =========================================================

async function sbRpc(fn, params) {
  const r = await fetch(
    `${SUPABASE_URL}/rest/v1/rpc/${fn}`,
    {
      method: 'POST',
      headers: {
        'apikey': SUPABASE_SERVICE_KEY,
        'Authorization': `Bearer ${SUPABASE_SERVICE_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(params)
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
    const error = new Error(
      data?.message || `Error Supabase HTTP ${r.status}`
    );

    error.code = data?.code;
    error.details = data?.details;
    error.hint = data?.hint;

    throw error;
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
    const error = new Error(
      data?.message || `Error Supabase HTTP ${r.status}`
    );

    error.code = data?.code;
    error.details = data?.details;
    error.hint = data?.hint;

    throw error;
  }

  return data;
}

// =========================================================
// BUSCADOR: EXTRAER ENLACES
// =========================================================

function extractUrls(msg) {
  const urls = new Set();

  const contents = [
    {
      text: msg.text || '',
      entities: msg.entities || []
    },
    {
      text: msg.caption || '',
      entities: msg.caption_entities || []
    }
  ];

  for (const item of contents) {
    for (const entity of item.entities) {
      if (entity.type === 'text_link' && entity.url) {
        urls.add(entity.url);
      }

      if (entity.type === 'url') {
        const url = item.text.slice(
          entity.offset,
          entity.offset + entity.length
        );

        if (url) urls.add(url);
      }
    }

    const matches =
      item.text.match(/https?:\/\/[^\s<>"']+/gi) || [];

    for (const url of matches) {
      urls.add(url.replace(/[),.!?;:]+$/, ''));
    }
  }

  return [...urls].filter(url =>
    /^https?:\/\//i.test(url)
  );
}

// =========================================================
// BUSCADOR: EXTRAER ARCHIVOS
// =========================================================

function getMediaInfo(msg) {
  if (msg.document) {
    return {
      media_type: 'document',
      file_id: msg.document.file_id,
      file_name: msg.document.file_name || null
    };
  }

  if (msg.photo?.length) {
    const photo = msg.photo[msg.photo.length - 1];

    return {
      media_type: 'photo',
      file_id: photo.file_id,
      file_name: null
    };
  }

  const mediaTypes = [
    'video',
    'audio',
    'animation',
    'voice',
    'video_note',
    'sticker'
  ];

  for (const type of mediaTypes) {
    if (msg[type]) {
      const media = msg[type];

      return {
        media_type: type,
        file_id: media.file_id,
        file_name:
          media.file_name ||
          media.title ||
          media.emoji ||
          null
      };
    }
  }

  return {
    media_type: null,
    file_id: null,
    file_name: null
  };
}

// =========================================================
// ENLACE AL MENSAJE ORIGINAL
// =========================================================

function buildMessageLink(chat, messageId) {
  if (chat.username) {
    return `https://t.me/${chat.username}/${messageId}`;
  }

  const chatId = String(chat.id);

  if (chatId.startsWith('-100')) {
    const internalId = chatId.slice(4);

    return `https://t.me/c/${internalId}/${messageId}`;
  }

  return null;
}

// =========================================================
// INDEXACIÓN AUTOMÁTICA
// =========================================================

async function indexGroupMessage(msg) {
  try {
    console.log('[BUSCADOR] Comprobando mensaje', {
      chatId: msg?.chat?.id,
      messageId: msg?.message_id,
      threadId: msg?.message_thread_id || null,
      hasText: Boolean(msg?.text),
      hasCaption: Boolean(msg?.caption),
      hasDocument: Boolean(msg?.document),
      hasPhoto: Boolean(msg?.photo?.length)
    });

    if (!msg?.chat) {
      console.log('[BUSCADOR] Sin chat');
      return false;
    }

    // Solo grupos y supergrupos.
    if (!['group', 'supergroup'].includes(msg.chat.type)) {
      console.log('[BUSCADOR] Mensaje fuera de un grupo');
      return false;
    }

    // No guardar mensajes de otros bots.
    if (msg.from?.is_bot) {
      console.log('[BUSCADOR] Mensaje de otro bot');
      return false;
    }

    const threadId = msg.message_thread_id || null;

    // Excluir el tema de códigos GamsGo.
    if (Number(threadId) === GAMSGO_TOPIC_ID) {
      console.log('[BUSCADOR] Tema de códigos excluido');
      return false;
    }

    const textContent = msg.text || null;
    const caption = msg.caption || null;

    const media = getMediaInfo(msg);
    const urls = extractUrls(msg);

    const searchableText =
      `${textContent || ''} ${caption || ''}`.trim();

    // No indexar comandos.
    if (/^\/\w+/.test(searchableText)) {
      console.log('[BUSCADOR] Comando excluido');
      return false;
    }

    // No indexar búsquedas.
    if (/^#busco\b/i.test(searchableText)) {
      console.log('[BUSCADOR] Búsqueda excluida');
      return false;
    }

    // Ignorar mensajes vacíos.
    if (
      !textContent &&
      !caption &&
      !media.file_id &&
      !media.file_name &&
      urls.length === 0
    ) {
      console.log('[BUSCADOR] Mensaje sin contenido');
      return false;
    }

    const messageDate = msg.date
      ? new Date(msg.date * 1000).toISOString()
      : null;

    const editedAt = msg.edit_date
      ? new Date(msg.edit_date * 1000).toISOString()
      : null;

    const messageLink = buildMessageLink(
      msg.chat,
      msg.message_id
    );

    const record = {
      chat_id: msg.chat.id,
      message_id: msg.message_id,
      thread_id: threadId,
      message_date: messageDate,
      edited_at: editedAt,
      text_content: textContent,
      caption,
      file_name: media.file_name,
      media_type: media.media_type,
      file_id: media.file_id,
      urls,
      message_link: messageLink
    };

    console.log('[BUSCADOR] Enviando registro a Supabase');

    await sbRest(
      'tg_group_messages?on_conflict=chat_id,message_id',
      {
        method: 'POST',
        headers: {
          'Prefer': 'resolution=merge-duplicates,return=minimal'
        },
        body: JSON.stringify(record)
      }
    );

    console.log('[BUSCADOR] Mensaje indexado correctamente', {
      chatId: msg.chat.id,
      messageId: msg.message_id
    });

    return true;

  } catch (error) {
    console.error('[BUSCADOR INDEX] ERROR', {
      message: error.message,
      code: error.code,
      details: error.details,
      hint: error.hint
    });

    return false;
  }
}

// =========================================================
// BUSCAR LA COINCIDENCIA MÁS RECIENTE
// =========================================================

async function searchGroupMessage(chatId, query) {
  const rows = await sbRpc(
    'tg_search_group_messages',
    {
      p_chat_id: chatId,
      p_query: query
    }
  );

  return Array.isArray(rows) && rows.length
    ? rows[0]
    : null;
}

// =========================================================
// COMANDO #BUSCO
// =========================================================

async function handleBusco(msg, query) {
  const chatId = msg.chat.id;
  const threadId = msg.message_thread_id || null;

  if (!['group', 'supergroup'].includes(msg.chat.type)) {
    await sendTelegram(
      chatId,
      '🔎 Utiliza #busco dentro de NERIUM GROUP.'
    );

    return;
  }

  if (!query || query.trim().length < 2) {
    await sendTelegram(
      chatId,
      '🔎 <b>Buscador de NERIUM GROUP</b>\n\n' +
      'Escribe lo que buscas después de #busco.\n\n' +
      'Ejemplo:\n' +
      '<code>#busco Hades, el dios menos malo de Pol Gise</code>',
      threadOptions(threadId)
    );

    return;
  }

  try {
    await sendTelegram(
      chatId,
      '🔍 Buscando en todos los temas de NERIUM GROUP...',
      threadOptions(threadId)
    );

    const result = await searchGroupMessage(
      chatId,
      query.trim()
    );

    if (!result) {
      await sendTelegram(
        chatId,
        '❌ <b>No he encontrado coincidencias.</b>\n\n' +
        'Prueba con otro título, autor o palabra clave.',
        threadOptions(threadId)
      );

      return;
    }

    const title =
      result.file_name ||
      (result.text_content || result.caption || 'Recurso compartido')
        .split('\n')[0];

    const description = truncate(
      result.caption || result.text_content || '',
      300
    );

    const dateValue =
      result.edited_at || result.message_date;

    const date = dateValue
      ? new Date(dateValue)
      : null;

    const dateLabel =
      date && !Number.isNaN(date.getTime())
        ? date.toLocaleString('es-ES', {
            timeZone: 'Europe/Madrid'
          })
        : null;

    const messageLink =
      result.message_link ||
      buildMessageLink(msg.chat, result.message_id);

    const resourceUrl =
      Array.isArray(result.urls)
        ? result.urls.find(url =>
            /^https?:\/\//i.test(url)
          )
        : null;

    let response =
      '📚 <b>Última coincidencia encontrada</b>\n\n' +
      '<b>' + escapeHtml(truncate(title, 150)) + '</b>\n\n';

    if (description) {
      response +=
        escapeHtml(description) + '\n\n';
    }

    if (dateLabel) {
      response +=
        '🕒 Publicado/actualizado: ' +
        escapeHtml(dateLabel) + '\n';
    }

    if (result.thread_id) {
      response +=
        '🧵 ID del tema: <code>' +
        escapeHtml(result.thread_id) +
        '</code>\n';
    }

    response += '\n';

    if (messageLink) {
      response +=
        '<a href="' + escapeHtml(messageLink) +
        '">📎 Abrir publicación original</a>';
    } else {
      response +=
        'No se pudo generar un enlace directo a esta publicación.';
    }

    if (resourceUrl && resourceUrl !== messageLink) {
      response +=
        '\n\n<a href="' + escapeHtml(resourceUrl) +
        '">🌐 Abrir enlace del recurso</a>';
    }

    await sendTelegram(
      chatId,
      response,
      {
        ...threadOptions(threadId),
        disable_web_page_preview: true
      }
    );

  } catch (error) {
    console.error('[BUSCADOR SEARCH]', error.message);

    await sendTelegram(
      chatId,
      '⚠️ Ha ocurrido un error al realizar la búsqueda. Inténtalo de nuevo.',
      threadOptions(threadId)
    );
  }
}

// =========================================================
// GAMSGO
// =========================================================

async function getGamsgoRow() {
  const rows = await sbRest(
    'gamsgo_auth?id=eq.main&select=*&limit=1'
  );

  return rows?.[0] || null;
}

async function saveGamsgoRow(data) {
  return sbRest(
    'gamsgo_auth?on_conflict=id',
    {
      method: 'POST',
      headers: {
        'Prefer': 'resolution=merge-duplicates,return=minimal'
      },
      body: JSON.stringify({
        id: 'main',
        ...data,
        updated_at: new Date().toISOString()
      })
    }
  );
}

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
  const r = await fetch(
    `${GAMSGO_BASE}${path}`,
    {
      ...options,
      headers: {
        'Accept': 'application/json',
        'Referer':
          `${GAMSGO_BASE}/v/${GAMSGO_VIEW_ID}?lang=es`,
        ...(options.headers || {})
      }
    }
  );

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
    throw new Error(
      'GamsGo no devolvió una autorización válida'
    );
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

function getGamsgoError(error) {
  if (error.gamsgoType === 'verify_required') {
    return 'GamsGo requiere verificar nuevamente la suscripción.';
  }

  return 'No se pudo obtener el código. Inténtalo de nuevo más tarde.';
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

  const result = await r.json();

  if (!r.ok || !result.ok) {
    throw new Error(
      result.description || 'Error enviando mensaje Telegram'
    );
  }

  return result;
}

// =========================================================
// HANDLER PRINCIPAL
// =========================================================

module.exports = async (req, res) => {

  if (req.method !== 'POST') {
    return res.status(200).send('OK');
  }

  const update = req.body;

  if (
    !update.message &&
    !update.edited_message &&
    !update.callback_query
  ) {
    console.log('[WEBHOOK] Actualización sin mensaje procesable');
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
          headers: {
            'Content-Type': 'application/json'
          },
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
          headers: {
            'Content-Type': 'application/json'
          },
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
  // MENSAJE RECIBIDO
  // =======================================================

  const msg = update.message || update.edited_message;
  const isEdited = Boolean(update.edited_message);

  console.log('[WEBHOOK] Mensaje recibido', {
    tipo: isEdited ? 'edited_message' : 'message',
    chatType: msg.chat?.type,
    chatId: msg.chat?.id,
    messageId: msg.message_id,
    threadId: msg.message_thread_id || null,
    hasText: Boolean(msg.text),
    hasCaption: Boolean(msg.caption)
  });

  // =======================================================
  // INDEXAR ANTES DE PROCESAR OTROS COMANDOS
  // =======================================================

  await indexGroupMessage(msg);

  // Los mensajes editados solo actualizan el índice.
  if (isEdited) {
    console.log('[WEBHOOK] Edición procesada');
    return res.status(200).send('OK');
  }

  const chatId = msg.chat.id;
  const texto = (msg.text || '').trim();
  const threadId = msg.message_thread_id || null;

  const baseUrl = 'https://juegosneriumchannel.netlify.app';

  // =======================================================
  // #BUSCO
  // =======================================================

  const buscoMatch = texto.match(
    /^#busco(?:@\w+)?(?:\s+([\s\S]+))?$/i
  );

  if (buscoMatch) {
    await handleBusco(
      msg,
      buscoMatch[1] || ''
    );

    return res.status(200).send('OK');
  }

  // =======================================================
  // COMANDOS DE ENLACES EXISTENTES
  // =======================================================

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

      const allowed = await sbRpc(
        'tg_gamsgo_claim_request',
        {
          p_telegram_id: msg.from.id,
          p_cooldown_seconds: 15
        }
      );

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
        '<code>' + escapeHtml(result.code) + '</code>\n\n' +
        '⏱ Válido durante aproximadamente ' +
        remaining + ' segundos.\n\n' +
        'Si caduca, escribe /codigo nuevamente.',
        threadOptions(threadId)
      );

    } catch (error) {
      console.error('[GAMSGO]', error.message);

      await sendTelegram(
        chatId,
        '⚠️ ' + escapeHtml(getGamsgoError(error)),
        threadOptions(threadId)
      );
    }

    return res.status(200).send('OK');
  }

  // =======================================================
  // /verificar
  // =======================================================

  if (command === '/verificar') {
    const parts = texto.split(/\s+/);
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

  if (command === '/juegos') {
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

  if (command === '/start') {
    const parts = texto.split(/\s+/);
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
        '🔐 Para obtener el código, escribe /codigo en SOLICITUDES DE CODIGOS.\n' +
        '🔎 Para buscar recursos, utiliza #busco seguido del título o autor.',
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
