// Company photos (docs/flow-2.md, step 4). Kept in uploads/photos/, apart from the
// confidential 3D files: photos are public, 3D files never are.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { env } from '../config/env.js';

export const MAX_PHOTO_MB = 10;
const photoDir = path.join(env.uploadDir, 'photos');
const photoPath = (storedName) => path.join(photoDir, path.basename(storedName)); // basename() stops "../" tricks

// In memory first: a file that isn't really a picture never reaches the disk.
export const receivePhoto = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PHOTO_MB * 1024 * 1024, files: 1, fields: 5 },
}).single('photo');

// Random name, and the ending comes from the real picture type, not from the browser.
export function savePhoto(buffer, type) {
  fs.mkdirSync(photoDir, { recursive: true });
  const storedName = `${crypto.randomUUID()}.${type}`;
  fs.writeFileSync(photoPath(storedName), buffer);
  return storedName;
}

export const removePhoto = (storedName) => fs.rmSync(photoPath(storedName), { force: true });
export const existingPhotoPath = (storedName) => (fs.existsSync(photoPath(storedName)) ? photoPath(storedName) : null);
