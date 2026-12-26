// Centres run on India time, whatever the device is set to.
const istNow = (now) => new Date(now.getTime() + 5.5 * 60 * 60 * 1000).toISOString();

export function todayIST(offsetDays = 0, now = new Date()) {
  return istNow(new Date(now.getTime() + offsetDays * 24 * 60 * 60 * 1000)).slice(0, 10);
}

export function isLateArrival(booking, now = new Date()) {
  if (!booking) return false;
  if (booking.lateArrival) return true;
  if (booking.queueStatus !== 'waiting' || booking.procurementStage !== 'booked') return false;
  const iso = istNow(now);
  return booking.date === iso.slice(0, 10) && iso.slice(11, 16) > booking.endTime;
}
