const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const User = require('../models/User');
const EmailOtp = require('../models/EmailOtp');
const Message = require('../models/Message');
const upload = require('../config/cloudinary');
const jwt = require('jsonwebtoken');
const { authenticateUser } = require('../utils/auth-middleware');
const { setAuthCookie, removeAuthCookie } = require('../utils/auth-cookies');
const { maskProfilePhoto, streamBlurredPhoto } = require('../utils/photo-privacy');
const Joi = require('joi');
const sendEmail = require('../utils/emailService');

const registerSchema = Joi.object({
  name: Joi.string().min(2).max(50).required(),
  email: Joi.string().email().required(),
  password: Joi.string().min(8).required(),
  age: Joi.number().integer().min(18).max(100).optional(),
  maritalStatus: Joi.string().valid('Single', 'Divorced', 'Widowed').optional(),
  gender: Joi.string().valid('Male', 'Female').optional(),
  job: Joi.string().max(100).optional(),
  location: Joi.string().max(100).optional(),
  education: Joi.string().max(100).optional(),
  salary: Joi.string().max(50).optional(),
  assets: Joi.string().max(200).optional(),
  description: Joi.string().max(500).optional(),
  phone: Joi.string().pattern(/^[0-9+\-\s()]+$/).max(20).optional(),
  height: Joi.string().max(50).optional().allow(''),
  childrenCount: Joi.number().integer().min(0).max(20).optional().allow(''),
  community: Joi.string().max(100).optional().allow(''),
  emailVerificationToken: Joi.string().min(16).max(256).optional(),
  otp: Joi.string().pattern(/^\d{6}$/).optional()
});

const sendRegisterOtpSchema = Joi.object({
  email: Joi.string().email().required(),
  name: Joi.string().max(100).optional().allow('')
});

const verifyRegisterOtpSchema = Joi.object({
  email: Joi.string().email().required(),
  otp: Joi.string().pattern(/^\d{6}$/).required()
});

const loginSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().required()
});

const updateProfileSchema = Joi.object({
  name: Joi.string().min(2).max(50).optional(),
  age: Joi.number().integer().min(18).max(100).optional().allow('', null),
  maritalStatus: Joi.string().valid('Single', 'Divorced', 'Widowed', '').optional(),
  gender: Joi.string().valid('Male', 'Female', 'Other', '').optional(),
  job: Joi.string().max(100).optional().allow(''),
  location: Joi.string().max(100).optional().allow(''),
  education: Joi.string().max(100).optional().allow(''),
  salary: Joi.string().max(50).optional().allow(''),
  assets: Joi.string().max(200).optional().allow(''),
  description: Joi.string().max(500).optional().allow(''),
  height: Joi.string().max(50).optional().allow(''),
  childrenCount: Joi.number().integer().min(0).max(20).optional().allow('', null),
  community: Joi.string().max(100).optional().allow('')
});

const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

function hashOtp(otp) {
  return crypto.createHash('sha256').update(String(otp)).digest('hex');
}

function verifyHashedOtp(storedHash, inputOtp) {
  if (!storedHash || !inputOtp) return false;
  const inputHash = hashOtp(inputOtp);
  const a = Buffer.from(storedHash, 'utf8');
  const b = Buffer.from(inputHash, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}


router.post('/send-register-otp', async (req, res) => {
  try {
    const { error } = sendRegisterOtpSchema.validate(req.body);
    if (error) return res.status(400).json({ message: 'Please enter a valid email address.' });

    const email = req.body.email.toLowerCase().trim();
    const displayName = (req.body.name || 'Member').trim();

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: 'An account with this email already exists. Please login.' });
    }

    const existingOtp = await EmailOtp.findOne({ email });
    if (existingOtp && existingOtp.requestedAt && (Date.now() - existingOtp.requestedAt.getTime()) < 60000) {
      const remainingSeconds = Math.ceil((60000 - (Date.now() - existingOtp.requestedAt.getTime())) / 1000);
      return res.status(429).json({ message: `Please wait ${remainingSeconds} seconds before requesting a new OTP.` });
    }

    const otp = crypto.randomInt(100000, 1000000).toString();
    const now = new Date();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    await EmailOtp.findOneAndUpdate(
      { email },
      {
        $set: {
          email,
          otpHash: hashOtp(otp),
          expiresAt,
          requestedAt: now,
          attempts: 0,
          verified: false,
        },
        $unset: {
          verifiedAt: 1,
          verificationTokenHash: 1,
        }
      },
      { upsert: true, new: true }
    );

    const htmlContent = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 10px;">
        <h2 style="color: #7CB356; text-align: center;">Al Fattah Matrimony</h2>
        <p>Assalamu Alaikum <strong>${escapeHtml(displayName)}</strong>,</p>
        <p>Thank you for registering with Al Fattah Matrimony. Please use the 6-digit OTP below to verify your email address:</p>
        <div style="text-align: center; margin: 30px 0;">
          <span style="font-size: 32px; font-weight: bold; letter-spacing: 5px; color: #333; background: #f4f4f4; padding: 10px 20px; border-radius: 5px; border: 1px dashed #7CB356;">${otp}</span>
        </div>
        <p style="color: #555;">This OTP is valid for <strong>10 minutes</strong>. Do not share this code with anyone.</p>
        <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;">
        <p style="font-size: 12px; color: #888; text-align: center;">If you did not try to create an account, you can safely ignore this email.</p>
      </div>
    `;

    await sendEmail({
      email,
      subject: 'Email Verification OTP - Al Fattah Matrimony',
      html: htmlContent
    });

    res.json({ message: 'Verification OTP sent to your email.' });
  } catch (err) {
    console.error('Send Register OTP error:', err);
    res.status(500).json({ message: 'Failed to send verification OTP. Please try again later.' });
  }
});

router.post('/verify-register-otp', async (req, res) => {
  try {
    const { error } = verifyRegisterOtpSchema.validate(req.body);
    if (error) return res.status(400).json({ message: 'Please enter a valid email and 6-digit OTP.' });

    const email = req.body.email.toLowerCase().trim();
    const otp = req.body.otp.trim();

    const otpRecord = await EmailOtp.findOne({ email });
    if (!otpRecord) {
      return res.status(400).json({ message: 'OTP not found or expired. Please request a new OTP.' });
    }

    if (otpRecord.expiresAt < new Date()) {
      await EmailOtp.deleteOne({ _id: otpRecord._id });
      return res.status(400).json({ message: 'OTP has expired. Please request a new OTP.' });
    }

    if (otpRecord.attempts >= 5) {
      await EmailOtp.deleteOne({ _id: otpRecord._id });
      return res.status(400).json({ message: 'Too many failed attempts. Please request a new OTP.' });
    }

    if (!verifyHashedOtp(otpRecord.otpHash, otp)) {
      otpRecord.attempts += 1;
      await otpRecord.save();
      return res.status(400).json({ message: 'Invalid OTP code.' });
    }

    const verificationToken = crypto.randomBytes(32).toString('hex');
    otpRecord.verified = true;
    otpRecord.verifiedAt = new Date();
    otpRecord.verificationTokenHash = hashOtp(verificationToken);
    otpRecord.expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes to complete form submit
    await otpRecord.save();

    res.json({
      message: 'Email verified successfully!',
      verificationToken
    });
  } catch (err) {
    console.error('Verify Register OTP error:', err);
    res.status(500).json({ message: 'OTP verification failed. Please try again.' });
  }
});

router.post('/register', upload.single('profilePhoto'), async (req, res) => {
  try {
    const { error } = registerSchema.validate(req.body);
    if (error) return res.status(400).json({ message: error.details[0].message });

    let { name, email, password, age, maritalStatus, gender, job, location, education, salary, assets, description, phone, height, childrenCount, community, emailVerificationToken, otp } = req.body;
    email = email.toLowerCase().trim();

    // Enforce mandatory email OTP verification BEFORE allowing registration into MongoDB
    const otpRecord = await EmailOtp.findOne({ email });
    if (!otpRecord || otpRecord.expiresAt < new Date()) {
      return res.status(400).json({ message: 'Email OTP verification is required before registering. Please request and verify an OTP.' });
    }

    let isOtpAuthorized = false;
    if (emailVerificationToken && otpRecord.verified && otpRecord.verificationTokenHash) {
      isOtpAuthorized = verifyHashedOtp(otpRecord.verificationTokenHash, emailVerificationToken.trim());
    } else if (otp && otpRecord.attempts < 5) {
      isOtpAuthorized = verifyHashedOtp(otpRecord.otpHash, otp.trim());
      if (!isOtpAuthorized) {
        otpRecord.attempts += 1;
        await otpRecord.save();
      }
    }

    if (!isOtpAuthorized) {
      return res.status(400).json({ message: 'Invalid or unverified email OTP. Please verify your email with the OTP sent to you.' });
    }

    if (!passwordRegex.test(password)) {
      return res.status(400).json({ message: 'Password must be at least 8 characters and include uppercase, lowercase, number, and special character.' });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) return res.status(400).json({ message: 'User already exists' });

    const salt = await bcrypt.genSalt(12);
    const hashedPassword = await bcrypt.hash(password, salt);

    const user = new User({
      name,
      email,
      password: hashedPassword,
      age,
      maritalStatus,
      gender,
      job,
      location,
      education,
      salary,
      assets,
      description,
      phone,
      profilePhoto: req.file ? req.file.path : '',
      height: height || '',
      childrenCount: maritalStatus === 'Widowed' ? (Number(childrenCount) || 0) : 0,
      community: community || 'Tamil Muslim',
      isEmailVerified: true
    });

    await user.save();

    // Consume the used OTP record so it cannot be reused
    await EmailOtp.deleteOne({ _id: otpRecord._id }).catch(() => {});

    // Create notification for admin
    try {
      const adminNotification = new Message({
        name: 'System',
        email: 'system@alfattahnikkah.com',
        subject: 'New User Registration',
        message: `A new user named ${user.name} (${user.email}) has registered.`,
        type: 'notification'
      });
      await adminNotification.save();
    } catch (notificationError) {
      console.error('Failed to create admin notification:', notificationError);
    }

    // Emit real-time notification to admin
    try {
      const { io } = require('../socket');
      const { sendPushNotification } = require('../utils/pushNotifications');
      const payload = { 
        title: 'New User Registration',
        body: `${user.name} just joined Al Fattah Nikkah.`,
        type: 'registration', 
        user: { name: user.name, email: user.email } 
      };
      
      io.emit('admin-notification', payload);
      sendPushNotification(payload);
    } catch (socketError) {
      console.error('Failed to emit socket notification:', socketError);
    }

    const token = jwt.sign({ id: user._id, email: user.email, tv: user.tokenVersion || 0 }, process.env.JWT_SECRET, { expiresIn: '7d' });
    setAuthCookie(res, 'user_token', token);

    res.status(201).json({
      message: 'Registration successful',
      user: { _id: user._id, name: user.name, email: user.email, gender: user.gender },
      profilePhoto: user.profilePhoto,
      token
    });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/login', async (req, res) => {
  const { error } = loginSchema.validate(req.body);
  if (error) return res.status(400).json({ message: error.details[0].message });

  let { email, password } = req.body;
  email = email?.toLowerCase().trim();
  try {
    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ message: 'Invalid credentials' });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(400).json({ message: 'Invalid credentials' });

    const token = jwt.sign({ id: user._id, email: user.email, tv: user.tokenVersion || 0 }, process.env.JWT_SECRET, { expiresIn: '7d' });
    setAuthCookie(res, 'user_token', token);

    res.json({
      message: 'Login successful',
      user: { _id: user._id, name: user.name, email: user.email, gender: user.gender },
      token
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

// Server-side blurred photo proxy: NEVER exposes the raw Cloudinary URL to unpaid users
router.get('/photo-blur/:id', async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select('profilePhoto');
    if (!user || !user.profilePhoto) {
      return res.status(404).json({ message: 'Photo not found' });
    }
    return await streamBlurredPhoto(user.profilePhoto, res);
  } catch (err) {
    if (err.kind === 'ObjectId') return res.status(404).json({ message: 'Invalid Profile ID format' });
    console.error('Blurred photo proxy error:', err);
    return res.status(500).json({ message: 'Failed to load photo' });
  }
});

router.get('/profiles', async (req, res) => {
  try {
    // Require authenticated user or admin session
    let isAdmin = false;
    let requester = null;

    const adminToken = req.cookies?.admin_token;
    if (adminToken) {
      try {
        const decoded = jwt.verify(adminToken, process.env.JWT_SECRET);
        if (decoded.role === 'admin' || decoded.role === 'superadmin') {
          isAdmin = true;
        }
      } catch (err) {}
    }

    if (!isAdmin) {
      const userToken = req.cookies?.user_token || (req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.split(' ')[1] : null);
      if (!userToken) {
        return res.status(401).json({ message: 'Access denied. Please log in.' });
      }
      try {
        const decoded = jwt.verify(userToken, process.env.JWT_SECRET);
        requester = await User.findById(decoded.id).select('gender hasPaid tokenVersion');
        if (!requester || (decoded.tv ?? 0) !== (requester.tokenVersion || 0)) {
          return res.status(401).json({ message: 'Invalid session. Please log in.' });
        }
      } catch (err) {
        return res.status(401).json({ message: 'Token is not valid' });
      }
    }

    const query = {};

    if (req.query.minAge || req.query.maxAge) {
      query.age = {};
      if (req.query.minAge) query.age.$gte = Number(req.query.minAge);
      if (req.query.maxAge) query.age.$lte = Number(req.query.maxAge);
    }

    if (req.query.location) {
      query.location = { $regex: escapeRegex(req.query.location), $options: 'i' };
    }

    // Enforce opposite-gender visibility for logged-in users (Male -> Female, Female -> Male)
    let forcedOppositeGender = false;
    if (requester) {
      query._id = { $ne: requester._id };
      const requesterGender = requester.gender?.trim().toLowerCase();
      if (requesterGender === 'male') {
        query.gender = { $regex: '^female$', $options: 'i' };
        forcedOppositeGender = true;
      } else if (requesterGender === 'female') {
        query.gender = { $regex: '^male$', $options: 'i' };
        forcedOppositeGender = true;
      }
    }

    if (!forcedOppositeGender && req.query.gender && req.query.gender !== 'All Genders') {
      query.gender = { $regex: `^${escapeRegex(req.query.gender.trim())}$`, $options: 'i' };
    }

    if (req.query.maritalStatus && req.query.maritalStatus !== 'Any Status') {
      query.maritalStatus = req.query.maritalStatus;
    }

    if (req.query.education && req.query.education !== 'All Education') {
      query.education = { $regex: escapeRegex(req.query.education), $options: 'i' };
    }

    if (req.query.salary && req.query.salary !== 'Any Salary') {
      query.salary = req.query.salary;
    }

    if (req.query.job && req.query.job !== 'Any Job') {
      query.job = { $regex: escapeRegex(req.query.job), $options: 'i' };
    }

    query.isAdminApproved = true;
    query.isMarried = { $ne: true };

    const limit = Math.min(parseInt(req.query.limit, 10) || 20, 100);
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const skip = (page - 1) * limit;

    const rawUsers = await User.find(query)
      .select('-password -phone -email')
      .limit(limit)
      .skip(skip)
      .sort({ createdAt: -1 });

    const canSeeClearPhotos = isAdmin || Boolean(requester?.hasPaid);
    const users = rawUsers.map((u) => maskProfilePhoto(u, canSeeClearPhotos));

    const total = await User.countDocuments(query);

    res.json({
      users,
      pagination: {
        total,
        page,
        limit,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (err) {
    console.error('Search Error:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/profile/:id', async (req, res) => {
  try {
    const targetId = req.params.id;
    let isAuthenticated = false;
    let canSeeContact = false;

    // 1. Check for Admin Token
    const adminToken = req.cookies?.admin_token;
    if (adminToken) {
      try {
        const decoded = jwt.verify(adminToken, process.env.JWT_SECRET);
        if (decoded.role === 'admin' || decoded.role === 'superadmin') {
          isAuthenticated = true;
          canSeeContact = true;
        }
      } catch (err) {}
    }

    // 2. Check for User Token if not already authenticated as admin
    if (!isAuthenticated) {
      const userToken = req.cookies?.user_token || (req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.split(' ')[1] : null);
      if (userToken) {
        try {
          const decoded = jwt.verify(userToken, process.env.JWT_SECRET);
          const requester = await User.findById(decoded.id).select('hasPaid tokenVersion');
          if (requester && (decoded.tv ?? 0) === (requester.tokenVersion || 0)) {
            isAuthenticated = true;
            if (decoded.id === targetId || requester.hasPaid) {
              canSeeContact = true;
            }
          }
        } catch (err) {}
      }
    }

    if (!isAuthenticated) {
      return res.status(401).json({ message: 'Access denied. Please log in.' });
    }

    const selectFields = canSeeContact ? '-password' : '-password -phone -email';
    const user = await User.findById(targetId).select(selectFields);

    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(maskProfilePhoto(user, canSeeContact));
  } catch (err) {
    console.error('Profile Fetch Error:', err);
    if (err.kind === 'ObjectId') return res.status(404).json({ message: 'Invalid Profile ID format' });
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/me', authenticateUser, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(user);
  } catch (err) {
    console.error('Me error:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

router.put('/update/:id', authenticateUser, async (req, res) => {
  try {
    if (req.user.id !== req.params.id) return res.status(403).json({ message: 'Access denied. You can only update your own profile.' });

    const { error, value: safeUpdates } = updateProfileSchema.validate(req.body, { stripUnknown: true });
    if (error) return res.status(400).json({ message: error.details[0].message });

    if (safeUpdates.age === '' || safeUpdates.age === null) {
      delete safeUpdates.age;
    }
    if (safeUpdates.maritalStatus && safeUpdates.maritalStatus !== 'Widowed') {
      safeUpdates.childrenCount = 0;
    } else if (safeUpdates.childrenCount === '' || safeUpdates.childrenCount === null) {
      safeUpdates.childrenCount = 0;
    }

    const updatedUser = await User.findByIdAndUpdate(req.params.id, { $set: safeUpdates }, { new: true }).select('-password');
    res.json(updatedUser);
  } catch (err) {
    console.error('Update error:', err);
    res.status(500).json({ message: 'Update failed' });
  }
});

router.put('/update-photo/:id', authenticateUser, upload.single('profilePhoto'), async (req, res) => {
  try {
    if (req.user.id !== req.params.id) return res.status(403).json({ message: 'Access denied. You can only update your own photo.' });
    if (!req.file) return res.status(400).json({ message: 'No file uploaded' });

    const updatedUser = await User.findByIdAndUpdate(req.params.id, { $set: { profilePhoto: req.file.path } }, { new: true }).select('-password');
    res.json(updatedUser);
  } catch (err) {
    console.error('Photo update error:', err);
    res.status(500).json({ message: 'Photo update failed' });
  }
});

router.post('/logout', async (req, res) => {
  try {
    const userToken = req.cookies?.user_token || (req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.split(' ')[1] : null);
    if (userToken) {
      const decoded = jwt.verify(userToken, process.env.JWT_SECRET);
      if (decoded?.id) {
        await User.findByIdAndUpdate(decoded.id, { $inc: { tokenVersion: 1 } });
      }
    }
  } catch (err) {
    // Ignore expired/invalid token on logout
  }
  removeAuthCookie(res, 'user_token');
  res.json({ message: 'Logged out successfully' });
});

router.post('/forgot-password', async (req, res) => {
  let { email } = req.body;
  email = email?.toLowerCase().trim();
  try {
    const user = await User.findOne({ email });
    if (!user) {
      // Prevent user enumeration: return success response even if email doesn't exist
      return res.json({ message: 'OTP sent to your email.' });
    }

    if (user.otpRequestedAt && (Date.now() - user.otpRequestedAt) < 60000) {
      const remainingSeconds = Math.ceil((60000 - (Date.now() - user.otpRequestedAt)) / 1000);
      return res.status(429).json({ message: `Please wait ${remainingSeconds} seconds before requesting a new OTP.` });
    }

    const otp = crypto.randomInt(100000, 1000000).toString();
    user.resetOtp = hashOtp(otp);
    user.resetOtpExpire = Date.now() + 5 * 60 * 1000;
    user.otpRequestedAt = Date.now();
    user.otpAttempts = 0; // Reset attempts on request of a new OTP
    await user.save();

    const htmlContent = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 10px;">
        <h2 style="color: #c92c3a; text-align: center;">Al Fattah Matrimony</h2>
        <p>Hello <strong>${escapeHtml(user.name)}</strong>,</p>
        <p>You requested a password reset. Use the following 6-digit OTP to proceed:</p>
        <div style="text-align: center; margin: 30px 0;">
          <span style="font-size: 32px; font-weight: bold; letter-spacing: 5px; color: #333; background: #f4f4f4; padding: 10px 20px; border-radius: 5px; border: 1px dashed #c92c3a;">${otp}</span>
        </div>
        <p style="color: #555;">This OTP is valid for <strong>5 minutes</strong>. If you did not request this, please ignore this email or contact support.</p>
        <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;">
        <p style="font-size: 12px; color: #888; text-align: center;">Secure Message: Never share your OTP with anyone. Our team will never ask for your password or OTP.</p>
      </div>
    `;

    await sendEmail({
      email: user.email,
      subject: 'Password Reset OTP - Al Fattah Matrimony',
      html: htmlContent
    });

    res.json({ message: 'OTP sent to your email.' });
  } catch (err) {
    console.error('Forgot Password Error:', err);
    res.status(500).json({ message: 'Failed to send OTP. Please try again later.' });
  }
});

router.post('/verify-otp', async (req, res) => {
  let { email, otp } = req.body;
  email = email?.toLowerCase().trim();
  otp = otp?.trim();
  try {
    const user = await User.findOne({ email });
    if (!user || !user.resetOtp) {
      return res.status(400).json({ message: 'Invalid OTP code.' });
    }
    
    if (new Date(user.resetOtpExpire) < new Date()) {
      return res.status(400).json({ message: 'OTP has expired. Please request a new one.' });
    }

    if (user.otpAttempts >= 5) {
      user.resetOtp = undefined;
      user.resetOtpExpire = undefined;
      user.otpAttempts = 0;
      await user.save();
      return res.status(400).json({ message: 'Too many failed attempts. Please request a new OTP.' });
    }
    
    if (!verifyHashedOtp(user.resetOtp, otp)) {
      user.otpAttempts += 1;
      await user.save();
      return res.status(400).json({ message: 'Invalid OTP code.' });
    }

    res.json({ message: 'OTP verified successfully. You can now reset your password.' });
  } catch (err) {
    console.error('Verify OTP error:', err);
    res.status(500).json({ message: 'Verification failed.' });
  }
});

router.post('/reset-password', async (req, res) => {
  let { email, otp, newPassword } = req.body;
  email = email?.toLowerCase().trim();
  otp = otp?.trim();
  try {
    const user = await User.findOne({ email });
    if (!user || !user.resetOtp) {
      return res.status(400).json({ message: 'Invalid OTP code. Please start again.' });
    }

    if (new Date(user.resetOtpExpire) < new Date()) {
      return res.status(400).json({ message: 'OTP has expired. Please start again.' });
    }

    if (user.otpAttempts >= 5) {
      user.resetOtp = undefined;
      user.resetOtpExpire = undefined;
      user.otpAttempts = 0;
      await user.save();
      return res.status(400).json({ message: 'Too many failed attempts. Please request a new OTP.' });
    }

    if (!verifyHashedOtp(user.resetOtp, otp)) {
      user.otpAttempts += 1;
      await user.save();
      return res.status(400).json({ message: 'Invalid OTP code. Please start again.' });
    }

    if (!passwordRegex.test(newPassword)) {
      return res.status(400).json({ message: 'Password must be at least 8 characters and include uppercase, lowercase, number, and special character.' });
    }

    const salt = await bcrypt.genSalt(12);
    user.password = await bcrypt.hash(newPassword, salt);
    user.resetOtp = undefined;
    user.resetOtpExpire = undefined;
    user.otpAttempts = 0; // Clear attempts on successful reset
    user.tokenVersion = (user.tokenVersion || 0) + 1; // Revoke all existing sessions
    await user.save();

    res.json({ message: 'Password reset successful. You can now login with your new password.' });
  } catch (err) {
    console.error('Reset password error:', err);
    res.status(500).json({ message: 'Password reset failed.' });
  }
});

module.exports = router;
