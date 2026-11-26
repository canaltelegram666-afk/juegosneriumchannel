const startHandler = require('./start');

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    return res.status(405).send('Method Not Allowed');
  }

  const expected = process.env.ALBUM_WORKER_SHARED_SECRET || process.env.SUPABASE_SERVICE_KEY;
  const supplied = req.headers['x-album-worker-key'];

  if (!expected || supplied !== expected) {
    return res.status(401).send('Unauthorized');
  }

  try {
    const result = await startHandler.processChannelAlbums();
    return res.status(200).json({ ok: true, ...result });
  } catch (error) {
    console.error('[ALBUM WORKER FATAL]', {
      message: error.message,
      code: error.code || null
    });
    return res.status(500).json({ ok: false, error: error.message });
  }
};
