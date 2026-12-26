# Checks

## Signifiers

Compares what can be clicked with what looks clickable, before anyone hovers over it. The code is in
[`src/lib/checks/signifiers.ts`](../src/lib/checks/signifiers.ts).

| Rule | Reports | Severity |
|---|---|---|
| `disguised-link` | A link inside a sentence that looks the same as the text | Major |
| | The same, but bold, or marked by a colour with under 3:1 contrast to the text | Minor |
| `unmarked-clickable` | A button or clickable element that looks like static text | Major |
| | The same, but with a pointer cursor, which touch users never see | Minor |
| `unlabelled-icon` | A link or button with no words, on screen or for screen readers | Major |

An underline, border, background, shadow, icon or image counts as a cue, on the control or on
anything inside it. Marks that can't be seen, such as a white border on white, do not count. For
buttons and clickable elements, a text colour different from the text beside them counts too.

Left out on purpose:

- Disabled and hidden controls, and skip links that are off screen until focused
- Plain text in navigation bars, menus, tab lists and toolbars, where position is the signifier
- Click handlers covering more than half the first screen, which usually serve analytics or close menus

Known limits: a cue on an element *around* the control, such as a bordered card, is not credited to
it, and text over a background image is compared with the colour behind the image.
