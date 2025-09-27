/// <reference types="user-agent-data-types" />
import { InputMessage, InputMessageUnion, OutputMessage, PopupPage } from "./Popup.ts";

const manifest = chrome.runtime.getManifest();
const popup = manifest.action.default_popup + "#";

// Открывает вкладку расширения при первой установке
chrome.runtime.onInstalled.addListener(function (details) {
    if (details.reason === "install") {
        chrome.tabs.create({ url: popup });
    }
});

// global popup state
const popupStates = new Map<
    string, // url_origin
    {
        inputMessage: InputMessageUnion;
        sendResponseToContent: (response?: any) => void;
        windowId?: number;
    }
>();

const popupWindows = new Map<number, string>(); // windowId -> url_origin

function open_popup(popup_url: string): Promise<number | undefined> {
    const [EXTRA_HEIGHT, EXTRA_WIDTH] = navigator.userAgentData?.platform === "Windows" ? [36, 12] : [28, 0];

    const app_width = 375;
    const app_height = 600;

    const popup_width = app_width + EXTRA_WIDTH;
    const popup_height = app_height + EXTRA_HEIGHT;

    return new Promise((resolve) => {
        chrome.windows.getCurrent((w) => {
            const window_width = w.width;
            const windows_left = w.left;

            let left_padding = 0;
            if (windows_left !== undefined && window_width !== undefined) {
                left_padding = windows_left + window_width - app_width - EXTRA_WIDTH;
            }

            chrome.windows
                .create({
                    url: chrome.runtime.getURL(popup_url),
                    type: "popup",
                    left: left_padding,
                    height: popup_height,
                    width: popup_width,
                    focused: true,
                })
                .then((r) => {
                    resolve(r?.id);
                })
                .catch(() => {
                    resolve(undefined);
                });
        });
    });
}

const openPopup = async (page: PopupPage, urlOrigin: string): Promise<void> => {
    const popupUrl = `${popup}${page}?url_origin=${urlOrigin}`;
    const windowId = await open_popup(popupUrl);
    if (windowId !== undefined) {
        popupWindows.set(windowId, urlOrigin);
        const state = popupStates.get(urlOrigin);
        if (state) {
            popupStates.set(urlOrigin, { ...state, windowId });
        }
    } else {
        console.warn(`Popup window for ${urlOrigin} was not created successfully; windowId is undefined`);
    }
};

// global content listener
const handleContentMessage = <T extends PopupPage>(
    request: InputMessage<T>,
    sender: chrome.runtime.MessageSender,
    sendResponseToContent: (response?: any) => void
): boolean => {
    if (request.agent !== "content" || request.direction !== "from_adapter") return true;

    const { url_origin, type } = request;
    if (popupStates.has(url_origin)) {
        return true;
    }

    const inputMessage = { ...request, agent: "background" };
    popupStates.set(url_origin, { inputMessage: inputMessage as InputMessageUnion, sendResponseToContent });
    openPopup(type, url_origin);
    return true;
};
chrome.runtime.onMessage.addListener(handleContentMessage);

// global popup listener
const handlePopupMessage = (request: any, sender: chrome.runtime.MessageSender): boolean => {
    if (!request.load || !request.url_origin) return true;
    
    const windowId = sender.tab?.windowId;
    if (!windowId) {
        console.error("No windowId found for popup message");
        return true;
    }

    const urlOrigin = popupWindows.get(windowId);
    if (!urlOrigin || urlOrigin !== request.url_origin) {
        console.error(`No matching url_origin for windowId ${windowId} or mismatch with ${request.url_origin}`);
        return true;
    }

    const state = popupStates.get(urlOrigin);
    if (!state) {
        console.error("No state found for", urlOrigin);
        return true;
    }

    // Send the input message to the popup and wait for the response
    chrome.runtime.sendMessage(state.inputMessage, (response: OutputMessage<PopupPage>) => {
        if (response.agent !== "popup" || response.direction !== "to_adapter" || response.url_origin !== urlOrigin) {
            console.error("Invalid response from popup", response);
            return;
        }

        const outputMessage: OutputMessage<PopupPage> = {
            ...response,
            agent: "background",
            direction: "to_adapter",
        };
        state.sendResponseToContent(outputMessage);

        // Clean up state and window tracking
        popupStates.delete(urlOrigin);
        popupWindows.delete(windowId);
    });

    return true;
};
chrome.runtime.onMessage.addListener(handlePopupMessage);

// Handle Popup Window Closure
chrome.windows.onRemoved.addListener((windowId: number) => {
    const urlOrigin = popupWindows.get(windowId);
    if (!urlOrigin) return;

    const state = popupStates.get(urlOrigin);
    if (!state) return;

    // Send a disconnect message if a popup is closed prematurely
    const disconnectMessage: OutputMessage<PopupPage> = {
        url_origin: state.inputMessage.url_origin,
        type: state.inputMessage.type,
        agent: "background",
        direction: "to_adapter",
        disconnect: true,
    };

    state.sendResponseToContent(disconnectMessage);
    popupStates.delete(urlOrigin);
    popupWindows.delete(windowId);
});

// check if extension is installed
console.log("extension id:", chrome.runtime.id);

chrome.runtime.onMessageExternal.addListener((request, sender, sendResponse) => {
    if (request.type === "isExtensionInstalled") {
        sendResponse({ installed: true });
        return true;
    }
});

export {};
