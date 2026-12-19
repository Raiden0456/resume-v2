export const PRIORITY = { info: 1, secret: 2, stamp: 3 };

const DEFAULT_LIMIT = 2;

function lowestIndex(messages) {
  let lowest = 0;
  for (let i = 1; i < messages.length; i++) if (messages[i].priority < messages[lowest].priority) lowest = i;
  return lowest;
}

function highestIndex(messages) {
  let highest = 0;
  for (let i = 1; i < messages.length; i++) if (messages[i].priority > messages[highest].priority) highest = i;
  return highest;
}

export function createAnnounceQueue(limit = DEFAULT_LIMIT) {
  const pending = [];
  return {
    push(message) {
      const stale = pending.findIndex((queued) => queued.priority === message.priority);
      if (stale >= 0) pending.splice(stale, 1);
      pending.push(message);
      if (pending.length <= limit) return true;
      const [dropped] = pending.splice(lowestIndex(pending), 1);
      return dropped !== message;
    },
    next() {
      return pending.length ? pending.splice(highestIndex(pending), 1)[0] : null;
    },
    removeKind(kind) {
      for (let i = pending.length - 1; i >= 0; i--) if (pending[i].kind === kind) pending.splice(i, 1);
    },
    clear() {
      pending.length = 0;
    },
    get size() {
      return pending.length;
    },
  };
}
