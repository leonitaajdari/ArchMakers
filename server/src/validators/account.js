// Checks for the sign-up and sign-in forms (docs/flow-1.md, section 4, "Account").
// Returns { value, fields } where `fields` holds one message per wrong field, or null.

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 128;
const NAME_MAX = 100;

const text = (value) => (typeof value === 'string' ? value.trim() : '');

export function validateRegister(body) {
  const input = body && typeof body === 'object' ? body : {};
  const value = {
    email: text(input.email).toLowerCase(),
    name: text(input.name),
    // never trimmed: spaces can be part of a password
    password: typeof input.password === 'string' ? input.password : '',
  };
  // `role` is not read on purpose: sign-up always creates an architect.

  const fields = {};
  if (!EMAIL.test(value.email) || value.email.length > 254) fields.email = 'Enter a valid email address.';
  if (value.name === '') fields.name = 'Enter your name.';
  else if (value.name.length > NAME_MAX) fields.name = `Use at most ${NAME_MAX} characters.`;
  if (value.password.length < PASSWORD_MIN) fields.password = `Use at least ${PASSWORD_MIN} characters.`;
  else if (value.password.length > PASSWORD_MAX) fields.password = `Use at most ${PASSWORD_MAX} characters.`;

  return { value, fields: Object.keys(fields).length ? fields : null };
}

export function validateLogin(body) {
  const input = body && typeof body === 'object' ? body : {};
  const value = { email: text(input.email).toLowerCase(), password: typeof input.password === 'string' ? input.password : '' };
  const fields = {};
  if (value.email === '') fields.email = 'Enter your email address.';
  if (value.password === '') fields.password = 'Enter your password.';
  return { value, fields: Object.keys(fields).length ? fields : null };
}
