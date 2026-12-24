"use client";
import { useSyncExternalStore } from "react";
import { IDLE, getPending, subscribePending } from "@/lib/escrowPending";

export const useEscrowPending = () => useSyncExternalStore(subscribePending, getPending, () => IDLE);
