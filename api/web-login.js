'use strict';

const { dbRpc } = require('./db');

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Método no permitido' });
  }

  try {
    const body = req.body || {};
    const code = typeof body.code === 'string' ? body.code.trim() : '';

    // Los códigos se generan en el flujo de Telegram y expiran en Neon.
    // No se aceptan códigos vacíos ni entradas de longitud arbitraria.
    if (!/^[A-Za-z0-9_-]{6,128}$/.test(code)) {
      return res.status(400).json({ ok: false, reason: 'invalid_code' });
    }

    const result = await dbRpc('tg_consume_weblogin', { p_code: code });
    if (!result || result.ok !== true) {
      return res.status(200).json({ ok: false, reason: 'invalid_or_expired' });
    }

    return res.status(200).json({
      ok: true,
      user: {
        id: result.telegram_id,
        username: result.username || '',
        first_name: result.first_name || '',
        last_name: result.last_name || '',
        photo_url: result.photo_url || ''
      }
    });
  } catch (error) {
    console.error('[WEB LOGIN] Neon verification failed:', error.message);
    return res.status(503).json({ ok: false, reason: 'verification_unavailable' });
  }
};
