/** To a part of the settings page: scrolled to, with its first control in focus. */
export function jumpTo(part: string): void {
  const at = document.getElementById(`set-${part}`);
  at?.scrollIntoView({ block: "start" });
  at?.querySelector<HTMLElement>("input, select, button, textarea")?.focus({ preventScroll: true });
}
