import { connectDatabase } from '../../config/database.js';

/** A listing's photos in the order they are shown. */
export const photosOf = (makerId) =>
  connectDatabase().prepare('SELECT id, caption FROM maker_photos WHERE maker_id = ? ORDER BY sort_order, id').all(makerId);
