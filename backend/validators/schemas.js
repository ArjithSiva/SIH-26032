const { z } = require('zod');

const mobileSchema = z
  .string()
  .trim()
  .regex(/^[0-9]{10}$/, 'Mobile number must be 10 digits');

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid ID format');

const registerFarmerBody = z
  .object({
    name: z.string().trim().min(1, 'Name is required').max(120),
    mobileNumber: mobileSchema,
    preferredLanguage: z.string().trim().min(2).max(10).optional(),
    gender: z.string().trim().max(30).optional(),
    dateOfBirth: z.string().trim().max(30).optional(),
  })
  .passthrough();

const requestOtpBody = z.object({
  mobileNumber: mobileSchema,
});

const verifyOtpBody = z.object({
  mobileNumber: mobileSchema,
  code: z.string().trim().min(4, 'OTP code is required').max(8),
});

const staffLoginBody = z.object({
  username: z.string().trim().min(1, 'Username is required'),
  password: z.string().min(1, 'Password is required'),
});

const changePasswordBody = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(6, 'New password must be at least 6 characters'),
});

const officerLoginBody = z.object({
  centreId: objectIdSchema,
  password: z.string().min(1, 'Password is required'),
});

const bankDetailsSchema = z
  .object({
    accountHolderName: z.string().trim().max(120).optional(),
    bankName: z.string().trim().max(120).optional(),
    accountNumber: z.string().trim().max(30).optional(),
    ifscCode: z.string().trim().max(20).optional(),
  })
  .passthrough();

const createBookingBody = z
  .object({
    farmerId: objectIdSchema,
    slotId: objectIdSchema,
    crop: z.string().trim().min(1).max(60).optional(),
    plannedQuantity: z.coerce.number({ required_error: 'Enter at least 1 bag' }).int('Bags must be a whole number').min(1, 'Enter at least 1 bag').max(100000),
    bankDetails: bankDetailsSchema.optional(),
    channel: z.enum(['web', 'ivr']).optional(),
  })
  .passthrough();

const rescheduleBookingBody = z.object({
  slotId: objectIdSchema,
});

const cropRateUpsertBody = z
  .object({
    crop: z.string().trim().min(1, 'Crop name is required').max(60),
    unit: z.string().trim().min(1).max(30).optional(),
    unitWeightKg: z.coerce.number().positive().max(10000).nullable().optional(),
    ratePerUnit: z.coerce.number().finite().positive('Rate per unit must be a positive number'),
  })
  .passthrough();

const cropRateUpdateBody = z
  .object({
    crop: z.string().trim().min(1).max(60).optional(),
    unit: z.string().trim().min(1).max(30).optional(),
    unitWeightKg: z.coerce.number().positive().max(10000).nullable().optional(),
    ratePerUnit: z.coerce.number().finite().positive('Rate per unit must be a positive number').optional(),
  })
  .passthrough();

const createStaffBody = z
  .object({
    name: z.string().trim().min(1, 'Name is required').max(120),
    username: z.string().trim().min(3, 'Username must be at least 3 characters').max(60),
    password: z.string().min(6, 'Password must be at least 6 characters'),
    role: z.enum(['admin', 'officer']).optional(),
    centre: objectIdSchema.nullable().optional(),
  })
  .passthrough();

const centreUpdateBody = z
  .object({
    openingTime: z.string().trim().regex(/^\d{2}:\d{2}$/).optional(),
    closingTime: z.string().trim().regex(/^\d{2}:\d{2}$/).optional(),
    slotDurationMinutes: z.coerce.number().int().min(10).max(240).optional(),
    capacityPerSlot: z.coerce.number().int().min(1).max(500).optional(),
  })
  .passthrough();

const setOfficerPasswordBody = z
  .object({
    newPassword: z.string().min(6, 'New password must be at least 6 characters'),
    currentPassword: z.string().optional(),
  })
  .passthrough();

module.exports = {
  objectIdSchema,
  mobileSchema,
  registerFarmerBody,
  requestOtpBody,
  verifyOtpBody,
  staffLoginBody,
  changePasswordBody,
  officerLoginBody,
  createBookingBody,
  rescheduleBookingBody,
  cropRateUpsertBody,
  cropRateUpdateBody,
  createStaffBody,
  centreUpdateBody,
  setOfficerPasswordBody,
};
