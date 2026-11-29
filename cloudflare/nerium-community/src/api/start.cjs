const TG_TOKEN = process.env.TG_TOKEN;
const DATABASE_URL = process.env.DATABASE_URL;
const { dbRpc, dbRest } = require('./db.cjs');
 
const TG_GROUP = Number(process.env.TG_GROUP || 0);
const TG_SOURCE_CHANNEL = Number(process.env.TG_SOURCE_CHANNEL || 0);
 
const TG_FORWARD_ENABLED =
  String(process.env.TG_FORWARD_ENABLED || 'false').toLowerCase() === 'true';
 
const GAMSGO_VIEW_ID = process.env.GAMSGO_VIEW_ID;
const GAMSGO_SUBSCRIPTION_ID = process.env.GAMSGO_SUBSCRIPTION_ID;
const GAMSGO_TOPIC_ID = Number(process.env.GAMSGO_TOPIC_ID || 9324);
 
const { procesarComandoEnlaces } = require('./enlaces-comandos.cjs');
const { handleAdminPanelUpdate, handleCommunityMessageModeration } = require('./admin-panel.cjs');
const { handleWelcomeVerificationUpdate, processExpiredMemberVerifications } = require('./welcome-verification.cjs');
 
const GAMSGO_BASE = 'https://delivery.gamsgo.pro/delivery_account';
 
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
 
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
// TEMAS DE DESTINO
// =========================================================
 
const CHANNEL_TOPIC_IDS = Object.freeze({
  applications: 8764,
  books: 8767,
  informatics: 8769,
  news: 8777,
  multimedia: 8785,
  notices: 9201,
  dramas_cortos: 10787
});
 
const CHANNEL_IGNORED_TOPIC_IDS = Object.freeze({
  orders: 8780,
  dynamics: 8783,
  gamsgo: 9324,
  contributions: 9509
});
 
// =========================================================
// SECCIONES QUE NO SE REENVÍAN
// =========================================================
 
const CHANNEL_IGNORED_SECTIONS = new Set([
  'pedidos',
  'dinamicas',
  'gamsgo',
  'aportes',
  'solicitudes de codigos',
  'solicitud de codigos'
]);
 
// =========================================================
// MAPA EXCLUSIVO DE SECCIONES Y TEMAS
// =========================================================
 
// La clave es el nombre de la sección normalizado.
// El valor corresponde a CHANNEL_TOPIC_IDS.
//
// IMPORTANTE:
// Nunca se utiliza el tipo de archivo para elegir el tema.
 
const CHANNEL_SECTION_MAP = Object.freeze({
 
  'aplicaciones': 'applications',
  'apps': 'applications',
 
  'libros digitales': 'books',
  'libros': 'books',
 
  'informatica': 'informatics',
  'tecnologia': 'informatics',
 
  'noticias': 'news',
  'actualidad': 'news',
 
  'multimedia': 'multimedia',
 
  'avisos': 'notices',
  'aviso': 'notices',
  'comunicados': 'notices',
 
  'dramas cortos': 'dramas_cortos'
 
});
 
// =========================================================
// NORMALIZACIÓN DEL TEXTO
// =========================================================
 
function normalizeChannelText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9#]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
 
// =========================================================
// INFORMACIÓN DEL CONTENIDO
// =========================================================
 
function getChannelPostContent(msg) {
  const media = getMediaInfo(msg);
 
  return {
    media,
    text: [
      msg.text || '',
      msg.caption || '',
      media.file_name || ''
    ].join(' ').trim()
  };
}
 
// =========================================================
// DETECTAR SECCIÓN EXPLÍCITA
// =========================================================
 
 
function getExplicitChannelSection(msg) {
 
  const sources = [
    msg?.caption || '',
    msg?.text || ''
  ];
 
  for (const sourceText of sources) {
 
    if (!sourceText.trim()) continue;
 
    // Reconoce:
    // [SECCIÓN DE LIBROS DIGITALES]
    // 「SECCIÓN DE LIBROS DIGITALES」
    // 『SECCIÓN DE LIBROS DIGITALES』
    // SECCIÓN DE LIBROS DIGITALES
 
    const match = sourceText.match(
      /(?:^|\r?\n)\s*(?:\[|「|『)?\s*SECCI[ÓO]N\s+DE\s+(.+?)\s*(?:\]|」|』)?\s*(?=\r?\n|$)/i
    );
 
    // DRAMAS CORTOS también admite su cabecera independiente,
    // sin necesidad de escribir «SECCIÓN DE».
    const directDramaMatch = sourceText.match(
      /(?:^|\r?\n)\s*(?:\[|「|『)\s*(DRAMAS\s+CORTOS)\s*(?:\]|」|』)\s*(?=\r?\n|$)/i
    );
 
    const rawSectionName = match
      ? match[1].trim()
      : directDramaMatch
        ? directDramaMatch[1].trim()
        : null;
 
    if (!rawSectionName) continue;
 
    const sectionName = normalizeChannelText(rawSectionName);
 
    if (!sectionName) continue;
 
    return {
      rawSectionName,
      sectionName
    };
  }
 
  return null;
}
 
// =========================================================
// CLASIFICACIÓN EXCLUSIVA POR SECCIÓN
// =========================================================
 
function classifyChannelPost(msg) {
 
  const explicitSection = getExplicitChannelSection(msg);
 
  // -------------------------------------------------------
  // 1. SIN ENCABEZADO: CHAT GENERAL
  // -------------------------------------------------------
 
  if (!explicitSection) {
 
    console.log('[REENVIO] Sin sección explícita:', {
      messageId: msg.message_id,
      destination: 'CHAT GENERAL'
    });
 
    return {
      ignored: false,
      topicId: null,
      category: 'CHAT GENERAL',
      routing: 'explicit-section-only'
    };
  }
 
  const sectionName = explicitSection.sectionName;
  const rawSectionName = explicitSection.rawSectionName;
 
  // -------------------------------------------------------
  // 2. SECCIONES EXCLUIDAS
  // -------------------------------------------------------
 
  if (CHANNEL_IGNORED_SECTIONS.has(sectionName)) {
 
    console.log('[REENVIO] Sección excluida:', {
      messageId: msg.message_id,
      section: rawSectionName
    });
 
    return {
      ignored: true,
      reason: `Sección excluida: ${rawSectionName}`
    };
  }
 
  // -------------------------------------------------------
  // 3. BUSCAR LA SECCIÓN EXACTA
  // -------------------------------------------------------
 
  const topicKey = CHANNEL_SECTION_MAP[sectionName];
 
  // Una sección desconocida nunca se envía a General.
  // Tampoco se intenta clasificar por el archivo.
 
  if (!topicKey) {
 
    console.error('[REENVIO] SECCIÓN NO RECONOCIDA:', {
      messageId: msg.message_id,
      section: rawSectionName,
      normalizedSection: sectionName
    });
 
    return {
      ignored: true,
      reason: `Sección no reconocida: ${rawSectionName}`
    };
  }
 
  // -------------------------------------------------------
  // 4. OBTENER EL ID DEL TEMA
  // -------------------------------------------------------
 
  const topicId = CHANNEL_TOPIC_IDS[topicKey];
 
  if (!Number.isSafeInteger(topicId) || topicId <= 0) {
 
    console.error('[REENVIO] TEMA SIN ID VÁLIDO:', {
      messageId: msg.message_id,
      section: rawSectionName,
      topicKey
    });
 
    return {
      ignored: true,
      reason: `No existe un ID válido para ${rawSectionName}`
    };
  }
 
  // -------------------------------------------------------
  // 5. CONFIRMAR DESTINO
  // -------------------------------------------------------
 
  console.log('[REENVIO] SECCIÓN IDENTIFICADA:', {
    messageId: msg.message_id,
    section: rawSectionName,
    category: topicKey,
    destinationTopic: topicId,
    routing: 'explicit-section-only'
  });
 
  return {
    ignored: false,
    topicId,
    category: topicKey,
    routing: 'explicit-section-only',
    sectionName: rawSectionName
  };
}
 
async function reserveChannelPost(msg) {
  const { media } = getChannelPostContent(msg);
 
  const record = {
    chat_id: TG_SOURCE_CHANNEL,
    message_id: msg.message_id,
    thread_id: null,
 
    message_date: msg.date
      ? new Date(msg.date * 1000).toISOString()
      : null,
 
    edited_at: msg.edit_date
      ? new Date(msg.edit_date * 1000).toISOString()
      : null,
 
    text_content: msg.text || null,
 
    caption: msg.caption || null,
    file_name: media.file_name,
    media_type: media.media_type,
    file_id: media.file_id,
    urls: extractUrls(msg),
    message_link: buildMessageLink(msg.chat, msg.message_id)
  };
 
  const inserted = await dbRest(
    'tg_group_messages?on_conflict=chat_id,message_id',
    {
      method: 'POST',
      headers: {
        Prefer: 'resolution=ignore-duplicates,return=representation'
      },
      body: JSON.stringify(record)
    }
  );
 
  return Array.isArray(inserted) && inserted.length > 0;
}
 
async function releaseChannelPostReservation(messageId) {
  await dbRest(
    `tg_group_messages?chat_id=eq.${encodeURIComponent(TG_SOURCE_CHANNEL)}&message_id=eq.${encodeURIComponent(messageId)}`,
    {
      method: 'DELETE',
      headers: {
        Prefer: 'return=minimal'
      }
    }
  );
}
 
async function telegramApi(method, payload) {
  const response = await fetch(
    `https://api.telegram.org/bot${TG_TOKEN}/${method}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    }
  );
 
  let result;
 
  try {
    result = await response.json();
  } catch {
    throw new Error(`Telegram ${method}: respuesta JSON inválida`);
  }
 
  if (!response.ok || !result.ok) {
    const error = new Error(
      result.description || `Telegram ${method}: HTTP ${response.status}`
    );
 
    error.telegramMethod = method;
    error.telegramErrorCode = result.error_code || response.status;
    error.telegramParameters = result.parameters || null;
    throw error;
  }
 
  return result.result;
}
 
// Los álbumes llegan como varios channel_post con el mismo media_group_id.
// Se agrupan brevemente antes de enviarlos para conservar el álbum como una unidad.
function getAlbumMediaItem(msg, includeCaption = false) {
  const caption = includeCaption && msg.caption
    ? { caption: msg.caption, ...(msg.caption_entities?.length ? { caption_entities: msg.caption_entities } : {}) }
    : {};
  if (msg.photo?.length) return { type: 'photo', media: msg.photo[msg.photo.length - 1].file_id, ...caption, ...(msg.has_media_spoiler ? { has_spoiler: true } : {}) };
  if (msg.video?.file_id) return { type: 'video', media: msg.video.file_id, ...caption, ...(msg.has_media_spoiler ? { has_spoiler: true } : {}) };
  if (msg.document?.file_id) return { type: 'document', media: msg.document.file_id, ...caption };
  if (msg.audio?.file_id) return { type: 'audio', media: msg.audio.file_id, ...caption };
  return null;
}

async function repostChannelAlbum(messages, topicId) {
  const ordered = [...messages].sort((a, b) => a.message_id - b.message_id);
  if (!ordered.length) throw new Error('No se recibieron elementos del álbum.');

  const reserved = [];
  try {
    for (const msg of ordered) {
      const isNew = await reserveChannelPost(msg);
      if (!isNew) throw new Error('Elemento del álbum ya registrado; se evita duplicar la publicación.');
      reserved.push(msg.message_id);
    }

    let delivered = null;
    let deliveryMode = 'copyMessages';
    const sourceChatId = Number(ordered[0].chat?.id || TG_SOURCE_CHANNEL);
    const messageIds = ordered.map(item => Number(item.message_id));

    // copyMessages es el método oficial de Bot API para copiar varios mensajes
    // y conserva la agrupación original de los álbumes.
    try {
      delivered = await telegramApi('copyMessages', {
        chat_id: TG_GROUP,
        from_chat_id: sourceChatId,
        message_ids: messageIds,
        ...(topicId ? { message_thread_id: topicId } : {})
      });
    } catch (copyError) {
      console.warn('[REENVIO] copyMessages no disponible para el álbum; se reconstruirá desde los file_id recibidos:', {
        sourceChatId,
        messageIds,
        error: copyError.message,
        telegramCode: copyError.telegramErrorCode ?? null
      });

      const media = ordered.map((msg, index) => {
        const caption = index === 0 && msg.caption
          ? { caption: msg.caption, ...(msg.caption_entities?.length ? { caption_entities: msg.caption_entities } : {}) }
          : {};
        if (msg.photo?.length) return { type: 'photo', media: msg.photo[msg.photo.length - 1].file_id, ...caption, ...(msg.has_media_spoiler ? { has_spoiler: true } : {}) };
        if (msg.video?.file_id) return { type: 'video', media: msg.video.file_id, ...caption, ...(msg.has_media_spoiler ? { has_spoiler: true } : {}) };
        if (msg.document?.file_id) return { type: 'document', media: msg.document.file_id, ...caption };
        if (msg.audio?.file_id) return { type: 'audio', media: msg.audio.file_id, ...caption };
        return null;
      });

      if (media.length === 1) {
        const single = await repostChannelMessage(ordered[0], topicId);
        delivered = single ? [single] : [];
        deliveryMode = 'single-message-fallback';
      } else {
        if (media.some(item => !item)) {
          throw new Error('No se puede reconstruir el álbum: uno o más elementos no contienen un file_id compatible.');
        }
        delivered = await telegramApi('sendMediaGroup', {
          chat_id: TG_GROUP,
          ...(topicId ? { message_thread_id: topicId } : {}),
          media
        });
        deliveryMode = 'sendMediaGroup-fallback';
      }
    }

    if (!Array.isArray(delivered) || delivered.length === 0) {
      throw new Error('Telegram no devolvió mensajes al procesar el álbum.');
    }

    for (let i = 0; i < delivered.length; i++) {
      const sent = delivered[i];
      const sentMessageId = sent.message_id;
      if (!sentMessageId) continue;
      await indexGroupMessage({
        ...ordered[Math.min(i, ordered.length - 1)],
        ...sent,
        chat: sent.chat || { id: TG_GROUP, type: 'supergroup' },
        message_id: sentMessageId,
        message_thread_id: topicId || null,
        __neriumRepost: true
      });
    }

    console.log('[REENVIO] Álbum procesado:', {
      mediaGroupId: ordered[0].media_group_id || null,
      sourceChatId,
      sourceMessageIds: messageIds,
      destinationMessageIds: delivered.map(item => item.message_id),
      total: delivered.length,
      deliveryMode,
      topicId: topicId || null
    });
  } catch (error) {
    for (const messageId of reserved) {
      await releaseChannelPostReservation(messageId).catch(() => {});
    }
    throw error;
  }
}

async function persistAndCollectChannelAlbum(msg) {
  const mediaGroupId = String(msg.media_group_id);
  await dbRpc('tg_store_channel_media_album_item', {
    p_chat_id: Number(msg.chat.id),
    p_media_group_id: mediaGroupId,
    p_message_id: Number(msg.message_id),
    p_message: msg
  });

  // Cada actualización renueva updated_at en Neon. Se deja una ventana
  // breve para que lleguen todos los elementos, sin superar el límite de 10 s de Vercel.
  await sleep(4000);
  const claimed = await dbRpc('tg_claim_channel_media_album', {
    p_chat_id: Number(msg.chat.id),
    p_media_group_id: mediaGroupId,
    p_quiet_seconds: 3
  });
  if (!Array.isArray(claimed) || claimed.length === 0) return null;
  return claimed;
}

async function finishChannelAlbum(msg, success) {
  await dbRpc('tg_finish_channel_media_album', {
    p_chat_id: Number(msg.chat.id),
    p_media_group_id: String(msg.media_group_id),
    p_success: Boolean(success)
  });
}

// =========================================================
// REPUBLICACIÓN DE CONTENIDOS
// =========================================================
 
async function repostChannelMessage(msg, topicId) {
  const destination = {
    chat_id: TG_GROUP,
    ...(topicId ? { message_thread_id: topicId } : {})
  };
 
  const captionOptions = {
    ...(typeof msg.caption === 'string' && msg.caption.length
      ? { caption: msg.caption }
      : {}),
    ...(Array.isArray(msg.caption_entities) && msg.caption_entities.length
      ? { caption_entities: msg.caption_entities }
      : {})
  };
 
  const textValue =
    typeof msg.text === 'string' && msg.text.trim()
      ? msg.text
      : null;
 
  const captionValue =
    typeof msg.caption === 'string' && msg.caption.trim()
      ? msg.caption
      : null;
 
  // 1. Mensajes de texto normales.
  if (textValue) {
    return telegramApi('sendMessage', {
      ...destination,
      text: textValue,
      ...(Array.isArray(msg.entities) && msg.entities.length
        ? { entities: msg.entities }
        : {}),
      ...(msg.link_preview_options
        ? { link_preview_options: msg.link_preview_options }
        : {}),
      ...(typeof msg.disable_web_page_preview === 'boolean'
        ? { disable_web_page_preview: msg.disable_web_page_preview }
        : {})
    });
  }
 
  // 2. Documentos y archivos.
  if (msg.document?.file_id) {
    return telegramApi('sendDocument', {
      ...destination,
      document: msg.document.file_id,
      ...captionOptions
    });
  }
 
  // 3. Fotografías.
  if (Array.isArray(msg.photo) && msg.photo.length) {
    return telegramApi('sendPhoto', {
      ...destination,
      photo: msg.photo[msg.photo.length - 1].file_id,
      ...captionOptions,
      ...(msg.has_media_spoiler ? { has_spoiler: true } : {})
    });
  }
 
  // 4. Vídeos.
  if (msg.video?.file_id) {
    return telegramApi('sendVideo', {
      ...destination,
      video: msg.video.file_id,
      ...captionOptions,
      ...(msg.has_media_spoiler ? { has_spoiler: true } : {})
    });
  }
 
  // 5. GIF/animaciones.
  if (msg.animation?.file_id) {
    return telegramApi('sendAnimation', {
      ...destination,
      animation: msg.animation.file_id,
      ...captionOptions
    });
  }
 
  // 6. Audio.
  if (msg.audio?.file_id) {
    return telegramApi('sendAudio', {
      ...destination,
      audio: msg.audio.file_id,
      ...captionOptions
    });
  }
 
  // 7. Notas de voz.
  if (msg.voice?.file_id) {
    return telegramApi('sendVoice', {
      ...destination,
      voice: msg.voice.file_id,
      ...captionOptions
    });
  }
 
  // 8. Vídeo circular.
  if (msg.video_note?.file_id) {
    return telegramApi('sendVideoNote', {
      ...destination,
      video_note: msg.video_note.file_id
    });
  }
 
  // 9. Stickers.
  if (msg.sticker?.file_id) {
    return telegramApi('sendSticker', {
      ...destination,
      sticker: msg.sticker.file_id
    });
  }
 
  // 10. Ubicaciones.
  if (msg.location) {
    return telegramApi('sendLocation', {
      ...destination,
      latitude: msg.location.latitude,
      longitude: msg.location.longitude
    });
  }
 
  // 11. Lugares.
  if (msg.venue?.location) {
    return telegramApi('sendVenue', {
      ...destination,
      latitude: msg.venue.location.latitude,
      longitude: msg.venue.location.longitude,
      title: msg.venue.title,
      address: msg.venue.address,
      ...(msg.venue.foursquare_id
        ? { foursquare_id: msg.venue.foursquare_id }
        : {})
    });
  }
 
  // 12. Contactos.
  if (msg.contact) {
    return telegramApi('sendContact', {
      ...destination,
      phone_number: msg.contact.phone_number,
      first_name: msg.contact.first_name,
      ...(msg.contact.last_name
        ? { last_name: msg.contact.last_name }
        : {}),
      ...(msg.contact.vcard ? { vcard: msg.contact.vcard } : {})
    });
  }
 
  // 13. Encuestas.
  if (msg.poll?.options?.length) {
    return telegramApi('sendPoll', {
      ...destination,
      question: msg.poll.question,
      options: msg.poll.options.map(option => option.text),
      is_anonymous: msg.poll.is_anonymous,
      type: msg.poll.type,
      allows_multiple_answers: msg.poll.allows_multiple_answers,
      ...(Number.isInteger(msg.poll.correct_option_id)
        ? { correct_option_id: msg.poll.correct_option_id }
        : {}),
      ...(msg.poll.explanation
        ? { explanation: msg.poll.explanation }
        : {}),
      ...(msg.poll.explanation_entities?.length
        ? { explanation_entities: msg.poll.explanation_entities }
        : {})
    });
  }
 
  // 14. Contenido multimedia de pago.
  const paidMedia = msg.paid_media;
 
  if (paidMedia?.paid_media?.length && Number.isInteger(paidMedia.star_count)) {
    const media = paidMedia.paid_media.map(item => {
      if (item.type === 'photo' && item.photo?.length) {
        return {
          type: 'photo',
          media: item.photo[item.photo.length - 1].file_id
        };
      }
 
      if (item.type === 'video' && item.video?.file_id) {
        return {
          type: 'video',
          media: item.video.file_id
        };
      }
 
      return null;
    }).filter(Boolean);
 
    if (media.length) {
      return telegramApi('sendPaidMedia', {
        ...destination,
        star_count: paidMedia.star_count,
        media,
        ...captionOptions
      });
    }
  }
 
  // 15. Dados.
  if (msg.dice?.emoji) {
    return telegramApi('sendDice', {
      ...destination,
      emoji: msg.dice.emoji
    });
  }
 
  // 16. Texto recibido como caption sin multimedia reconocible.
  if (captionValue) {
    return telegramApi('sendMessage', {
      ...destination,
      text: captionValue,
      ...(Array.isArray(msg.caption_entities) && msg.caption_entities.length
        ? { entities: msg.caption_entities }
        : {}),
      ...(msg.link_preview_options
        ? { link_preview_options: msg.link_preview_options }
        : {})
    });
  }
 
  // 17. Diagnóstico de tipos no compatibles.
  const knownContentFields = [
    'text', 'caption', 'document', 'photo', 'video', 'animation',
    'audio', 'voice', 'video_note', 'sticker', 'location', 'venue',
    'contact', 'poll', 'paid_media', 'dice', 'game', 'invoice',
    'giveaway', 'giveaway_winners', 'checklist', 'story'
  ];
 
  const detectedContentFields = knownContentFields.filter(key =>
    msg[key] !== undefined && msg[key] !== null
  );
 
  const messageKeys = Object.keys(msg || {});
 
  console.error('[REENVIO] Tipo de publicación no compatible con republicación:', {
    messageId: msg.message_id ?? null,
    messageKeys,
    detectedContentFields,
    hasText: typeof msg.text === 'string',
    hasCaption: typeof msg.caption === 'string',
    textPreview: typeof msg.text === 'string' ? msg.text.slice(0, 120) : null,
    captionPreview: typeof msg.caption === 'string' ? msg.caption.slice(0, 120) : null
  });
 
  throw new Error(
    'Telegram rechazó forwardMessage y copyMessage, y el tipo de contenido no se puede reconstruir automáticamente. ' +
    'Campos recibidos: ' + (messageKeys.join(', ') || 'ninguno')
  );
}
 
// =========================================================
// REENVÍO AUTOMÁTICO
// =========================================================
 
async function forwardChannelPost(msg) {
 
  // ==========================================
  // NORMALIZAR MENSAJES DE SERVICIO
  // ==========================================
 
  // Si Telegram envía un aviso de mensaje fijado,
  // recuperamos la publicación original.
 
  if (msg?.pinned_message) {
 
    console.log('[REENVIO] Aviso de fijación detectado:', {
      serviceMessageId: msg.message_id,
      originalMessageId: msg.pinned_message.message_id,
      channelId: msg.chat?.id
    });
 
    msg = msg.pinned_message;
 
    console.log('[REENVIO] Procesando publicación original:', {
      messageId: msg.message_id,
      hasText: Boolean(msg.text),
      hasCaption: Boolean(msg.caption),
      hasPhoto: Boolean(msg.photo),
      hasDocument: Boolean(msg.document),
      hasVideo: Boolean(msg.video)
    });
  }
 
  if (!TG_TOKEN || !DATABASE_URL) {
    throw new Error('Faltan variables de Telegram o DATABASE_URL de Neon.');
  }
 
  if (
    !Number.isSafeInteger(TG_SOURCE_CHANNEL) ||
    !Number.isSafeInteger(TG_GROUP) ||
    !TG_SOURCE_CHANNEL ||
    !TG_GROUP
  ) {
    throw new Error('TG_SOURCE_CHANNEL y TG_GROUP deben ser IDs numéricos válidos.');
  }
 
  if (TG_SOURCE_CHANNEL === TG_GROUP) {
    throw new Error('El canal de origen y el grupo de destino tienen el mismo ID.');
  }
 
  if (Number(msg.chat?.id) !== TG_SOURCE_CHANNEL) {
    console.log('[REENVIO] Canal ignorado:', msg.chat?.id);
    return;
  }
 
  if (msg.is_automatic_forward) {
    console.log('[REENVIO] Publicación automática vinculada ignorada:', msg.message_id);
    return;
  }

// ==========================================
// DIAGNOSTICO TEMPORAL DE PUBLICACIONES RAR
// ==========================================
 
console.log('[REENVIO DEBUG TEXTO]', {
  messageId: msg.message_id,
 
  messageKeys: Object.keys(msg),
 
  hasCaption: Boolean(msg.caption),
  caption: msg.caption || null,
 
  hasText: Boolean(msg.text),
  text: msg.text || null,
 
  document: msg.document ? {
    fileName: msg.document.file_name || null,
    mimeType: msg.document.mime_type || null
  } : null,
 
  captionEntities: msg.caption_entities || null,
 
  chatId: msg.chat?.id,
  chatType: msg.chat?.type
});
  
  const classification = classifyChannelPost(msg);
 
  if (classification.ignored) {
    console.log('[REENVIO] Publicación excluida:', {
      messageId: msg.message_id,
      reason: classification.reason
    });
    return;
  }
 
  const isNew = await reserveChannelPost(msg);
 
  if (!isNew) {
    console.log('[REENVIO] Publicación duplicada; no se reenvía:', msg.message_id);
    return;
  }
 
  try {
    let sourceChat = null;
    let destinationChat = null;
    let botInfo = null;
    let sourceMembership = null;
    let destinationMembership = null;
 
    try {
      botInfo = await telegramApi('getMe', {});
 
      sourceChat = await telegramApi('getChat', {
        chat_id: TG_SOURCE_CHANNEL
      });
 
      destinationChat = await telegramApi('getChat', {
        chat_id: TG_GROUP
      });
 
      const memberResults = await Promise.allSettled([
        telegramApi('getChatMember', {
          chat_id: TG_SOURCE_CHANNEL,
          user_id: botInfo.id
        }),
        telegramApi('getChatMember', {
          chat_id: TG_GROUP,
          user_id: botInfo.id
        })
      ]);
 
      if (memberResults[0].status === 'fulfilled') {
        sourceMembership = memberResults[0].value;
      } else {
        console.error('[REENVIO DIAGNOSTICO] No se pudo consultar la membresía del canal:',
          memberResults[0].reason?.message);
      }
 
      if (memberResults[1].status === 'fulfilled') {
        destinationMembership = memberResults[1].value;
      } else {
        console.error('[REENVIO DIAGNOSTICO] No se pudo consultar la membresía del grupo:',
          memberResults[1].reason?.message);
      }
 
    } catch (diagnosticError) {
      console.error('[REENVIO DIAGNOSTICO] Error consultando chats/permisos:',
        diagnosticError.message);
    }
 
    console.log('[REENVIO DIAGNOSTICO]', {
      messageKeys: Object.keys(msg || {}),
      hasText: typeof msg.text === 'string',
      hasCaption: typeof msg.caption === 'string',
      contentFields: [
        'text', 'caption', 'document', 'photo', 'video', 'animation',
        'audio', 'voice', 'video_note', 'sticker', 'location', 'venue',
        'contact', 'poll', 'paid_media', 'dice', 'game', 'invoice',
        'giveaway', 'giveaway_winners', 'checklist', 'story'
      ].filter(key => msg[key] !== undefined && msg[key] !== null),
      botId: botInfo?.id ?? null,
      botUsername: botInfo?.username ?? null,
      sourceChannelId: sourceChat?.id ?? TG_SOURCE_CHANNEL,
      sourceChannelTitle: sourceChat?.title ?? null,
      sourceChannelProtected: sourceChat?.has_protected_content ?? null,
      sourceBotStatus: sourceMembership?.status ?? null,
      sourceBotCanPost: sourceMembership?.can_post_messages ?? null,
      destinationGroupId: destinationChat?.id ?? TG_GROUP,
      destinationGroupTitle: destinationChat?.title ?? null,
      destinationIsForum: destinationChat?.is_forum ?? null,
      destinationBotStatus: destinationMembership?.status ?? null,
      destinationBotCanManageTopics: destinationMembership?.can_manage_topics ?? null,
      destinationBotCanSendMessages: destinationMembership?.can_send_messages ?? null,
      sourceMessageId: msg.message_id,
      sourceMessageProtected: msg.has_protected_content ?? null,
      authorSignature: msg.author_signature ?? null,
      category: classification.category,
      routing: classification.routing || 'automatic',
      sectionName: classification.sectionName || null,
      expectedTopicId: classification.topicId ?? null,
      ignoredTopicIds: CHANNEL_IGNORED_TOPIC_IDS
    });
 
    if (
      sourceChat?.has_protected_content === true ||
      msg.has_protected_content === true
    ) {
      console.error('[REENVIO BLOQUEADO] Telegram indica que el contenido está protegido.');
      await releaseChannelPostReservation(msg.message_id);
      return;
    }
 
    if (
      sourceMembership &&
      ['left', 'kicked'].includes(sourceMembership.status)
    ) {
      throw new Error('El bot no pertenece al canal de origen.');
    }
 
    if (
      destinationMembership &&
      ['left', 'kicked'].includes(destinationMembership.status)
    ) {
      throw new Error('El bot no pertenece al grupo de destino.');
    }
 
    if (
      classification.topicId &&
      destinationChat &&
      destinationChat.is_forum !== true
    ) {
      throw new Error(
        'El destino no aparece como supergrupo con temas (is_forum=true); no se enviará a un tema incorrecto.'
      );
    }
 
    const topicId = classification.topicId || null;
 
      if (
      topicId &&
      !Object.values(CHANNEL_TOPIC_IDS).includes(Number(topicId))
    ) {
      throw new Error(`El tema ${topicId} no está en el mapa de temas autorizado.`);
    }
 
    const payload = {
      chat_id: TG_GROUP,
      from_chat_id: TG_SOURCE_CHANNEL,
      message_id: msg.message_id,
      ...(topicId ? { message_thread_id: topicId } : {})
    };
 
    let deliveredMessage = null;
    let deliveryMode = 'forwardMessage';
    let forwardErrorText = null;
    let copyErrorText = null;
 
    // 1. Reenvío original.
    try {
      deliveredMessage = await telegramApi('forwardMessage', payload);
    } catch (error) {
      forwardErrorText = error.message;
 
      console.warn('[REENVIO] forwardMessage rechazado:', {
        messageId: msg.message_id,
        error: forwardErrorText,
        telegramCode: error.telegramErrorCode ?? null
      });
    }
 
    // 2. Copia sin atribución original.
    if (!deliveredMessage) {
      try {
        const copied = await telegramApi('copyMessage', payload);
 
        deliveredMessage = {
          ...msg,
          chat: {
            id: TG_GROUP,
            type: destinationChat?.type || 'supergroup'
          },
          message_id: copied.message_id,
          message_thread_id: topicId,
          from: null,
          __neriumRepost: true
        };
 
        deliveryMode = 'copyMessage';
 
      } catch (error) {
        copyErrorText = error.message;
 
        console.warn('[REENVIO] copyMessage rechazado; se intentará republicar el contenido:', {
          messageId: msg.message_id,
          error: copyErrorText,
          telegramCode: error.telegramErrorCode ?? null
        });
      }
    }
 
    // 3. Republicación manual mediante el método adecuado.
    if (!deliveredMessage) {
      deliveredMessage = await repostChannelMessage(msg, topicId);
      deliveredMessage.__neriumRepost = true;
      deliveryMode = 'repost';
    }
 
    if (
      !deliveredMessage?.message_id ||
      Number(deliveredMessage.chat?.id) !== TG_GROUP
    ) {
      throw new Error('Telegram no confirmó un mensaje válido en el grupo de destino.');
    }
 
    const actualThreadId = deliveredMessage.message_thread_id || null;
 
    if (topicId && Number(actualThreadId) !== Number(topicId)) {
      console.error('[REENVIO] Telegram no devolvió el tema esperado:', {
        expectedTopicId: topicId,
        actualTopicId: actualThreadId,
        messageId: deliveredMessage.message_id
      });
    }
 
    const indexed = await indexGroupMessage(deliveredMessage);
 
    console.log('[REENVIO] Publicación entregada correctamente:', {
      deliveryMode,
      sourceMessageId: msg.message_id,
      destinationChatId: TG_GROUP,
      destinationMessageId: deliveredMessage.message_id,
      expectedTopicId: topicId,
      actualTopicId: actualThreadId,
      category: classification.category,
      routing: classification.routing || 'automatic',
      sectionName: classification.sectionName || null,
      forwardError: forwardErrorText,
      copyError: copyErrorText,
      indexedInNeon: indexed
    });
 
  } catch (error) {
    try {
      await releaseChannelPostReservation(msg.message_id);
    } catch (releaseError) {
      console.error('[REENVIO] No se pudo liberar la reserva:', releaseError.message);
    }
 
    console.error('[REENVIO ERROR DETALLADO]', {
      message: error.message,
      telegramMethod: error.telegramMethod ?? null,
      telegramErrorCode: error.telegramErrorCode ?? null,
      telegramParameters: error.telegramParameters ?? null,
      sourceChannel: TG_SOURCE_CHANNEL,
      destinationGroup: TG_GROUP,
      sourceMessageId: msg.message_id,
      category: classification.category,
      expectedTopicId: classification.topicId ?? null,
      sourceProtected: msg.has_protected_content ?? null,
      authorSignature: msg.author_signature ?? null,
      messageKeys: Object.keys(msg || {}),
      hasText: typeof msg.text === 'string',
      hasCaption: typeof msg.caption === 'string'
    });
 
    throw error;
  }
}
 
// =========================================================
// INDEXACIÓN AUTOMÁTICA DEL GRUPO
// =========================================================
 
async function indexGroupMessage(msg) {
  try {
    if (!msg?.chat) return false;
 
    if (!['group', 'supergroup'].includes(msg.chat.type)) {
      return false;
    }
 
    const anonymousGroupAdmin =
      msg.sender_chat?.id === msg.chat.id;
 
    const forwardedMessage = Boolean(
      msg.forward_origin ||
      msg.forward_from_chat ||
      msg.forward_sender_name ||
      msg.forward_date
    );
 
    const neriumRepost = msg.__neriumRepost === true;
 
    if (
      msg.from?.is_bot &&
      !anonymousGroupAdmin &&
      !forwardedMessage &&
      !neriumRepost
    ) {
      console.log('[BUSCADOR] Mensaje de otro bot excluido');
      return false;
    }
 
    const threadId = msg.message_thread_id || null;
 
    if (Number(threadId) === GAMSGO_TOPIC_ID) {
      console.log('[BUSCADOR] Tema GamsGo excluido');
      return false;
    }
 
    const textContent = msg.text || null;
    const caption = msg.caption || null;
 
    const media = getMediaInfo(msg);
    const urls = extractUrls(msg);
 
    const searchableText =
      `${textContent || ''} ${caption || ''}`.trim();
 
    if (/^\/\w+/.test(searchableText)) {
      return false;
    }
 
    if (/^#busco\b/i.test(searchableText)) {
      return false;
    }
 
    if (
      !textContent &&
      !caption &&
      !media.file_id &&
      !media.file_name &&
      urls.length === 0
    ) {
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
 
    console.log('[BUSCADOR] Enviando registro a Neon', {
      chatId: msg.chat.id,
      messageId: msg.message_id,
      anonymous: anonymousGroupAdmin
    });
 
    await dbRest(
      'tg_group_messages?on_conflict=chat_id,message_id',
      {
        method: 'POST',
        headers: {
          Prefer: 'resolution=merge-duplicates,return=minimal'
        },
        body: JSON.stringify(record)
      }
    );
 
    console.log(
      '[BUSCADOR] Mensaje indexado correctamente',
      msg.chat.id,
      msg.message_id
    );
 
    return true;
 
  } catch (error) {
    console.error('[BUSCADOR INDEX]', {
      message: error.message,
      code: error.code,
      details: error.details,
      hint: error.hint
    });
 
    return false;
  }
}
 
async function searchGroupMessage(chatId, query) {
  const rows = await dbRpc(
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
 
    const date = dateValue ? new Date(dateValue) : null;
 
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
        ? result.urls.find(url => /^https?:\/\//i.test(url))
        : null;
 
    let response =
      '📚 <b>Última coincidencia encontrada</b>\n\n' +
      '<b>' + escapeHtml(truncate(title, 150)) + '</b>\n\n';
 
    if (description) {
      response += escapeHtml(description) + '\n\n';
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
  const rows = await dbRest(
    'gamsgo_auth?id=eq.main&select=*&limit=1'
  );
 
  return rows?.[0] || null;
}
 
async function saveGamsgoRow(data) {
  return dbRest(
    'gamsgo_auth?on_conflict=id',
    {
      method: 'POST',
      headers: {
        Prefer: 'resolution=merge-duplicates,return=minimal'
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
        Accept: 'application/json',
        Referer:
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
  if (process.env.APP_ENV === 'preview') return res.status(404).send('Not Found');

 
  if (req.method !== 'POST') {
    return res.status(200).send('OK');
  }
 
  const update = req.body;

  // NERIUM ADMIN: panel restringido a administradores de Telegram de STAFF,
  // exclusivamente dentro del tema 19003. Los demás updates siguen su flujo actual.
  if (await handleAdminPanelUpdate(update, { token: TG_TOKEN })) {
    return res.status(200).send('OK');
  }

  // Bienvenida, CAPTCHA y limpieza de mensajes de servicio de NERIUM GROUP.
  if (await handleWelcomeVerificationUpdate(update, { token: TG_TOKEN })) {
    return res.status(200).send('OK');
  }

  // Protección opcional de enlaces no incluidos en la lista blanca.
  // Permanece desactivada hasta que un administrador de STAFF la active desde el panel.
  if (await handleCommunityMessageModeration(update, { token: TG_TOKEN })) {
    return res.status(200).send('OK');
  }
 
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
 
      await dbRpc('tg_create_weblogin', {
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
      if (channelPost.media_group_id) {
        await dbRpc('tg_store_channel_media_album_item', {
          p_chat_id: Number(channelPost.chat.id),
          p_media_group_id: String(channelPost.media_group_id),
          p_message_id: Number(channelPost.message_id),
          p_message: channelPost
        });
        console.log('[REENVIO] Elemento de álbum guardado en Neon:', {
          mediaGroupId: channelPost.media_group_id,
          messageId: channelPost.message_id
        });

        // El webhook espera a que termine de llegar el grupo de medios y lo
        // procesa directamente; ya no depende de un cron alojado en la base de datos.
        await sleep(4000);
        const albumResult = await module.exports.processChannelAlbums(3);
        console.log('[REENVIO] Procesamiento de álbum desde webhook:', {
          mediaGroupId: channelPost.media_group_id,
          processed: albumResult.processed,
          results: albumResult.results.map(item => item.status)
        });
        return res.status(200).send('OK');
      }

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
 
  const isPreview = process.env.APP_ENV === 'preview';
  const menuGameUrl = 'https://juegosneriumchannel.netlify.app/';
  const florGameUrl = isPreview
    ? 'https://cloudflare-preview-verify-2026-11-27-nerium-flor.canaltelegram666.workers.dev/'
    : 'https://juegosneriumchannel.netlify.app/flor/';
  const dragonGameUrl = isPreview
    ? 'https://cloudflare-preview-verify-2026-11-27-nerium-dragon.canaltelegram666.workers.dev/'
    : 'https://juegosneriumchannel.netlify.app/mascota/';
  const isPrivateChat = msg.chat.type === 'private';
  const gamesKeyboard = [
    [isPrivateChat
      ? { text: '🎮 Menú de juegos', web_app: { url: menuGameUrl } }
      : { text: '🎮 Menú de juegos', url: menuGameUrl }],
    [isPrivateChat
      ? { text: '🌺 Flor de la Muerte', web_app: { url: florGameUrl } }
      : { text: '🌺 Flor de la Muerte', url: florGameUrl }],
    [isPrivateChat
      ? { text: '🐉 Dragón del Grupo', web_app: { url: dragonGameUrl } }
      : { text: '🐉 Dragón del Grupo', url: dragonGameUrl }]
  ];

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
 
      const allowed = await dbRpc(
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
        'Este comando valida sesiones iniciadas desde el navegador.\n\n' +
        '👉 Para jugar desde Telegram, escribe /juegos y abre el botón del menú.',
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
      '🎮 <b>Juegos NERIUM</b>\n\n' +
      'Abre el menú general o entra directamente en Flor de la Muerte y Dragón del Grupo.',
      {
        reply_markup: {
          inline_keyboard: gamesKeyboard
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
        '👥 <b>Bienvenido a NERIUM Community</b>\n\n' +
        'Desde aquí puedes acceder al <b>Menú de juegos</b>, a <b>Flor de la Muerte</b> y al <b>Dragón del Grupo</b>.\n\n' +
        'Elige directamente el juego que quieres abrir.\n\n' +
        '💡 También puedes escribir /juegos cuando quieras.\n' +
        '🔐 Para obtener el código, escribe /codigo en SOLICITUDES DE CODIGOS.\n' +
        '🔎 Para buscar recursos, utiliza #busco seguido del título o autor.',
        {
          reply_markup: {
            inline_keyboard: gamesKeyboard
          }
        }
      );
    }
 
    return res.status(200).send('OK');
  }
 
  return res.status(200).send('OK');
};

// Procesador de álbumes llamado por el cron de Neon.
module.exports.processExpiredMemberVerifications = async function processExpiredMemberVerificationsJob() {
  return processExpiredMemberVerifications({ token: TG_TOKEN });
};

module.exports.processChannelAlbums = async function processChannelAlbums(quietSeconds = 12) {
  const safeQuietSeconds = Math.max(3, Math.min(60, Math.trunc(Number(quietSeconds) || 12)));
  const ready = await dbRpc('tg_list_ready_channel_media_albums', {
    p_quiet_seconds: safeQuietSeconds,
    p_limit: 10
  });

  const results = [];
  for (const entry of (Array.isArray(ready) ? ready : [])) {
    const chatId = Number(entry.chat_id);
    const mediaGroupId = String(entry.media_group_id);
    const messages = await dbRpc('tg_claim_channel_media_album', {
      p_chat_id: chatId,
      p_media_group_id: mediaGroupId,
      p_quiet_seconds: safeQuietSeconds
    });
    if (!Array.isArray(messages) || messages.length === 0) continue;

    let completed = false;
    try {
      const ordered = [...messages].sort((a, b) => a.message_id - b.message_id);
      let sectionSource = ordered.find(item => getExplicitChannelSection(item));

      // Algunas publicaciones del canal llevan el rótulo de sección en un
      // mensaje de texto inmediatamente anterior al álbum. Recuperarlo de
      // la tabla de mensajes del canal, sin deducir el tema por el archivo.
      if (!sectionSource) {
        const firstMessageId = Number(ordered[0].message_id);
        const contextRows = await dbRest(
          'tg_group_messages?chat_id=eq.' + encodeURIComponent(chatId) +
          '&message_id=gte.' + Math.max(1, firstMessageId - 3) +
          '&message_id=lte.' + (firstMessageId + 3) +
          '&select=message_id,text_content,caption&order=message_id.asc'
        );
        const contextCandidates = (Array.isArray(contextRows) ? contextRows : [])
          .map(row => ({
            message_id: Number(row.message_id),
            chat: { id: chatId, type: 'channel' },
            text: row.text_content || '',
            caption: row.caption || ''
          }))
          .filter(item => getExplicitChannelSection(item))
          .sort((a, b) =>
            Math.abs(a.message_id - firstMessageId) -
            Math.abs(b.message_id - firstMessageId)
          );
        sectionSource = contextCandidates[0] || null;
      }

      if (!sectionSource) {
        console.error('[REENVIO ALBUM BLOQUEADO] Falta cabecera de sección:', {
          mediaGroupId,
          sourceMessageIds: ordered.map(item => item.message_id),
          captions: ordered.map(item => item.caption || null),
          texts: ordered.map(item => item.text || null)
        });
        completed = true;
        results.push({ mediaGroupId, status: 'blocked_missing_section' });
        continue;
      }

      const classification = classifyChannelPost(sectionSource);
      if (classification.ignored) {
        completed = true;
        results.push({ mediaGroupId, status: 'ignored', reason: classification.reason });
        continue;
      }
      if (!classification.topicId) {
        throw new Error('La sección del álbum no tiene un tema de destino explícito.');
      }

      await repostChannelAlbum(ordered, classification.topicId);
      completed = true;
      results.push({
        mediaGroupId,
        status: 'sent',
        sourceMessageIds: ordered.map(item => item.message_id),
        total: ordered.length,
        topicId: classification.topicId
      });
    } catch (error) {
      console.error('[REENVIO ALBUM WORKER ERROR]', {
        mediaGroupId,
        chatId,
        message: error.message,
        code: error.code || null
      });
      results.push({ mediaGroupId, status: 'error', message: error.message });
    } finally {
      await dbRpc('tg_finish_channel_media_album', {
        p_chat_id: chatId,
        p_media_group_id: mediaGroupId,
        p_success: completed
      });
    }
  }
  return { processed: results.length, results };
};
