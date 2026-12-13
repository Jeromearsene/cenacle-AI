// What the radio groups share: the arrow keys move the selection, and the focus with it (the
// WAI-ARIA "radiogroup" pattern, where only the selected option sits in the Tab order).
export function onRadioKeyDown<T>(
  e: KeyboardEvent,
  values: T[],
  value: T,
  onChange: (value: T) => void
): void {
  let dir = 0;
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') dir = 1;
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') dir = -1;
  else return;
  e.preventDefault();
  const index = (values.indexOf(value) + dir + values.length) % values.length;
  const next = values[index];
  if (next === undefined) return;
  onChange(next);
  const group = e.currentTarget as HTMLElement;
  group.querySelectorAll<HTMLElement>('[role=radio]')[index]?.focus();
}
