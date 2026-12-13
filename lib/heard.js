const MAX = 5;

export function mergeHeard(list, req) {
  return [req, ...list.filter((r) => r.id !== req.id)].slice(0, MAX);
}
