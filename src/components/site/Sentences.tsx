import { Fragment } from "react";

/** "One. Two." → ["One.", "Two."]. Closing quotes stay with their sentence; text without sentence marks comes back whole. */
export const splitSentences = (text: string): string[] =>
  (text.match(/[^.!?。！？]+[.!?。！？]*[”’"'」』）)]*/gu) ?? []).map((s) => s.trim()).filter(Boolean);

/** Splits a title into plain text (even places) and pieces that must stay on one line (odd places): "old-school", "Rice /". */
export const splitWholeWords = (text: string): string[] => text.split(/(\S+-\S+|\S+ \/(?=\s))/u);

/** A title whose lines never break at a hyphen ("old- / school") and never start with a slash ("Rice / Spaghetti"). */
export function WholeWords({ text }: { text: string }) {
  return splitWholeWords(text).map((s, i) => (i % 2 ? <span key={i} className="whitespace-nowrap">{s}</span> : s));
}

/**
 * A short line of text that breaks BETWEEN its sentences when it does not fit on one line, and inside a sentence only when that sentence
 * alone is too long. For mottos: "A Taste of the Good Old Days. / Made for Today." instead of "… Made / for Today."
 */
export function Sentences({ text }: { text: string }) {
  const parts = splitSentences(text);
  const gap = /[。！？]$/u.test(parts[0] ?? "") ? "" : " "; // Chinese sentences are not separated by a space
  return parts.map((s, i) => <Fragment key={i}>{i > 0 && gap}<span className="inline-block">{s}</span></Fragment>);
}
