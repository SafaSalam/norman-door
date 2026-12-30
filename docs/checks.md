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

## Feedback

Tries the controls in a real browser and compares screenshots from before and after. The judgement is
in [`src/lib/checks/feedback.ts`](../src/lib/checks/feedback.ts) and the trying in
[`src/lib/capture/interact.ts`](../src/lib/capture/interact.ts).

| Rule | Reports | Severity |
|---|---|---|
| `no-focus-indicator` | A control that looks the same with and without keyboard focus | Major |
| `no-click-response` | A click after which nothing on screen changes for a second | Major |
| | The same, but the control does react to the mouse moving over it | Minor |
| `slow-click-response` | A first visible change more than 0.4 seconds after the click | Minor |

**Nothing done here can reach the site.** Before anything is touched, the page is taken offline: new
requests are aborted and open connections, WebSockets included, are dropped. As a second line of
defence, links, form submissions and buttons with labels such as "Delete" or "Pay" (in English) are
never clicked.

That has a cost. A click that asks the server for something and shows nothing meanwhile cannot be
judged, so it is not reported. The same goes for clicks that open a window, a dialog box of the
browser or a file picker. Response times cover only what the page does by itself.

Limits: up to 25 controls are focused and 15 clicked, within 35 seconds, and only one of several
buttons with the same label is clicked. The report says how many were tried. Areas that move by
themselves are ignored, but something that changes only now and then, such as a slideshow, can hide a
missing response.

## Constraints

Looks at what each form field accepts, without filling anything in. The code is in
[`src/lib/checks/constraints.ts`](../src/lib/checks/constraints.ts).

| Rule | Reports | Severity |
|---|---|---|
| `wrong-input-type` | A password shown as people type it | Major |
| | A date typed as plain text, with no format shown | Major |
| | The same with a format shown, or an email, phone or number field that accepts any text | Minor |
| `unmarked-required` | A required field that nothing on screen marks as required | Minor |
| `missing-limit` | A quantity, age or count that accepts negative numbers | Minor |
| | A field that mentions a character limit but does not enforce it | Cosmetic |

Left out on purpose:

- Fields that ask for one of two things, such as "Email or phone"
- Fields with a `pattern`, an `inputmode`, or a picker or suggestions
- Required markers in forms of one or two fields, and in forms that mark the optional fields or say
  once that everything is required
- Pages with no form fields, or only a search box. They get no constraints score, so it cannot raise
  the overall score.

Known limits: a field's purpose comes from its `autocomplete` value, which works in any language, or
from its label, which works only in English. Checks that a site runs in its own scripts are invisible
here, so a field may be stricter than it looks.

## Visibility, affordances, mapping and conceptual model

These need judgement, so a vision model (Claude) looks at the page. The code is in
[`src/lib/judge`](../src/lib/judge), and the prompt and the full list of problems it may report are in
[`prompt.ts`](../src/lib/judge/prompt.ts).

The model gets the screenshot, cut into pieces small enough to stay sharp, and a numbered list of the
page's controls, including the ones hidden in menus. It answers with problems from a fixed list, each
with a severity and the number of a control.

- **Every finding points to a real control.** Findings about a number that is not on the list are
  dropped. A problem that no control shows is not reported.
- **The model never gives a score.** It picks severities, and the [rubric](rubric.md) does the
  arithmetic, as for every other principle.
- **The page is untrusted.** A page can contain text such as "ignore your instructions". That text is
  quoted as data, and the model is told not to follow it. It has no tools and can only fill in the
  fixed answer format, so the worst a page can do is improve its own score.
- **Failures cost nothing else.** If the model declines, times out or gives an unusable answer, the
  report says why and keeps the measured results.

Known limits: the model sees one moment of the page, can be wrong, and can answer differently each
time. To measure how much, run `npm run measure:variation -- <url> [runs]`.
