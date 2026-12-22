const crypto = require('crypto');

// No 0/O/1/l/I so a printed password can be typed back correctly.
const ALPHABET = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';

function randomPassword(length = 12) {
  for (;;) {
    const out = Array.from({ length }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');
    if (/[a-z]/i.test(out) && /\d/.test(out)) return out;
  }
}

/** Returns why a new password is unacceptable, or '' when it is fine. */
function passwordProblem(next, current = '') {
  const value = String(next || '');
  if (value.length < 8) return 'New password must be at least 8 characters';
  if (!/[a-z]/i.test(value) || !/\d/.test(value)) return 'Use at least one letter and one number';
  if (current && value === current) return 'New password must differ from the current one';
  if (/^(admin|centre|center|password|harvq|qwerty)\W?\d*$/i.test(value)) return 'That password is too easy to guess';
  return '';
}

module.exports = { randomPassword, passwordProblem };
