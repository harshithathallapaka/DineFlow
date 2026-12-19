const crypto = require('crypto');

function generateCode() {
  return `RR-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

module.exports = generateCode;
