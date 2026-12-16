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

/** The same check outside a hook, for components that already hold the store (M-685): permissions, not the role, decide. */
export const hasPerm = (s: { persona: keyof typeof ROLE_PERMS; perms?: string[] | null }, p: Perm) => (apiEnabled && s.perms ? s.perms.includes(p) : (ROLE_PERMS[s.persona] ?? []).includes(p));
