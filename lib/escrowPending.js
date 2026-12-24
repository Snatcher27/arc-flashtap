// The escrow payment in flight, for this tab. Kept outside React so leaving the form (tab, route, network, wallet)
// and coming back still shows the spinner while it runs and its error after, instead of an idle form that invites a
// second deal.
// `done` is the deal just paid ({ net, id, url }); `owner` is the wallet that paid, so another wallet never sees its
// error or deal.
export const IDLE = Object.freeze({ busy: false, error: null, progress: null, done: null, owner: null });

let state = IDLE;
const listeners = new Set();

export const getPending = () => state;

export function setPending(patch) {
  if (Object.keys(patch).every((k) => Object.is(state[k], patch[k]))) return;
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

export function subscribePending(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// What the connected wallet sees. A payment in flight shows whatever wallet is connected, so nobody starts another.
const isOwner = (state, address) => !!address && !!state.owner && address.toLowerCase() === state.owner.toLowerCase();

export function pendingFor(state, address) {
  const mine = isOwner(state, address);
  return { busy: state.busy, progress: state.progress, error: mine ? state.error : null, done: mine ? state.done : null };
}

// Clears only ever touch the connected wallet's own result, and never change who owns the store.
export function clearErrorFor(address) {
  if (isOwner(state, address)) setPending({ error: null });
}

export function clearDoneFor(address) {
  if (isOwner(state, address)) setPending({ done: null });
}

// An error for another wallet than the owner replaces the store: that wallet is the one using the form now.
export function setErrorFor(address, error) {
  setPending(isOwner(state, address) ? { error } : { ...IDLE, error, owner: address });
}
