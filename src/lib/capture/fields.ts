/** What a form field accepts, and what the page says about it. */
export interface Field {
  /** Such as "email", "text", "select" or "textarea". Unknown types behave as "text". */
  type: string;
  name: string;
  /** Kind of data the site asked browsers to fill in, such as "email" or "tel". */
  autocomplete: string;
  inputMode: string;
  hasPattern: boolean;
  hasMin: boolean;
  hasMaxLength: boolean;
  readOnly: boolean;
  /** Whether typing is replaced or guided by a picker or list of suggestions. */
  hasPopup: boolean;
  required: boolean;
  placeholder: string;
  /** Visible text that belongs to this field alone: its label, hint and any marker. */
  nearbyText: string;
  /** Visible text of the whole form. */
  formText: string;
  /** Fields that people fill in within the same form, this one included. */
  formSize: number;
}

/** Runs inside the page, so it cannot use anything defined outside it. */
export function describeFields(elements: Element[]): (Field | null)[] {
  const TEXT_LIMIT = 5000;
  const fields =
    "select, textarea, input:not([type=hidden], [type=submit], [type=button], [type=reset], [type=image])";
  type FieldElement = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

  const visibleFields = (root: Element) =>
    Array.from(root.querySelectorAll(fields)).filter((field) =>
      field.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
    );

  const forms = new Map<Element, { formText: string; formSize: number }>();
  const describeForm = (form: Element) => {
    let described = forms.get(form);
    if (!described) {
      described = {
        formText: (form as HTMLElement).innerText.slice(0, TEXT_LIMIT),
        formSize: visibleFields(form).length,
      };
      forms.set(form, described);
    }
    return described;
  };

  /** Text including generated content, where the asterisk of a required field often is. */
  const textOf = (root: Element) => {
    const generated = [root, ...Array.from(root.querySelectorAll("*")).slice(0, 50)].flatMap(
      (element) =>
        ["::before", "::after"]
          .map((pseudo) => /^"(.*)"/.exec(getComputedStyle(element, pseudo).content)?.[1] ?? "")
          .filter(Boolean),
    );
    return [(root as HTMLElement).innerText, ...generated].join(" ").slice(0, TEXT_LIMIT);
  };

  const nearbyText = (field: FieldElement, form: Element) => {
    // The largest element that holds this field and no other.
    let group: Element = field;
    for (let level = 0; level < 4; level++) {
      const parent = group.parentElement;
      if (!parent || parent === form || parent.querySelectorAll(fields).length > 1) break;
      group = parent;
    }
    const described = (field.getAttribute("aria-describedby") ?? "")
      .split(/\s+/)
      .map((id) => id && document.getElementById(id));
    const sources = new Set([group === field ? null : group, ...(field.labels ?? []), ...described]);
    return Array.from(sources)
      .filter((source) => source instanceof HTMLElement)
      .map(textOf)
      .join(" ");
  };

  return elements.map((element) => {
    if (!element.matches(fields)) return null;
    const field = element as FieldElement;
    const input = field instanceof HTMLInputElement ? field : null;
    const form = field.form ?? document.body;
    return {
      type: input ? input.type : field.localName,
      name: field.name || field.id,
      autocomplete: field.getAttribute("autocomplete")?.toLowerCase() ?? "",
      inputMode: field.inputMode,
      hasPattern: input !== null && input.pattern !== "",
      hasMin: input !== null && input.min !== "",
      hasMaxLength: !(field instanceof HTMLSelectElement) && field.maxLength >= 0,
      readOnly: !(field instanceof HTMLSelectElement) && field.readOnly,
      hasPopup: field.matches("[role=combobox], [list], [aria-haspopup]:not([aria-haspopup=false])"),
      required: field.required || field.getAttribute("aria-required") === "true",
      placeholder: field.getAttribute("placeholder") ?? "",
      nearbyText: nearbyText(field, form),
      ...describeForm(form),
    };
  });
}
