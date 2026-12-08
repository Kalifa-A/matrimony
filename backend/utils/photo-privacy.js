const fetch = require('node-fetch');

/**
 * Resolves a safe profilePhoto URL for the requesting user.
 * - Paid users, admins, and the profile owner receive the original clear photo URL.
 * - Unpaid users NEVER receive the raw Cloudinary URL; they receive a backend
 *   blurred-proxy path (/api/auth/photo-blur/:id) that only serves blurred pixels.
 */
function maskProfilePhoto(userDoc, canSeeClear) {
  const obj = typeof userDoc.toObject === 'function' ? userDoc.toObject() : { ...userDoc };
  const hasPhoto = Boolean(obj.profilePhoto && String(obj.profilePhoto).trim());
  obj.hasPhoto = hasPhoto;

  if (!canSeeClear && hasPhoto) {
    obj.profilePhoto = `/api/auth/photo-blur/${obj._id}`;
  }

  return obj;
}

/**
 * Builds a heavily blurred, low-resolution Cloudinary transformation URL
 * for server-side fetching only (never sent to the client).
 */
function buildCloudinaryBlurredUrl(originalUrl) {
  if (!originalUrl || typeof originalUrl !== 'string') return null;
  try {
    const parsed = new URL(originalUrl);
    if (parsed.hostname !== 'res.cloudinary.com') return null;
    if (!parsed.pathname.includes('/upload/')) return null;

    // Insert heavy server-side blur + downscale transform right after /upload/
    parsed.pathname = parsed.pathname.replace(
      '/upload/',
      '/upload/e_blur:2000,w_180,q_40,f_jpg/'
    );
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Streams a server-side blurred image to the Express response without ever
 * exposing the underlying original image URL.
 */
async function streamBlurredPhoto(originalUrl, res) {
  const blurredUrl = buildCloudinaryBlurredUrl(originalUrl);
  if (!blurredUrl) {
    return res.status(404).json({ message: 'Photo unavailable' });
  }

  const upstream = await fetch(blurredUrl, { timeout: 10000 });
  if (!upstream.ok) {
    return res.status(404).json({ message: 'Photo unavailable' });
  }

  const contentType = upstream.headers.get('content-type') || 'image/jpeg';
  res.setHeader('Content-Type', contentType);
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  const buffer = await upstream.buffer();
  return res.send(buffer);
}

module.exports = {
  maskProfilePhoto,
  buildCloudinaryBlurredUrl,
  streamBlurredPhoto,
};
