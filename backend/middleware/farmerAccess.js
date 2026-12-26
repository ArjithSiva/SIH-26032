const Booking = require('../models/Booking');

const tail = (value) => (value ? `XXXX${String(value).slice(-4)}` : value);

function maskFarmer(body) {
  if (!body || typeof body !== 'object' || !('mobileNumber' in body)) return body;
  const out = { ...body };
  if (out.aadharNumber) out.aadharNumber = tail(out.aadharNumber);
  if (out.bankDetails?.accountNumber) {
    out.bankDetails = { ...out.bankDetails, accountNumber: tail(out.bankDetails.accountNumber) };
  }
  return out;
}

// An officer only reaches farmers who have a booking (including walk-in) at
// their centre, and never sees full Aadhaar or bank numbers.
async function officerScope(req, res, next) {
  if (req.user?.role !== 'officer') return next();
  try {
    if (!(await Booking.exists({ farmer: req.params.id, centre: req.user.centre }))) {
      return res.status(403).json({ message: 'This farmer has no booking at your centre' });
    }
  } catch {
    return res.status(400).json({ message: 'Invalid farmer id' });
  }
  const send = res.json.bind(res);
  res.json = (body) => send(maskFarmer(body?.toJSON ? body.toJSON() : body));
  return next();
}

module.exports = { officerScope, maskFarmer };
