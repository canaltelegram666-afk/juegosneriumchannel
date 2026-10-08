  if(accion === 'notificar'){
    let userId = null;
    let userData = null;

    if(initData){
      userData = verifyTelegramInitData(initData);
      if(userData && userData.id) userId = userData.id;
    }

    if(!userId && req.body.telegram_id){
      userId = req.body.telegram_id;
      userData = {
        id: userId,
        username: '',
        first_name: req.body.nombre || 'Usuario',
        last_name: '',
        photo_url: ''
      };
    }

    if(!userId){
      return res.status(401).json({ ok: false, error: 'Identidad no verificada' });
    }

    const can = await sbRpc('tg_can_notify', { p_telegram_id: userId, p_tipo: 'flor' });
    if(!can.ok){
      return res.status(200).json({
        ok: false,
        reason: 'cooldown',
        next_ms: can.next_ms
      });
    }

    const users = await sbGet(`flor_users?telegram_id=eq.${userId}&select=riegos,racha`);
    if(!Array.isArray(users) || users.length === 0){
      return res.status(200).json({ ok: false, error: 'no_registered' });
    }
    const { riegos, racha } = users[0];
    const nivel = Math.floor(riegos / 5) + 1;

    const nombre = [userData.first_name, userData.last_name].filter(Boolean).join(' ') || 'Usuario';
    const usuario = userData.username ? '@' + userData.username : 'sin usuario';

    const texto =
      `👤 <b>${nombre}</b> (${usuario})\n` +
      `🏆 Nivel: <b>${nivel}</b>\n` +
      `💧 Riegos totales: <b>${riegos}</b>\n` +
      `🔥 Racha: <b>${racha} día${racha === 1 ? '' : 's'}</b>\n\n` +
      `¿Ya regaste tu flor hoy? 🌱`;

    const result = await tgSend(TG_CANAL, texto);
    await sbRpc('tg_mark_notified', { p_telegram_id: userId, p_tipo: 'flor' });

    return res.status(200).json({ ok: true, result });
  }
