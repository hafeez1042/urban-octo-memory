/** What makes a screen look generated instead of designed. See rules/frontend/ui-ux.md. */

const START = "(?:^|[\\s:!])";
const classRule = (pattern, message) => [
  { selector: `Literal[value=/${START}${pattern}/]`, message },
  { selector: `TemplateElement[value.raw=/${START}${pattern}/]`, message },
];

const SIZED =
  "-?(?:[mp][trblxyse]?|gap(?:-[xy])?|space-[xy]|w|h|size|(?:min|max)-[wh]|top|right|bottom|left|inset(?:-[xy])?|text|leading|tracking|rounded(?:-[a-z]{1,2})?|shadow)-\\[";
const GRADIENT = "bg-(?:gradient|linear|radial|conic)\\b";
const LOUD_TYPE =
  "(?:font-(?:bold|extrabold|black)|uppercase|italic|tracking-(?:wide|wider|widest))(?![\\w-])";
const MOTION = "(?:transition-all|animate-(?:pulse|ping|bounce))(?![\\w-])";

const EMOJI = "/\\p{Emoji_Presentation}|\\uFE0F/u";
const emojiMessage = "No emoji. Use a lucide icon if it adds something, otherwise nothing.";

const LABEL = "JSXAttribute[name.name=/^(title|description|placeholder|label|aria-label)$|Label$/] > Literal";
const ACTION = "JSXAttribute[name.name=/Label$/] > Literal";
const VAGUE = "/^\\s*(submit|ok|okay|yes|no|click here)\\s*$/i";

const NOWHERE = "/^\\s*(click here|here|read more|learn more|more)\\s*$/i";

export const lookRules = [
  ...classRule(SIZED, "Use Tailwind's scale (p-4, text-sm, w-64…), not a one-off value."),
  ...classRule(GRADIENT, "No gradients. A surface has one token colour."),
  ...classRule(LOUD_TYPE, "Sentence case, weight up to font-semibold, no italics or wide tracking."),
  ...classRule(MOTION, "Transition the property that changes (transition-colors). Only loading may loop."),
  { selector: `Literal[value=${EMOJI}]`, message: emojiMessage },
  { selector: `TemplateElement[value.raw=${EMOJI}]`, message: emojiMessage },
  { selector: `JSXText[value=${EMOJI}]`, message: emojiMessage },
  { selector: `JSXText[value=/!/], ${LABEL}[value=/!/]`, message: "No exclamation marks in interface text." },
  {
    selector: `JSXElement[openingElement.name.name='Button'] > JSXText[value=${VAGUE}], ${ACTION}[value=${VAGUE}]`,
    message: "Name it by what it does: “Create order”, not “Submit” or “OK”.",
  },
  {
    selector: `JSXElement[openingElement.name.name=/^(a|Link)$/] > JSXText[value=${NOWHERE}]`,
    message: "Say where the link goes: “View order”, not “Click here”.",
  },
];
