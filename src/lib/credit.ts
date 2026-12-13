/**
 * Software banane wale ka naam aur number. Har bill/receipt aur PDF ke neeche hamesha chhapta hai.
 * Ye jaan bujh kar code mein fixed hai: Settings ya database se badla ya band nahi ho sakta.
 */
const NAME = "SAIN BUX SEELRO";

export const DEV_CREDIT = Object.freeze({
  name: NAME,
  line: `Software design by ${NAME}`,
  phone: "03113631569",
});

/** PDF ke liye (wahan icon nahi): "Software design by SAIN BUX SEELRO | WhatsApp / Call: 03113631569" */
export const DEV_CREDIT_TEXT = `${DEV_CREDIT.line} | WhatsApp / Call: ${DEV_CREDIT.phone}`;
