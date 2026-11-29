/**
 * Multi-channel vault: the pure part.
 *
 * No imports and no cookies here, so the rules can be unit-tested on their own. The
 * cookie and encryption side lives in lib/accounts.ts.
 */

export interface VaultChannel {
  id: string;
  title: string;
  handle?: string;
  thumbnail?: string;
}

export interface VaultAccount {
  email: string;
  name?: string;
  /** Signed in through a Brand Account identity rather than a personal address. */
  brand?: boolean;
  /** Refresh token, only inside the sealed cookie. */
  rt: string;
  channels: VaultChannel[];
  addedAt: number;
}

export interface Vault {
  accounts: VaultAccount[];
  activeChannel: string | null;
}

/** Three accounts keep the sealed cookie well under the 4 KB browser limit. */
export const MAX_ACCOUNTS = 3;

export const emptyVault = (): Vault => ({ accounts: [], activeChannel: null });

/** Add or refresh one account. Returns whether the cap stopped it. */
export function upsertAccount(vault: Vault, account: VaultAccount): { vault: Vault; full: boolean } {
  const existing = vault.accounts.some((a) => a.email === account.email);
  if (!existing && vault.accounts.length >= MAX_ACCOUNTS) return { vault, full: true };
  const accounts = vault.accounts.filter((a) => a.email !== account.email);
  return {
    vault: {
      accounts: [...accounts, account],
      activeChannel: vault.activeChannel ?? account.channels[0]?.id ?? null,
    },
    full: false,
  };
}

/** The account that can read this channel. */
export function accountForChannel(vault: Vault, channelId: string): VaultAccount | null {
  return vault.accounts.find((a) => a.channels.some((c) => c.id === channelId)) ?? null;
}

export function activeChannel(vault: Vault): VaultChannel | null {
  if (!vault.activeChannel) return null;
  for (const account of vault.accounts) {
    const found = account.channels.find((c) => c.id === vault.activeChannel);
    if (found) return found;
  }
  return null;
}

/** Point the vault at another channel. Refuses a channel no account can read. */
export function switchChannel(vault: Vault, channelId: string): { vault: Vault; ok: boolean } {
  if (!accountForChannel(vault, channelId)) return { vault, ok: false };
  return { vault: { ...vault, activeChannel: channelId }, ok: true };
}

/** Drop an account, and move the active channel to whatever is left. */
export function removeAccount(vault: Vault, email: string): Vault {
  const accounts = vault.accounts.filter((a) => a.email !== email);
  const stillThere = accounts.some((a) => a.channels.some((c) => c.id === vault.activeChannel));
  return {
    accounts,
    activeChannel: stillThere ? vault.activeChannel : (accounts[0]?.channels[0]?.id ?? null),
  };
}

/** Every channel across every account, in a shape a dropdown can render. */
export function allChannels(vault: Vault): Array<VaultChannel & { email: string }> {
  return vault.accounts.flatMap((a) => a.channels.map((c) => ({ ...c, email: a.email })));
}
