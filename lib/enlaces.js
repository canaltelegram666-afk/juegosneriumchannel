// Módulo independiente de enlaces de Telegram.
// Devuelve true si procesa /canal o /grupo, false para otros mensajes.
export async function gestionarEnlaces(update, token = process.env.TELEGRAM_BOT_TOKEN) {
  const mensaje = update?.message;
  const texto = mensaje?.text?.trim() || '';
  const comando = texto.split(/\s+/)[0].split('@')[0].toLowerCase();
  const chatId = mensaje?.chat?.id;
  const enlaces = {
    '/canal': { titulo: 'Accede a nuestro canal oficial:', boton: 'Abrir canal', url: 'https://t.me/+MmyGspGkWfBmNzY0' },
    '/grupo': { titulo: 'Únete a nuestro grupo:', boton: 'Entrar al grupo', url: 'https://t.me/+C81R_k4QaDpkNzhk' }
  };
  if (!chatId || !Object.hasOwn(enlaces, comando)) return false;
  if (!token) throw new Error('Falta TELEGRAM_BOT_TOKEN');
  const destino = enlaces[comando];
  const respuesta = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text: destino.titulo,
      reply_markup: { inline_keyboard: [[{ text: destino.boton, url: destino.url }]] }
    })
  });
  const resultado = await respuesta.json();
  if (!respuesta.ok || !resultado.ok) throw new Error(resultado.description || 'Error enviando mensaje a Telegram');
  return true;
}
