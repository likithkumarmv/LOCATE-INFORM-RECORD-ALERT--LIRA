/**
 * Who does a statement speak of that the family list does not have? A language model (or the word rules below) only says
 * who is mentioned; this file alone decides whether such a person is on the list. It can raise a doubt, never clear one.
 */
export type Relative = "CHILD" | "SPOUSE" | "PARENT" | "SIBLING" | "GRANDCHILD" | "OTHER";
export interface Mention { quote: string; relation: Relative; sex: "M" | "F" | "UNKNOWN"; alive: "ALIVE" | "DEAD" | "UNKNOWN"; another?: boolean }
export interface Listed { token: string; kin: string; via: boolean; sex: string; alive: string }

const flat = (text: string) => text.normalize("NFC").toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim();
export const quoted = (text: string, quote: string) => quote.trim().length >= 4 && flat(text).includes(flat(quote));

const relativeOf = (person: Listed): Relative => person.via ? (person.kin === "CHILD" ? "GRANDCHILD" : "OTHER") : person.kin as Relative;
const dead = (person: Listed) => person.alive === "DEATH_VERIFIED" || person.alive === "REPORTED_DECEASED";

/** Each listed person answers for at most one mention, and the speaker never answers for someone they speak of. */
export function compare(mentions: Mention[], family: Listed[], speaker?: string) {
  const free = family.filter(person => person.token !== speaker);
  const missing: Mention[] = [], known: string[] = [];
  for (const mention of mentions) {
    const at = mention.another ? -1 : free.findIndex(person => relativeOf(person) === mention.relation &&
      (mention.sex === "UNKNOWN" || person.sex === "UNKNOWN" || person.sex === mention.sex) &&
      (mention.alive === "UNKNOWN" || (mention.alive === "DEAD") === dead(person)));
    if (at < 0) missing.push(mention); else known.push(free.splice(at, 1)[0]!.token);
  }
  return { missing, known };
}

type Word = [pattern: string, relation: Relative, sex: Mention["sex"]];
/** A speaker who is the dead owner's child calls the owner's other children "brother" and "sister". */
const words = (childSpeaks: boolean): Word[] => [
  ["grand ?son", "GRANDCHILD", "M"], ["grand ?daughter", "GRANDCHILD", "F"], ["step ?son", "OTHER", "M"], ["step ?daughter", "OTHER", "F"],
  ["son", "CHILD", "M"], ["daughter", "CHILD", "F"], ["brother", childSpeaks ? "CHILD" : "SIBLING", "M"], ["sister", childSpeaks ? "CHILD" : "SIBLING", "F"],
  ["(?:wife|widow)", "SPOUSE", "F"], ["husband", "SPOUSE", "M"], ["mother", childSpeaks ? "SPOUSE" : "PARENT", "F"], ["nephew", childSpeaks ? "GRANDCHILD" : "OTHER", "M"], ["niece", childSpeaks ? "GRANDCHILD" : "OTHER", "F"],
  ["ಮೊಮ್ಮಗಳು", "GRANDCHILD", "F"], ["ಮೊಮ್ಮಗ", "GRANDCHILD", "M"], ["ಮಗಳು", "CHILD", "F"], ["ಮಗ(?!ಳ)", "CHILD", "M"], ["ಅಕ್ಕ", childSpeaks ? "CHILD" : "SIBLING", "F"], ["ತಂಗಿ", childSpeaks ? "CHILD" : "SIBLING", "F"],
  ["ಅಣ್ಣ", childSpeaks ? "CHILD" : "SIBLING", "M"], ["ತಮ್ಮ(?![\\p{L}\\p{M}])", childSpeaks ? "CHILD" : "SIBLING", "M"], ["ಹೆಂಡತಿ", "SPOUSE", "F"],
];
const numbers: Record<string, number> = { two: 2, three: 3, ಇಬ್ಬರು: 2, ಮೂವರು: 3 };

/** The plain word rules used when no model is connected. They miss what is said indirectly; that is what the model is for. */
export function findMentions(text: string, childSpeaks = true): Mention[] {
  const found: Mention[] = [];
  for (const sentence of text.split(/(?<=[.!?।\n])/).map(part => part.trim()).filter(Boolean)) {
    let rest = flat(sentence);
    const add = (relation: Relative, sex: Mention["sex"], before: string, times = 1) => {
      const late = /(late|dead|died|ತೀರಿ\S*|ಸತ್ತ\S*) ?$/.test(before), another = /(another|one more|ಇನ್ನೊಬ್ಬ\S*|ಇನ್ನೊಂದು)( late)? ?$/.test(before) || (relation === "SPOUSE" && /(second|first|ಎರಡನೇ|ಎರಡನೆಯ)( late)? ?$/.test(before));
      for (let i = 0; i < times; i++) found.push({ quote: sentence, relation, sex, alive: late ? "DEAD" : "UNKNOWN", ...(another ? { another: true } : {}) });
    };
    // "my late sister's son": the son is the person to look for; the sister is checked as someone who has died.
    rest = rest.replace(/(late )?\b(sister|brother|son|daughter)'s (son|daughter)/g, (_all, late, parent, child) => {
      add(childSpeaks || /son|daughter/.test(parent) ? "CHILD" : "SIBLING", /sister|daughter/.test(parent) ? "F" : "M", late ?? "");
      add("GRANDCHILD", child === "son" ? "M" : "F", "");
      return " ";
    });
    for (const [pattern, relation, sex] of words(childSpeaks)) {
      const latin = /^[\x20-\x7e]+$/.test(pattern);
      rest = rest.replace(new RegExp((latin ? "\\b" : "") + "(?:" + pattern + ")" + (latin ? "(s?)\\b" : "()"), "gu"), (match: string, plural: string, offset: number) => {
        const before = rest.slice(Math.max(0, offset - 24), offset);
        // "my wife" said by a son is his own wife, not the owner's.
        if (childSpeaks && relation === "SPOUSE" && /\b(my|his) $/.test(before) && !/mother/.test(match)) return " ";
        const counted = Object.entries(numbers).find(([word]) => before.trimEnd().endsWith(word))?.[1] ?? (plural ? 2 : 1);
        add(relation, sex, before, counted);
        return " ";
      });
    }
  }
  return found;
}

/** Words that set a person apart from the family already known: such a mention never matches someone on the list. */
const apart = /another|one more|(first|second|earlier) (marriage|wife)|given away|given in adoption|before us|ಇನ್ನೊಬ್ಬ|ಇನ್ನೊಂದು|ಮೊದಲ ಮದುವೆ/;
const generic = /^(my |our |the )?(relatives|relations|family|people)$/;

/** The model's mentions and the word rules' together: either may raise a doubt, neither may cancel the other's. */
export function merge(model: Mention[], rules: Mention[]) {
  const spare = [...rules];
  const both = model.map(mention => {
    const at = spare.findIndex(other => other.relation === mention.relation && other.sex === mention.sex && (flat(other.quote).includes(flat(mention.quote)) || flat(mention.quote).includes(flat(other.quote))));
    const same = at >= 0 ? spare.splice(at, 1)[0]! : undefined;
    return { mention: { ...mention, ...(same?.another ? { another: true } : {}), ...(same?.alive === "DEAD" ? { alive: "DEAD" as const } : {}) }, by: same ? "RULES" as const : "AGENT" as const };
  });
  return [...both, ...spare.map(mention => ({ mention, by: "RULES" as const }))];
}

/** One statement, read by the rules and (when it answered) the model, against the family list. */
export function read(statement: string, said: Mention[], family: Listed[], speaker?: string, childSpeaks = true) {
  const trusted = said.filter(mention => quoted(statement, mention.quote) && !(mention.relation === "OTHER" && generic.test(flat(mention.quote))));
  const sentences = statement.split(/(?<=[.!?।\n])/);
  const marked = merge(trusted, findMentions(statement, childSpeaks)).map(row => {
    const sentence = sentences.find(part => flat(part).includes(flat(row.mention.quote))) ?? row.mention.quote;
    return apart.test(flat(sentence)) ? { ...row, mention: { ...row.mention, another: true } } : row;
  });
  const { missing } = compare(marked.map(row => row.mention), family, speaker);
  return { missing: missing.map(mention => ({ ...mention, by: marked.find(row => row.mention === mention)!.by })), rejected: said.filter(mention => !quoted(statement, mention.quote)).length };
}
