import type { Control } from "./inventory";

/** Leaves out disabled controls and ones hidden off screen or in a tiny box for screen readers. */
export function canBeSeen({ visible, disabled, box }: Control): boolean {
  return (
    visible && !disabled && box.width > 2 && box.height > 2 && box.x + box.width > 0 && box.y + box.height > 0
  );
}

/** Text to call a control by in a message. */
export function nameOf({ label, appearance, tag }: Control): string {
  const name = appearance.text || label;
  return name ? `"${name.length > 40 ? `${name.slice(0, 39)}…` : name}"` : `This ${tag} element`;
}
