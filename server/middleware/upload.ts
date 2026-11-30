import crypto from 'crypto';
import multer from 'multer';
import { MAX_UPLOAD_SIZE_BYTES, TMP_DIR } from '../config/constants.ts';
import { ensureStorageDirectories } from '../storage/diskStorage.ts';

ensureStorageDirectories();

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    ensureStorageDirectories();
    cb(null, TMP_DIR);
  },
  filename: (_req, _file, cb) => {
    cb(null, `upload-${crypto.randomUUID()}.tmp`);
  },
});

export const uploadMiddleware = multer({
  storage,
  limits: {
    fileSize: MAX_UPLOAD_SIZE_BYTES,
    files: 20,
  },
});
