'use strict';

const { dbRest } = require('./db.cjs');
const { assertBotPermissions, assertMemberVerificationReady, DEFAULT_WELCOME_TEXT } = require('./welcome-verification.cjs');

const STAFF_GROUP_ID = String(process.env.TG_STAFF_GROUP_ID || '-1003826009296');
const STAFF_TOPIC_ID = Number(process.env.TG_STAFF_TOPIC_ID || 19003);
const TARGET_GROUP_ID = Number(process.env.TG_GROUP || 0);
const PANEL_PREFIX = 'nerium_admin:';

const SECTIONS = Object.freeze({
  moderation: {
    title: '🛡️ Moderación',
    description: 'Advertencias, silencios temporales, expulsiones, bloqueos y desbloqueos del grupo.',
    status: 'Operativa · requiere confirmación'
  },
  whitelist: {
    title: '🔗 Lista blanca',
    description: 'Dominios autorizados y protección opcional de enlaces no incluidos en la lista.',
    status: 'Operativa · protección desactivada por defecto'
  },
  filters: {
    title: '⚙️ Filtros automáticos',
    description: 'Aquí se crearán, editarán, activarán y desactivarán las frases y respuestas automáticas.',
    status: 'En preparación'
  },
  welcome: {
    title: '👋 Bienvenida y verificación',
    description: 'Texto de bienvenida editable, menú interactivo, CAPTCHA configurable y limpieza de avisos de entrada y salida.',
    status: 'Operativa · configurable desde STAFF'
  },
  reports: {
    title: '🚨 Reportes',
    description: 'Aquí se revisarán las denuncias recibidas. Denunciar no aplicará una sanción automática.',
    status: 'En preparación'
  },
  guide: {
    title: '📚 Guía y normas',
    description: 'Aquí se editarán la guía de búsqueda, el índice de secciones, los pedidos y las normas públicas.',
    status: 'En preparación'
  },
  staff: {
    title: '👥 Solicitudes STAFF',
    description: 'Aquí se gestionarán las solicitudes de colaboración y se registrarán las decisiones del equipo.',
    status: 'En preparación'
  },
  stats: {
    title: '📊 Estadísticas',
    description: 'Aquí se mostrarán datos agregados de actividad, verificaciones, filtros, reportes y sanciones.',
    status: 'En preparación'
  },
  audit: {
    title: '📜 Registro de acciones',
    description: 'Aquí quedará constancia de quién realizó cada acción administrativa, cuándo, por qué y con qué resultado.',
    status: 'Consulta disponible para moderación y whitelist'
  },
  settings: {
    title: '🔧 Configuración',
    description: 'Aquí se gestionarán los umbrales aprobados de advertencias, antiflood y protección contra raids.',
    status: 'En preparación'
  }
});

const INPUT_PROMPTS = Object.freeze({
  warn: 'Escribe el ID numérico de Telegram y, después, el motivo. Ejemplo: <code>123456789 Publicidad repetida</code>',
  mute: 'Escribe el ID numérico, los minutos (1–10080) y el motivo. Ejemplo: <code>123456789 60 Flood</code>',
  kick: 'Escribe el ID numérico de Telegram y el motivo. La expulsión permitirá que el usuario vuelva a entrar.',
  ban: 'Escribe el ID numérico de Telegram y el motivo. El bloqueo será permanente hasta que STAFF lo retire.',
  unmute: 'Escribe el ID numérico de Telegram y el motivo del desbloqueo de escritura.',
  unban: 'Escribe el ID numérico de Telegram y el motivo del desbloqueo.',
  whitelist_add: 'Pega únicamente la URL completa del sitio. Se autorizarán todas sus rutas, incluidas /flor y /mascota. Ejemplo: <code>https://nerium-juegos-dbed3.web.app</code>',
  whitelist_remove: 'Pega la URL completa o el dominio del sitio que quieres retirar. La ruta se ignorará. Ejemplo: <code>https://nerium-juegos-dbed3.web.app/flor</code>',
  welcome_text: 'Escribe el nuevo texto de bienvenida (máximo 3500 caracteres). Puedes usar {mention}, {first_name}, {username} y {user_id}.'
});

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"]/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'
  })[char]);
}

function isTargetStaffTopic(message) {
  return Boolean(
    message &&
    String(message.chat?.id) === STAFF_GROUP_ID &&
    Number(message.message_thread_id || 0) === STAFF_TOPIC_ID
  );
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

async function isStaffTelegramAdmin(token, userId) {
  if (!userId) return false;
  const member = await telegram(token, 'getChatMember', {
    chat_id: STAFF_GROUP_ID,
    user_id: userId
  });
  return member.status === 'creator' || member.status === 'administrator';
}

async function sendStaff(token, text, extra = {}) {
  return telegram(token, 'sendMessage', {
    chat_id: STAFF_GROUP_ID,
    message_thread_id: STAFF_TOPIC_ID,
    text,
    parse_mode: 'HTML',
    ...extra
  });
}

function homeKeyboard() {
  const entries = Object.entries(SECTIONS);
  const rows = [];
  for (let index = 0; index < entries.length; index += 2) {
    rows.push(entries.slice(index, index + 2).map(([key, section]) => ({
      text: section.title,
      callback_data: PANEL_PREFIX + 'section:' + key
    })));
  }
  return { inline_keyboard: rows };
}

function sectionKeyboard(key) {
  if (key === 'moderation') {
    return {
      inline_keyboard: [
        [
          { text: '⚠️ Advertir', callback_data: PANEL_PREFIX + 'input:warn' },
          { text: '🔇 Silenciar', callback_data: PANEL_PREFIX + 'input:mute' }
        ],
        [
          { text: '👢 Expulsar', callback_data: PANEL_PREFIX + 'input:kick' },
          { text: '⛔ Bloquear', callback_data: PANEL_PREFIX + 'input:ban' }
        ],
        [
          { text: '🔊 Quitar silencio', callback_data: PANEL_PREFIX + 'input:unmute' },
          { text: '♻️ Desbloquear', callback_data: PANEL_PREFIX + 'input:unban' }
        ],
        [{ text: '📜 Últimas acciones', callback_data: PANEL_PREFIX + 'history' }],
        [{ text: '⬅️ Volver al panel', callback_data: PANEL_PREFIX + 'home' }]
      ]
    };
  }
  if (key === 'welcome') {
    return {
      inline_keyboard: [
        [
          { text: '✏️ Editar bienvenida', callback_data: PANEL_PREFIX + 'welcome:edit' },
          { text: '👁️ Vista previa', callback_data: PANEL_PREFIX + 'welcome:preview' }
        ],
        [{ text: '👋 Activar / desactivar bienvenida', callback_data: PANEL_PREFIX + 'welcome:toggle' }],
        [{ text: '🧩 Activar / desactivar CAPTCHA', callback_data: PANEL_PREFIX + 'welcome:verification' }],
        [{ text: '⏱️ Tiempo de verificación', callback_data: PANEL_PREFIX + 'welcome:timeout' }],
        [{ text: '🧹 Limpiar avisos de entrada y salida', callback_data: PANEL_PREFIX + 'welcome:cleanup' }],
        [{ text: '⬅️ Volver al panel', callback_data: PANEL_PREFIX + 'home' }]
      ]
    };
  }
  if (key === 'whitelist') {
    return {
      inline_keyboard: [
        [
          { text: '➕ Añadir dominio', callback_data: PANEL_PREFIX + 'input:whitelist_add' },
          { text: '➖ Retirar dominio', callback_data: PANEL_PREFIX + 'input:whitelist_remove' }
        ],
        [{ text: '📋 Ver lista blanca', callback_data: PANEL_PREFIX + 'whitelist:list' }],
        [{ text: '🛡️ Activar / desactivar protección', callback_data: PANEL_PREFIX + 'whitelist:toggle' }],
        [{ text: '⬅️ Volver al panel', callback_data: PANEL_PREFIX + 'home' }]
      ]
    };
  }
  return {
    inline_keyboard: [[{
      text: '⬅️ Volver al panel',
      callback_data: PANEL_PREFIX + 'home'
    }]]
  };
}

function homeText() {
  return [
    '🐉 <b>NERIUM ADMIN</b>',
    '<b>Panel de control</b>',
    '',
    'Selecciona el área que quieres gestionar.',
    '',
    '🔐 Acceso restringido a administradores de Telegram de NERIUM STAFF.',
    '📍 Grupo STAFF · Tema ' + STAFF_TOPIC_ID,
    '',
    '<i>Moderación, lista blanca y bienvenida ya disponen de controles operativos. El CAPTCHA y la limpieza se activan de forma independiente desde STAFF.</i>'
  ].join('\n');
}

async function getLinkProtectionEnabled() {
  const rows = await dbRest('nerium_admin_settings?select=value&key=eq.link_protection_enabled&limit=1');
  const value = rows?.[0]?.value;
  return value === true || value === 'true';
}

async function getAdminSetting(key, fallback) {
  const rows = await dbRest('nerium_admin_settings?select=value&key=eq.' + encodeURIComponent(key) + '&limit=1');
  return rows?.[0]?.value ?? fallback;
}

async function sectionText(key) {
  const section = SECTIONS[key];
  if (!section) return 'Apartado no válido.';
  const lines = [
    '<b>' + section.title + '</b>',
    '',
    section.description,
    '',
    '<b>Estado:</b> ' + section.status
  ];
  if (key === 'moderation') {
    lines.push(
      '',
      '• Advertencias registradas en auditoría y notificadas por privado cuando Telegram lo permite.',
      '• Silencios temporales de hasta 7 días.',
      '• Expulsión reversible, bloqueo permanente y desbloqueo.',
      '• Cada operación requiere una segunda confirmación.',
      '',
      '<i>Las acciones se aplican en el grupo principal configurado en TG_GROUP.</i>'
    );
  } else if (key === 'whitelist') {
    const enabled = await getLinkProtectionEnabled();
    const domains = await dbRest('nerium_link_whitelist?select=domain&order=domain.asc&limit=100');
    lines.push(
      '',
      '<b>Protección de enlaces:</b> ' + (enabled ? '🟢 ACTIVADA' : '⚪ DESACTIVADA'),
      '<b>Dominios autorizados:</b> ' + (domains?.length || 0),
      '',
      '<i>La lista empieza vacía. Si activas la protección sin añadir dominios, todos los enlaces de usuarios no administradores se eliminarán del grupo principal. Añade primero las fuentes autorizadas.</i>'
    );
  } else if (key === 'welcome') {
    const welcomeEnabled = await getAdminSetting('welcome_enabled', true);
    const verificationEnabled = await getAdminSetting('member_verification_enabled', false);
    const timeout = await getAdminSetting('member_verification_timeout_minutes', 5);
    const cleanupEnabled = await getAdminSetting('cleanup_service_messages', false);
    lines.push(
      '',
      '<b>Mensaje de bienvenida:</b> ' + (welcomeEnabled === true ? '🟢 Activado' : '⚪ Desactivado'),
      '<b>CAPTCHA:</b> ' + (verificationEnabled === true ? '🟢 Activado' : '⚪ Desactivado'),
      '<b>Tiempo para verificar:</b> ' + Number(timeout || 5) + ' minutos',
      '<b>Limpieza de avisos:</b> ' + (cleanupEnabled === true ? '🟢 Activada' : '⚪ Desactivada'),
      '',
      '<i>El CAPTCHA restringe temporalmente los permisos de los nuevos miembros, ofrece tres intentos y retira a quien no verifique dentro del plazo. Para activarlo, el bot necesita permiso de administrador para restringir usuarios.</i>',
      '<i>La limpieza requiere permiso para eliminar mensajes.</i>',
      '<i>Al desactivar el CAPTCHA, las nuevas incorporaciones dejan de pasar la prueba; quienes ya estén pendientes conservan su proceso hasta verificar o caducar.</i>'
    );
  } else if (key === 'audit') {
    lines.push('', 'Consulta las últimas operaciones desde Moderación → Últimas acciones.');
  } else {
    lines.push('', '<i>Este apartado se habilitará en una siguiente fase.</i>');
  }
  return lines.join('\n');
}

async function showHome(token, chatId, messageId) {
  const payload = {
    chat_id: chatId,
    text: homeText(),
    parse_mode: 'HTML',
    reply_markup: homeKeyboard()
  };
  if (messageId) {
    payload.message_id = messageId;
    return telegram(token, 'editMessageText', payload);
  }
  payload.message_thread_id = STAFF_TOPIC_ID;
  return telegram(token, 'sendMessage', payload);
}

async function answerCallback(token, callbackQueryId, text, showAlert = false) {
  return telegram(token, 'answerCallbackQuery', {
    callback_query_id: callbackQueryId,
    text,
    show_alert: showAlert
  });
}

async function createPendingAction(actorId, action, values = {}) {
  const rows = await dbRest('nerium_admin_pending_actions', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({
      actor_telegram_id: actorId,
      action,
      target_telegram_id: values.target_telegram_id || null,
      domain: values.domain || null,
      reason: values.reason || null,
      parameters: values.parameters || {}
    })
  });
  if (!Array.isArray(rows) || !rows[0]?.id) throw new Error('No se pudo crear la acción pendiente.');
  return rows[0];
}

async function patchPending(id, actorId, values) {
  return dbRest(
    'nerium_admin_pending_actions?id=eq.' + encodeURIComponent(id) +
      '&actor_telegram_id=eq.' + encodeURIComponent(actorId) +
      '&status=eq.pending',
    {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ ...values, updated_at: new Date().toISOString() })
    }
  );
}

async function startInput(token, actorId, kind) {
  if (!INPUT_PROMPTS[kind]) throw new Error('Tipo de acción no permitido.');
  const pending = await createPendingAction(actorId, 'input', { parameters: { kind } });
  try {
    const prompt = await sendStaff(
      token,
      '<b>NERIUM ADMIN · ' + escapeHtml(kind.replace(/_/g, ' ').toUpperCase()) + '</b>\n\n' +
        INPUT_PROMPTS[kind] +
        '\n\n<i>Responde directamente a este mensaje. La operación no se ejecutará hasta que confirmes el resumen.</i>',
      {
        reply_markup: {
          force_reply: true,
          selective: true,
          input_field_placeholder: kind === 'welcome_text' ? 'Texto de bienvenida' : 'ID / dominio y motivo'
        }
      }
    );
    await patchPending(pending.id, actorId, {
      parameters: { kind, prompt_message_id: prompt.message_id }
    });
  } catch (error) {
    await dbRest('nerium_admin_pending_actions?id=eq.' + encodeURIComponent(pending.id), {
      method: 'DELETE'
    });
    throw error;
  }
}

function normalizeDomain(value) {
  const input = String(value || '').trim();
  if (!input || input.length > 2048 || /\s/.test(input)) {
    throw new Error('Pega una URL completa válida, por ejemplo https://example.com/flor.');
  }

  let hostname;
  try {
    const hasProtocol = /^[a-z][a-z0-9+.-]*:\/\//i.test(input);
    const parsed = new URL(hasProtocol ? input : 'https://' + input);
    if (!['http:', 'https:'].includes(parsed.protocol) ||
        parsed.username || parsed.password || parsed.port) {
      throw new Error('Formato no válido.');
    }
    // Guardamos solo el host: así se autorizan todas las rutas del mismo sitio
    // (/flor, /mascota, etc.), independientemente de la ruta pegada.
    hostname = parsed.hostname.toLowerCase().replace(/\.$/, '');
  } catch (_) {
    throw new Error('Enlace no válido. Usa una URL http(s), por ejemplo https://example.com/flor.');
  }

  if (!hostname.includes('.') || hostname.length > 253 ||
      !/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(hostname)) {
    throw new Error('La URL debe contener un nombre de sitio válido, como https://example.com.');
  }
  return hostname;
}

function parseInput(kind, text) {
  const value = String(text || '').trim();
  if (kind === 'welcome_text') {
    if (!value || value.length > 3500) throw new Error('El texto de bienvenida debe tener entre 1 y 3500 caracteres.');
    return { value };
  }
  if (!value || value.length > 1000) throw new Error('La respuesta está vacía o es demasiado larga.');
  const parts = value.split(/\s+/);
  if (kind.startsWith('whitelist_')) {
    const domain = normalizeDomain(parts.shift());
    // El alta la ejecutan exclusivamente administradores verificados de STAFF.
    // La URL es suficiente; el motivo queda como dato opcional.
    const reason = parts.join(' ').trim().slice(0, 500) || null;
    return { domain, reason };
  }
  const id = Number(parts.shift());
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error('El primer dato debe ser un ID numérico de Telegram válido.');
  if (kind === 'mute') {
    let duration = 60;
    if (parts[0] && /^\d+$/.test(parts[0])) duration = Number(parts.shift());
    if (!Number.isSafeInteger(duration) || duration < 1 || duration > 10080) {
      throw new Error('El silencio debe durar entre 1 y 10080 minutos.');
    }
    const reason = parts.join(' ').trim().slice(0, 500) || 'Sin motivo especificado';
    return { target_telegram_id: id, reason, parameters: { duration_minutes: duration } };
  }
  const reason = parts.join(' ').trim().slice(0, 500) || 'Sin motivo especificado';
  return { target_telegram_id: id, reason };
}

function confirmKeyboard(id) {
  return {
    inline_keyboard: [[
      { text: '✅ Confirmar operación', callback_data: PANEL_PREFIX + 'confirm:' + id, style: 'success' },
      { text: '✖️ Cancelar', callback_data: PANEL_PREFIX + 'cancel:' + id, style: 'danger' }
    ]]
  };
}

async function handleInputReply(token, message) {
  if (!isTargetStaffTopic(message) || !message.from?.id || !message.reply_to_message?.message_id) return false;
  const pendingRows = await dbRest(
    'nerium_admin_pending_actions?select=id,action,parameters,expires_at&actor_telegram_id=eq.' +
      encodeURIComponent(message.from.id) + '&status=eq.pending&order=created_at.desc&limit=10'
  );
  const pending = (pendingRows || []).find(row =>
    row.action === 'input' &&
    Number(row.parameters?.prompt_message_id) === Number(message.reply_to_message.message_id) &&
    Date.parse(row.expires_at) > Date.now()
  );
  if (!pending) return false;
  if (!(await isStaffTelegramAdmin(token, message.from.id))) {
    await sendStaff(token, '⛔ Tu permiso administrativo ha cambiado. Inicia una nueva solicitud si todavía tienes acceso.');
    return true;
  }

  const kind = pending.parameters?.kind;
  try {
    const parsed = parseInput(kind, message.text || '');
    const changed = await patchPending(pending.id, message.from.id, {
      action: kind === 'welcome_text' ? 'set_community_setting' : kind,
      target_telegram_id: parsed.target_telegram_id || null,
      domain: parsed.domain || null,
      reason: parsed.reason || null,
      parameters: kind === 'welcome_text'
        ? { key: 'welcome_text', value: parsed.value }
        : (parsed.parameters || {})
    });
    if (!changed?.length) {
      await sendStaff(token, '⌛ Esta solicitud ya no está pendiente. Abre de nuevo el apartado para iniciar otra.');
      return true;
    }

    const summary = kind === 'welcome_text'
      ? '<b>Nuevo texto de bienvenida:</b>\n' + escapeHtml(parsed.value.slice(0, 500)) + (parsed.value.length > 500 ? '…' : '')
      : kind.startsWith('whitelist_')
        ? '<b>Dominio:</b> ' + escapeHtml(parsed.domain)
        : '<b>Usuario:</b> <code>' + parsed.target_telegram_id + '</code>';
    const details = [
      '<b>NERIUM ADMIN · CONFIRMACIÓN</b>',
      '',
      '<b>Operación:</b> ' + escapeHtml(kind.replace(/_/g, ' ').toUpperCase()),
      summary,
      parsed.parameters?.duration_minutes ? '<b>Duración:</b> ' + parsed.parameters.duration_minutes + ' minutos' : '',
      kind.startsWith('whitelist_') ? '' : '<b>Motivo:</b> ' + escapeHtml(parsed.reason || 'Sin motivo'),
      '',
      '<i>Comprueba los datos antes de confirmar. La operación solo se ejecutará al pulsar el botón verde.</i>'
    ].filter(Boolean).join('\n');
    await sendStaff(token, details, { reply_markup: confirmKeyboard(pending.id) });
  } catch (error) {
    await sendStaff(token, '⚠️ ' + escapeHtml(error.message) + '\n\nResponde de nuevo al mensaje de solicitud con los datos corregidos.');
  }
  return true;
}

async function writeAudit(actorId, action, status, details = {}) {
  return dbRest('nerium_admin_audit', {
    method: 'POST',
    body: JSON.stringify({
      chat_id: TARGET_GROUP_ID,
      actor_telegram_id: actorId || 0,
      target_telegram_id: details.target_telegram_id || null,
      action,
      status,
      reason: details.reason || null,
      details
    })
  });
}

async function executeModeration(token, pending) {
  const action = pending.action;
  const target = Number(pending.target_telegram_id);
  const reason = pending.reason || 'Sin motivo especificado';
  if (!Number.isSafeInteger(target) || target <= 0) throw new Error('El ID del usuario no es válido.');
  if (!TARGET_GROUP_ID) throw new Error('Falta TG_GROUP: no se ha configurado el grupo que recibirá la moderación.');

  if (action === 'warn') {
    let notified = false;
    let notificationError = null;
    try {
      await telegram(token, 'sendMessage', {
        chat_id: target,
        text: '⚠️ Aviso de moderación de NERIUM COMMUNITY.\nMotivo: ' + reason +
          '\nSi necesitas aclaraciones, contacta con el equipo STAFF.'
      });
      notified = true;
    } catch (error) {
      notificationError = error.message;
    }
    return { action, target_telegram_id: target, reason, notified, notificationError };
  }

  if (action === 'mute') {
    const minutes = Math.max(1, Math.min(10080, Number(pending.parameters?.duration_minutes) || 60));
    const untilDate = Math.floor(Date.now() / 1000) + minutes * 60;
    await telegram(token, 'restrictChatMember', {
      chat_id: TARGET_GROUP_ID,
      user_id: target,
      until_date: untilDate,
      use_independent_chat_permissions: true,
      permissions: { can_send_messages: false }
    });
    return { action, target_telegram_id: target, reason, duration_minutes: minutes, until_date: untilDate };
  }

  if (action === 'unmute') {
    const chat = await telegram(token, 'getChat', { chat_id: TARGET_GROUP_ID });
    const permissions = chat.permissions && typeof chat.permissions === 'object'
      ? chat.permissions
      : { can_send_messages: true };
    await telegram(token, 'restrictChatMember', {
      chat_id: TARGET_GROUP_ID,
      user_id: target,
      permissions,
      use_independent_chat_permissions: true
    });
    return { action, target_telegram_id: target, reason };
  }

  if (action === 'kick') {
    await telegram(token, 'banChatMember', { chat_id: TARGET_GROUP_ID, user_id: target });
    await telegram(token, 'unbanChatMember', { chat_id: TARGET_GROUP_ID, user_id: target, only_if_banned: true });
    return { action, target_telegram_id: target, reason, can_rejoin: true };
  }

  if (action === 'ban') {
    await telegram(token, 'banChatMember', { chat_id: TARGET_GROUP_ID, user_id: target });
    return { action, target_telegram_id: target, reason, permanent: true };
  }

  if (action === 'unban') {
    await telegram(token, 'unbanChatMember', { chat_id: TARGET_GROUP_ID, user_id: target, only_if_banned: true });
    return { action, target_telegram_id: target, reason };
  }

  throw new Error('Operación de moderación no reconocida.');
}

async function executePendingAction(token, pending) {
  if (pending.action === 'set_community_setting') {
    const key = pending.parameters?.key;
    const value = pending.parameters?.value;
    const allowedKeys = ['welcome_enabled', 'welcome_text', 'member_verification_enabled', 'member_verification_timeout_minutes', 'cleanup_service_messages'];
    if (!allowedKeys.includes(key)) throw new Error('Ajuste de comunidad no permitido.');
    if (key === 'welcome_text' && (typeof value !== 'string' || !value.trim() || value.length > 3500)) throw new Error('El texto de bienvenida no es válido.');
    if (key === 'member_verification_timeout_minutes' && ![1, 2, 3, 5, 10, 15].includes(Number(value))) throw new Error('El tiempo de verificación no es válido.');
    if (key === 'member_verification_enabled' && value === true) await assertMemberVerificationReady(token);
    if (key === 'cleanup_service_messages' && value === true) await assertBotPermissions(token, { deleteMessages: true });
    await dbRest('nerium_admin_settings?on_conflict=key', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
      body: { key, value, updated_by: pending.actor_telegram_id, updated_at: new Date().toISOString() }
    });
    await writeAudit(pending.actor_telegram_id, 'community_setting_updated', 'success', { setting: key, value });
    return 'Configuración actualizada: ' + key + '.';
  }

  if (['warn', 'mute', 'unmute', 'kick', 'ban', 'unban'].includes(pending.action)) {
    const result = await executeModeration(token, pending);
    await writeAudit(pending.actor_telegram_id, pending.action, 'success', {
      ...result,
      target_telegram_id: Number(pending.target_telegram_id),
      reason: pending.reason
    });
    const labels = {
      warn: 'Aviso registrado',
      mute: 'Usuario silenciado',
      unmute: 'Silencio retirado',
      kick: 'Usuario expulsado; puede volver a entrar',
      ban: 'Usuario bloqueado',
      unban: 'Bloqueo retirado'
    };
    return labels[pending.action] + (pending.action === 'warn' && !result.notified
      ? ' (no se pudo entregar el aviso privado)'
      : '') + '.';
  }

  if (pending.action === 'whitelist_add') {
    const rows = await dbRest('nerium_link_whitelist?on_conflict=domain', {
      method: 'POST',
      headers: { Prefer: 'resolution=ignore-duplicates,return=representation' },
      body: JSON.stringify({
        domain: pending.domain,
        added_by: pending.actor_telegram_id,
        reason: pending.reason || null
      })
    });
    await writeAudit(pending.actor_telegram_id, 'whitelist_add', 'success', {
      domain: pending.domain,
      reason: pending.reason,
      already_existed: !rows?.length
    });
    return rows?.length
      ? 'Sitio añadido a la lista blanca. Se permiten todas sus rutas, incluidas /flor y /mascota.'
      : 'El sitio ya estaba autorizado; no se duplicó. Todas sus rutas siguen permitidas.';
  }

  if (pending.action === 'whitelist_remove') {
    const rows = await dbRest(
      'nerium_link_whitelist?domain=eq.' + encodeURIComponent(pending.domain),
      { method: 'DELETE', headers: { Prefer: 'return=representation' } }
    );
    await writeAudit(pending.actor_telegram_id, 'whitelist_remove', 'success', {
      domain: pending.domain,
      reason: pending.reason,
      existed: Boolean(rows?.length)
    });
    return rows?.length ? 'Dominio retirado de la lista blanca.' : 'El dominio no estaba en la lista blanca.';
  }

  if (pending.action === 'toggle_link_protection') {
    const enabled = pending.parameters?.enabled === true;
    await dbRest('nerium_admin_settings?on_conflict=key', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: {
        key: 'link_protection_enabled',
        value: enabled,
        updated_by: pending.actor_telegram_id,
        updated_at: new Date().toISOString()
      }
    });
    await writeAudit(pending.actor_telegram_id, 'link_protection_' + (enabled ? 'enabled' : 'disabled'), 'success', {
      enabled
    });
    return enabled
      ? 'Protección de enlaces ACTIVADA. Los enlaces de dominios no autorizados se eliminarán.'
      : 'Protección de enlaces DESACTIVADA.';
  }

  throw new Error('Operación pendiente no reconocida.');
}

async function claimPendingAction(id, actorId) {
  const now = new Date().toISOString();
  const rows = await dbRest(
    'nerium_admin_pending_actions?id=eq.' + encodeURIComponent(id) +
      '&actor_telegram_id=eq.' + encodeURIComponent(actorId) +
      '&status=eq.pending&expires_at=gt.' + encodeURIComponent(now),
    {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ status: 'processing', updated_at: now })
    }
  );
  return Array.isArray(rows) ? rows[0] || null : null;
}

async function finishPendingAction(id, actorId, values) {
  return dbRest(
    'nerium_admin_pending_actions?id=eq.' + encodeURIComponent(id) +
      '&actor_telegram_id=eq.' + encodeURIComponent(actorId) +
      '&status=eq.processing',
    {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ ...values, updated_at: new Date().toISOString() })
    }
  );
}

async function cancelPendingAction(id, actorId) {
  return patchPending(id, actorId, { status: 'cancelled' });
}

async function requestCommunitySettingChange(token, actorId, key, value, label) {
  const pending = await createPendingAction(actorId, 'set_community_setting', {
    parameters: { key, value }
  });
  await sendStaff(token,
    '<b>NERIUM ADMIN · CONFIRMAR CONFIGURACIÓN</b>\n\n' +
    '<b>Ajuste:</b> ' + escapeHtml(label) + '\n' +
    '<b>Nuevo valor:</b> <code>' + escapeHtml(typeof value === 'string' ? value : String(value)) + '</code>\n\n' +
    '<i>La modificación solo se aplicará al confirmar.</i>',
    { reply_markup: confirmKeyboard(pending.id) }
  );
}

async function handlePanelCallback(token, callback) {
  const message = callback.message;
  if (!isTargetStaffTopic(message)) {
    await answerCallback(token, callback.id, 'Este panel solo funciona en NERIUM STAFF · tema ' + STAFF_TOPIC_ID + '.', true);
    return true;
  }
  if (!(await isStaffTelegramAdmin(token, callback.from?.id))) {
    await answerCallback(token, callback.id, 'Acceso reservado a administradores de NERIUM STAFF.', true);
    return true;
  }

  const action = String(callback.data).slice(PANEL_PREFIX.length);
  await answerCallback(token, callback.id, 'Procesando…');

  if (action === 'home') {
    await showHome(token, STAFF_GROUP_ID, message.message_id);
    return true;
  }

  if (action.startsWith('section:')) {
    const key = action.slice('section:'.length);
    if (!SECTIONS[key]) {
      await sendStaff(token, '⚠️ Apartado no válido.');
      return true;
    }
    await telegram(token, 'editMessageText', {
      chat_id: STAFF_GROUP_ID,
      message_id: message.message_id,
      text: await sectionText(key),
      parse_mode: 'HTML',
      reply_markup: sectionKeyboard(key)
    });
    return true;
  }

  if (action.startsWith('input:')) {
    const kind = action.slice('input:'.length);
    await startInput(token, callback.from.id, kind);
    return true;
  }

  if (action === 'welcome:toggle') {
    const current = await getAdminSetting('welcome_enabled', true);
    await requestCommunitySettingChange(token, callback.from.id, 'welcome_enabled', current !== true, 'Mensaje de bienvenida');
    return true;
  }

  if (action === 'welcome:verification') {
    const current = await getAdminSetting('member_verification_enabled', false);
    await requestCommunitySettingChange(token, callback.from.id, 'member_verification_enabled', current !== true, 'CAPTCHA de nuevos miembros');
    return true;
  }

  if (action === 'welcome:cleanup') {
    const current = await getAdminSetting('cleanup_service_messages', false);
    await requestCommunitySettingChange(token, callback.from.id, 'cleanup_service_messages', current !== true, 'Limpieza de avisos de entrada y salida');
    return true;
  }

  if (action === 'welcome:edit') {
    await startInput(token, callback.from.id, 'welcome_text');
    return true;
  }

  if (action === 'welcome:preview') {
    const welcomeText = await getAdminSetting('welcome_text', DEFAULT_WELCOME_TEXT);
    const preview = String(welcomeText)
      .replace(/\{first_name\}/g, 'Comunidad')
      .replace(/\{username\}/g, '@usuario')
      .replace(/\{user_id\}/g, '123456789')
      .replace(/\{mention\}/g, '<a href="tg://user?id=123456789">Comunidad</a>');
    await sendStaff(token, '<b>👁️ Vista previa de bienvenida</b>\n\n' + preview, {
      reply_markup: { inline_keyboard: [
        [
          { text: '📖 Guía de búsqueda', callback_data: 'nerium_welcome:open:guide:123456789' },
          { text: '📚 Secciones', callback_data: 'nerium_welcome:open:sections:123456789' }
        ],
        [
          { text: '📝 Cómo pedir', callback_data: 'nerium_welcome:open:orders:123456789' },
          { text: '📢 Avisos', callback_data: 'nerium_welcome:open:notices:123456789' }
        ],
        [{ text: '🎮 Juegos NERIUM', callback_data: 'nerium_welcome:open:games:123456789' }],
        [{ text: '🧑‍💻 Ser parte del STAFF', callback_data: 'nerium_welcome:open:staff:123456789' }],
        [{ text: '🛡️ Normas', callback_data: 'nerium_welcome:open:rules:123456789' }]
      ] }
    });
    return true;
  }

  if (action === 'welcome:timeout') {
    const current = await getAdminSetting('member_verification_timeout_minutes', 5);
    await telegram(token, 'editMessageText', {
      chat_id: STAFF_GROUP_ID,
      message_id: message.message_id,
      text: '<b>⏱️ Tiempo para completar el CAPTCHA</b>\n\nTiempo actual: <b>' + Number(current || 5) + ' minutos</b>.\nSelecciona el nuevo plazo:',
      parse_mode: 'HTML',
      reply_markup: { inline_keyboard: [
        [1, 2, 3, 5, 10, 15].map(minutes => ({
          text: (Number(current) === minutes ? '✓ ' : '') + minutes + ' min',
          callback_data: PANEL_PREFIX + 'welcome:timeout:' + minutes
        })),
        [{ text: '⬅️ Volver a Bienvenida', callback_data: PANEL_PREFIX + 'section:welcome' }]
      ] }
    });
    return true;
  }

  if (action.startsWith('welcome:timeout:')) {
    const minutes = Number(action.slice('welcome:timeout:'.length));
    if (![1, 2, 3, 5, 10, 15].includes(minutes)) {
      await sendStaff(token, '⚠️ Tiempo de verificación no válido.');
      return true;
    }
    await requestCommunitySettingChange(token, callback.from.id, 'member_verification_timeout_minutes', minutes, 'Tiempo de verificación (minutos)');
    return true;
  }

  if (action === 'history') {
    const rows = await dbRest(
      'nerium_admin_audit?select=actor_telegram_id,target_telegram_id,action,status,reason,created_at&order=created_at.desc&limit=12'
    );
    const lines = ['<b>📜 Últimas acciones administrativas</b>', ''];
    if (!rows?.length) lines.push('Todavía no hay operaciones registradas.');
    for (const row of rows || []) {
      lines.push(
        '• <b>' + escapeHtml(row.action) + '</b> · ' + escapeHtml(row.status) +
        '\n  Usuario: <code>' + escapeHtml(row.target_telegram_id || '—') + '</code>' +
        '\n  Admin: <code>' + escapeHtml(row.actor_telegram_id) + '</code>' +
        '\n  ' + escapeHtml(new Date(row.created_at).toLocaleString('es-ES', { timeZone: 'Europe/Madrid' }))
      );
    }
    await sendStaff(token, lines.join('\n'), {
      reply_markup: { inline_keyboard: [[{ text: '⬅️ Volver a Moderación', callback_data: PANEL_PREFIX + 'section:moderation' }]] }
    });
    return true;
  }

  if (action === 'whitelist:list') {
    const rows = await dbRest('nerium_link_whitelist?select=domain,added_by,reason,created_at&order=domain.asc&limit=100');
    const enabled = await getLinkProtectionEnabled();
    const lines = [
      '<b>🔗 Lista blanca de sitios autorizados</b>',
      '<b>Protección:</b> ' + (enabled ? '🟢 Activada' : '⚪ Desactivada'),
      '<i>Cada sitio autorizado permite todas sus rutas, por ejemplo /flor y /mascota.</i>',
      ''
    ];
    if (!rows?.length) lines.push('La lista está vacía.');
    for (const row of rows || []) {
      lines.push('• <code>https://' + escapeHtml(row.domain) + '</code>' +
        (row.reason ? ' — ' + escapeHtml(row.reason) : ''));
    }
    await sendStaff(token, lines.join('\n'), {
      reply_markup: { inline_keyboard: [[{ text: '⬅️ Volver a Lista blanca', callback_data: PANEL_PREFIX + 'section:whitelist' }]] }
    });
    return true;
  }

  if (action === 'whitelist:toggle') {
    const enabled = !(await getLinkProtectionEnabled());
    const pending = await createPendingAction(callback.from.id, 'toggle_link_protection', {
      parameters: { enabled }
    });
    const warning = enabled
      ? '\n\n⚠️ La lista blanca está inicialmente vacía: al activar ahora, se eliminarán todos los enlaces de dominios no autorizados enviados por usuarios no administradores. Añade primero los dominios permitidos.'
      : '';
    await sendStaff(token,
      '<b>Confirmar protección de enlaces</b>\n\n' +
      'Nuevo estado: <b>' + (enabled ? 'ACTIVADA' : 'DESACTIVADA') + '</b>.' + warning,
      { reply_markup: confirmKeyboard(pending.id) }
    );
    return true;
  }

  if (action.startsWith('confirm:')) {
    const id = action.slice('confirm:'.length);
    const pending = await claimPendingAction(id, callback.from.id);
    if (!pending) {
      await sendStaff(token, '⌛ La operación ha caducado o ya se ha procesado. Inicia una nueva desde el panel.');
      return true;
    }
    try {
      const result = await executePendingAction(token, pending);
      await finishPendingAction(id, callback.from.id, { status: 'completed' });
      try {
        await sendStaff(token, '✅ <b>NERIUM ADMIN</b>\n' + escapeHtml(result));
      } catch (notifyError) {
        console.error('[NERIUM ADMIN] Operación completada, pero falló el aviso a STAFF:', notifyError.message);
      }
    } catch (error) {
      try {
        await writeAudit(callback.from.id, pending.action, 'failed', {
          target_telegram_id: pending.target_telegram_id,
          domain: pending.domain,
          reason: pending.reason,
          error: error.message
        });
      } catch (auditError) {
        console.error('[NERIUM ADMIN] No se pudo guardar el fallo en auditoría:', auditError.message);
      }
      await finishPendingAction(id, callback.from.id, { status: 'completed' });
      await sendStaff(token, '⚠️ <b>No se pudo completar la operación.</b>\n' + escapeHtml(error.message));
    }
    return true;
  }

  if (action.startsWith('cancel:')) {
    const id = action.slice('cancel:'.length);
    const rows = await cancelPendingAction(id, callback.from.id);
    await sendStaff(token, rows?.length ? '✖️ Operación cancelada.' : 'ℹ️ La solicitud ya no estaba pendiente.');
    return true;
  }

  await sendStaff(token, '⚠️ Acción del panel no reconocida.');
  return true;
}

async function configureMemberJoinWebhook(token) {
  const info = await telegram(token, 'getWebhookInfo', {});
  if (!info?.url) {
    throw new Error('Telegram no tiene una dirección webhook configurada. No se ha modificado nada.');
  }
  const defaultUpdates = [
    'message', 'edited_message', 'channel_post', 'edited_channel_post',
    'inline_query', 'chosen_inline_result', 'callback_query',
    'shipping_query', 'pre_checkout_query', 'poll', 'poll_answer',
    'my_chat_member', 'chat_join_request'
  ];
  const allowedUpdates = [...new Set([
    ...(Array.isArray(info.allowed_updates) ? info.allowed_updates : defaultUpdates),
    'message', 'callback_query', 'chat_member'
  ])];
  await telegram(token, 'setWebhook', {
    url: info.url,
    allowed_updates: allowedUpdates,
    drop_pending_updates: false
  });
  return { allowedUpdates, webhookHost: new URL(info.url).host };
}

async function handleAdminPanelUpdate(update, options = {}) {
  const token = options.token || process.env.TG_TOKEN;
  const message = update?.message;
  const callback = update?.callback_query;

  if (message && /^\/configurar_webhook(?:@\w+)?(?:\s|$)/i.test(String(message.text || '').trim())) {
    if (String(message.chat?.id) !== STAFF_GROUP_ID) return false;
    if (!isTargetStaffTopic(message)) {
      await sendStaff(token, 'ℹ️ Ejecuta este comando desde el tema ' + STAFF_TOPIC_ID + ' de STAFF.');
      return true;
    }
    try {
      if (!(await isStaffTelegramAdmin(token, message.from?.id))) {
        await sendStaff(token, '⛔ Solo los administradores de STAFF pueden configurar el webhook.');
        return true;
      }
      const configured = await configureMemberJoinWebhook(token);
      await sendStaff(token,
        '✅ <b>Recepción de incorporaciones actualizada.</b>\n' +
        'Telegram enviará los eventos <code>chat_member</code> al bot.\n' +
        'Webhook: <code>' + escapeHtml(configured.webhookHost) + '</code>\n' +
        'No se han eliminado actualizaciones pendientes.'
      );
    } catch (error) {
      console.error('[NERIUM ADMIN] No se pudo actualizar el webhook:', error.message);
      await sendStaff(token, '⚠️ No se pudo configurar el webhook: ' + escapeHtml(error.message));
    }
    return true;
  }

  if (message && /^\/panel(?:@\w+)?(?:\s|$)/i.test(String(message.text || '').trim())) {
    if (String(message.chat?.id) !== STAFF_GROUP_ID) return false;
    if (!isTargetStaffTopic(message)) {
      await sendStaff(token, 'ℹ️ El panel de NERIUM ADMIN solo se abre desde el tema ' + STAFF_TOPIC_ID + '.');
      return true;
    }
    try {
      if (!(await isStaffTelegramAdmin(token, message.from?.id))) {
        await sendStaff(token, '⛔ No tienes permisos para abrir NERIUM ADMIN. Solo pueden acceder los administradores de Telegram de STAFF.');
        return true;
      }
      await showHome(token, STAFF_GROUP_ID);
    } catch (error) {
      console.error('[NERIUM ADMIN] No se pudo abrir el panel:', error.message);
      await sendStaff(token, '⚠️ No se pudo verificar tu acceso o abrir el panel. Comprueba los permisos del bot en STAFF.');
    }
    return true;
  }

  if (message && isTargetStaffTopic(message) && message.reply_to_message) {
    try {
      if (await handleInputReply(token, message)) return true;
    } catch (error) {
      console.error('[NERIUM ADMIN] Error procesando datos del formulario:', error.message);
      await sendStaff(token, '⚠️ No se pudo procesar la respuesta: ' + escapeHtml(error.message));
      return true;
    }
  }

  if (callback && String(callback.data || '').startsWith(PANEL_PREFIX)) {
    try {
      return await handlePanelCallback(token, callback);
    } catch (error) {
      console.error('[NERIUM ADMIN] Error al procesar el panel:', error.message);
      try {
        await sendStaff(token, '⚠️ <b>No se pudo procesar la acción.</b>\n' + escapeHtml(error.message));
      } catch (_) {}
      return true;
    }
  }

  return false;
}

function extractMessageUrls(message) {
  const output = new Set();
  const sources = [
    { text: message?.text || '', entities: message?.entities || [] },
    { text: message?.caption || '', entities: message?.caption_entities || [] }
  ];
  for (const source of sources) {
    for (const entity of source.entities) {
      if (entity.type === 'text_link' && entity.url) output.add(entity.url);
      if (entity.type === 'url') {
        const url = source.text.slice(entity.offset, entity.offset + entity.length);
        if (url) output.add(url);
      }
    }
    for (const match of source.text.match(/https?:\/\/[^\s<>"']+/gi) || []) {
      output.add(match.replace(/[),.!?;:]+$/, ''));
    }
  }
  return [...output].filter(value => /^https?:\/\//i.test(value));
}

function domainFromUrl(value) {
  try {
    return new URL(value).hostname.toLowerCase().replace(/\.$/, '');
  } catch (_) {
    return null;
  }
}

function isWhitelistedDomain(domain, allowed) {
  return Boolean(domain && allowed.some(root => domain === root || domain.endsWith('.' + root)));
}

function hasNonUrlMessageContent(message) {
  const mediaFields = [
    'photo', 'video', 'animation', 'audio', 'voice',
    'video_note', 'document', 'sticker', 'poll',
    'location', 'venue', 'contact'
  ];
  if (mediaFields.some(field => {
    const value = message?.[field];
    return Array.isArray(value) ? value.length > 0 : Boolean(value);
  })) return true;

  const sources = [
    { text: message?.text || '', entities: message?.entities || [] },
    { text: message?.caption || '', entities: message?.caption_entities || [] }
  ];
  for (const source of sources) {
    if (source.entities.some(entity => entity.type === 'text_link' && entity.url)) return true;
    const remaining = source.text
      .replace(/https?:\/\/[^\s<>"']+/gi, '')
      .replace(/[\s.,!?;:(){}<>]+/g, '')
      .trim();
    if (remaining) return true;
  }
  return false;
}

async function handleCommunityMessageModeration(update, options = {}) {
  const token = options.token || process.env.TG_TOKEN;
  const message = update?.message || update?.edited_message;
  if (!message || String(message.chat?.id) !== String(TARGET_GROUP_ID)) return false;
  if (message.from?.is_bot || message.sender_chat || !message.from?.id) return false;

  const urls = extractMessageUrls(message);
  if (!urls.length) return false;

  const displayName = [message.from.first_name, message.from.last_name]
    .filter(Boolean)
    .join(' ') || 'Usuario sin nombre';
  const username = message.from.username
    ? '@' + message.from.username
    : 'No tiene username';
  const auditDetails = {
    target_telegram_id: message.from.id,
    username: message.from.username || null,
    display_name: displayName,
    original_message_id: message.message_id,
    chat_id: TARGET_GROUP_ID,
    original_thread_id: message.message_thread_id || null
  };

  try {
    if (!(await getLinkProtectionEnabled())) return false;

    const allowedRows = await dbRest('nerium_link_whitelist?select=domain&limit=5000');
    const allowed = (allowedRows || []).map(row => row.domain);
    const domains = [...new Set(urls.map(domainFromUrl).filter(Boolean))];
    const blocked = domains.filter(domain => !isWhitelistedDomain(domain, allowed));
    if (!blocked.length) return false;

    const member = await telegram(token, 'getChatMember', {
      chat_id: TARGET_GROUP_ID,
      user_id: message.from.id
    });
    if (['creator', 'administrator'].includes(member.status)) return false;

    auditDetails.blocked_domains = blocked;
    auditDetails.detected_urls = urls;

    // Si el mensaje solo contiene la URL, el informe ya conserva ese dato:
    // evitamos publicar una copia redundante encima del aviso de STAFF.
    const shouldCopyOriginal = hasNonUrlMessageContent(message);
    let staffCopy = null;
    let staffCopyLink = null;
    if (shouldCopyOriginal) {
      staffCopy = await telegram(token, 'copyMessage', {
        chat_id: STAFF_GROUP_ID,
        message_thread_id: STAFF_TOPIC_ID,
        from_chat_id: message.chat.id,
        message_id: message.message_id
      });
      if (!staffCopy?.message_id) {
        throw new Error('Telegram no devolvió el ID de la copia del mensaje para STAFF.');
      }

      auditDetails.staff_copy_message_id = staffCopy.message_id;
      const staffInternalId = STAFF_GROUP_ID.replace(/^-100/, '');
      staffCopyLink = STAFF_GROUP_ID.startsWith('-100')
        ? 'https://t.me/c/' + staffInternalId + '/' + staffCopy.message_id
        : null;
      auditDetails.staff_copy_link = staffCopyLink;
    } else {
      auditDetails.original_message_was_url_only = true;
    }

    const messageDate = message.date
      ? new Date(Number(message.date) * 1000).toLocaleString('es-ES', { timeZone: 'Europe/Madrid' })
      : 'No disponible';
    const urlList = urls
      .map(value => escapeHtml(value.length > 220 ? value.slice(0, 217) + '...' : value))
      .join('\n')
      .slice(0, 1300) || 'No disponible';
    const blockedList = blocked.map(escapeHtml).join(', ').slice(0, 900);
    const originalMessageText = staffCopyLink
      ? '<a href="' + escapeHtml(staffCopyLink) + '">Abrir copia del mensaje en STAFF</a>'
      : 'El mensaje contenía únicamente el enlace detectado; se detalla a continuación.';

    const reportText =
      '🛡️ <b>PROTECCIÓN DE ENLACES · INCIDENCIA</b>\n\n' +
      '<b>Usuario:</b> <a href="tg://user?id=' + message.from.id + '">' + escapeHtml(displayName) + '</a>\n' +
      '<b>Username:</b> ' + escapeHtml(username) + '\n' +
      '<b>ID:</b> <code>' + message.from.id + '</code>\n' +
      '<b>Fecha:</b> ' + escapeHtml(messageDate) + '\n' +
      '<b>Mensaje original:</b> ' + originalMessageText + '\n\n' +
      '<b>Dominios no autorizados:</b> ' + blockedList + '\n' +
      '<b>Enlaces detectados:</b>\n<code>' + urlList + '</code>\n\n' +
      (staffCopy
        ? '<i>Se ha copiado el mensaje original para que STAFF pueda revisar su contenido.</i>'
        : '<i>El mensaje solo contenía el enlace, por lo que no se ha creado una copia duplicada.</i>');

    // Primero garantizamos que STAFF recibe la incidencia; después retiramos el original.
    const staffNotice = await sendStaff(token, reportText, {
      ...(staffCopy ? { reply_to_message_id: staffCopy.message_id } : {}),
      disable_web_page_preview: true
    });

    try {
      await telegram(token, 'deleteMessage', {
        chat_id: TARGET_GROUP_ID,
        message_id: message.message_id
      });
    } catch (deleteError) {
      try {
        await telegram(token, 'editMessageText', {
          chat_id: STAFF_GROUP_ID,
          message_id: staffNotice.message_id,
          text: reportText + '\n\n⚠️ <b>No se pudo eliminar el mensaje original:</b> ' + escapeHtml(deleteError.message),
          parse_mode: 'HTML',
          disable_web_page_preview: true
        });
      } catch (_) {}
      try {
        await writeAudit(0, 'auto_delete_unapproved_link', 'failed', {
          ...auditDetails,
          error: 'El aviso a STAFF se envió, pero falló la eliminación: ' + deleteError.message
        });
      } catch (_) {}
      return true;
    }

    // Aviso visible al autor en el mismo tema donde publicó el enlace.
    let userNoticeSent = false;
    let userNoticeError = null;
    try {
      const userNotice = await telegram(token, 'sendMessage', {
        chat_id: TARGET_GROUP_ID,
        ...(message.message_thread_id ? { message_thread_id: message.message_thread_id } : {}),
        text:
          '⚠️ <a href="tg://user?id=' + message.from.id + '">' + escapeHtml(displayName) + '</a>, ' +
          'tu mensaje ha sido eliminado porque contiene un enlace no autorizado.\n\n' +
          'Comparte únicamente enlaces permitidos por NERIUM COMMUNITY. Si crees que se trata de un error, contacta con el STAFF.',
        parse_mode: 'HTML',
        disable_web_page_preview: true
      });
      userNoticeSent = Boolean(userNotice?.message_id);
      if (userNotice?.message_id) auditDetails.user_notice_message_id = userNotice.message_id;
    } catch (noticeError) {
      userNoticeError = noticeError.message;
      console.error('[NERIUM ADMIN] No se pudo avisar al usuario de la retirada del enlace:', noticeError.message);
    }
    auditDetails.user_notice_sent = userNoticeSent;
    if (userNoticeError) auditDetails.user_notice_error = userNoticeError;

    const staffStatus =
      '\n\n✅ <b>Mensaje original eliminado de NERIUM GROUP.</b>\n' +
      (userNoticeSent
        ? '📣 <b>Aviso al usuario:</b> enviado en el grupo.'
        : '⚠️ <b>Aviso al usuario:</b> no se pudo enviar; revisar permisos del bot.');
    try {
      await telegram(token, 'editMessageText', {
        chat_id: STAFF_GROUP_ID,
        message_id: staffNotice.message_id,
        text: reportText + staffStatus,
        parse_mode: 'HTML',
        disable_web_page_preview: true
      });
    } catch (editError) {
      console.error('[NERIUM ADMIN] No se pudo actualizar el estado del aviso a STAFF:', editError.message);
    }

    try {
      await writeAudit(0, 'auto_delete_unapproved_link', 'success', auditDetails);
    } catch (auditError) {
      console.error('[NERIUM ADMIN] Mensaje eliminado y notificado, pero falló la auditoría:', auditError.message);
    }
    return true;
  } catch (error) {
    console.error('[NERIUM ADMIN] Protección de enlaces falló:', error.message);
    try {
      await writeAudit(0, 'auto_delete_unapproved_link', 'failed', {
        ...auditDetails,
        error: error.message
      });
    } catch (_) {}
    return false;
  }
}

module.exports = {
  handleAdminPanelUpdate,
  handleCommunityMessageModeration,
  isStaffTelegramAdmin,
  isTargetStaffTopic
};
