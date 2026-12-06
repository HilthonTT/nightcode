/**
 * Notes for the model that ride along with the user's next prompt but are not
 * shown in the transcript, e.g. "the user undid your last changes".
 */
const OPEN = "<nightcode-note>";
const CLOSE = "</nightcode-note>";

export const hiddenNote = (text: string) => `${OPEN}\n${text}\n${CLOSE}`;

export const isHiddenNote = (text: string) =>
  text.startsWith(OPEN) && text.trimEnd().endsWith(CLOSE);
