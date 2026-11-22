interface BugDropApi {
  open: () => void;
  close: () => void;
  hide: () => void;
  show: () => void;
  isOpen: () => boolean;
  isButtonVisible: () => boolean;
}

declare global {
  interface Window {
    BugDrop?: BugDropApi;
  }
}

export function isBugDropReady(): boolean {
  return typeof window !== 'undefined' && typeof window.BugDrop?.open === 'function';
}

export function subscribeBugDropReady(onReady: () => void): () => void {
  if (isBugDropReady()) {
    onReady();
    return () => {};
  }

  const handler = () => onReady();
  window.addEventListener('bugdrop:ready', handler);
  document.addEventListener('bugdrop:ready', handler);

  return () => {
    window.removeEventListener('bugdrop:ready', handler);
    document.removeEventListener('bugdrop:ready', handler);
  };
}

export function openBugDrop(): boolean {
  if (!isBugDropReady()) return false;
  window.BugDrop!.open();
  return true;
}