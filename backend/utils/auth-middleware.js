const jwt = require('jsonwebtoken');
const User = require('../models/User');

const authenticateUser = async (req, res, next) => {
  // 1. Try to get token from cookies first
  let token = req.cookies?.user_token;

  // 2. Fallback to Authorization header
  if (!token) {
    const authHeader = req.headers['authorization'];
    token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;
  }

  if (!token) {
    return res.status(401).json({ message: "Access denied. Please log in." });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select('tokenVersion');
    if (!user) {
      return res.status(401).json({ message: "Session is no longer valid" });
    }
    const expectedTv = user.tokenVersion || 0;
    const tokenTv = decoded.tv ?? 0;
    if (tokenTv !== expectedTv) {
      return res.status(401).json({ message: "Session has been revoked. Please log in again." });
    }
    req.user = decoded;
    next();
  } catch (err) {
    res.status(401).json({ message: "Token is not valid" });
  }
};

module.exports = { authenticateUser };