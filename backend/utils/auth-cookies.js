/**
 * Unified Cookie Utility for Express
 * Sets secure HttpOnly cookies for authentication
 */

function isHttpsContext(res) {
  if (process.env.NODE_ENV === 'production') return true;
  const req = res?.req;
  if (req?.secure) return true;
  const forwardedProto = req?.headers?.['x-forwarded-proto'];
  if (typeof forwardedProto === 'string' && forwardedProto.split(',')[0].trim() === 'https') {
    return true;
  }
  return false;
}

function setAuthCookie(res, name, token) {
  const isSecure = isHttpsContext(res);

  res.cookie(name, token, {
    httpOnly: true,
    secure: isSecure,
    sameSite: isSecure ? 'none' : 'lax',
    maxAge: 60 * 60 * 24 * 7 * 1000, // 7 days in ms
    path: '/',
  });
}

function removeAuthCookie(res, name) {
  const isSecure = isHttpsContext(res);

  res.cookie(name, '', {
    httpOnly: true,
    secure: isSecure,
    sameSite: isSecure ? 'none' : 'lax',
    maxAge: 0,
    path: '/',
  });
}

module.exports = { setAuthCookie, removeAuthCookie };
