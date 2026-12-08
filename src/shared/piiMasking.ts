export interface PiiMaskResult {
  maskedText: string;
  redactionsCount: number;
}

const EMAIL_REGEX = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const CPF_REGEX = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g;
const PHONE_REGEX = /(?:\+55\s?)?(?:\(?\d{2}\)?\s?)?(?:9\d{4}|\d{4})-?\d{4}\b/g;

/**
 * Mascara dados pessoais identificáveis (e-mail, CPF e telefone) antes do envio
 * de prompts para provedores externos de IA.
 */
export function maskPiiText(text: string): PiiMaskResult {
  let redactionsCount = 0;

  const replaceWithCount = (input: string, regex: RegExp, token: string): string =>
    input.replace(regex, () => {
      redactionsCount += 1;
      return token;
    });

  let masked = replaceWithCount(text, EMAIL_REGEX, '[EMAIL_PROTEGIDO]');
  masked = replaceWithCount(masked, CPF_REGEX, '[CPF_PROTEGIDO]');
  masked = replaceWithCount(masked, PHONE_REGEX, '[TELEFONE_PROTEGIDO]');

  return {
    maskedText: masked,
    redactionsCount,
  };
}
