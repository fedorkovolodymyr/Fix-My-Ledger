/**
 * Upper bound for monetary minor units serialized in JSON/TypeScript safe integers.
 * All intermediate calculations in `core/` must use `bigint`.
 */
export const MAX_MINOR_UNITS = 1_000_000_000_000;

/**
 * ISO 4217 minor-unit exponents for supported currencies.
 */
export const CURRENCY_EXPONENTS = {
  AED: 2,
  AUD: 2,
  BHD: 3,
  BRL: 2,
  CAD: 2,
  CHF: 2,
  CNY: 2,
  CZK: 2,
  DKK: 2,
  EUR: 2,
  GBP: 2,
  HKD: 2,
  HUF: 2,
  IDR: 2,
  ILS: 2,
  INR: 2,
  JPY: 0,
  KRW: 0,
  KWD: 3,
  MXN: 2,
  NOK: 2,
  NZD: 2,
  OMR: 3,
  PLN: 2,
  RON: 2,
  SAR: 2,
  SEK: 2,
  SGD: 2,
  THB: 2,
  TRY: 2,
  UAH: 2,
  USD: 2,
  VND: 0,
  ZAR: 2,
} as const;

export type SupportedCurrency = keyof typeof CURRENCY_EXPONENTS;

/**
 * Check whether a string is a supported ISO 4217 currency code.
 */
export function isSupportedCurrency(code: string): code is SupportedCurrency {
  return Object.hasOwn(CURRENCY_EXPONENTS, code);
}

/**
 * Return the ISO 4217 minor-unit exponent for a supported currency.
 */
export function getCurrencyExponent(code: SupportedCurrency): number {
  return CURRENCY_EXPONENTS[code];
}
