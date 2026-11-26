
const ENLACES = {
  canal: 'https://t.me/+MmyGspGkWfBmNzY0',
  grupo: 'https://t.me/+C81R_k4QaDpkNzhk'
};

async function enviarMensaje(token, chatId, texto, teclado) {
  const respuesta = await fetch(
    `https://api.telegram.org/bot${token}/sendMessage`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        chat_id: chatId,
        text: texto,
        reply_markup: teclado,
        disable_web_page_preview: true
      })
    }
  );

  const resultado = await respuesta.json();

  if (!respuesta.ok || !resultado.ok) {
    console.error('Error de Telegram:', resultado);
    throw new Error('No se pudo enviar el mensaje');
  }

  return resultado;
}

async function procesarComandoEnlaces({ texto, chatId, token }) {
  const comando = (texto || '')
    .trim()
    .split(/\s+/)[0]
    .split('@')[0]
    .toLowerCase();

  if (comando === '/canal') {
    await enviarMensaje(
      token,
      chatId,
      'Accede al canal oficial de NERIUM:',
      {
        inline_keyboard: [[
          {
            text: '📢 Abrir canal',
            url: ENLACES.canal
          }
        ]]
      }
    );

    return true;
  }

  if (comando === '/grupo') {
    await enviarMensaje(
      token,
      chatId,
      'Únete al grupo de la comunidad NERIUM:',
      {
        inline_keyboard: [[
          {
            text: '👥 Entrar al grupo',
            url: ENLACES.grupo
          }
        ]]
      }
    );

    return true;
  }

  return false;
}

module.exports = {
  procesarComandoEnlaces
};
