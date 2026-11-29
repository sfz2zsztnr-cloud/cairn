import type { Account } from "../../shared/types.ts";

/**
 * Une source de comptes. Chaque implémentation n'expose que de la lecture :
 * aucune méthode ne peut initier un virement, un ordre ou un retrait.
 */
export interface AccountProvider {
  readonly source: string;
  readonly label: string;
  isConfigured(): boolean;
  /** Phrase courte affichée sur la page Connexions. */
  describe(): string;
  fetchAccounts(): Promise<Account[]>;
}
