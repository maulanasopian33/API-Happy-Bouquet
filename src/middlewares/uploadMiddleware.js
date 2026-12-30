"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (!ALLOWED_EXTENSIONS.includes(ext) || !ALLOWED_MIME_TYPES.includes(file.mimetype)) {
    return cb(new Error('Format file tidak didukung! Hanya file gambar JPG, JPEG, PNG, dan WebP yang diizinkan.'), false);
  }
  cb(null, true);
};

const createUploader = (folderName, prefix) => {
  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      const uploadPath = `public/uploads/${folderName}`;
      if (!fs.existsSync(uploadPath)) {
        fs.mkdirSync(uploadPath, { recursive: true });
      }
      cb(null, uploadPath);
    },
    filename: (req, file, cb) => {
      const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
      const ext = path.extname(file.originalname).toLowerCase();
      const safeExt = ALLOWED_EXTENSIONS.includes(ext) ? ext : '.jpg';
      cb(null, `${prefix}-${uniqueSuffix}${safeExt}`);
    },
  });

  return multer({
    storage: storage,
    fileFilter: fileFilter,
    limits: { fileSize: 2 * 1024 * 1024 },
  });
};

/** Upload ke memori (tanpa menyimpan file) — dipakai upload bytes ke Google. */
const createMemoryUploader = () => multer({
  storage: multer.memoryStorage(),
  fileFilter: fileFilter,
  limits: { fileSize: 2 * 1024 * 1024 },
});

const financeEvidenceExtensions = new Set(['.jpg', '.jpeg', '.png', '.webp', '.pdf']);
const financeEvidenceMimeTypes = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);
const financeEvidenceRoot = path.resolve(__dirname, '../../storage/finance-evidence');

const createFinancialEvidenceUploader = () => multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      fs.mkdirSync(financeEvidenceRoot, { recursive: true });
      cb(null, financeEvidenceRoot);
    },
    filename: (_req, file, cb) => {
      cb(null, `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`);
    },
  }),
  fileFilter: (_req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase();
    if (!financeEvidenceExtensions.has(extension) || !financeEvidenceMimeTypes.has(file.mimetype)) {
      return cb(new Error('Format bukti tidak didukung. Gunakan JPG, PNG, WebP, atau PDF.'));
    }
    cb(null, true);
  },
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
});

const createFinancialCsvUploader = () => multer({
  storage: multer.memoryStorage(),
  fileFilter: (_req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase();
    const mimeTypes = new Set([
      'text/csv',
      'application/csv',
      'application/vnd.ms-excel',
      'text/plain',
      'application/octet-stream',
    ]);
    if (extension !== '.csv' || !mimeTypes.has(file.mimetype)) {
      return cb(new Error('Format mutasi tidak didukung. Unggah file CSV.'));
    }
    cb(null, true);
  },
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
});

module.exports = {
  createUploader,
  createMemoryUploader,
  createFinancialEvidenceUploader,
  createFinancialCsvUploader,
  financeEvidenceRoot,
};
