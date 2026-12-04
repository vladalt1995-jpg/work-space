/// <reference types="vite/client" />

interface PlatformMessageBridge {
  postMessage(body: { action: string; [key: string]: unknown }): Promise<unknown>;
}

declare global {
  interface Window {
    webkit?: {
      messageHandlers?: {
        platform?: PlatformMessageBridge;
      };
    };
  }
}

export {};
