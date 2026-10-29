// Endpoint opcional para reenviar actualizaciones desde el webhook EXISTENTE.
// No registres este endpoint como un segundo webhook del mismo bot.
import { gestionarEnlaces } from '../lib/enlaces.js';
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  if (!process.env.ENLACES_INTERNAL_SECRET || req.headers['x-internal-secret'] !== process.env.ENLACES_INTERNAL_SECRET)
    return res.status(401).json({ ok: false });
  try {
    const processed = await gestionarEnlaces(req.body);
    return res.status(200).json({ ok: true, processed });
  } catch (error) {
    console.error('enlaces:', error);
    return res.status(500).json({ ok: false });
  }
}
