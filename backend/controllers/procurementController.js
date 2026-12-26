const Booking = require('../models/Booking');
const CropRate = require('../models/CropRate');
const { logAudit } = require('../utils/audit');
const { broadcastEvent } = require('../utils/notificationSimulator');
const { assertOfficerOwnsCentre } = require('../middleware/auth');

const STAGES = Booking.PROCUREMENT_STAGES;
// The centre moves a booking this far; payment stages belong to the payment flow.
const CENTRE_STAGES = ['weighing', 'quality_verification', 'procurement_completed'];
const conflict = (message) => Object.assign(new Error(message), { status: 409 });

// A booking the centre can still work on: present, checked in and not yet sent for payment.
function assertOpenForCentre(booking) {
  if (['cancelled', 'absent'].includes(booking.queueStatus)) throw conflict('This booking is closed');
  if (booking.procurementStage === 'booked') throw conflict('Check the farmer in first');
  if (!['pending', 'not_applicable'].includes(booking.paymentStatus)) {
    throw conflict('Payment has already been requested for this booking');
  }
}

function assertStageMove(booking, stage) {
  assertOpenForCentre(booking);
  if (STAGES.indexOf(stage) <= STAGES.indexOf(booking.procurementStage)) {
    throw conflict('A booking can only move forward to a later stage');
  }
}

// POST /api/procurement/:bookingId/stage  { stage }
async function updateStage(req, res) {
  try {
    const { stage } = req.body;
    if (!CENTRE_STAGES.includes(stage)) {
      return res.status(400).json({ message: `stage must be one of: ${CENTRE_STAGES.join(', ')}` });
    }

    const booking = await Booking.findById(req.params.bookingId);
    if (!booking) return res.status(404).json({ message: 'Booking not found' });
    assertOfficerOwnsCentre(req, booking.centre);
    assertStageMove(booking, stage);

    booking.procurementStage = stage;
    if (stage === 'procurement_completed') {
      booking.paymentStatus = 'pending';
      booking.queueStatus = 'completed';
      booking.completedAt = booking.completedAt || new Date();
    }
    await booking.save();

    if (stage === 'procurement_completed') {
      await broadcastEvent({
        farmer: booking.farmer,
        event: 'procurement_completed',
        templates: {
          sms: `Your procurement for token ${booking.token} is complete. Your payment process has now been initiated.`,
          push: `Procurement complete for ${booking.token}. Payment process initiated - we'll notify you as it progresses.`,
        },
      });
    }

    await logAudit(req, { action: 'procurement.stage', entity: 'Booking', entityId: booking._id, summary: `${booking.token} moved to ${stage.replace(/_/g, ' ')}` });
    res.json(booking);
  } catch (err) {
    res.status(err.status || 500).json({ message: err.message || 'Could not update stage' });
  }
}

// POST /api/procurement/:bookingId/quantity  { crop, quantity }
// The system never predicts a price - it multiplies quantity by the
// admin-configured official rate, exactly as the brief specifies.
// `quantity` is in whatever unit that crop's CropRate uses (e.g. bags).
async function recordQuantity(req, res) {
  try {
    const { crop, quantity } = req.body;
    const amount = Number(quantity);
    if (!crop || !Number.isFinite(amount) || amount <= 0 || amount > 100000) {
      return res.status(400).json({ message: 'Choose a crop and enter a quantity above zero' });
    }

    const rate = await CropRate.findOne({ crop });
    if (!rate) {
      return res.status(404).json({ message: `No official rate configured for crop "${crop}"` });
    }

    const booking = await Booking.findById(req.params.bookingId);
    if (!booking) return res.status(404).json({ message: 'Booking not found' });
    assertOfficerOwnsCentre(req, booking.centre);
    assertOpenForCentre(booking);

    booking.crop = crop;
    booking.unit = rate.unit;
    booking.quantity = amount;
    booking.officialRatePerUnit = rate.ratePerUnit;
    booking.estimatedValue = Number((amount * rate.ratePerUnit).toFixed(2));
    await booking.save();

    await logAudit(req, { action: 'procurement.weighed', entity: 'Booking', entityId: booking._id, summary: `${booking.token}: ${booking.quantity} ${booking.unit} of ${booking.crop}` });
    res.json(booking);
  } catch (err) {
    res.status(err.status || 500).json({ message: err.message || 'Could not record quantity' });
  }
}

module.exports = { updateStage, recordQuantity, assertStageMove, assertOpenForCentre };
