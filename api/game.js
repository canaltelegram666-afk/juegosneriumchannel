'use strict';
const crypto = require('crypto');
const { dbRpc, dbGet } = require('./db');
const TG_TOKEN = process.env.TG_TOKEN;
const TG_GROUP = process.env.TG_GROUP;

function telegramUser(initData) {
  if (!initData || !TG_TOKEN) return null;
  try {
    const p = new URLSearchParams(initData);
    const hash = p.get('hash');
    if (!hash) return null;
    p.delete('hash');
    const check = [...p.entries()].sort(([a],[b]) => a.localeCompare(b)).map(([k,v]) => k+'='+v).join('\n');
    const secret = crypto.createHmac('sha256','WebAppData').update(TG_TOKEN).digest();
    const expected = crypto.createHmac('sha256',secret).update(check).digest('hex');
    const a = Buffer.from(hash,'hex'), b = Buffer.from(expected,'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a,b)) return null;
    const authDate = Number(p.get('auth_date') || 0);
    if (!authDate || Math.floor(Date.now()/1000)-authDate > 86400) return null;
    return JSON.parse(p.get('user') || 'null');
  } catch (_) { return null; }
}
async function isGroupMember(id) {
  if (!TG_TOKEN || !TG_GROUP) return false;
  const r = await fetch('https://api.telegram.org/bot'+TG_TOKEN+'/getChatMember?chat_id='+encodeURIComponent(TG_GROUP)+'&user_id='+encodeURIComponent(id));
  const j = await r.json();
  return !!(j.ok && ['member','administrator','creator','restricted'].includes(j.result.status));
}
module.exports = async (req,res) => {
  res.setHeader('Access-Control-Allow-Origin','*');
  res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers','Content-Type');
  res.setHeader('Cache-Control','no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ok:false,error:'method_not_allowed'});
  try {
    const body = req.body || {};
    const user = telegramUser(body.initData);
    if (!user || !user.id) return res.status(401).json({ok:false,error:'telegram_auth_required'});
    const id = Number(user.id);
    const username = user.username || '';
    const first = user.first_name || 'Usuario';
    const last = user.last_name || '';
    const photo = user.photo_url || '';
    const game = body.game;
    const action = body.action;

    if (game === 'flor') {
      if (action === 'profile') {
        const reg = await dbRpc('flor_register_user',{p_telegram_id:id,p_username:username,p_first_name:first,p_last_name:last,p_photo_url:photo});
        const profile = await dbRpc('flor_get_user',{p_telegram_id:id});
        return res.status(200).json({ok:true,registered:reg,user:profile});
      }
      if (action === 'water') {
        const profile = await dbRpc('flor_get_user',{p_telegram_id:id});
        if (!profile || profile.ok !== true) {
          await dbRpc('flor_register_user',{p_telegram_id:id,p_username:username,p_first_name:first,p_last_name:last,p_photo_url:photo});
        }
        const result = await dbRpc('flor_regar',{p_telegram_id:id});
        return res.status(200).json(result);
      }
    }

    if (game === 'mascota') {
      if (!(await isGroupMember(id))) return res.status(403).json({ok:false,error:'not_group_member'});
      if (action === 'profile') {
        await dbRpc('register_telegram_user',{p_telegram_id:id,p_username:username,p_first_name:first,p_last_name:last,p_photo_url:photo});
        const rows = await dbGet('pet_users?telegram_id=eq.'+id+'&select=telegram_id,username,first_name,points,feeds,streak,last_checkin');
        const total = await dbGet('pet_total?id=eq.1&select=total_points');
        return res.status(200).json({ok:true,user:rows[0] || null,total:total[0]?.total_points || 0});
      }
      if (action === 'checkin') return res.status(200).json(await dbRpc('do_checkin',{p_telegram_id:id}));
      if (action === 'gift') return res.status(200).json(await dbRpc('do_gift',{p_telegram_id:id}));
      if (action === 'feed') return res.status(200).json(await dbRpc('do_action',{p_telegram_id:id,p_source:'feed',p_points:2,p_cooldown_hours:4}));
      if (action === 'train') return res.status(200).json(await dbRpc('do_action',{p_telegram_id:id,p_source:'train',p_points:3,p_cooldown_hours:8}));
      if (action === 'pet') return res.status(200).json(await dbRpc('do_action',{p_telegram_id:id,p_source:'pet',p_points:1,p_cooldown_hours:2}));
      if (action === 'quiz') return res.status(200).json(await dbRpc('do_action',{p_telegram_id:id,p_source:'quiz',p_points:2,p_cooldown_hours:6}));
      if (action === 'minigame') {
        const gameName = body.minigame;
        const level = Number(body.level);
        if (!['quiz','feed','train','pet'].includes(gameName) || !Number.isInteger(level)) return res.status(400).json({ok:false,error:'invalid_minigame'});
        return res.status(200).json(await dbRpc('do_minigame_score',{p_telegram_id:id,p_game:gameName,p_level:level}));
      }
    }
    return res.status(400).json({ok:false,error:'unknown_action'});
  } catch (e) {
    console.error('[GAME API]',e);
    return res.status(503).json({ok:false,error:'database_or_service_unavailable'});
  }
};
