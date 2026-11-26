const startHandler = require('./start');

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    return res.status(405).send('Method Not Allowed');
  }

  const cronSecret = process.env.CRON_SECRET;
  const suppliedAuthorization = req.headers.authorization;

  if (!cronSecret || suppliedAuthorization !== 'Bearer ' + cronSecret) {
    return res.status(401).send('Unauthorized');
  }

  try {
    const result = await startHandler.processChannelAlbums();
    console.log('[ALBUM WORKER COMPLETED]', {
      processed: Number(result.processed || 0),
      resultCount: Array.isArray(result.results) ? result.results.length : 0
    });
    return res.status(200).json({ ok: true, ...result });
  } catch (error) {
    console.error('[ALBUM WORKER FATAL]', {
      message: error.message,
      code: error.code || null
    });
    return res.status(500).json({ ok: false, error: error.message });
  }
};
