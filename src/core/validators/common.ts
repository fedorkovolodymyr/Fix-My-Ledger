import { z } from "zod";
import { isSupportedCurrency, MAX_MINOR_UNITS } from "@/core/types/currency";

export const inviteCodeSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{10,16}$/, "Invalid invite code format");

export const currencyCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .refine(isSupportedCurrency, "Unsupported ISO 4217 currency code");

export const minorAmountSchema = z
  .number()
  .int("Amount must be an integer in minor units")
  .min(1, "Amount must be greater than zero")
  .max(MAX_MINOR_UNITS, "Amount exceeds maximum allowed limit");

export const exchangeRateSchema = z
  .string()
  .trim()
  .regex(/^\d{1,10}(\.\d{1,8})?$/, "Exchange rate must be a decimal with up to 8 fractional digits")
  .refine((value) => {
    const [whole = "0", frac = ""] = value.split(".");
    const scaled = BigInt(whole) * 100_000_000n + BigInt(frac.padEnd(8, "0"));
    return scaled > 0n;
  }, "Exchange rate must be greater than zero");

export const httpsUrlSchema = z
  .url("Invalid URL")
  .refine((value) => new URL(value).protocol === "https:", "URL must use https://");
