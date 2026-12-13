import { getAddress, isAddress } from "viem";

export function groupAddress(address) {
  if (!address || !isAddress(address)) return "";
  return "0x " + getAddress(address).slice(2).match(/.{4}/g).join(" ");
}

export function shortAddress(address) {
  if (!address || !isAddress(address)) return "";
  const a = getAddress(address);
  return `${a.slice(0, 6)}…${a.slice(-4)}`;
}
