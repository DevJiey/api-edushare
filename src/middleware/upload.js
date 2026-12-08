const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

const BASE_UPLOAD_DIR = process.env.VERCEL
  ? '/tmp/edushare-uploads'
  : path.join(__dirname, '../../uploads');

const PROOFS_DIR = path.join(BASE_UPLOAD_DIR, 'proofs');
const RESOURCES_DIR = path.join(BASE_UPLOAD_DIR, 'resources');

fs.mkdirSync(PROOFS_DIR, { recursive: true });
fs.mkdirSync(RESOURCES_DIR, { recursive: true });

function sanitizeFilename(originalName) {
  const ext = path.extname(originalName).toLowerCase();
  const base = path
    .basename(originalName, ext)
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 50);
  const suffix = crypto.randomBytes(6).toString('hex');
  return `${Date.now()}-${suffix}-${base || 'file'}${ext}`;
}

const proofStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, PROOFS_DIR),
  filename: (_req, file, cb) => cb(null, sanitizeFilename(file.originalname)),
});

const proofAllowedMimes = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const uploadProof = multer({
  storage: proofStorage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB for enrollment/ID proof
  fileFilter: (_req, file, cb) => {
    if (proofAllowedMimes.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid proof file type. Only JPG, PNG, WEBP, or PDF are allowed.'));
    }
  },
});

const resourceStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, RESOURCES_DIR),
  filename: (_req, file, cb) => cb(null, sanitizeFilename(file.originalname)),
});

const resourceAllowedMimes = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/zip',
  'application/x-zip-compressed',
]);

const uploadResource = multer({
  storage: resourceStorage,
  limits: { fileSize: 15 * 1024 * 1024 }, // 15 MB per Implementation Plan
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const validExt = ['.pdf', '.docx', '.zip'].includes(ext);
    if (resourceAllowedMimes.has(file.mimetype) || validExt) {
      cb(null, true);
    } else {
      cb(new Error('Invalid resource file type. Only PDF, DOCX, or ZIP files (max 15 MB) are allowed.'));
    }
  },
});

module.exports = {
  uploadProof,
  uploadResource,
  PROOFS_DIR,
  RESOURCES_DIR,
};
