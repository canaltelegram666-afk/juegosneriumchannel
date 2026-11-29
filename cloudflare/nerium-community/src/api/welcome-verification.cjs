'use strict';

const { dbRest } = require('./db.cjs');

const TG_GROUP = String(process.env.TG_GROUP || '');
const STAFF_GROUP_ID = String(process.env.TG_STAFF_GROUP_ID || '-1003826009296');
const STAFF_TOPIC_ID = Number(process.env.TG_STAFF_TOPIC_ID || 19003);
const CAPTCHA_PREFIX = 'nerium_captcha:';
const MENU_PREFIX = 'nerium_welcome:';
const MAX_ATTEMPTS = 3;

const DEFAULT_WELCOME_TEXT =
  '<b>NERIUM COMMUNITY</b>\n' +
  '<i>Bienvenida</i>\n\n' +
  '<b>👋 ¡Bienvenido/a a NERIUM GROUP, {mention}!</b>\n\n' +
  'Nos alegra tenerte aquí.\n\n' +
  'Somos una comunidad dedicada a compartir contenido, descubrir aplicaciones, intercambiar conocimientos y participar en diferentes actividades.\n\n' +
  '<b>¿Es tu primera vez aquí?</b>\n\n' +
  'Puedes explorar nuestras secciones utilizando el siguiente menú. Elige lo que quieras conocer y descubre cómo funciona NERIUM.\n\n' +
  '🔐 Completa primero la verificación de seguridad para poder participar.\n\n' +
  '<b>¡Disfruta de NERIUM y explora su contenido! ❤️</b>';

const RESTRICTED_PERMISSIONS = Object.freeze({
  can_send_messages: false,
  can_send_audios: false,
  can_send_documents: false,
  can_send_photos: false,
  can_send_videos: false,
  can_send_video_notes: false,
  can_send_voice_notes: false,
  can_send_polls: false,
  can_send_other_messages: false,
  can_add_web_page_previews: false,
  can_change_info: false,
  can_invite_users: false,
  can_pin_messages: false,
  can_manage_topics: false
});

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"]/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;'
  })[char]);
}

function parseJson(value, fallback = null) {
  if (value && typeof value === 'object') return value;
  if (typeof value !== 'string') return fallback;
  try { return JSON.parse(value); } catch (_) { return fallback; }
}

function asBoolean(value, fallback = false) {
  if (typeof value === 'boolean') return value;
  if (value === 'true') return true;
  if (value === 'false') return false;
  return fallback;
}

function randomInt(min, max) {
  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  return min + (bytes[0] % (max - min + 1));
}

function randomToken() {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
}

function makeChallenge() {
  const left = randomInt(2, 9);
  const right = randomInt(2, 9);
  const answer = left + right;
  const choices = new Set([answer]);
  while (choices.size < 4) {
    const candidate = answer + randomInt(-5, 5);
    if (candidate >= 2 && candidate <= 18) choices.add(candidate);
  }
  const shuffled = [...choices];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swap = randomInt(0, index);
    [shuffled[index], shuffled[swap]] = [shuffled[swap], shuffled[index]];
  }
  return { question: left + ' + ' + right, answer, choices: shuffled };
}

async function telegram(token, method, payload) {
  if (!token) throw new Error('Falta TG_TOKEN.');
  const response = await fetch('https://api.telegram.org/bot' + token + '/' + method, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const result = await response.json();
  if (!response.ok || !result.ok) {
    throw new Error(result.description || 'Telegram ' + method + ' falló.');
  }
  return result.result;
}

async function assertBotPermissions(token, requirements = {}) {
  if (!TG_GROUP) throw new Error('TG_GROUP no está configurado.');
  const me = await telegram(token, 'getMe', {});
  const member = await telegram(token, 'getChatMember', {
    chat_id: TG_GROUP,
    user_id: me.id
  });
  const creator = member.status === 'creator';
  if (!creator && member.status !== 'administrator') {
    throw new Error('El bot debe ser administrador de NERIUM GROUP.');
  }
  if (requirements.restrict && !creator && member.can_restrict_members !== true) {
    throw new Error('El bot necesita el permiso «Restringir usuarios» para activar el CAPTCHA.');
  }
  if (requirements.deleteMessages && !creator && member.can_delete_messages !== true) {
    throw new Error('El bot necesita el permiso «Eliminar mensajes» para limpiar avisos de entrada y salida.');
  }
  return { me, member };
}

async function assertMemberVerificationReady(token) {
  await assertBotPermissions(token, { restrict: true });
  const chat = await telegram(token, 'getChat', { chat_id: TG_GROUP });
  if (!chat.permissions || typeof chat.permissions !== 'object' || !Object.keys(chat.permissions).length) {
    throw new Error('Telegram no ha devuelto los permisos predeterminados del grupo. No se puede garantizar la restauración segura de permisos tras el CAPTCHA.');
  }
  return chat.permissions;
}

async function getSettings() {
  const rows = await dbRest('nerium_admin_settings?select=key,value&limit=100');
  const settings = new Map((rows || []).map(row => [row.key, row.value]));
  return {
    welcome_enabled: asBoolean(settings.get('welcome_enabled'), true),
    welcome_text: typeof settings.get('welcome_text') === 'string'
      ? settings.get('welcome_text')
      : DEFAULT_WELCOME_TEXT,
    member_verification_enabled: asBoolean(settings.get('member_verification_enabled'), false),
    member_verification_timeout_minutes: Math.max(1, Math.min(15, Number(settings.get('member_verification_timeout_minutes')) || 5)),
    cleanup_service_messages: asBoolean(settings.get('cleanup_service_messages'), false)
  };
}

function renderWelcomeText(template, member) {
  const firstName = escapeHtml(String(member.first_name || 'amigo').slice(0, 80));
  const username = member.username ? '@' + escapeHtml(String(member.username).slice(0, 64)) : '';
  const userId = String(member.id || '');
  const mention = userId
    ? '<a href="tg://user?id=' + encodeURIComponent(userId) + '">' + firstName + '</a>'
    : firstName;
  return String(template || DEFAULT_WELCOME_TEXT)
    .replace(/\{first_name\}/g, firstName)
    .replace(/\{username\}/g, username)
    .replace(/\{user_id\}/g, userId)
    .replace(/\{mention\}/g, mention);
}

function menuCallback(page, memberId) {
  return MENU_PREFIX + 'open:' + page + ':' + String(memberId || 0);
}

function userPageCallback(page, ownerId) {
  return MENU_PREFIX + 'user:page:' + page + ':' + String(ownerId || 0);
}

function userHomeKeyboard(ownerId) {
  return {
    inline_keyboard: [
      [
        { text: '📖 Guía de búsqueda', callback_data: userPageCallback('guide', ownerId) },
        { text: '📚 Secciones', callback_data: userPageCallback('sections', ownerId) }
      ],
      [{ text: '🎮 Juegos NERIUM', callback_data: userPageCallback('games', ownerId) }],
      [
        { text: '📝 Cómo pedir', callback_data: userPageCallback('orders', ownerId) },
        { text: '📢 Avisos', callback_data: userPageCallback('notices', ownerId) }
      ],
      [
        { text: '🧑‍💻 Ser parte del STAFF', callback_data: userPageCallback('staff', ownerId) },
        { text: '🛡️ Normas', callback_data: userPageCallback('rules', ownerId) }
      ]
    ]
  };
}

function welcomeKeyboard(memberId) {
  return {
    inline_keyboard: [
      [
        { text: '📖 Guía de búsqueda', callback_data: menuCallback('guide', memberId) },
        { text: '📚 Secciones', callback_data: menuCallback('sections', memberId) }
      ],
      [{ text: '🎮 Juegos NERIUM', callback_data: menuCallback('games', memberId) }],
      [
        { text: '📝 Cómo pedir', callback_data: menuCallback('orders', memberId) },
        { text: '📢 Avisos', callback_data: menuCallback('notices', memberId) }
      ],
      [
        { text: '🧑‍💻 Ser parte del STAFF', callback_data: menuCallback('staff', memberId) },
        { text: '🛡️ Normas', callback_data: menuCallback('rules', memberId) }
      ],
      [
        { text: '📢 Canal oficial', url: 'https://t.me/+MmyGspGkWfBmNzY0' },
        { text: '👥 Grupo NERIUM', url: 'https://t.me/+C81R_k4QaDpkNzhk' }
      ]
    ]
  };
}

function welcomeMenuPage(page, memberId) {
  const back = [[{ text: '↩️ Volver al menú', callback_data: MENU_PREFIX + 'user:home:' + String(memberId || 0) }]];
  const pages = {
    guide: {
      text:
        '<b>📖 GUÍA PARA BUSCAR CONTENIDO</b>\n\n' +
        '¿Buscas algo específico? Utiliza el buscador de Telegram y prueba estas recomendaciones.\n\n' +
        '<b>🔎 CÓMO BUSCAR</b>\n' +
        '▪️ Escribe <code>#busco</code> seguido del título, autor o palabras clave.\n' +
        '▪️ Prueba con y sin tildes.\n' +
        '▪️ Revisa posibles errores ortográficos.\n' +
        '▪️ Busca solo una parte del nombre o título.\n' +
        '▪️ Prueba distintas formas de escribirlo y abreviaturas.\n\n' +
        '<b>Ejemplo:</b> <code>#busco nombre del libro</code>\n\n' +
        '📌 Si no encuentras algo a la primera, prueba variantes y busca siempre en la sección correcta.',
      keyboard: [
        [{ text: '📚 Ver todas las secciones', callback_data: userPageCallback('sections', memberId) }],
        ...back
      ]
    },
    sections: {
      text:
        '<b>📚 SECCIONES DE NERIUM</b>\n\n' +
        'La comunidad está organizada por temas para que encuentres cada publicación en el lugar adecuado.\n\n' +
        'Selecciona una sección para abrir directamente su tema:',
      keyboard: [
        [
          { text: '💬 Chat general', url: 'https://t.me/c/3939759339/1' },
          { text: '📝 Pedidos', url: 'https://t.me/c/3939759339/8780' }
        ],
        [
          { text: '📱 Aplicaciones', url: 'https://t.me/c/3939759339/8764' },
          { text: '💻 Informática', url: 'https://t.me/c/3939759339/8769' }
        ],
        [
          { text: '🎬 Multimedia', url: 'https://t.me/c/3939759339/8785' },
          { text: '📖 Libros digitales', url: 'https://t.me/c/3939759339/8767' }
        ],
        [
          { text: '🎲 Dinámicas', url: 'https://t.me/c/3939759339/8783' },
          { text: '📰 Noticias y curiosidades', url: 'https://t.me/c/3939759339/8777' }
        ],
        [
          { text: '📢 Avisos', url: 'https://t.me/c/3939759339/9201' },
          { text: '🔑 Solicitudes de códigos', url: 'https://t.me/c/3939759339/9324' }
        ],
        ...back
      ]
    },
    orders: {
      text:
        '<b>📝 CÓMO REALIZAR UN PEDIDO</b>\n\n' +
        '¿No encuentras lo que buscas? Puedes solicitarlo en la sección PEDIDOS. Para facilitar el trabajo del equipo, aporta toda la información posible.\n\n' +
        '<b>📚 LIBROS DIGITALES</b>\n' +
        '▪️ Título y autor.\n▪️ Saga o colección.\n▪️ Número de libros.\n▪️ Indica si buscas audiolibro.\n\n' +
        '<b>🎬 PELÍCULAS Y SERIES</b>\n' +
        '▪️ Título.\n▪️ Película o serie.\n▪️ Número de temporadas, si corresponde.\n\n' +
        '<b>🎮 MULTIPLATAFORMA</b>\n' +
        '▪️ Nombre del contenido.\n▪️ Sistema: Android o Windows.\n' +
        '▪️ Estado: original o modificada.\n\n' +
        '📌 Antes de pedir, comprueba que el contenido no esté publicado. Cuantos más datos aportes, más fácil será ayudarte.',
      keyboard: [
        [{ text: '📝 Ir a PEDIDOS', url: 'https://t.me/c/3939759339/8780' }],
        ...back
      ]
    },
    notices: {
      text:
        '<b>📢 AVISOS OFICIALES DE NERIUM</b>\n\n' +
        'En este apartado encontrarás comunicaciones importantes relacionadas con el funcionamiento, la organización y la seguridad de la comunidad.\n\n' +
        '⚠️ Consulta las publicaciones oficiales, presta atención a las actualizaciones y sigue las indicaciones del equipo.\n\n' +
        'También encontrarás avisos sobre la gestión de contenidos y derechos de autor.\n\n' +
        '<b>Gracias por colaborar con NERIUM. ❤️</b>',
      keyboard: [
        [{ text: '📢 Abrir avisos oficiales', url: 'https://t.me/c/3939759339/9201' }],
        ...back
      ]
    },
    staff: {
      text:
        '<b>🧑‍💻 FORMA PARTE DEL STAFF NERIUM</b>\n\n' +
        '¿Te gustaría ayudar a que NERIUM siga creciendo? La comunidad también se construye con las ideas, el tiempo y la colaboración de sus miembros.\n\n' +
        '<b>🤝 ¿CÓMO PUEDES COLABORAR?</b>\n' +
        '▪️ Probar aplicaciones y compartir opiniones.\n' +
        '▪️ Proponer nuevos contenidos e ideas.\n' +
        '▪️ Detectar errores y enlaces caídos.\n' +
        '▪️ Sugerir mejoras y ayudar a organizar la comunidad.\n\n' +
        '<b>✨ ¿QUÉ BUSCAMOS?</b>\n' +
        'Personas respetuosas, participativas y con ganas de aportar. No necesitas conocimientos avanzados ni estar conectado a diario.\n\n' +
        '<b>🎁 ¿QUÉ TE OFRECE NERIUM?</b>\n' +
        '▪️ Participar en decisiones y propuestas.\n' +
        '▪️ Acceder a pruebas y contenidos.\n' +
        '▪️ Reconocimiento dentro de la comunidad.\n' +
        '▪️ Un entorno colaborativo y la posibilidad de acceder a proyectos y plataformas premium.\n\n' +
        '<b>❤️ ¡Cada aportación cuenta!</b>\n' +
        'Si te interesa, consulta la convocatoria fijada o comunica tu interés al equipo de STAFF.',
      keyboard: back
    },
    games: {
      text:
        '<b>🎮 JUEGOS NERIUM · ¡ANÍMATE A PARTICIPAR!</b>\n\n' +
        '¿Te apetece desconectar un rato, probar algo diferente y formar parte de las actividades de la comunidad? Entra al menú de juegos y descubre nuestras experiencias.\n\n' +
        '<b>🌺 FLOR DE LA MUERTE</b>\n' +
        'Participa en su dinámica y descubre cómo evoluciona tu flor.\n\n' +
        '<b>🐉 DRAGÓN DEL GRUPO</b>\n' +
        'Cuida a la mascota, consigue puntos y prueba sus minijuegos.\n\n' +
        '<b>✨ ¡EMPIEZA CUANDO QUIERAS!</b>\n' +
        'No necesitas experiencia: abre un juego, descubre su dinámica y disfruta participando con NERIUM.',
      keyboard: [
        [{ text: '🎮 Abrir menú de juegos', url: 'https://juegosneriumchannel.netlify.app/' }],
        [{ text: '🌺 Flor de la Muerte', url: 'https://juegosneriumchannel.netlify.app/flor/' }],
        [{ text: '🐉 Dragón del Grupo', url: 'https://juegosneriumchannel.netlify.app/mascota/' }],
        ...back
      ]
    },
    rules: {
      text:
        '<b>🛡️ NORMAS DE CONVIVENCIA · NERIUM</b>\n\n' +
        'Para mantener una comunidad organizada, segura y agradable, necesitamos la colaboración de todos.\n\n' +
        '<b>1. RESPETO</b>\nTrata a todos los miembros con educación. No se permiten insultos, acoso ni conflictos personales.\n\n' +
        '<b>2. PUBLICACIONES</b>\nPublica cada contenido en su sección correspondiente.\n\n' +
        '<b>3. ENLACES</b>\nNo publiques enlaces sospechosos, publicidad, spam o contenido malicioso.\n\n' +
        '<b>4. PEDIDOS</b>\nUtiliza la sección de PEDIDOS y proporciona la información necesaria.\n\n' +
        '<b>5. CONVIVENCIA</b>\nEvita mensajes repetitivos, flood y publicaciones que dificulten el funcionamiento del grupo.\n\n' +
        '<b>6. INDICACIONES DEL STAFF</b>\nRespeta las decisiones del equipo de moderación y utiliza los canales adecuados para comunicar incidencias.\n\n' +
        '<b>7. SEGURIDAD</b>\nNo compartas información privada de otros miembros ni contenido que pueda comprometer su seguridad.\n\n' +
        '⚠️ El incumplimiento podrá dar lugar a avisos, eliminación de mensajes, restricciones temporales o expulsión, según la gravedad.\n\n' +
        '<b>❤️ Gracias por ayudar a que NERIUM siga siendo una comunidad organizada y segura.\n— Equipo NERIUM</b>',
      keyboard: back
    }
  };
  return pages[page] || null;
}

async function sendStaff(token, message) {
  if (!STAFF_GROUP_ID || !STAFF_TOPIC_ID) return null;
  return telegram(token, 'sendMessage', {
    chat_id: STAFF_GROUP_ID,
    message_thread_id: STAFF_TOPIC_ID,
    text: message,
    parse_mode: 'HTML',
    disable_web_page_preview: true
  });
}

async function sendWelcome(token, chatId, member, template) {
  const text = renderWelcomeText(template, member);
  if (!text.trim()) return null;
  return telegram(token, 'sendMessage', {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    reply_markup: welcomeKeyboard(member.id),
    disable_web_page_preview: true
  });
}

async function restoreMemberPermissions(token, row) {
  const chat = await telegram(token, 'getChat', { chat_id: row.chat_id });
  let permissions = chat.permissions;
  if (!permissions || !Object.keys(permissions).length) {
    permissions = parseJson(row.restore_permissions, null);
  }
  if (!permissions || !Object.keys(permissions).length) {
    throw new Error('No se pudieron recuperar los permisos predeterminados del grupo.');
  }
  return telegram(token, 'restrictChatMember', {
    chat_id: row.chat_id,
    user_id: row.telegram_id,
    permissions,
    use_independent_chat_permissions: true
  });
}

async function removeUnverifiedMember(token, row) {
  const member = await telegram(token, 'getChatMember', {
    chat_id: row.chat_id,
    user_id: row.telegram_id
  });
  if (member.status === 'creator' || member.status === 'administrator') {
    await restoreMemberPermissions(token, row);
    return 'admin_exempted';
  }
  await telegram(token, 'banChatMember', {
    chat_id: row.chat_id,
    user_id: row.telegram_id
  });
  await telegram(token, 'unbanChatMember', {
    chat_id: row.chat_id,
    user_id: row.telegram_id,
    only_if_banned: true
  });
  return 'removed';
}

async function updateVerification(row, values, expectedStatus = null) {
  let path = 'nerium_member_verifications?chat_id=eq.' + encodeURIComponent(row.chat_id) +
    '&telegram_id=eq.' + encodeURIComponent(row.telegram_id) +
    '&challenge_token=eq.' + encodeURIComponent(row.challenge_token);
  if (expectedStatus) path += '&status=eq.' + encodeURIComponent(expectedStatus);
  return dbRest(path, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: { ...values, updated_at: new Date().toISOString() }
  });
}

async function deleteWelcomeMessage(token, row) {
  if (!row.welcome_message_id) return;
  try {
    await telegram(token, 'deleteMessage', { chat_id: row.chat_id, message_id: row.welcome_message_id });
  } catch (error) {
    console.warn('[NERIUM WELCOME] No se pudo eliminar el mensaje de bienvenida:', error.message);
  }
}

async function deleteVerificationMessages(token, row) {
  for (const messageId of [row.challenge_message_id, row.welcome_message_id]) {
    if (!messageId) continue;
    try {
      await telegram(token, 'deleteMessage', {
        chat_id: row.chat_id,
        message_id: messageId
      });
    } catch (error) {
      console.warn('[NERIUM WELCOME] No se pudo limpiar un mensaje:', error.message);
    }
  }
}

async function handleNewMember(token, chatId, member, settings) {
  if (!member?.id || member.is_bot) return;
  let memberStatus = null;
  try {
    memberStatus = await telegram(token, 'getChatMember', {
      chat_id: chatId,
      user_id: member.id
    });
  } catch (error) {
    console.warn('[NERIUM WELCOME] No se pudo consultar el nuevo miembro:', error.message);
  }
  const isAdmin = memberStatus?.status === 'creator' || memberStatus?.status === 'administrator';

  let welcomeMessage = null;
  if (settings.welcome_enabled) {
    try {
      welcomeMessage = await sendWelcome(token, chatId, member, settings.welcome_text);
    } catch (error) {
      console.error('[NERIUM WELCOME] No se pudo enviar la bienvenida:', error.message);
    }
  }

  if (!settings.member_verification_enabled || isAdmin) return;
  if (!memberStatus) {
    try {
      await sendStaff(token,
        '⚠️ <b>No se inició el CAPTCHA para un nuevo miembro.</b>\n' +
        'No se pudo consultar su estado en Telegram, así que no se aplicó ninguna restricción. Usuario: <code>' + member.id + '</code>'
      );
    } catch (_) {}
    return;
  }

  let row = null;
  let restricted = false;
  let permissions = null;
  try {
    permissions = await assertMemberVerificationReady(token);
    const challenge = makeChallenge();
    const tokenValue = randomToken();
    const expiresAt = new Date(Date.now() + settings.member_verification_timeout_minutes * 60 * 1000).toISOString();

    const inserted = await dbRest('nerium_member_verifications?on_conflict=chat_id,telegram_id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
      body: {
        chat_id: chatId,
        telegram_id: member.id,
        username: member.username || null,
        first_name: member.first_name || null,
        challenge_token: tokenValue,
        challenge_answer: challenge.answer,
        attempts: 0,
        status: 'pending',
        expires_at: expiresAt,
        welcome_message_id: welcomeMessage?.message_id || null,
        challenge_message_id: null,
        restore_permissions: permissions,
        verified_at: null,
        updated_at: new Date().toISOString()
      }
    });
    row = inserted?.[0] || {
      chat_id: chatId,
      telegram_id: member.id,
      challenge_token: tokenValue,
      restore_permissions: permissions
    };

    await telegram(token, 'restrictChatMember', {
      chat_id: chatId,
      user_id: member.id,
      permissions: RESTRICTED_PERMISSIONS,
      use_independent_chat_permissions: true
    });
    restricted = true;

    const keyboard = {
      inline_keyboard: [
        challenge.choices.slice(0, 2).map(choice => ({
          text: String(choice),
          callback_data: CAPTCHA_PREFIX + tokenValue + ':' + choice
        })),
        challenge.choices.slice(2, 4).map(choice => ({
          text: String(choice),
          callback_data: CAPTCHA_PREFIX + tokenValue + ':' + choice
        }))
      ]
    };
    const challengeMessage = await telegram(token, 'sendMessage', {
      chat_id: chatId,
      text:
        '🧩 <b>Verificación de acceso</b>\n\n' +
        'Para participar en NERIUM, resuelve esta operación:\n\n' +
        '<b>' + challenge.question + ' = ?</b>\n\n' +
        'Pulsa la respuesta correcta. Tienes ' +
        settings.member_verification_timeout_minutes +
        ' minutos y ' + MAX_ATTEMPTS + ' intentos.',
      parse_mode: 'HTML',
      reply_markup: keyboard
    });
    await updateVerification(row, {
      challenge_message_id: challengeMessage.message_id,
      welcome_message_id: welcomeMessage?.message_id || null
    }, 'pending');
    row.challenge_message_id = challengeMessage.message_id;
    row.welcome_message_id = welcomeMessage?.message_id || null;
  } catch (error) {
    let restorationError = null;
    if (restricted && row) {
      try { await restoreMemberPermissions(token, row); } catch (restoreError) {
        restorationError = restoreError;
        console.error('[NERIUM WELCOME] No se pudieron restaurar permisos tras un error:', restoreError.message);
      }
    }
    if (row) {
      try { await updateVerification(row, { status: 'failed' }); } catch (_) {}
    }
    console.error('[NERIUM CAPTCHA] No se pudo iniciar la verificación:', error.message);
    try {
      await sendStaff(token,
        '⚠️ <b>NERIUM CAPTCHA no pudo activarse para un nuevo miembro.</b>\n' +
        'Usuario: <code>' + member.id + '</code>\n' +
        escapeHtml(error.message) +
        (restorationError
          ? '\n⛔ No se pudieron restaurar sus permisos: ' + escapeHtml(restorationError.message) + '. Revisa manualmente al usuario.'
          : '\nSe restauraron los permisos originales del usuario.')
      );
    } catch (_) {}
  }
}

async function handleNewMembers(token, message) {
  if (!message?.chat || String(message.chat.id) !== TG_GROUP) return false;
  const members = Array.isArray(message.new_chat_members) ? message.new_chat_members : [];
  if (!members.length) return false;
  const settings = await getSettings();

  for (const member of members) {
    await handleNewMember(token, message.chat.id, member, settings);
  }

  if (settings.cleanup_service_messages) {
    try {
      await assertBotPermissions(token, { deleteMessages: true });
      await telegram(token, 'deleteMessage', {
        chat_id: message.chat.id,
        message_id: message.message_id
      });
    } catch (error) {
      console.error('[NERIUM WELCOME] No se pudo eliminar el aviso de entrada:', error.message);
      try { await sendStaff(token, '⚠️ No se pudo limpiar un aviso de entrada: ' + escapeHtml(error.message)); } catch (_) {}
    }
  }
  return true;
}

async function handleLeftMember(token, message) {
  if (!message?.chat || String(message.chat.id) !== TG_GROUP || !message.left_chat_member) return false;
  const departedId = message.left_chat_member.id;
  if (departedId) {
    const pendingRows = await dbRest(
      'nerium_member_verifications?select=chat_id,telegram_id,challenge_token,attempts,welcome_message_id,challenge_message_id,restore_permissions' +
      '&chat_id=eq.' + encodeURIComponent(message.chat.id) +
      '&telegram_id=eq.' + encodeURIComponent(departedId) +
      '&status=eq.pending&limit=1'
    );
    if (pendingRows?.[0]) {
      await updateVerification(pendingRows[0], { status: 'expired' }, 'pending');
      await deleteVerificationMessages(token, pendingRows[0]);
    }
  }
  const settings = await getSettings();
  if (!settings.cleanup_service_messages) return true;
  try {
    await assertBotPermissions(token, { deleteMessages: true });
    await telegram(token, 'deleteMessage', {
      chat_id: message.chat.id,
      message_id: message.message_id
    });
  } catch (error) {
    console.error('[NERIUM WELCOME] No se pudo eliminar el aviso de salida:', error.message);
    try { await sendStaff(token, '⚠️ No se pudo limpiar un aviso de salida: ' + escapeHtml(error.message)); } catch (_) {}
  }
  return true;
}

async function answerCallback(token, callbackId, text, showAlert = false) {
  return telegram(token, 'answerCallbackQuery', {
    callback_query_id: callbackId,
    text,
    show_alert: showAlert
  });
}

async function editChallenge(token, row, text) {
  if (!row.challenge_message_id) return;
  try {
    await telegram(token, 'editMessageText', {
      chat_id: row.chat_id,
      message_id: row.challenge_message_id,
      text,
      reply_markup: { inline_keyboard: [] }
    });
  } catch (error) {
    console.warn('[NERIUM CAPTCHA] No se pudo actualizar el mensaje de verificación:', error.message);
  }
}

async function claimVerification(row) {
  const path = 'nerium_member_verifications?chat_id=eq.' + encodeURIComponent(row.chat_id) +
    '&telegram_id=eq.' + encodeURIComponent(row.telegram_id) +
    '&challenge_token=eq.' + encodeURIComponent(row.challenge_token) +
    '&status=eq.pending&attempts=eq.' + encodeURIComponent(row.attempts);
  const rows = await dbRest(path, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: { status: 'processing', updated_at: new Date().toISOString() }
  });
  return rows?.[0] || null;
}

async function handleCaptchaCallback(token, callback) {
  const data = String(callback.data || '');
  const parts = data.split(':');
  const tokenValue = parts[1] || '';
  const selected = Number(parts[2]);
  const message = callback.message;
  const actorId = Number(callback.from?.id);
  if (!tokenValue || !Number.isSafeInteger(selected) || !message?.chat?.id || !actorId) {
    await answerCallback(token, callback.id, 'Verificación no válida.', true);
    return true;
  }
  if (String(message.chat.id) !== TG_GROUP) {
    await answerCallback(token, callback.id, 'Este CAPTCHA no corresponde a NERIUM GROUP.', true);
    return true;
  }

  const rows = await dbRest(
    'nerium_member_verifications?select=chat_id,telegram_id,challenge_token,challenge_answer,attempts,status,expires_at,welcome_message_id,challenge_message_id,restore_permissions' +
    '&chat_id=eq.' + encodeURIComponent(message.chat.id) +
    '&telegram_id=eq.' + encodeURIComponent(actorId) +
    '&challenge_token=eq.' + encodeURIComponent(tokenValue) +
    '&status=eq.pending&limit=1'
  );
  const row = rows?.[0];
  if (!row || Number(row.challenge_message_id) !== Number(message.message_id)) {
    await answerCallback(token, callback.id, 'Esta verificación ya no está pendiente o no te pertenece.', true);
    return true;
  }

  if (Date.parse(row.expires_at) <= Date.now()) {
    const claimed = await claimVerification(row);
    if (!claimed) {
      await answerCallback(token, callback.id, 'La verificación ya se está procesando.', true);
      return true;
    }
    try {
      const outcome = await removeUnverifiedMember(token, claimed);
      await updateVerification(claimed, { status: 'expired' }, 'processing');
      await editChallenge(token, claimed, outcome === 'admin_exempted'
        ? 'ℹ️ La verificación ha caducado, pero los administradores están exentos.'
        : '⌛ El tiempo de verificación ha terminado. Puedes volver a entrar e intentarlo de nuevo.');
      await deleteWelcomeMessage(token, claimed);
    } catch (error) {
      await updateVerification(claimed, { status: 'failed' }, 'processing');
      try { await sendStaff(token, '⚠️ No se pudo retirar a un miembro cuya verificación había caducado: ' + escapeHtml(error.message)); } catch (_) {}
    }
    await answerCallback(token, callback.id, 'El tiempo de verificación ha terminado.', true);
    return true;
  }

  if (selected !== Number(row.challenge_answer)) {
    const nextAttempts = Number(row.attempts || 0) + 1;
    if (nextAttempts >= MAX_ATTEMPTS) {
      const claimed = await claimVerification(row);
      if (!claimed) {
        await answerCallback(token, callback.id, 'La verificación ya se está procesando.', true);
        return true;
      }
      try {
        const outcome = await removeUnverifiedMember(token, claimed);
        await updateVerification(claimed, { status: outcome === 'admin_exempted' ? 'verified' : 'kicked' }, 'processing');
        await editChallenge(token, claimed, outcome === 'admin_exempted'
          ? 'ℹ️ Los administradores están exentos de esta verificación.'
          : '⛔ Has agotado los intentos. Has sido retirado del grupo; puedes volver a entrar para intentarlo de nuevo.');
        await deleteWelcomeMessage(token, claimed);
      } catch (error) {
        await updateVerification(claimed, { status: 'failed' }, 'processing');
        try { await sendStaff(token, '⚠️ No se pudo retirar a un miembro tras agotar los intentos del CAPTCHA: ' + escapeHtml(error.message)); } catch (_) {}
      }
      await answerCallback(token, callback.id, 'Has agotado los intentos de verificación.', true);
      return true;
    }

    const changed = await dbRest(
      'nerium_member_verifications?chat_id=eq.' + encodeURIComponent(row.chat_id) +
      '&telegram_id=eq.' + encodeURIComponent(row.telegram_id) +
      '&challenge_token=eq.' + encodeURIComponent(row.challenge_token) +
      '&status=eq.pending&attempts=eq.' + encodeURIComponent(row.attempts),
      {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: { attempts: nextAttempts, updated_at: new Date().toISOString() }
      }
    );
    await answerCallback(token, callback.id, changed?.length
      ? 'Respuesta incorrecta. Te quedan ' + (MAX_ATTEMPTS - nextAttempts) + ' intentos.'
      : 'La verificación ya se está procesando.', true);
    return true;
  }

  const claimed = await claimVerification(row);
  if (!claimed) {
    await answerCallback(token, callback.id, 'La verificación ya se está procesando.', true);
    return true;
  }
  try {
    await restoreMemberPermissions(token, claimed);
    await updateVerification(claimed, {
      status: 'verified',
      verified_at: new Date().toISOString()
    }, 'processing');
    await editChallenge(token, claimed, '✅ Verificación completada. ¡Ya puedes participar en NERIUM!');
    await answerCallback(token, callback.id, '✅ ¡Verificación completada!');
  } catch (error) {
    await updateVerification(claimed, { status: 'pending' }, 'processing');
    await answerCallback(token, callback.id, 'No se pudo completar la verificación. Inténtalo de nuevo.', true);
    try { await sendStaff(token, '⚠️ Error al restaurar los permisos de un miembro verificado: ' + escapeHtml(error.message)); } catch (_) {}
  }
  return true;
}

async function handleWelcomeMenuCallback(token, callback) {
  const message = callback.message;
  if (!message?.chat?.id) {
    await answerCallback(token, callback.id, 'Mensaje no disponible.', true);
    return true;
  }
  const isCommunityMenu = String(message.chat.id) === TG_GROUP;
  const isStaffPreview = String(message.chat.id) === STAFF_GROUP_ID &&
    Number(message.message_thread_id) === STAFF_TOPIC_ID;
  if (!isCommunityMenu && !isStaffPreview) {
    await answerCallback(token, callback.id, 'Este menú pertenece a NERIUM GROUP.', true);
    return true;
  }

  const data = String(callback.data || '').slice(MENU_PREFIX.length);
  const parts = data.split(':');
  const actorId = Number(callback.from?.id) || 0;
  const action = parts[0];

  // Primera pulsación: crea un único mensaje de ayuda para quien ha pulsado.
  // Las siguientes opciones editan ese mensaje, sin alterar la bienvenida común.
  if (action === 'open' || action === 'search') {
    const page = action === 'search' ? 'guide' : (parts[1] || 'guide');
    const view = welcomeMenuPage(page, actorId);
    if (!view) {
      await answerCallback(token, callback.id, 'Esta opción no está disponible.', true);
      return true;
    }
    await answerCallback(token, callback.id, 'Abriendo ' + ({
      guide: 'la guía de búsqueda',
      sections: 'las secciones',
      orders: 'cómo pedir',
      notices: 'los avisos',
      staff: 'las oportunidades para colaborar con STAFF',
      games: 'el menú de juegos',
      rules: 'las normas'
    }[page] || 'la opción') + '.');
    await telegram(token, 'sendMessage', {
      chat_id: message.chat.id,
      ...(message.message_thread_id ? { message_thread_id: message.message_thread_id } : {}),
      reply_to_message_id: message.message_id,
      allow_sending_without_reply: true,
      text: view.text,
      parse_mode: 'HTML',
      reply_markup: { inline_keyboard: view.keyboard },
      disable_web_page_preview: true
    });
    return true;
  }

  if (action === 'user') {
    const subAction = parts[1];
    const ownerId = Number(subAction === 'page' ? parts[3] : parts[2]) || 0;
    if (!ownerId || ownerId !== actorId) {
      await answerCallback(token, callback.id, 'Este menú lo está consultando otro miembro. Abre el menú de bienvenida para crear el tuyo.', true);
      return true;
    }

    if (subAction === 'home') {
      await answerCallback(token, callback.id, 'Menú de opciones.');
      try {
        await telegram(token, 'editMessageText', {
          chat_id: message.chat.id,
          message_id: message.message_id,
          text: '<b>📚 EXPLORA NERIUM</b>\\n\\nSelecciona otra opción para consultar la información de la comunidad.',
          parse_mode: 'HTML',
          reply_markup: userHomeKeyboard(ownerId),
          disable_web_page_preview: true
        });
      } catch (error) {
        if (!/message is not modified/i.test(error.message)) throw error;
      }
      return true;
    }

    if (subAction === 'page') {
      const page = parts[2];
      const view = welcomeMenuPage(page, ownerId);
      if (!view) {
        await answerCallback(token, callback.id, 'Esta opción no está disponible.', true);
        return true;
      }
      await answerCallback(token, callback.id, 'Abriendo ' + ({
        guide: 'la guía de búsqueda',
        sections: 'las secciones',
        orders: 'cómo pedir',
        notices: 'los avisos',
        staff: 'las oportunidades para colaborar con STAFF',
        games: 'el menú de juegos',
        rules: 'las normas'
      }[page] || 'la opción') + '.');
      try {
        await telegram(token, 'editMessageText', {
          chat_id: message.chat.id,
          message_id: message.message_id,
          text: view.text,
          parse_mode: 'HTML',
          reply_markup: { inline_keyboard: view.keyboard },
          disable_web_page_preview: true
        });
      } catch (error) {
        if (!/message is not modified/i.test(error.message)) throw error;
      }
      return true;
    }
  }

  await answerCallback(token, callback.id, 'Esta opción no está disponible.', true);
  return true;
}

async function processExpiredMemberVerifications(options = {}) {
  const token = options.token || process.env.TG_TOKEN;
  if (!TG_GROUP) return { expired: 0, failed: 0 };
  const now = new Date().toISOString();
  const rows = await dbRest(
    'nerium_member_verifications?select=chat_id,telegram_id,challenge_token,attempts,status,expires_at,welcome_message_id,challenge_message_id,restore_permissions' +
    '&chat_id=eq.' + encodeURIComponent(TG_GROUP) +
    '&status=eq.pending&expires_at=lte.' + encodeURIComponent(now) +
    '&limit=100'
  );
  let expired = 0;
  let failed = 0;
  for (const row of rows || []) {
    const claimed = await claimVerification(row);
    if (!claimed) continue;
    try {
      const outcome = await removeUnverifiedMember(token, claimed);
      await updateVerification(claimed, { status: outcome === 'admin_exempted' ? 'verified' : 'expired' }, 'processing');
      await deleteVerificationMessages(token, claimed);
      expired += 1;
    } catch (error) {
      failed += 1;
      await updateVerification(claimed, { status: 'failed' }, 'processing');
      console.error('[NERIUM CAPTCHA] No se pudo procesar una verificación caducada:', error.message);
    }
  }
  if (expired || failed) {
    try {
      await sendStaff(token,
        '🧩 <b>NERIUM CAPTCHA · revisión automática</b>\n' +
        'Verificaciones caducadas procesadas: <b>' + expired + '</b>\n' +
        'Errores que requieren revisión: <b>' + failed + '</b>'
      );
    } catch (error) {
      console.error('[NERIUM CAPTCHA] No se pudo informar a STAFF:', error.message);
    }
  }
  return { expired, failed };
}

function isTelegramMemberPresent(member) {
  if (!member) return false;
  if (['creator', 'administrator', 'member'].includes(member.status)) return true;
  return member.status === 'restricted' && member.is_member === true;
}

async function handleChatMemberUpdate(token, update) {
  const event = update?.chat_member;
  const chat = event?.chat;
  const previous = event?.old_chat_member;
  const current = event?.new_chat_member;
  const member = current?.user;
  if (!chat || String(chat.id) !== TG_GROUP || !member?.id || member.is_bot) return false;

  const wasMember = isTelegramMemberPresent(previous);
  const isMember = isTelegramMemberPresent(current);
  if (!wasMember && isMember) {
    const settings = await getSettings();
    await handleNewMember(token, chat.id, member, settings);
    return true;
  }

  if (wasMember && !isMember) {
    const pendingRows = await dbRest(
      'nerium_member_verifications?select=chat_id,telegram_id,challenge_token,attempts,welcome_message_id,challenge_message_id,restore_permissions' +
      '&chat_id=eq.' + encodeURIComponent(chat.id) +
      '&telegram_id=eq.' + encodeURIComponent(member.id) +
      '&status=eq.pending&limit=1'
    );
    if (pendingRows?.[0]) {
      await updateVerification(pendingRows[0], { status: 'expired' }, 'pending');
      await deleteVerificationMessages(token, pendingRows[0]);
    }
    return true;
  }
  return false;
}

async function handleWelcomeVerificationUpdate(update, options = {}) {
  const token = options.token || process.env.TG_TOKEN;
  const callback = update?.callback_query;
  if (callback && String(callback.data || '').startsWith(CAPTCHA_PREFIX)) {
    try {
      return await handleCaptchaCallback(token, callback);
    } catch (error) {
      console.error('[NERIUM CAPTCHA] Error procesando callback:', error.message);
      try { await answerCallback(token, callback.id, 'No se pudo procesar la verificación. Inténtalo de nuevo.', true); } catch (_) {}
      return true;
    }
  }
  if (callback && String(callback.data || '').startsWith(MENU_PREFIX)) {
    try {
      await handleWelcomeMenuCallback(token, callback);
    } catch (error) {
      console.error('[NERIUM WELCOME] Error procesando menú:', error.message);
    }
    return true;
  }

  // Las altas se procesan mediante chat_member, que también llega cuando Telegram
  // oculta los mensajes de servicio «se unió al grupo». Así evitamos duplicar
  // bienvenidas/CAPTCHA cuando Telegram también genera new_chat_members.
  if (update?.chat_member) {
    try {
      return await handleChatMemberUpdate(token, update);
    } catch (error) {
      console.error('[NERIUM WELCOME] Error procesando cambio de miembro:', error.message);
      try { await sendStaff(token, '⚠️ Error procesando una incorporación: ' + escapeHtml(error.message)); } catch (_) {}
      return true;
    }
  }

  const message = update?.message;
  if (message?.left_chat_member) {
    try { return await handleLeftMember(token, message); }
    catch (error) {
      console.error('[NERIUM WELCOME] Error procesando salida:', error.message);
      return true;
    }
  }
  return false;
}

module.exports = {
  handleWelcomeVerificationUpdate,
  processExpiredMemberVerifications,
  assertBotPermissions,
  assertMemberVerificationReady,
  DEFAULT_WELCOME_TEXT
};
