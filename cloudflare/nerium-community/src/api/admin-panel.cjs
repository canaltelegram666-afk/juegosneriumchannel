'use strict';

// NERIUM ADMIN — panel inicial de navegación.
// Las acciones sensibles no se habilitan en esta fase: primero se establece
// una puerta de acceso basada en el rol real de administrador de Telegram.

const STAFF_GROUP_ID = String(process.env.TG_STAFF_GROUP_ID || '-1003826009296');
const STAFF_TOPIC_ID = Number(process.env.TG_STAFF_TOPIC_ID || 19003);
const PANEL_PREFIX = 'nerium_admin:';

const SECTIONS = Object.freeze({
  moderation: {
    title: '🛡️ Moderación',
    description: 'Aquí se centralizarán las advertencias, silencios, expulsiones, historial y revisión de sanciones.',
    status: 'En preparación'
  },
  whitelist: {
    title: '🔗 Lista blanca',
    description: 'Aquí se revisarán los enlaces detectados y se podrá autorizar un dominio con confirmación y registro del administrador responsable.',
    status: 'En preparación · Lista inicialmente vacía'
  },
  filters: {
    title: '⚙️ Filtros automáticos',
    description: 'Aquí se crearán, editarán, activarán y desactivarán las frases y respuestas automáticas.',
    status: 'En preparación'
  },
  welcome: {
    title: '👋 Bienvenida y verificación',
    description: 'Aquí se administrarán el texto de bienvenida, el menú interactivo, CAPTCHA y limpieza de avisos de entrada y salida.',
    status: 'En preparación'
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
    status: 'En preparación'
  },
  settings: {
    title: '🔧 Configuración',
    description: 'Aquí se gestionarán los umbrales aprobados de advertencias, antiflood y protección contra raids.',
    status: 'En preparación'
  }
});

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

function sectionKeyboard() {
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
    'Selecciona el área que quieres consultar.',
    '',
    '🔐 Acceso restringido a administradores de Telegram de NERIUM STAFF.',
    '📍 Grupo STAFF · Tema 19003',
    '',
    '<i>Panel inicial: las secciones están en preparación. Ninguna acción de moderación o configuración se ejecuta todavía desde estos botones.</i>'
  ].join('\n');
}

function sectionText(section) {
  return [
    '<b>' + section.title + '</b>',
    '',
    section.description,
    '',
    '<b>Estado:</b> ' + section.status,
    '',
    '<i>Este apartado se habilitará en una siguiente fase. Por ahora es solo informativo.</i>'
  ].join('\n');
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

async function handleAdminPanelUpdate(update, options = {}) {
  const token = options.token || process.env.TG_TOKEN;
  const message = update?.message;
  const callback = update?.callback_query;

  if (message && /^\/panel(?:@\w+)?(?:\s|$)/i.test(String(message.text || '').trim())) {
    if (String(message.chat?.id) !== STAFF_GROUP_ID) return true;

    if (!isTargetStaffTopic(message)) {
      await telegram(token, 'sendMessage', {
        chat_id: STAFF_GROUP_ID,
        message_thread_id: STAFF_TOPIC_ID,
        text: 'ℹ️ El panel de NERIUM ADMIN solo se abre desde el tema de moderación 19003.'
      });
      return true;
    }

    try {
      if (!(await isStaffTelegramAdmin(token, message.from?.id))) {
        await telegram(token, 'sendMessage', {
          chat_id: STAFF_GROUP_ID,
          message_thread_id: STAFF_TOPIC_ID,
          text: '⛔ No tienes permisos para abrir NERIUM ADMIN. Solo pueden acceder los administradores de Telegram de STAFF.'
        });
        return true;
      }
      await showHome(token, STAFF_GROUP_ID);
    } catch (error) {
      console.error('[NERIUM ADMIN] No se pudo abrir el panel:', error.message);
      await telegram(token, 'sendMessage', {
        chat_id: STAFF_GROUP_ID,
        message_thread_id: STAFF_TOPIC_ID,
        text: '⚠️ No se pudo verificar tu acceso o abrir el panel. Comprueba que NERIUM COMMUNITY puede consultar los administradores de STAFF.'
      });
    }
    return true;
  }

  if (!callback || !String(callback.data || '').startsWith(PANEL_PREFIX)) return false;

  const callbackMessage = callback.message;
  if (!isTargetStaffTopic(callbackMessage)) {
    await answerCallback(token, callback.id, 'Este panel solo funciona en NERIUM STAFF · tema 19003.', true);
    return true;
  }

  try {
    if (!(await isStaffTelegramAdmin(token, callback.from?.id))) {
      await answerCallback(token, callback.id, 'Acceso reservado a administradores de NERIUM STAFF.', true);
      return true;
    }

    const action = String(callback.data).slice(PANEL_PREFIX.length);
    if (action === 'home') {
      await answerCallback(token, callback.id, 'Panel principal');
      await showHome(token, STAFF_GROUP_ID, callbackMessage.message_id);
      return true;
    }

    if (action.startsWith('section:')) {
      const key = action.slice('section:'.length);
      const section = SECTIONS[key];
      if (!section) {
        await answerCallback(token, callback.id, 'Apartado no válido.', true);
        return true;
      }
      await answerCallback(token, callback.id, section.title);
      await telegram(token, 'editMessageText', {
        chat_id: STAFF_GROUP_ID,
        message_id: callbackMessage.message_id,
        text: sectionText(section),
        parse_mode: 'HTML',
        reply_markup: sectionKeyboard()
      });
      return true;
    }

    await answerCallback(token, callback.id, 'Acción no reconocida.', true);
    return true;
  } catch (error) {
    console.error('[NERIUM ADMIN] Error al procesar el panel:', error.message);
    try {
      await answerCallback(token, callback.id, 'No se pudo procesar la acción. Inténtalo de nuevo.', true);
    } catch (_) {}
    return true;
  }
}

module.exports = {
  handleAdminPanelUpdate,
  isStaffTelegramAdmin,
  isTargetStaffTopic
};
