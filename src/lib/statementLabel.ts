// As the website's src/lib/statementLabel.ts: change both together.
// The statements read like a business's own accounts: the tax form's line references are taken out of the wording.
// "Total Fixed Assets (a to g)" reads "Total Fixed Assets"; words in brackets, such as "(loss)", stay.
const REF = "(?:\\d+[a-z]?|[ivx]+|[a-z])(?:\\((?:[ivx]+|[a-z])\\))?";
const SUM_OF_REFS = new RegExp(`\\s*\\((?:${REF})(?:\\s*(?:to|\\+|-)\\s*(?:${REF}))+\\)`, "g");

export const plainLabel = (label: string) => label.replace(/\s*-?\s*\[[^\]]*\]/g, "").replace(SUM_OF_REFS, "").trim();

/** A line or section as listed for choosing, without the form's number in front. */
export const lineName = (text: string) => plainLabel(text.replace(/^(?:\d+[a-z]?(?:\.[ivx]+)?|[a-r]|[ivx]+)\s+(?=[A-Z(])/, ''));
