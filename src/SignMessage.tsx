import { useRef, useState } from "react";
import { useRootStore } from "../Store/RootStore.ts";
import { PublicKey } from "@solana/web3.js";
import { HStack, VCenter, VStack } from "../../../shared/src/Components/Stacks.ts";
import AccountManagerButton from "../Components/UI/AccountManager/AccountManagerButton.tsx";
import ExpandableText from "../Components/UI/ExpandableText.tsx";
import { Button } from "../../../shared/src/Components/Button.tsx";
import { observer } from "mobx-react";
import { sign_message } from "../Functions/WalletFunctions.ts";
import { usePopupCommunication } from "./usePopupCommunication.ts";
import DashedHeader from "./DashedHeader.tsx";
import { InputMessage, OutputMessage } from "../Functions/Popup.ts";
import {post_message_uint_to_uint8array} from "./Wallet.ts";

function SignMessage({ url_origin }: { url_origin: string }) {
    const store = useRootStore();
    const [message, setMessage] = useState("");
    const [title, setTitle] = useState("");
    const [faviconURL, setFaviconURL] = useState("");
    const rawMessage = useRef<Uint8Array<ArrayBufferLike>>(null);

    const onMessageReceived = (data: InputMessage<"signMessage">) => {
        setFaviconURL(data.input.page_favicon_url);
        setTitle(data.input.page_title);
        const decoder = new TextDecoder();
        const message_uint8array = post_message_uint_to_uint8array(data.input.message);
        setMessage(decoder.decode(message_uint8array));
        rawMessage.current = data.input.message;
    };

    const onAccept = async (sendResponse: (response?: any) => void) => {
        const address = store.GlobalStore.fetchPlatformData("solana", "active_key");
        const publicKey = new PublicKey(address);
        const passphrase = store.GlobalStore.passphrase;

        if (rawMessage.current === null) {
            console.error("message was not set");
            return;
        }
        const unsigned_message = post_message_uint_to_uint8array(rawMessage.current);

        const signed_result = await sign_message(unsigned_message, passphrase, publicKey);

        const message: OutputMessage<"signMessage"> = {
            url_origin: url_origin,
            agent: "popup",
            direction: "to_adapter",
            output: signed_result.signature,
            type: "signMessage",
        };

        sendResponse(message);
    };

    const onDecline = async (sendResponse: (response?: any) => void) => {
        const response: OutputMessage<"signMessage"> = {
            url_origin: url_origin,
            agent: "popup",
            direction: "to_adapter",
            disconnect: true,
            type: "signMessage",
        };

        sendResponse(response);
    };

    const { acceptRef, declineRef } = usePopupCommunication<InputMessage<"signMessage">>({
        urlOrigin: url_origin,
        onMessageReceived,
        onAccept,
        onDecline,
    });

    return (
        <>
            <VStack gap={"24"}>
                <VCenter>
                    <AccountManagerButton address={store.GlobalStore.fetchPlatformData("solana", "active_key")} />
                </VCenter>

                <VCenter>
                    <h1>Sign Message</h1>
                </VCenter>
                <DashedHeader faviconUrl={faviconURL} />

                <VStack gap={"0"}>
                    <p>
                        <strong>{title}</strong> requests:
                    </p>
                    <p>Sign this message:</p>
                </VStack>

                <ExpandableText title={"Подробнее"} text={message} />

                <HStack gap={"6"}>
                    <Button ref={declineRef} fill_width={true}>
                        Decline
                    </Button>
                    <Button ref={acceptRef} fill_width={true} variant={"primary"}>
                        Accept
                    </Button>
                </HStack>
            </VStack>
        </>
    );
}

export default observer(SignMessage);
