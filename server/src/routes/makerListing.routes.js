// The maker's own listing (docs/flow-2.md, step 4). The listing always comes
// from the session (req.user.makerId), so there is no listing id to change.
import { Router } from 'express';
import multer from 'multer';
import { addPhoto, deletePhoto, getOwnListing, updateListing } from '../services/makers/makerQueries.js';
import { MAX_PHOTO_MB, receivePhoto, removePhoto, savePhoto } from '../services/photoUploads.js';
import { FREE_PHOTOS } from '../services/plans/planStatus.js';
import { MAX_CAPTION, pictureType, validateListing } from '../validators/listing.js';
import { fail, notFound, parseId } from '../utils/fail.js';

const router = Router();
const invalid = (res, fields) => fail(res, 400, 'invalid_request', 'Please check the highlighted fields.', fields);

// GET /api/maker/listing
router.get('/', (req, res) => {
  res.status(200).json({ listing: getOwnListing(req.user.makerId) });
});

// PUT /api/maker/listing — replaces the editable fields. Name, city and website
// in the body are ignored: the claim was checked against them.
router.put('/', (req, res) => {
  const { value, fields } = validateListing(req.body);
  if (fields) return invalid(res, fields);
  updateListing(req.user.makerId, value);
  res.status(200).json({ listing: getOwnListing(req.user.makerId) });
});

// Runs multer and turns its errors into our 400 shape. The photo is only read into
// memory here, nothing is saved yet, so every error is about the upload itself.
function receive(req, res, next) {
  receivePhoto(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') return invalid(res, { photo: `The photo is larger than ${MAX_PHOTO_MB} MB.` });
    if (err instanceof multer.MulterError) return invalid(res, { photo: 'Upload one picture in the "photo" field.' });
    invalid(res, { photo: "The upload didn't arrive complete. Choose the photo again." }); // e.g. the connection dropped
  });
}

// POST /api/maker/listing/photos (multipart)
router.post('/photos', receive, (req, res) => {
  const fields = {};
  const type = pictureType(req.file?.buffer);
  if (!req.file) fields.photo = 'Choose a photo.';
  else if (!type) fields.photo = 'This file is not a JPG, PNG or WebP picture.';
  const caption = typeof req.body?.caption === 'string' ? req.body.caption.trim() : '';
  if (caption.length > MAX_CAPTION) fields.caption = `Use at most ${MAX_CAPTION} characters.`;
  if (Object.keys(fields).length) return invalid(res, fields);

  const storedName = savePhoto(req.file.buffer, type);
  let photo;
  try {
    photo = addPhoto({ makerId: req.user.makerId, storedName, caption: caption || null });
  } finally {
    if (!photo) removePhoto(storedName); // limit reached or the database failed: don't keep the file
  }
  if (!photo) {
    return fail(res, 409, 'photo_limit', `Free listings can show ${FREE_PHOTOS} photos. Delete one, or upgrade to Pro.`);
  }
  res.status(201).json({ photo: { ...photo, shown: true } });
});

// DELETE /api/maker/listing/photos/:photoId — someone else's photo → 404.
router.delete('/photos/:photoId', (req, res) => {
  const photoId = parseId(req.params.photoId);
  const storedName = photoId && deletePhoto({ makerId: req.user.makerId, photoId });
  if (!storedName) return notFound(res, 'Photo not found.');
  removePhoto(storedName);
  res.status(204).end();
});

export default router;
