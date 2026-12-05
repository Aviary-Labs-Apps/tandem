import { useState } from 'react';

/**
 * Latches true on first open so lazy-loaded modals defer their network chunk
 * until actually opened while staying mounted for exit animations afterward.
 */
export function useDeferredMount(isOpen: boolean): boolean {
  const [mounted, setMounted] = useState(isOpen);
  if (isOpen && !mounted) {
    setMounted(true);
  }
  return mounted;
}
