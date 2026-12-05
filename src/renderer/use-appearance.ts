import { useEffect } from 'preact/hooks';
import type { PublicState } from '../shared/types';

/** Puts the language and the theme the main process chose on the page (the interface and the
 * switcher panel are two pages that must look alike). */
export function useAppearance(state: PublicState | null): void {
  useEffect(() => {
    if (state) document.documentElement.lang = state.locale;
  }, [state?.locale]);
  useEffect(() => {
    // 'system' removes the attribute: styles.css then follows prefers-color-scheme, as before
    // this setting existed. An explicit light/dark choice always wins (see styles.css).
    if (!state) return;
    if (state.theme === 'system') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = state.theme;
  }, [state?.theme]);
}
