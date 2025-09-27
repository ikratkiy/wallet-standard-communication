## Implementing Wallet Standard Communication Between a Website and a Chrome Extension Wallet

This repository demonstrates one of the most challenging and rewarding parts of my work: building a type-safe, generic
communication layer between a crypto wallet Chrome extension and Web3 dApps, 
fully aligned with the [Wallet Standard](https://github.com/anza-xyz/wallet-standard).

### Why I Built It

When developing a Solana wallet as a browser extension, I faced a critical requirement:
dApps needed to recognize the wallet, send requests (e.g., connect, sign, send transaction), and receive signed
responses — all seamlessly, securely, and without conflicts across multiple tabs or popups.

This required a robust, universal communication pipeline between:
* **dApp** page (via a wallet-adapter)
* **Injected script** (forwards a wallet-adapter's messages to the content script)
* **Content script** (a bridge between the page and an extension)
* **Background script** (a constantly running extension's script)
* **Popup app** (the actual wallet UI)

#### The data flow can be summarized as:
```
DApp ⭤ Wallet Adapter ⭤ Injected ⭤ Content ⭤ Background ⭤ Popup
```

### Key Challenges

1. **Multiple communication channels**
    * Wallet adapter — eventEmitter
    * Injected — window.postMessage()
    * Background ↔ Popup — chrome.runtime.sendMessage()
2. **Concurrency & isolation**
    * Multiple dApps and multiple popup windows could be open at the same time.
    * Messages needed to be routed without collisions.
3. **Serialization & type safety**
    * Data moved between different execution contexts (page, extension, binary).
    * I wanted strong TypeScript guarantees to prevent runtime errors.
4. **Maintainability**
   * The wallet frontend contained multiple pages using the same message flow.
   * Code reuse was essential to avoid duplication.

### My Solution

I started by designing strict TypeScript message types that capture direction, sender, and payload:

```typescript
type MessageAgent = "injected" | "content" | "background" | "popup";
export type PopupPage = "connect" | "signIn" | "signMessage" | "signTransaction";

type BaseMessage = {
    url_origin: string;
    type: PopupPage;
    agent: MessageAgent;
    direction: "from_adapter" | "to_adapter";
};
```

Then I defined mapped types for input/output payloads of each action (`connect`, `signIn`, `signMessage`,
`signTransaction`).
This gave me the foundation for generic message wrappers:

```typescript
export type InputMessage<T extends PopupPage> = BaseMessage & { input: InputDataMap[T] };
export type OutputMessage<T extends PopupPage> = BaseMessage & ({ disconnect: true } | { output: OutputDataMap[T] });
````

On top of that, I implemented generic functions for safe message passing between layers:

```typescript
export async function send_injected_message<T extends PopupPage>(
    input: InputMessage<T>
): Promise<OutputMessage<T>> { /* … */
}

export async function send_content_message<T extends PopupPage>(
    input: InputMessage<T>
): Promise<void> { /* … */
}
```

Each layer (injected, content, background, popup) now has small wrapper functions (`connect_injected`,
`sign_transaction_content`, etc.) that rely on these generics — drastically reducing duplicated code.

Finally, I added a universal React hook `usePopupCommunication` for popup pages.
It abstracts away background messaging and provides simple `acceptRef` / `declineRef` bindings for UI buttons:

```typescript jsx
const {acceptRef, declineRef} = usePopupCommunication<InputMessage<"signMessage">>({
    urlOrigin,
    onMessageReceived,
    onAccept,
    onDecline,
});
```

### What I’m Proud Of

* **Type safety across contexts**: All message flows are enforced at compile-time using TypeScript generics.
* **Universality**: One consistent mechanism covers all actions (`connect`, `signIn`, `signMessage`, `signTransaction`).
* **Robustness**: Handles multiple dApps and popups without conflicts.
* **Maintainability**: Frontend and extension code share a single communication model, easy to extend.

This project represents my ability to take a complex cross-context problem, design a structured type-safe protocol, and
implement it in a way that balances low-level detail with developer ergonomics. It’s the kind of deep systems work I
enjoy.

---

### Key Files in This Repo
- [src/Popup.ts](src/Popup.ts) — strict message types and generic functions
- [src/background.ts](src/background.ts) — background listeners and popup orchestration
- [src/usePopupCommunication.ts](src/usePopupCommunication.ts) — React hook for popup communication
- [src/SignMessage.tsx](src/SignMessage.tsx) — example integration of the hook in a popup UI  
