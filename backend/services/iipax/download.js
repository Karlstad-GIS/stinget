// GET .../iipax/fil/:token  - hämtar en fil ur iipax archive via backend.
//
// Routen skyddas av den signerade token (skapad vid uppslaget, bunden till användaren och tidsbegränsad)
// och INTE av authenticateToken, eftersom en vanlig <a href> inte kan skicka Authorization-header.
// Arkivets egen fil-URL är kortlivad och slumpad, så den hämtas först här, när användaren klickar,
// och filen strömmas vidare. Arkivets adress och Id:n når aldrig webbläsaren.
const { pipeline } = require('stream/promises');
const { Readable } = require('stream');
const { verifyToken } = require('./downloadtoken');
const iipax = require('./client');

// Typer som får visas direkt i webbläsaren; allt annat tvingas till nedladdning.
const INLINE_TYPES = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif'
};
const OTHER_TYPES = {
  tif: 'image/tiff',
  tiff: 'image/tiff',
  txt: 'text/plain; charset=utf-8',
  xml: 'application/xml',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  zip: 'application/zip',
  dwg: 'application/acad'
};

function extensionOf(fileName) {
  return fileName.includes('.') ? fileName.split('.').pop().toLowerCase() : '';
}

function contentDisposition(type, fileName) {
  const ascii = fileName.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

const handleIipaxDownload = async (req, res) => {
  let claims;
  try {
    claims = verifyToken(req.params.token);
  } catch (err) {
    if (err.message === 'SYSTEM_CONFIG_ERROR') {
      console.error('Nedladdning: IIPAX_TOKEN_SECRET saknas eller är för kort.');
      return res.status(500).json({ error: 'Internal Server Error' });
    }
    if (err.code === 'EXPIRED') {
      return res.status(410).json({ error: 'Gone', message: 'Länken har gått ut. Ladda om sidan för att få en ny.' });
    }
    return res.status(403).json({ error: 'Forbidden', message: 'Ogiltig länk.' });
  }

  // Om anropet ändå är inloggat måste det vara samma användare som fick länken.
  if (req.user && req.user.username && claims.u && req.user.username !== claims.u) {
    return res.status(403).json({ error: 'Forbidden', message: 'Länken tillhör en annan användare.' });
  }

  const controller = new AbortController();
  res.on('close', () => controller.abort()); // avbryt hämtningen om användaren stänger fliken

  try {
    const fileUrl = await iipax.getFileUrl(claims.f);
    if (!fileUrl) {
      return res.status(404).json({ error: 'Not Found', message: 'Filen finns inte i arkivet.' });
    }

    const target = new URL(fileUrl, process.env.IIPAX_URL);
    if (target.protocol !== 'https:' && target.protocol !== 'http:') {
      throw new Error(`Oväntat protokoll i fil-URL: ${target.protocol}`);
    }

    const upstream = await fetch(target, { signal: controller.signal });
    if (!upstream.ok || !upstream.body) {
      console.error(`Nedladdning: iipax archive svarade HTTP ${upstream.status} för fil-URL`);
      return res.status(502).json({ error: 'Bad Gateway', message: 'Filen kunde inte hämtas från arkivet.' });
    }

    const ext = extensionOf(claims.n);
    const inlineType = INLINE_TYPES[ext];
    const contentType = inlineType || OTHER_TYPES[ext] || upstream.headers.get('content-type') || 'application/octet-stream';
    const forceDownload = req.query.download === '1';
    const disposition = inlineType && !forceDownload ? 'inline' : 'attachment';

    res.status(200);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', contentDisposition(disposition, claims.n));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    const length = upstream.headers.get('content-length');
    if (length) res.setHeader('Content-Length', length);

    console.log(`iipax nedladdning: användare=${claims.u || '(okänd)'} fil=${claims.n}`);
    await pipeline(Readable.fromWeb(upstream.body), res);
  } catch (err) {
    if (controller.signal.aborted) return; // klienten avbröt
    console.error('Fel vid nedladdning från iipax archive:', err);
    if (!res.headersSent) {
      return res.status(502).json({ error: 'Bad Gateway', message: 'Filen kunde inte hämtas från arkivet.' });
    }
    res.destroy(err); // strömmen har redan börjat; avbryt hellre än att skicka en trasig fil
  }
};

module.exports = handleIipaxDownload;
