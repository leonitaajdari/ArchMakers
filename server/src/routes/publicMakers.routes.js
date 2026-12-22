// Company pages (docs/flow-2.md, step 1). Open on purpose: mounted BEFORE the
// sign-in guard in app.js. Only a single page and its photos are open; the list
// GET /api/makers isn't here, so it still needs a signed-in architect.
import { Router } from 'express';
import { findPhotoFile, getPublicMaker } from '../services/makers/makerQueries.js';
import { countPageView } from '../services/plans/stats.js';
import { existingPhotoPath } from '../services/photoUploads.js';
import { notFound, parseId } from '../utils/fail.js';

const router = Router();

// GET /api/makers/:slug — anyone. Counts one page view, except for the claim form,
// which loads the same data (?view=claim) but isn't a visit to the page.
router.get('/:slug', (req, res) => {
  const found = getPublicMaker(req.params.slug);
  if (!found) return notFound(res, 'Company not found.');
  if (req.query.view !== 'claim') countPageView(found.id, req.user);
  res.status(200).json({ maker: found.maker });
});

// GET /api/makers/:slug/photos/:photoId — anyone.
router.get('/:slug/photos/:photoId', (req, res, next) => {
  const photoId = parseId(req.params.photoId);
  const storedName = photoId && findPhotoFile({ slug: req.params.slug, photoId, user: req.user });
  const file = storedName && existingPhotoPath(storedName);
  if (!file) return notFound(res, 'Photo not found.');
  res.set('X-Content-Type-Options', 'nosniff'); // the browser must treat it as a picture, nothing else
  res.sendFile(file, (err) => {
    if (err && !res.headersSent) next(err);
  });
});

export default router;
