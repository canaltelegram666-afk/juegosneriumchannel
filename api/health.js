'use strict';
const { dbRpc, dbGet } = require('./db');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'method_not_allowed' });
  try {
    // Read-only checks: confirm the Neon connection, the Flor RPC, and both game schemas.
    const flor = await dbRpc('flor_get_user', { p_telegram_id: 0 });
    await dbGet('flor_users?select=telegram_id&limit=0');
    await dbGet('pet_users?select=telegram_id&limit=0');
    await dbGet('pet_total?select=id&limit=0');
    await dbGet('pet_minigame_best?select=telegram_id&limit=0');
    if (!flor || typeof flor.ok !== 'boolean') throw new Error('Flor RPC returned an unexpected response');
    const telegram = {
      botConfigured: !!process.env.TG_TOKEN,
      groupConfigured: !!process.env.TG_GROUP,
      botConnected: false,
      groupAccessible: false,
      botIsAdmin: false
    };
    if (telegram.botConfigured && telegram.groupConfigured) {
      try {
        const meResponse = await fetch('https://api.telegram.org/bot' + process.env.TG_TOKEN + '/getMe');
        const me = await meResponse.json();
        telegram.botConnected = !!(meResponse.ok && me.ok && me.result?.id);
        if (telegram.botConnected) {
          const memberUrl = 'https://api.telegram.org/bot' + process.env.TG_TOKEN +
            '/getChatMember?chat_id=' + encodeURIComponent(process.env.TG_GROUP) +
            '&user_id=' + encodeURIComponent(me.result.id);
          const memberResponse = await fetch(memberUrl);
          const member = await memberResponse.json();
          telegram.groupAccessible = !!(memberResponse.ok && member.ok);
          telegram.botIsAdmin = !!(telegram.groupAccessible &&
            ['administrator', 'creator'].includes(member.result.status));
        }
      } catch (telegramError) {
        console.error('[HEALTH] Telegram connectivity check failed:', telegramError.message);
      }
    }
    return res.status(200).json({
      ok: true,
      database: 'connected',
      provider: 'Neon',
      checks: { florRpc: true, florTable: true, mascotaTable: true, mascotaTotals: true, minigameTable: true, telegramBotConfigured: telegram.botConfigured, telegramGroupConfigured: telegram.groupConfigured, telegramBotConnected: telegram.botConnected, telegramGroupAccessible: telegram.groupAccessible, telegramBotAdmin: telegram.botIsAdmin }
    });
  } catch (error) {
    console.error('[HEALTH] Neon readiness check failed:', error.message);
    return res.status(503).json({ ok: false, database: 'unavailable', error: 'neon_readiness_failed' });
  }
};
