"use client";
import { createContext, createElement, useCallback, useContext, useSyncExternalStore } from "react";
import { NETWORKS } from "./chains";

const KEY = "flashtap:network";
const EVENT = "flashtap:network";
const NetworkContext = createContext({ network: NETWORKS.testnet, setNetwork: () => {} });

function subscribe(onChange) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}
const read = () => (NETWORKS[localStorage.getItem(KEY)] ? localStorage.getItem(KEY) : "testnet");

export function NetworkProvider({ children }) {
  const id = useSyncExternalStore(subscribe, read, () => "testnet");
  const setNetwork = useCallback((next) => {
    if (!NETWORKS[next]) return;
    localStorage.setItem(KEY, next);
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return createElement(NetworkContext.Provider, { value: { network: NETWORKS[id], setNetwork } }, children);
}

export const useNetwork = () => useContext(NetworkContext);
