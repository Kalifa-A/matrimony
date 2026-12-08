const cloudinary = require('cloudinary').v2;
const multer = require('multer');

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

/**
 * Verifies real image magic bytes to prevent spoofed Content-Type uploads (e.g., HTML/SVG disguised as .jpg).
 */
function hasValidImageMagicBytes(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return false;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return true;
  }
  // WebP: RIFF....WEBP
  if (
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return true;
  }
  return false;
}

const fileFilter = (req, file, cb) => {
  if (ALLOWED_MIME_TYPES.has(file.mimetype?.toLowerCase())) {
    cb(null, true);
  } else {
    cb(new Error('Only image files are allowed!'), false);
  }
};

const memoryUpload = multer({
  storage: multer.memoryStorage(),
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
  },
});

function uploadBufferToCloudinary(buffer) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: 'tn_matrimony_profiles',
        resource_type: 'image',
        allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
        transformation: [{ width: 500, height: 500, crop: 'limit' }],
      },
      (error, result) => {
        if (error) return reject(error);
        return resolve(result);
      }
    );
    stream.end(buffer);
  });
}

/**
 * Drop-in replacement for multer-storage-cloudinary with magic-byte validation
 * and Cloudinary v2 streaming uploads. Sets req.file.path to the secure URL.
 */
const upload = {
  single(fieldName) {
    const parseMiddleware = memoryUpload.single(fieldName);
    return (req, res, next) => {
      parseMiddleware(req, res, async (err) => {
        if (err) return next(err);
        if (!req.file) return next();

        if (!hasValidImageMagicBytes(req.file.buffer)) {
          return next(new Error('Only image files are allowed!'));
        }

        try {
          const result = await uploadBufferToCloudinary(req.file.buffer);
          req.file.path = result.secure_url;
          req.file.filename = result.public_id;
          return next();
        } catch (uploadErr) {
          return next(uploadErr);
        }
      });
    };
  },
  hasValidImageMagicBytes,
};

module.exports = upload;
