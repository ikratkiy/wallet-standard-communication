import {Wallet} from "./window.ts";
import {PublicKey, Transaction, VersionedTransaction} from "@solana/web3.js";
import {SolanaSignInInput, SolanaSignInOutput} from "@solana/wallet-standard-features";
import {WalletAccount} from "@wallet-standard/base/src/wallet";
import {connect_injected, sign_in_injected, sign_message_injected, sign_transaction_injected,} from "./Popup.ts";
import EventEmitter from "eventemitter3";

export function stringToUint8Array(str: string) {
    const uint8Array = new Uint8Array(str.length);
    for (let i = 0; i < str.length; i++) {
        uint8Array[i] = str.charCodeAt(i);
    }
    return uint8Array;
}

export function post_message_uint_to_uint8array(data: object[]) {
    const keys = Object.keys(data);
    const array = new Uint8Array(keys.length);

    keys.forEach((key) => {
        array[key] = data[key];
    });
    return array;
}

export type TransactionType = "VersionedTransaction" | "Transaction";

export type SolanaConnectInput = { onlyIfTrusted?: boolean };

export type SolanaConnectInputDefined = { onlyIfTrusted: boolean };

export class MyWallet extends EventEmitter implements Wallet {
    publicKey: PublicKey | null = null;

    constructor(publicKey: PublicKey | null) {
        super();
        this.publicKey = publicKey;
    }

    async connect(input?: SolanaConnectInput): Promise<{ publicKey: PublicKey }> {
        let defined_input;

        if (input === undefined) {
            defined_input = {
                onlyIfTrusted: false,
            };
        } else if (input.onlyIfTrusted === undefined) {
            defined_input = {
                onlyIfTrusted: false,
            };
        } else {
            defined_input = {
                onlyIfTrusted: false,
            };
        }
        const public_key_raw = await connect_injected(defined_input);
        if ("disconnect" in public_key_raw) {
            await this.disconnect();
            throw new Error("disconnect");
        } else {
            this.publicKey = new PublicKey(public_key_raw.output.publicKey);
            return {publicKey: this.publicKey};
        }
    }

    async disconnect(): Promise<void> {}

    async signIn(input?: SolanaSignInInput): Promise<SolanaSignInOutput> {
        if (!input) {
            throw new Error("signIn input cannot be undefined!");
        }

        const result_raw = await sign_in_injected(input);
        if ("disconnect" in result_raw) {
            await this.disconnect();
            throw new Error("disconnect");
        }
        const result = result_raw.output;

        const publicKey_uint8array = stringToUint8Array(result.account.publicKey);

        const account: WalletAccount = {
            chains: result.account.chains,
            features: result.account.features,
            publicKey: publicKey_uint8array,
            address: result.account.address,
        };
        return {
            signature: stringToUint8Array(result.signature),
            signedMessage: stringToUint8Array(result.signedMessage),
            account: account,
        };
    }

    async signMessage(message: Uint8Array): Promise<{ signature: Uint8Array }> {
        const output = await sign_message_injected(message);
        if ("disconnect" in output) {
            throw new Error("disconnect");
        }

        const signed_message = post_message_uint_to_uint8array(output.output);

        return Promise.resolve({ signature: signed_message });
    }

    async signTransaction<T extends Transaction | VersionedTransaction>(transaction: T): Promise<T> {
        if (this.publicKey === null) {
            throw new Error("public key is null");
        }

        const transaction_type: TransactionType =
            transaction instanceof VersionedTransaction ? "VersionedTransaction" : "Transaction";

        const serialized_transaction = transaction.serialize();

        const output = await sign_transaction_injected(serialized_transaction, transaction_type);
        if ("disconnect" in output) {
            await this.disconnect();
            throw new Error("disconnect");
        }

        const serialized_signed_transaction_data = output.output;

        const deserialized_transaction = post_message_uint_to_uint8array(serialized_signed_transaction_data);

        const deserialized_signed_transaction =
            transaction instanceof VersionedTransaction
                ? VersionedTransaction.deserialize(deserialized_transaction)
                : Transaction.from(deserialized_transaction);

        return Promise.resolve(deserialized_signed_transaction as T);
    }
}
