import { type SolanaSignInInput, type SolanaSignInOutput } from "@solana/wallet-standard-features";
import type { PublicKey, Transaction, VersionedTransaction } from "@solana/web3.js";

export interface WalletEvent {
    connect(...args: unknown[]): unknown;
    disconnect(...args: unknown[]): unknown;
    accountChanged(...args: unknown[]): unknown;
}

export interface WalletEventEmitter {
    on<E extends keyof WalletEvent>(event: E, listener: WalletEvent[E], context?: any): void;
    off<E extends keyof WalletEvent>(event: E, listener: WalletEvent[E], context?: any): void;
}

export interface Wallet extends WalletEventEmitter {
    publicKey: PublicKey | null;
    connect(options?: { onlyIfTrusted?: boolean }): Promise<{ publicKey: PublicKey }>;
    disconnect(): Promise<void>;
    signTransaction<T extends Transaction | VersionedTransaction>(transaction: T): Promise<T>;
    signMessage(message: Uint8Array): Promise<{ signature: Uint8Array }>;
    signIn(input?: SolanaSignInInput): Promise<SolanaSignInOutput>;
}
