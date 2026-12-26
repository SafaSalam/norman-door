export const PRINCIPLES = [
  {
    id: "visibility",
    name: "Visibility",
    question: "Are key actions on screen, or buried in menus?",
  },
  {
    id: "feedback",
    name: "Feedback",
    question: "Does anything visibly change soon after an action?",
  },
  {
    id: "affordances",
    name: "Affordances",
    question: "Do the controls support the actions people need, by mouse and keyboard?",
  },
  {
    id: "signifiers",
    name: "Signifiers",
    question: "Do clickable things look clickable?",
  },
  {
    id: "mapping",
    name: "Mapping",
    question: "Are controls near what they affect, with clear labels?",
  },
  {
    id: "constraints",
    name: "Constraints",
    question: "Do forms prevent mistakes before they happen?",
  },
  {
    id: "conceptual-model",
    name: "Conceptual model",
    question: "Does the page make clear what it is and how it works?",
  },
] as const;

export type Principle = (typeof PRINCIPLES)[number];
export type PrincipleId = Principle["id"];
