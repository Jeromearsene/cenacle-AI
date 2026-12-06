// A keyboard event as the main process reads it from `before-input-event`: the bits the logic
// needs, and no more, so that the logic takes it without Electron (and can be tested without
// launching the app). Electron's `Input` has all of these, so it can be given as it is.

export interface KeyInput {
  /** 'keyDown' or 'keyUp'. */
  type: string;
  /** What the key gives with the layout in use ("Tab", "a", "Control"…). */
  key: string;
  /** The physical key ("Tab", "KeyA", "F5"…): does not change with the layout. */
  code: string;
  control: boolean;
  meta: boolean;
  alt: boolean;
  shift: boolean;
  isAutoRepeat?: boolean;
}
