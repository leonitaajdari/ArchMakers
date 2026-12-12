// GET /api/requests/:id/file — architect or maker (rule 10).
// Only the architect who sent the request, or a maker it was sent to, can
// download the 3D file. Everyone else gets the same 404 as a missing file.
import { Router } from 'express';
import fs from 'node:fs';
import { findFileForUser } from '../services/requests/requestQueries.js';
import { storedFilePath } from '../services/uploads.js';
import { notFound, parseId } from '../utils/fail.js';

const router = Router();

router.get('/:id/file', (req, res, next) => {
  const requestId = parseId(req.params.id);
  const file = requestId && findFileForUser(requestId, req.user);
  const filePath = file && storedFilePath(file.storedName);
  if (!filePath || !fs.existsSync(filePath)) return notFound(res, 'File not found.');

  // Content-Disposition: attachment, with the original file name
  res.download(filePath, file.fileName, (err) => {
    if (err && !res.headersSent) next(err);
  });
});

export default router;
