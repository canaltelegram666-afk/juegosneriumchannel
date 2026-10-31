const TG_TOKEN = process.env.TG_TOKEN;
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;

// =========================================================
// REENVIO AUTOMATICO NERIUM CHANNEL -> NERIUM GROUP
// =========================================================

const TG_GROUP = Number(process.env.TG_GROUP || 0);
const TG_SOURCE_CHANNEL = Number(process.env.TG_SOURCE_CHANNEL || 0);

const TG_FORWARD_ENABLED =
  String(process.env.TG_FORWARD_ENABLED || 'false').toLowerCase() === 'true';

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
        apikey: SUPABASE_SERVICE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`,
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
        apikey: SUPABASE_SERVICE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`,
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
// EXTRAER ENLACES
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
// EXTRAER ARCHIVOS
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
// CLASIFICACION AUTOMATICA DEL CANAL
// =========================================================

const CHANNEL_TOPIC_IDS = {
  applications: 8764,
  books: 8767,
  informatics: 8769,
  news: 8777,
  dynamics: 8783,
  multimedia: 8785,
  notices: 9201
};

function normalizeChannelText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9#]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function containsPhrase(normalizedText, phrase) {
  const normalizedPhrase = normalizeChannelText(phrase);

  return normalizedPhrase
    ? (` ${normalizedText} `).includes(` ${normalizedPhrase} `)
    : false;
}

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

const CHANNEL_RULES = [
  {
    key: 'applications',
    hashtags: ['#apps', '#aplicaciones', '#software'],
    terms: [
      'aplicacion', 'aplicaciones', 'app', 'apps',
      'software', 'programa', 'programas',
      'instalador', 'portable', 'photoshop',
      'premiere', 'after effects', 'capcut',
      'adobe', 'microsoft office', 'office',
      'corel', 'autocad', 'apk', 'xapk',
      'ipa', 'licencia de software'
    ]
  },
  {
    key: 'books',
    hashtags: ['#libros', '#libro', '#ebooks', '#ebook', '#lectura'],
    terms: [
      'libro', 'libros', 'ebook', 'ebooks',
      'epub', 'mobi', 'azw', 'azw3',
      'kindle', 'novela', 'novelas',
      'lectura', 'literatura', 'manga',
      'comic', 'comics', 'libro digital',
      'biblioteca digital'
    ]
  },
  {
    key: 'informatics',
    hashtags: ['#informatica', '#tecnologia', '#hardware', '#windows', '#linux'],
    terms: [
      'informatica', 'tecnologia', 'windows',
      'linux', 'macos', 'driver', 'drivers',
      'hardware', 'ordenador', 'computadora',
      'ciberseguridad', 'redes informaticas',
      'servidor', 'bios', 'router',
      'sistema operativo', 'programacion',
      'codigo fuente', 'componentes de pc',
      'procesador', 'tarjeta grafica', 'gpu', 'cpu'
    ]
  },
  {
    key: 'news',
    hashtags: ['#noticias', '#actualidad', '#curiosidades', '#curiosidad'],
    terms: [
      'noticia', 'noticias', 'actualidad',
      'curiosidad', 'curiosidades',
      'ultima hora', 'articulo de prensa',
      'investigacion', 'descubrimiento',
      'reportaje'
    ]
  },
  {
    key: 'dynamics',
    hashtags: ['#dinamica', '#dinamicas', '#reto', '#retos', '#sorteo'],
    terms: [
      'dinamica', 'dinamicas', 'reto', 'retos',
      'sorteo', 'sorteos', 'concurso',
      'concursos', 'encuesta', 'trivia',
      'participa', 'actividad grupal',
      'juego', 'juegos', 'videojuego',
      'videojuegos', 'gaming'
    ]
  },
  {
    key: 'multimedia',
    hashtags: [
      '#multimedia', '#peliculas', '#series',
      '#musica', '#documentales', '#videos'
    ],
    terms: [
      'pelicula', 'peliculas', 'serie', 'series',
      'temporada', 'capitulo', 'documental',
      'documentales', 'trailer', 'video', 'videos',
      'musica', 'album', 'netflix', 'spotify',
      'disney', 'prime video', 'youtube',
      'concierto', 'videoclip', 'anime',
      'banda sonora'
    ]
  },
  {
    key: 'notices',
    hashtags: ['#avisos', '#aviso', '#comunicado', '#comunicados'],
    terms: [
      'aviso oficial', 'comunicado',
      'comunicados', 'anuncio oficial',
      'normas del grupo', 'mantenimiento del grupo',
      'actualizacion del grupo',
      'informacion importante',
      'cambio de normas'
    ]
  }
];

// =========================================================
// CLASIFICADOR
// =========================================================

function classifyChannelPost(msg) {
  const { media, text } = getChannelPostContent(msg);

  const normalized = normalizeChannelText(text);

  const original = `${msg.text || ''} ${msg.caption || ''}`;

  const hashtags = (
    original.match(/#[\p{L}\p{N}_]+/gu) || []
  ).map(tag => normalizeChannelText(tag));

  // EXCLUSIONES: PEDIDOS, APORTES Y CODIGOS.

  const ignoredTags = new Set([
    '#pedido',
    '#pedidos',
    '#solicitud',
    '#solicitudes',
    '#busco',
    '#aporte',
    '#aportes',
    '#gamsgo',
    '#codigo',
    '#codigos'
  ]);

  if (hashtags.some(tag => ignoredTags.has(tag))) {
    return {
      ignored: true,
      reason: 'Categoría excluida por hashtag'
    };
  }

  const startsWithExcludedLabel = [
    'pedido ',
    'pedidos ',
    'solicitud ',
    'solicitudes ',
    'solicito ',
    'busco ',
    'necesito ',
    'se busca ',
    'alguien tiene ',
    'aporte ',
    'aportes '
  ].some(prefix => normalized.startsWith(prefix));

  if (startsWithExcludedLabel) {
    return {
      ignored: true,
      reason: 'Pedidos/Aportes excluidos'
    };
  }

  const scores = Object.fromEntries(
    CHANNEL_RULES.map(rule => [rule.key, 0])
  );

  for (const rule of CHANNEL_RULES) {
    for (const hashtag of rule.hashtags) {
      if (hashtags.includes(normalizeChannelText(hashtag))) {
        scores[rule.key] += 20;
      }
    }

    for (const term of rule.terms) {
      if (containsPhrase(normalized, term)) {
        scores[rule.key] += 2;
      }
    }
  }

  const fileName = String(media.file_name || '').toLowerCase();

  const extension =
    fileName.match(/\.[a-z0-9]{2,8}$/)?.[0] || '';

  if (['.epub', '.mobi', '.azw', '.azw3'].includes(extension)) {
    scores.books += 15;
  }

  if ([
    '.apk', '.xapk', '.ipa', '.exe',
    '.msi', '.dmg', '.deb', '.rpm'
  ].includes(extension)) {
    scores.applications += 15;
  }

  if ([
    '.mp4', '.mkv', '.avi', '.mov',
    '.mp3', '.m4a', '.flac', '.wav'
  ].includes(extension)) {
    scores.multimedia += 15;
  }

  if (extension === '.pdf') {
    scores.books += 3;
  }

  if (
    media.media_type === 'video' ||
    media.media_type === 'animation' ||
    media.media_type === 'video_note'
  ) {
    scores.multimedia += 8;
  } else if (
    media.media_type === 'audio' ||
    media.media_type === 'voice'
  ) {
    scores.multimedia += 6;
  }

  const ranked = Object.entries(scores)
    .sort((a, b) => b[1] - a[1]);

  const [bestKey, bestScore] = ranked[0] || [];

  const secondScore = ranked[1]?.[1] || 0;

  // Si no hay categoría clara, se envía a CHAT GENERAL.

  if (
    !bestKey ||
    bestScore < 2 ||
    bestScore === secondScore
  ) {
    return {
      ignored: false,
      topicId: null,
      category: 'CHAT GENERAL',
      scores
    };
  }

  return {
    ignored: false,
    topicId: CHANNEL_TOPIC_IDS[bestKey],
    category: bestKey,
    scores
  };
}

// =========================================================
// RESERVA Y CONTROL DE DUPLICADOS
// =========================================================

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

  const inserted = await sbRest(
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
  await sbRest(
    `tg_group_messages?chat_id=eq.${encodeURIComponent(TG_SOURCE_CHANNEL)}&message_id=eq.${encodeURIComponent(messageId)}`,
    {
      method: 'DELETE',
      headers: {
        Prefer: 'return=minimal'
      }
    }
  );
}

// =========================================================
// API TELEGRAM
// =========================================================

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

  const result = await response.json();

  if (!response.ok || !result.ok) {
    throw new Error(
      result.description ||
      `Telegram ${method}: HTTP ${response.status}`
    );
  }

  return result.result;
}

// =========================================================
// REENVIO AUTOMATICO CON ALTERNATIVA DE COPIA
// =========================================================

async function forwardChannelPost(msg) {
  if (!TG_TOKEN || !SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
    throw new Error('Faltan variables de Telegram o Supabase.');
  }

  if (
    !Number.isSafeInteger(TG_SOURCE_CHANNEL) ||
    !Number.isSafeInteger(TG_GROUP) ||
    !TG_SOURCE_CHANNEL ||
    !TG_GROUP
  ) {
    throw new Error(
      'TG_SOURCE_CHANNEL y TG_GROUP deben contener IDs numéricos válidos.'
    );
  }

  if (TG_SOURCE_CHANNEL === TG_GROUP) {
    throw new Error(
      'El canal de origen y el grupo de destino tienen el mismo ID. Reenvío cancelado.'
    );
  }

  if (Number(msg.chat?.id) !== TG_SOURCE_CHANNEL) {
    console.log('[REENVIO] Canal ignorado:', msg.chat?.id);
    return;
  }

  if (msg.is_automatic_forward) {
    console.log(
      '[REENVIO] Publicación automática vinculada ignorada:',
      msg.message_id
    );
    return;
  }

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
    console.log(
      '[REENVIO] Publicación duplicada; no se reenvía:',
      msg.message_id
    );
    return;
  }

  try {
    // ==========================================
    // DIAGNOSTICO DEL CANAL DE ORIGEN
    // ==========================================

    let sourceChat = null;

    try {
      sourceChat = await telegramApi('getChat', {
        chat_id: TG_SOURCE_CHANNEL
      });
    } catch (diagnosticError) {
      console.error(
        '[REENVIO DIAGNOSTICO] Error consultando el canal:',
        diagnosticError.message
      );
    }

    console.log('[REENVIO DIAGNOSTICO]', {
      channelId: sourceChat?.id ?? TG_SOURCE_CHANNEL,
      channelType: sourceChat?.type ?? null,
      channelTitle: sourceChat?.title ?? null,

      hasProtectedContent:
        sourceChat?.has_protected_content ?? null,

      messageProtected:
        msg.has_protected_content ?? null,

      authorSignature:
        msg.author_signature ?? null,

      isAutomaticForward:
        Boolean(msg.is_automatic_forward),

      messageId: msg.message_id,

      destinationGroup: TG_GROUP,

      destinationTopic:
        classification.topicId ?? null,

      category: classification.category
    });

    // ==========================================
    // COMPROBAR PROTECCION DEL CONTENIDO
    // ==========================================

    if (
      sourceChat?.has_protected_content === true ||
      msg.has_protected_content === true
    ) {
      console.error(
        '[REENVIO BLOQUEADO] Telegram indica que el contenido está protegido.'
      );

      await releaseChannelPostReservation(msg.message_id);
      return;
    }

    // ==========================================
    // PREPARAR DESTINO Y TEMA
    // ==========================================

    const payload = {
      chat_id: TG_GROUP,
      from_chat_id: TG_SOURCE_CHANNEL,
      message_id: msg.message_id
    };

    if (classification.topicId) {
      payload.message_thread_id = classification.topicId;
    }

    // ==========================================
    // INTENTAR REENVIO ORIGINAL
    // SI TELEGRAM LO RECHAZA, COPIAR MENSAJE
    // ==========================================

    let deliveredMessage = null;
    let deliveryMode = 'forward';

    try {
      deliveredMessage = await telegramApi(
        'forwardMessage',
        payload
      );

      console.log('[REENVIO] Reenvío original realizado:', {
        sourceMessageId: msg.message_id,
        destinationMessageId: deliveredMessage.message_id
      });

    } catch (forwardError) {
      const forwardErrorText = String(forwardError.message || '');

      const canTryCopy =
        /message can't be forwarded|message cannot be forwarded/i.test(
          forwardErrorText
        );

      if (!canTryCopy) {
        throw forwardError;
      }

      console.warn(
        '[REENVIO] Telegram no permite reenviar esta publicación. Se probará copyMessage:',
        {
          sourceMessageId: msg.message_id,
          error: forwardErrorText
        }
      );

      // copyMessage devuelve MessageId, no el objeto Message completo.

      const copied = await telegramApi(
        'copyMessage',
        payload
      );

      // Construimos el objeto mínimo que necesita indexGroupMessage.
      // Se conserva el contenido original y se sustituyen los datos
      // del chat y del mensaje por los del grupo de destino.

      deliveredMessage = {
        ...msg,

        chat: {
          id: TG_GROUP,
          type: 'supergroup'
        },

        message_id: copied.message_id,

        message_thread_id: classification.topicId || null,

        from: null
      };

      deliveryMode = 'copy';

      console.log('[REENVIO] Copia realizada correctamente:', {
        sourceMessageId: msg.message_id,
        destinationMessageId: copied.message_id,
        destinationTopic: classification.topicId || null
      });
    }

    // ==========================================
    // INDEXAR EN SUPABASE PARA #BUSCO
    // ==========================================

    const indexed = await indexGroupMessage(deliveredMessage);

    console.log('[REENVIO] Publicación entregada correctamente:', {
      deliveryMode,
      sourceMessageId: msg.message_id,
      destinationChatId: TG_GROUP,
      destinationMessageId: deliveredMessage.message_id,
      destinationThreadId:
        deliveredMessage.message_thread_id || null,
      category: classification.category,
      indexedInSupabase: indexed
    });

  } catch (error) {
    try {
      await releaseChannelPostReservation(msg.message_id);
    } catch (releaseError) {
      console.error(
        '[REENVIO] No se pudo liberar la reserva:',
        releaseError.message
      );
    }

    console.error('[REENVIO ERROR DETALLADO]', {
      message: error.message,
      sourceChannel: TG_SOURCE_CHANNEL,
      destinationGroup: TG_GROUP,
      sourceMessageId: msg.message_id,
      sourceProtected:
        msg.has_protected_content ?? null,
      authorSignature:
        msg.author_signature ?? null,
      category: classification.category,
      destinationTopic:
        classification.topicId ?? null
    });

    throw error;
  }
}

// =========================================================
// INDEXACION AUTOMATICA DEL GRUPO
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

    // Se permiten publicaciones reenviadas del canal.

    if (
      msg.from?.is_bot &&
      !anonymousGroupAdmin &&
      !forwardedMessage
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

    console.log('[BUSCADOR] Enviando registro a Supabase', {
      chatId: msg.chat.id,
      messageId: msg.message_id,
      anonymous: anonymousGroupAdmin
    });

    await sbRest(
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

// =========================================================
// BUSQUEDA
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
    !update.channel_post &&
    !update.edited_channel_post &&
    !update.callback_query
  ) {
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

  // Indexar mensajes del grupo.

  await indexGroupMessage(msg);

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
    await handleBusco(msg, buscoMatch[1] || '');
    return res.status(200).send('OK');
  }

  // =======================================================
  // COMANDOS DE ENLACES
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
  // /JUEGOS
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
  // /START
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
