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
// ENVÍO DE MENSAJES TELEGRAM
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
    !update.channel_post &&
    !update.edited_channel_post &&
    !update.callback_query
  ) {
    return res.status(200).send('OK');
  }

  // =======================================================
  // CALLBACKS DE VERIFICACIÓN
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
  // PUBLICACIONES DEL CANAL
  // =======================================================

  if (update.channel_post) {
    const channelPost = update.channel_post;

    if (!TG_FORWARD_ENABLED) {
      console.log('[REENVIO] Desactivado por TG_FORWARD_ENABLED=false', {
        channelId: channelPost.chat?.id,
        messageId: channelPost.message_id
      });

      return res.status(200).send('OK');
    }

    if (Number(channelPost.chat?.id) !== TG_SOURCE_CHANNEL) {
      console.log(
        '[REENVIO] Publicación de canal no configurado ignorada:',
        channelPost.chat?.id
      );

      return res.status(200).send('OK');
    }

    try {
      await forwardChannelPost(channelPost);
      return res.status(200).send('OK');

    } catch (error) {
      console.error('[REENVIO ERROR]', {
        message: error.message,
        channelId: channelPost.chat?.id,
        messageId: channelPost.message_id
      });

      return res.status(500).send('Error reenviando publicación');
    }
  }

  if (update.edited_channel_post) {
    console.log(
      '[REENVIO] Edición de publicación del canal recibida; no se reenvía como mensaje nuevo:',
      update.edited_channel_post.message_id
    );

    return res.status(200).send('OK');
  }

  // =======================================================
  // MENSAJES NORMALES
  // =======================================================

  const msg = update.message || update.edited_message;
  const isEdited = Boolean(update.edited_message);

  console.log('[WEBHOOK] Mensaje recibido', {
    tipo: isEdited ? 'edited_message' : 'message',
    chatType: msg.chat?.type,
    chatId: msg.chat?.id,
    messageId: msg.message_id,
    threadId: msg.message_thread_id || null,
    anonymous: msg.sender_chat?.id === msg.chat?.id
  });

  await indexGroupMessage(msg);

  if (isEdited) {
    console.log('[WEBHOOK] Edición procesada');
    return res.status(200).send('OK');
  }

  const chatId = msg.chat.id;
  const texto = (msg.text || '').trim();
  const threadId = msg.message_thread_id || null;

  const baseUrl = 'https://juegosneriumchannel.netlify.app';

  const gamesMenuButton = msg.chat.type === 'private'
    ? {
        text: '🎮 Abrir menú de juegos',
        web_app: { url: baseUrl }
      }
    : {
        text: '🎮 Abrir menú de juegos',
        url: baseUrl
      };

  // =======================================================
  // #BUSCO
  // =======================================================

  const buscoMatch = texto.match(
    /^#busco(?:@\w+)?(?:\s+([\s\S]+))?$/i
  );

  if (buscoMatch) {
    await handleBusco(msg, buscoMatch[1] || '');
    return res.status(200).send('OK');
  }

  // =======================================================
  // RESTRICCIÓN DE COMANDOS
  // =======================================================

  const command = texto
    .split(/\s+/)[0]
    .split('@')[0]
    .toLowerCase();

  const isGroupChat =
    msg.chat.type === 'group' ||
    msg.chat.type === 'supergroup';

  // En NERIUM GROUP solamente se atienden #busco y /codigo.
  if (isGroupChat && command !== '/codigo') {
    return res.status(200).send('OK');
  }

  // Los comandos auxiliares de enlaces quedan disponibles en privado.
  if (!isGroupChat && await procesarComandoEnlaces({
    texto,
    chatId,
    token: TG_TOKEN
  })) {
    return res.status(200).send('OK');
  }

  // =======================================================
  // /CODIGO GAMSGO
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
  // /VERIFICAR (PRIVADO)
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
  // /JUEGOS (PRIVADO)
  // =======================================================

  if (command === '/juegos') {
    await sendTelegram(
      chatId,
      '🎮 <b>Juegos del Canal</b>\n\n' +
      'Elige tu aventura y empieza a jugar.',
      {
        reply_markup: {
          inline_keyboard: [[
            gamesMenuButton
          ]]
        }
      }
    );

    return res.status(200).send('OK');
  }

  // =======================================================
  // /START (PRIVADO)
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
              gamesMenuButton
            ]]
          }
        }
      );
    }

    return res.status(200).send('OK');
  }

  return res.status(200).send('OK');
};
