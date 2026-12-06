import { describe, expect, it } from "vitest";
import { getCurrencyExponent, isSupportedCurrency, MAX_MINOR_UNITS } from "../types/currency";
import {
  currencyCodeSchema,
  exchangeRateSchema,
  httpsUrlSchema,
  inviteCodeSchema,
  minorAmountSchema,
} from "../validators/common";

describe("currency metadata", () => {
  it("resolves exponents for 0, 2, and 3 decimal ISO 4217 currencies", () => {
    expect(getCurrencyExponent("UAH")).toBe(2);
    expect(getCurrencyExponent("USD")).toBe(2);
    expect(getCurrencyExponent("JPY")).toBe(0);
    expect(getCurrencyExponent("KWD")).toBe(3);
  });

  it("rejects unknown currency codes", () => {
    expect(isSupportedCurrency("XYZ")).toBe(false);
    expect(currencyCodeSchema.safeParse("XYZ").success).toBe(false);
    expect(currencyCodeSchema.parse("uah")).toBe("UAH");
  });
});

describe("common validators", () => {
  it("validates invite codes", () => {
    expect(inviteCodeSchema.safeParse("Abc123_xyz").success).toBe(true);
    expect(inviteCodeSchema.safeParse("short").success).toBe(false);
    expect(inviteCodeSchema.safeParse("bad code!").success).toBe(false);
  });

  it("validates bounded minor unit amounts", () => {
    expect(minorAmountSchema.safeParse(10050).success).toBe(true);
    expect(minorAmountSchema.safeParse(0).success).toBe(false);
    expect(minorAmountSchema.safeParse(10.5).success).toBe(false);
    expect(minorAmountSchema.safeParse(MAX_MINOR_UNITS + 1).success).toBe(false);
  });

  it("validates decimal exchange rate strings without floats", () => {
    expect(exchangeRateSchema.safeParse("1").success).toBe(true);
    expect(exchangeRateSchema.safeParse("41.25000000").success).toBe(true);
    expect(exchangeRateSchema.safeParse("0").success).toBe(false);
    expect(exchangeRateSchema.safeParse("0.00000000").success).toBe(false);
    expect(exchangeRateSchema.safeParse("-1.5").success).toBe(false);
    expect(exchangeRateSchema.safeParse("1.123456789").success).toBe(false);
  });

  it("allows only https URLs for receipts", () => {
    expect(httpsUrlSchema.safeParse("https://example.com/receipt.jpg").success).toBe(true);
    expect(httpsUrlSchema.safeParse("http://example.com/receipt.jpg").success).toBe(false);
    expect(httpsUrlSchema.safeParse("javascript:alert(1)").success).toBe(false);
  });
});
