import { SolanaSignInInput, SolanaSignInOutput } from "@solana/wallet-standard-features";
import { PublicKey } from "@solana/web3.js";
import {SolanaConnectInputDefined, TransactionType} from "./Wallet.ts";

type Message_agent = "injected" | "content" | "background" | "popup";
export type PopupPage = "connect" | "signIn" | "signMessage" | "signTransaction";
export type MessageType = PopupPage | "disconnect" | "signAndSendTransaction";

type PageInfo = {
    page_title: string;
    page_favicon_url: string;
};

type BaseMessage = {
    url_origin: string;
    type: MessageType;
    agent: Message_agent;
    direction: "from_adapter" | "to_adapter";
};

type InputDataMap = {
    connect: {
        onlyIfTrusted: boolean;
    } & PageInfo;
    signIn: {
        input: SolanaSignInInput;
    } & PageInfo;
    signMessage: {
        message: Uint8Array;
    } & PageInfo;
    signTransaction: {
        transaction: Uint8Array | Buffer;
        transaction_type: TransactionType;
    } & PageInfo;
};

type OutputDataMap = {
    connect: { publicKey: PublicKey };
    signIn: SolanaSignInOutput;
    signMessage: Uint8Array;
    signTransaction: Uint8Array | Buffer;
};

export type InputMessage<T extends PopupPage> = BaseMessage & {
    type: T;
    input: InputDataMap[T];
};

export type OutputMessage<T extends PopupPage> = BaseMessage & {
    type: T;
} & ({ disconnect: true } | { output: OutputDataMap[T] });

export type InputMessageUnion =
    | InputMessage<"connect">
    | InputMessage<"signIn">
    | InputMessage<"signMessage">
    | InputMessage<"signTransaction">;

function getTitleAndFavicon() {
    const pageTitle = document.title;

    // Get the favicon (there could be multiple favicon formats, like .ico, .png, etc.)
    const faviconElement =
        document.querySelector('link[rel="icon"]') || document.querySelector('link[rel="shortcut icon"]');

    const faviconUrl = faviconElement ? faviconElement.href : null;

    return {
        page_title: pageTitle,
        page_favicon_url: faviconUrl,
    };
}

export async function send_injected_message<T extends PopupPage>(input: InputMessage<T>): Promise<OutputMessage<T>> {
    return new Promise<OutputMessage<T>>((resolve) => {
        const message: InputMessage<T> = {
            ...input,
            agent: "injected",
            direction: "from_adapter",
        };

        window.postMessage(message);

        function handleMessage(event: MessageEvent) {
            const data: OutputMessage<T> = event.data;
            if (data.type === input.type && data.agent === "content" && data.direction === "to_adapter") {
                window.removeEventListener("message", handleMessage);
                resolve(data);
            }
        }

        window.addEventListener("message", handleMessage);
    });
}

export async function send_content_message<T extends PopupPage>(input: InputMessage<T>): Promise<void> {
    const agent = "content";

    return new Promise<void>((resolve) => {
        const message_to_service_worker: InputMessage<T> = {
            ...input,
            agent: agent,
            direction: "from_adapter",
        };
        chrome.runtime.sendMessage(message_to_service_worker, (response: OutputMessage<T>) => {
            if (response.url_origin === message_to_service_worker.url_origin) {
                const message_to_adapter: OutputMessage<T> = {
                    ...response,
                    type: input.type,
                    agent: agent,
                    direction: "to_adapter",
                };
                window.postMessage(message_to_adapter);
                resolve();
            }
        });
    });
}

export async function connect_injected(input: SolanaConnectInputDefined) {
    const page_metadata = getTitleAndFavicon();
    return await send_injected_message<"connect">({
        url_origin: document.location.origin,
        type: "connect",
        agent: "injected",
        input: { onlyIfTrusted: input.onlyIfTrusted, ...page_metadata },
        direction: "from_adapter",
    });
}

export async function connect_content(input: InputMessage<"connect">) {
    await send_content_message<"connect">(input);
}

export async function sign_in_injected(input: SolanaSignInInput) {
    const page_metadata = getTitleAndFavicon();
    return await send_injected_message<"signIn">({
        url_origin: document.location.origin,
        type: "signIn",
        agent: "injected",
        input: {
            input: input,
            ...page_metadata,
        },
        direction: "from_adapter",
    });
}

export async function sign_in_content(input: InputMessage<"signIn">) {
    await send_content_message<"signIn">(input);
}

export async function sign_transaction_injected(transaction: Uint8Array | Buffer, transaction_type: TransactionType) {
    const page_metadata = getTitleAndFavicon();
    return await send_injected_message<"signTransaction">({
        url_origin: document.location.origin,
        type: "signTransaction",
        agent: "injected",
        input: {
            transaction: transaction,
            transaction_type: transaction_type,
            ...page_metadata,
        },
        direction: "from_adapter",
    });
}

export async function sign_transaction_content(input: InputMessage<"signTransaction">) {
    await send_content_message<"signTransaction">(input);
}

export async function sign_message_injected(message: Uint8Array) {
    const page_metadata = getTitleAndFavicon();
    return await send_injected_message<"signMessage">({
        url_origin: document.location.origin,
        type: "signMessage",
        agent: "injected",
        input: {
            message: message,
            ...page_metadata,
        },
        direction: "from_adapter",
    });
}

export async function sign_message_content(input: InputMessage<"signMessage">) {
    await send_content_message<"signMessage">(input);
}
