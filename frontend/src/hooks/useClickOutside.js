import { useEffect } from 'react';

/**
 * @param {React.RefObject[]} refs - elements that count as "inside"
 * @param {() => void} onOutside
 * @param {boolean} enabled - typically `open`
 */
export function useClickOutside(refs, onOutside, enabled = true) {
  useEffect(() => {
    if (!enabled) return undefined;

    function listener(event) {
      const inside = refs.some((ref) => ref.current?.contains(event.target));
      if (!inside) onOutside(event);
    }

    document.addEventListener('mousedown', listener);
    return () => document.removeEventListener('mousedown', listener);
    // refs are stable RefObjects; array identity may change per render
  }, [onOutside, enabled]);
}
