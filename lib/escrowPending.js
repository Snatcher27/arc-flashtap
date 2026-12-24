// The escrow payment in flight, for this tab. Kept outside React so leaving the form (tab, route, network, wallet)
// and coming back still shows the spinner while it runs and its error after, instead of an idle form that invites a
// second deal.
export const IDLE = Object.freeze({ busy: false, error: null, progress: null });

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
