// Shared store for the browser's deferred "install app" prompt.

export interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const listeners = new Set<() => void>();
let deferred: BeforeInstallPromptEvent | null = null;
let available = false;

function emit() {
  available = deferred !== null;
  listeners.forEach((listener) => listener());
}

export function setDeferredPrompt(event: BeforeInstallPromptEvent | null) {
  deferred = event;
  emit();
}

export function subscribeInstall(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getInstallAvailable() {
  return available;
}

export async function promptInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
  if (!deferred) return "unavailable";
  const event = deferred;
  deferred = null;
  emit();
  try {
    await event.prompt();
    const choice = await event.userChoice;
    return choice.outcome;
  } catch {
    return "dismissed";
  }
}
