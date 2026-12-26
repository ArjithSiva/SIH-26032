// Centres run on India time; serverless hosts run on UTC.
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const shifted = (now) => new Date(now.getTime() + IST_OFFSET_MS).toISOString();

const todayIST = (now = new Date()) => shifted(now).slice(0, 10);
const timeIST = (now = new Date()) => shifted(now).slice(11, 16);
const isISODate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`))
  && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s);

// A slot is over once its end time has passed in India.
const isSlotOver = (slot, now = new Date()) => Boolean(slot.date)
  && (slot.date < todayIST(now) || (slot.date === todayIST(now) && slot.endTime <= timeIST(now)));

module.exports = { todayIST, timeIST, isISODate, isSlotOver };
