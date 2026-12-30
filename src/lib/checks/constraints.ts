import { canBeSeen } from "../capture/controls";
import type { Field } from "../capture/fields";
import type { Control } from "../capture/inventory";
import type { Finding } from "../finding";

type Kind = "email" | "phone" | "password" | "date" | "number";
type Problem = Pick<Finding, "ruleId" | "severity" | "message" | "fix">;

/** With this few fields, as in a login, people expect to fill in everything. */
const SMALL_FORM = 2;

const AUTOCOMPLETE: Record<string, Kind> = {
  email: "email",
  tel: "phone",
  "tel-national": "phone",
  "current-password": "password",
  "new-password": "password",
  bday: "date",
};

/**
 * Whole labels, after common extra words are removed. Matching parts of labels would mistake "Email
 * subject" for an email address.
 */
const LABELS: [Kind, RegExp][] = [
  ["email", /^e-?mail( address| id)?$/],
  ["phone", /^((tele|cell ?|mobile )?phone|mobile|cell|contact)( (number|no))?$/],
  ["password", /^password$/],
  ["date", /^(date|birth ?date|birthday|dob|date of birth|(start|end|check-?in|check-?out|departure|return|arrival|due|event|appointment) date)$/],
  ["number", /^(quantity|qty|age|number of [a-z]+)$/],
];
const FILLER =
  /\b(your|my|please|enter|type|a|an|the|valid|new|current|old|confirm|repeat|work|personal|business|home|primary|user|customer|billing|shipping|required|optional)\b/g;

const ADVICE: Record<Kind, string> = {
  email: 'Use type="email", which checks the address and brings up a suitable keyboard on phones.',
  phone: 'Use type="tel", which brings up a number pad on phones.',
  password: 'Use type="password", which hides it from people nearby.',
  date: 'Use type="date" or a date picker, so that only real dates can be chosen.',
  number: 'Use type="number" with a min and max, or a stepper.',
};
const MATCHING_TYPE: Record<Kind, string> = {
  email: "an email address",
  phone: "a phone number",
  password: "a password",
  date: "a date",
  number: "a number",
};

function kindFromText(text: string): Kind | null {
  const words = text
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[*:?.…]/g, " ")
    .replace(FILLER, " ")
    .replace(/\s+/g, " ")
    .trim();
  return LABELS.find(([, pattern]) => pattern.test(words))?.[0] ?? null;
}

/** What a field asks for, or null if that is unclear. */
function kindOf(field: Field, label: string): Kind | null {
  for (const token of field.autocomplete.split(/\s+/)) {
    const kind = AUTOCOMPLETE[token];
    // "Email or phone" fields often carry one of the two as a hint.
    if (kind && !/\bor\b|\/|username/i.test(label)) return kind;
  }
  const fromLabel = kindFromText(label);
  if (fromLabel || label) return fromLabel;
  return kindFromText(field.name.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " "));
}

function wrongType(field: Field, label: string, name: string): Problem | null {
  if (field.type !== "text") return null;
  const kind = kindOf(field, label);
  if (!kind) return null;
  // Any of these already narrows down what can be entered, or makes the right thing easier.
  if (kind !== "password" && (field.hasPattern || field.hasPopup || field.inputMode)) return null;

  const formatShown = /\b(dd|mm|yyyy|yy)\b|\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}/i.test(
    `${field.placeholder} ${field.nearbyText}`,
  );
  const serious = kind === "password" || (kind === "date" && !formatShown);
  return {
    ruleId: "constraints/wrong-input-type",
    severity: serious ? "major" : "minor",
    message:
      kind === "password"
        ? `${name} asks for a password, but shows it on screen as people type.`
        : `${name} asks for ${MATCHING_TYPE[kind]}, but the field accepts any text.`,
    fix: ADVICE[kind],
  };
}

function unmarkedRequired(field: Field, name: string): Problem | null {
  if (!field.required || field.formSize <= SMALL_FORM) return null;
  if (["checkbox", "radio", "range", "color"].includes(field.type)) return null;
  if (/\*|\b(required|mandatory)\b/i.test(`${field.nearbyText} ${field.placeholder}`)) return null;
  // Forms can also say it once for every field, or mark the optional ones instead.
  if (/\boptional\b|\ball\b[^.*]*\b(required|mandatory)\b/i.test(field.formText)) return null;
  return {
    ruleId: "constraints/unmarked-required",
    severity: "minor",
    message: `${name} must be filled in, but nothing on screen says so.`,
    fix: "Mark required fields, or mark the optional ones if most are required.",
  };
}

const CHARACTER_LIMIT =
  /\b(max(imum)?( of)?|up to|no more than|at most|limit( of)?)\s*:?\s*\d[\d,]*\s*(characters|chars|letters)\b|\b\d[\d,]*\s*(characters|chars|letters)\s*(max(imum)?|limit|or (less|fewer))\b/i;

function missingLimit(field: Field, label: string, name: string): Problem | null {
  if (field.type === "number" && !field.hasMin && kindOf(field, label) === "number") {
    return {
      ruleId: "constraints/missing-limit",
      severity: "minor",
      message: `${name} accepts negative numbers.`,
      fix: "Set a min, and a max if there is one.",
    };
  }
  const takesText = field.type === "text" || field.type === "textarea";
  if (takesText && !field.hasMaxLength && CHARACTER_LIMIT.test(`${field.nearbyText} ${field.placeholder}`)) {
    return {
      ruleId: "constraints/missing-limit",
      severity: "cosmetic",
      message: `${name} mentions a character limit, but lets people type past it.`,
      fix: "Set a maxlength, or show clearly how far over the limit the text is.",
    };
  }
  return null;
}

function fieldsToCheck(controls: readonly Control[]) {
  return controls.flatMap((control) => {
    const { field, role } = control;
    const search = field?.type === "search" || role === "searchbox";
    return field && !search && !field.readOnly && canBeSeen(control) ? [{ control, field }] : [];
  });
}

/** Whether the page has any fields to judge. A search box alone does not need constraints. */
export function hasFields(controls: readonly Control[]): boolean {
  return fieldsToCheck(controls).some(
    ({ control, field }) => !/\bsearch\b/i.test(`${control.label} ${field.placeholder} ${field.name}`),
  );
}

/** Judges whether forms stop people from making mistakes, going by what each field accepts. */
export function checkConstraints(controls: readonly Control[]): Finding[] {
  return fieldsToCheck(controls).flatMap(({ control, field }) => {
    const { box, label, selector } = control;
    const name = label ? `"${label.length > 40 ? `${label.slice(0, 39)}…` : label}"` : "This field";
    return [
      wrongType(field, label, name),
      unmarkedRequired(field, name),
      missingLimit(field, label, name),
    ]
      .filter((problem) => problem !== null)
      .map((problem): Finding => ({ ...problem, principle: "constraints", evidence: { selector, box } }));
  });
}
