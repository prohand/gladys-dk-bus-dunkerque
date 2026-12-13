// -----------------------------------------------------------------------------
// Multi-language texts shown by the code (action messages, widget contents,
// connection status): Gladys picks the user's language, `en` as the fallback.
// -----------------------------------------------------------------------------

/** Build a multi-language object `{ en, fr, de, es }`. */
export function t(en, fr, de, es) {
  return { en, fr, de, es };
}

/** Apply `fn(lang)` to every language: for texts built from data. */
export function tf(fn) {
  return t(fn('en'), fn('fr'), fn('de'), fn('es'));
}
