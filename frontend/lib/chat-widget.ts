/** Fired when a visitor wants the chat before its script has loaded; ChatWidgetLoader then loads and opens it. */
export const CHAT_WANTED_EVENT = "portfolio:chat-wanted";

export type ChatWidget = { open?: () => void; prefillQuestion?: (question: string) => void };

export function chatWidget(): ChatWidget | undefined {
  return (window as Window & { portfolioChatbot?: ChatWidget }).portfolioChatbot;
}

/** If the widget hasn't loaded yet, the click is remembered and the chat opens once it's ready. */
export function openChat() {
  const widget = chatWidget();
  if (typeof widget?.open === "function") widget.open();
  else window.dispatchEvent(new Event(CHAT_WANTED_EVENT));
}
