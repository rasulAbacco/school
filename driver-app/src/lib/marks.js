// Student marks waiting to be sent. Pure functions, tested with plain Node.
// One entry: { tripId, studentId, status, at }
export const UNDO_MS = 5000; // time to correct a wrong tap before parents are told

const same = (a, b) => a.tripId === b.tripId && a.studentId === b.studentId;

/** A new tap replaces an unsent one for the same student. */
export const addMark = (queue, mark) => [...queue.filter((m) => !same(m, mark)), mark];
export const dropMark = (queue, mark) => queue.filter((m) => !same(m, mark));

/** Next batch to send (one trip at a time), oldest first; [] = nothing is due. */
export function dueMarks(queue, now, { hurry = false, max = 200 } = {}) {
  const ready = queue.filter((m) => hurry || now - m.at >= UNDO_MS || m.at > now); // clock was set back
  return ready.filter((m) => m.tripId === ready[0].tripId).slice(0, max);
}

/** Take out what was sent, but keep a mark that was changed while sending. */
export const withoutSent = (queue, sent) =>
  queue.filter((m) => !sent.some((s) => same(s, m) && s.at === m.at));
