// api/enviar.js — Endpoint de La Flor del Dinero
// Publica mensajes en el canal de Telegram

const TG_TOKEN = process.env.TG_TOKEN;
const TG_CANAL = process.env.TG_CANAL;

module.exports = async (req, res) => {
  // CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if(req.method === 'OPTIONS') return res.status(200).end();
  if(req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Método no permitido' });

  try{
    const { mensaje } = req.body || {};

    if(!mensaje || typeof mensaje !== 'string' || mensaje.length > 1000){
      return res.status(400).json({ ok: false, error: 'Mensaje inválido' });
    }

    const r = await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: TG_CANAL,
        text: mensaje,
        parse_mode: 'HTML',
        disable_web_page_preview: true
      })
    });

    const data = await r.json();

    if(!data.ok){
      console.warn('Error Telegram (Flor):', data);
    }

    return res.status(200).json(data);
  }catch(e){
    console.error('Error (Flor):', e);
    return res.status(500).json({ ok: false, error: e.message });
  }
};