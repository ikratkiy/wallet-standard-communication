import { useEffect, useRef } from "react";

const OnPopUpPageLoadMessage = "loaded";

type PopupCommunicationProps<T> = {
    urlOrigin: string;
    onMessageReceived: (data: T) => void;
    onAccept: (sendResponse: (response?: any) => void) => Promise<void>;
    onDecline: (sendResponse: (response?: any) => void) => Promise<void>;
};

export function usePopupCommunication<T>({
    urlOrigin,
    onMessageReceived,
    onAccept,
    onDecline,
}: PopupCommunicationProps<T>) {
    const acceptRef = useRef<HTMLButtonElement>(null);
    const declineRef = useRef<HTMLButtonElement>(null);
    const sendResponseRef = useRef<(response?: any) => void | null>(null);
    const gotBackgroundMessage = useRef(false);

    useEffect(() => {
        // Send initial load message to background script
        chrome.runtime
            .sendMessage({
                load: OnPopUpPageLoadMessage,
                url_origin: urlOrigin,
            })
            .then(() => {});
    }, []);

    // All hooks are used at the top level of the custom hook
    useEffect(() => {
        // Handle messages from background script
        const handleBackgroundMessage = (
            message: any,
            sender: chrome.runtime.MessageSender,
            sendResponse: (response?: any) => void
        ) => {
            if (message.agent !== "background") return true;
            if (gotBackgroundMessage.current) return;
            gotBackgroundMessage.current = true;
            sendResponseRef.current = sendResponse; // Store sendResponse for button handlers
            onMessageReceived(message);
            return true; // Keep the message channel open for async responses
        };

        chrome.runtime.onMessage.addListener(handleBackgroundMessage);

        // Handle button clicks
        const handleAccept = async () => {
            if (sendResponseRef.current) {
                await onAccept(sendResponseRef.current);
                window.close();
            } else {
                throw new Error("No sendResponse function available for accept");
            }
        };

        const handleDecline = async () => {
            if (sendResponseRef.current) {
                await onDecline(sendResponseRef.current);
                window.close();
            } else {
                throw new Error("No sendResponse function available for decline");
            }
        };

        // Attach event listeners to buttons
        const acceptButton = acceptRef.current;
        const declineButton = declineRef.current;

        if (acceptButton) {
            acceptButton.addEventListener("click", handleAccept, true);
        } else {
            console.warn("acceptRef is not attached to a button");
        }

        if (declineButton) {
            declineButton.addEventListener("click", handleDecline, true);
        } else {
            console.warn("declineRef is not attached to a button");
        }

        // Cleanup on unmount
        return () => {
            chrome.runtime.onMessage.removeListener(handleBackgroundMessage);
            if (acceptButton) {
                acceptButton.removeEventListener("click", handleAccept, true);
            }
            if (declineButton) {
                declineButton.removeEventListener("click", handleDecline, true);
            }
        };
    }, [onMessageReceived, onAccept, onDecline]);

    return { acceptRef, declineRef };
}
