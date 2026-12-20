// A FlashTap direct payment carries "FLTP" + the 4-byte request id after the transfer's calldata.
// ERC-20 transfer ignores trailing bytes, so the tag costs ~130 gas and ties the payment to its request.
// A passkey payment wraps the transfer in a user operation, so the tag is searched for anywhere in the input.
export const TAG_MARKER = "464c5450"; // "FLTP"

export const tagSuffix = (id) => `0x${TAG_MARKER}${id.slice(2).toLowerCase()}`;

export function tagsIn(input) {
  if (typeof input !== "string") return [];
  const hex = input.toLowerCase().replace(/^0x/, "");
  const found = new Set();
  for (let i = hex.indexOf(TAG_MARKER); i !== -1; i = hex.indexOf(TAG_MARKER, i + 1)) {
    const id = hex.slice(i + 8, i + 16);
    if (i % 2 === 0 && /^[0-9a-f]{8}$/.test(id)) found.add(`0x${id}`);
  }
  return [...found];
}
