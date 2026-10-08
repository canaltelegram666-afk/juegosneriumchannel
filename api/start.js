  /* --------- /start (bienvenida normal + verificación) --------- */
  if(texto.startsWith('/start')){
    const parts = texto.split(' ');
    let webCode = null;

    /* Detecta "verificar_web_XXX" o "web_XXX" que vienen del deep link */
    if(parts.length >= 2){
      let param = parts[1];
      if(param.startsWith('verificar_web_')) param = param.replace('verificar_web_', '');
      else if(param.startsWith('web_'))      param = param.replace('web_', '');
      else param = null;
      webCode = param;
    }

    if(webCode){
      /* ✅ ES UNA VERIFICACIÓN DESDE EL NAVEGADOR */
      await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text:
            '🔐 <b>Verificación de identidad</b>\n\n' +
            'Pulsa el botón de abajo para verificar tu cuenta y seguir jugando desde el navegador.',
          parse_mode: 'HTML',
          reply_markup: {
            inline_keyboard: [[
              { text: '✅ Verificar mi identidad', callback_data: `verify_${webCode}` }
            ]]
          }
        })
      });
    } else {
      /* ✅ BIENVENIDA NORMAL */
      await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text:
            '🎮 <b>Bienvenido a los Juegos del Canal</b>\n\n' +
            'Aquí puedes jugar a <b>La Flor del Dinero</b> y a <b>La Mascota del Grupo</b>.\n\n' +
            'Pulsa el botón para abrir el menú y elegir tu aventura.\n\n' +
            '💡 También puedes escribir /juegos cuando quieras.',
          parse_mode: 'HTML',
          reply_markup: {
            inline_keyboard: [[
              { text: '🎮 Abrir menú de juegos', web_app: { url: baseUrl } }
            ]]
          }
        })
      });
    }
    return res.status(200).send('OK');
  }
