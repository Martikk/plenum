"use client";
import { useStore } from "./store";
import { apiEnabled } from "./api";
import { ROLE_PERMS, type Perm } from "./logic";

/** Can the signed-in user do this? Server sends effective permissions with bootstrap; demo mode uses the persona's defaults. */
export function useCan() {
  const persona = useStore((s) => s.persona);
  const perms = useStore((s) => s.perms);
  return (p: Perm) => (apiEnabled && perms ? perms.includes(p) : (ROLE_PERMS[persona] ?? []).includes(p));
}
