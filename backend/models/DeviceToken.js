const mongoose = require('mongoose');

// One row per native mobile device registered for FCM push notifications.
// Rebound to whichever user signs in last on a shared device/DPC tablet.
const deviceTokenSchema = new mongoose.Schema(
  {
    token: { type: String, required: true, unique: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    role: { type: String, enum: ['farmer', 'officer', 'admin'], required: true, index: true },
    centre: { type: mongoose.Schema.Types.ObjectId, ref: 'Centre', index: true },
    platform: { type: String, enum: ['android', 'ios'], default: 'android' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('DeviceToken', deviceTokenSchema);
