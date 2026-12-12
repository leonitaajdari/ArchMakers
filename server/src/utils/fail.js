// One shape for every error the API sends (docs/flow-1.md, section 5):
// { error: 'code', message: 'text for people', fields?: { field: 'message under that field' } }
export function fail(res, status, error, message, fields) {
  return res.status(status).json(fields ? { error, message, fields } : { error, message });
}

export const notFound = (res, message = 'Request not found.') => fail(res, 404, 'not_found', message);

// Ids in the address must be positive whole numbers. Anything else can't be
// one of your records, so it gets the same 404 as someone else's id.
export function parseId(value) {
  return /^[1-9]\d{0,9}$/.test(value) ? Number(value) : null;
}
