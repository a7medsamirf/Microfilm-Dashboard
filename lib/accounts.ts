/**
 * The multi-channel vault: cookie and encryption side.
 *
 * Each Google account that signs in adds one entry (address, refresh token, the channel
 * it can read). Everything lives inside one sealed cookie (AES-256-GCM, key from
 * SESSION_SECRET), so nothing new has to be created in Vercel. A browser cookie must
 * stay under ~4 KB, which fits three accounts; past that the vault refuses and says so.
 *
 * Refresh tokens are only ever read on the server. The browser holds ciphertext.
 */
import { seal, unseal } from "./google-auth";
import { emptyVault, type Vault } from "./vault";

export * from "./vault";

export const ACCOUNTS_COOKIE = "mf_acct";
export const VAULT_DAYS = 30;

interface StoredVault extends Vault {
  exp: number;
}

export function sealVault(vault: Vault): string {
  const stored: StoredVault = { ...vault, exp: Date.now() + VAULT_DAYS * 86400_000 };
  return seal(stored);
}

export function unsealVault(raw: string | undefined | null): Vault {
  const stored = unseal<StoredVault>(raw ?? undefined);
  if (!stored || !Array.isArray(stored.accounts) || stored.exp < Date.now()) return emptyVault();
  return {
    accounts: stored.accounts.filter((a) => a && a.email && a.rt),
    activeChannel: stored.activeChannel ?? null,
  };
}

export const vaultCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: VAULT_DAYS * 86400,
};
