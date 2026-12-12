// Saving uploaded 3D files (rule 10: confidential).
// - Saved in env.uploadDir under a random name, so the name reveals nothing and
//   can't overwrite another file. The original name is kept in the database.
// - Never served as a static folder: GET /api/requests/:id/file checks access first.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { env } from '../config/env.js';
import { fileExtension } from '../validators/requestCheck.js';

fs.mkdirSync(env.uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: env.uploadDir,
  filename: (req, file, cb) => {
    const ext = fileExtension(file.originalname);
    cb(null, `${crypto.randomUUID()}${ext ? `.${ext}` : ''}`);
  },
});

// Accepts one file in the form field "file". Type and emptiness are checked
// afterwards with the same rules as "Check my request" (requestCheck.js).
export const uploadModelFile = multer({
  storage,
  defParamCharset: 'utf8', // keep names like "Wettbewerb-Grünau.stl" readable
  limits: { fileSize: env.maxUploadMb * 1024 * 1024, files: 1, fields: 30 },
}).single('file');

// Absolute path of a stored file, or null. basename() stops "../" tricks.
export function storedFilePath(storedName) {
  if (!storedName) return null;
  return path.join(env.uploadDir, path.basename(storedName));
}

export function removeStoredFile(storedName) {
  const filePath = storedFilePath(storedName);
  if (filePath) fs.rm(filePath, { force: true }, () => {});
}
