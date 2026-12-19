/** 15,000 tokens = 1 message everywhere (the API's `AI_TOKENS_PER_MESSAGE`); add-on settings stay in messages. */
export const TOKENS_PER_MESSAGE = 15_000;

/**
 * A token amount as the team reads it: "12.4 ล้าน" from one million (one decimal, cut not rounded), "850,000" below it.
 * `million` is the localized "{{n}} ล้าน" / "{{n}}M" from `platform:aiChat.million`.
 */
export const tokensText = (n: number, locale: string, million: (n: string) => string): string =>
  n >= 1_000_000 ? million((Math.floor(n / 100_000) / 10).toLocaleString(locale)) : n.toLocaleString(locale);
