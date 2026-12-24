import { describe, expect, it } from "vitest";
import {
  DEFAULT_COD_CONFIG,
  calculateDeliveredOrderProfit,
  calculateMaxCplUsd,
  validateProfitInputs,
} from "../src/profitCalculator.js";

describe("DEFAULT_COD_CONFIG", () => {
  it("uses the agreed Atlas Algerian COD defaults", () => {
    expect(DEFAULT_COD_CONFIG).toEqual({
      packagingCostDzd: 100,
      confirmationCostDzd: 100,
      refusedParcelCostDzd: 200,
      codFeeDzd: 0,
      usdToDzdRate: 280,
      targetProfitDzd: 1000,
    });
  });
});

describe("validateProfitInputs", () => {
  const validInput = {
    sellingPriceDzd: 3500,
    productCostDzd: 1200,
    cplUsd: 1.5,
    confirmationRate: 0.6,
    deliveryRate: 0.7,
  };

  it("accepts valid inputs and default config without throwing", () => {
    expect(() => validateProfitInputs(validInput)).not.toThrow();
  });

  it("accepts rate equal to 1 and zero prices/costs/cpl", () => {
    expect(() =>
      validateProfitInputs({
        sellingPriceDzd: 0,
        productCostDzd: 0,
        cplUsd: 0,
        confirmationRate: 1,
        deliveryRate: 1,
      }),
    ).not.toThrow();
  });

  it.each([
    ["sellingPriceDzd is negative", { sellingPriceDzd: -1 }],
    ["productCostDzd is negative", { productCostDzd: -100 }],
    ["cplUsd is negative", { cplUsd: -0.5 }],
    ["confirmationRate is 0", { confirmationRate: 0 }],
    ["confirmationRate is negative", { confirmationRate: -0.2 }],
    ["confirmationRate is > 1", { confirmationRate: 1.01 }],
    ["deliveryRate is 0", { deliveryRate: 0 }],
    ["deliveryRate is negative", { deliveryRate: -0.1 }],
    ["deliveryRate is > 1", { deliveryRate: 1.5 }],
    ["sellingPriceDzd is NaN", { sellingPriceDzd: Number.NaN }],
    ["cplUsd is Infinity", { cplUsd: Number.POSITIVE_INFINITY }],
  ])("throws RangeError when %s", (_label, override) => {
    expect(() =>
      validateProfitInputs({ ...validInput, ...override }),
    ).toThrow(RangeError);
  });

  it("throws RangeError for invalid config values", () => {
    expect(() =>
      validateProfitInputs(validInput, {
        ...DEFAULT_COD_CONFIG,
        usdToDzdRate: 0,
      }),
    ).toThrow(RangeError);

    expect(() =>
      validateProfitInputs(validInput, {
        ...DEFAULT_COD_CONFIG,
        packagingCostDzd: -50,
      }),
    ).toThrow(RangeError);

    expect(() =>
      validateProfitInputs(validInput, {
        ...DEFAULT_COD_CONFIG,
        confirmationCostDzd: -10,
      }),
    ).toThrow(RangeError);

    expect(() =>
      validateProfitInputs(validInput, {
        ...DEFAULT_COD_CONFIG,
        refusedParcelCostDzd: -200,
      }),
    ).toThrow(RangeError);

    expect(() =>
      validateProfitInputs(validInput, {
        ...DEFAULT_COD_CONFIG,
        codFeeDzd: -5,
      }),
    ).toThrow(RangeError);

    expect(() =>
      validateProfitInputs(validInput, {
        ...DEFAULT_COD_CONFIG,
        targetProfitDzd: Number.NaN,
      }),
    ).toThrow(RangeError);
  });
});

describe("calculateDeliveredOrderProfit", () => {
  it("matches a 100-lead manual simulation exactly", () => {
    // 100 leads * 60% confirmed = 60 shipped/confirmed orders
    // 60 * 70% delivered = 42 delivered orders, 18 refused parcels
    // Revenue: 42 * 3500 = 147,000 DZD
    // Product cost: 42 * 1200 = 50,400 DZD
    // Packaging (per confirmed): 60 * 100 = 6,000 DZD
    // Confirmation (per confirmed): 60 * 100 = 6,000 DZD
    // Refusals: 18 * 200 = 3,600 DZD
    // Ads: 100 * 1.5 * 280 = 42,000 DZD
    // Total cost: 108,000 DZD => Profit: 39,000 / 42 = 928.571428... DZD
    const result = calculateDeliveredOrderProfit({
      sellingPriceDzd: 3500,
      productCostDzd: 1200,
      cplUsd: 1.5,
      confirmationRate: 0.6,
      deliveryRate: 0.7,
    });

    expect(result.confirmedPerDeliveredOrder).toBeCloseTo(60 / 42, 10);
    expect(result.leadsPerDeliveredOrder).toBeCloseTo(100 / 42, 10);
    expect(result.packagingCostPerDeliveredDzd).toBeCloseTo(6000 / 42, 10);
    expect(result.confirmationCostPerDeliveredDzd).toBeCloseTo(6000 / 42, 10);
    expect(result.refusalCostPerDeliveredDzd).toBeCloseTo(3600 / 42, 10);
    expect(result.codFeePerDeliveredDzd).toBe(0);
    expect(result.adCostPerDeliveredDzd).toBeCloseTo(42000 / 42, 10);
    expect(result.totalCostPerDeliveredDzd).toBeCloseTo(108000 / 42, 10);
    expect(result.profitPerDeliveredOrderDzd).toBeCloseTo(39000 / 42, 10);
    expect(result.meetsTargetProfit).toBe(false);
  });

  it("handles 100% confirmation and 100% delivery with zero refusals", () => {
    const result = calculateDeliveredOrderProfit({
      sellingPriceDzd: 3000,
      productCostDzd: 1000,
      cplUsd: 2,
      confirmationRate: 1,
      deliveryRate: 1,
    });

    expect(result.packagingCostPerDeliveredDzd).toBe(100);
    expect(result.confirmationCostPerDeliveredDzd).toBe(100);
    expect(result.refusalCostPerDeliveredDzd).toBe(0);
    expect(result.adCostPerDeliveredDzd).toBe(560);
    expect(result.totalCostPerDeliveredDzd).toBe(1760);
    expect(result.profitPerDeliveredOrderDzd).toBe(1240);
    expect(result.meetsTargetProfit).toBe(true);
  });

  it("supports zero CPL", () => {
    const result = calculateDeliveredOrderProfit({
      sellingPriceDzd: 2500,
      productCostDzd: 1000,
      cplUsd: 0,
      confirmationRate: 0.5,
      deliveryRate: 0.8,
    });

    // Per delivered order: 1.25 confirmed => packaging 125, confirm 125, refusal 200 * 0.25 = 50
    expect(result.adCostPerDeliveredDzd).toBe(0);
    expect(result.totalCostPerDeliveredDzd).toBeCloseTo(1300, 10);
    expect(result.profitPerDeliveredOrderDzd).toBeCloseTo(1200, 10);
    expect(result.meetsTargetProfit).toBe(true);
  });

  it("reports negative profit when ad spend exceeds margin", () => {
    const result = calculateDeliveredOrderProfit({
      sellingPriceDzd: 2500,
      productCostDzd: 1200,
      cplUsd: 3,
      confirmationRate: 0.5,
      deliveryRate: 0.6,
    });

    expect(result.profitPerDeliveredOrderDzd).toBeLessThan(0);
    expect(result.meetsTargetProfit).toBe(false);
  });

  it("allows custom config overrides", () => {
    const result = calculateDeliveredOrderProfit(
      {
        sellingPriceDzd: 3000,
        productCostDzd: 1000,
        cplUsd: 1,
        confirmationRate: 1,
        deliveryRate: 1,
      },
      {
        codFeeDzd: 50,
        usdToDzdRate: 250,
        targetProfitDzd: 1600,
      },
    );

    // 3000 - (1000 + 100 + 100 + 0 + 50 + 250) = 1500
    expect(result.codFeePerDeliveredDzd).toBe(50);
    expect(result.adCostPerDeliveredDzd).toBe(250);
    expect(result.profitPerDeliveredOrderDzd).toBe(1500);
    expect(result.meetsTargetProfit).toBe(false);
  });
});

describe("calculateMaxCplUsd", () => {
  it("calculates exact max CPL keeping 1000 DZD target profit", () => {
    // From 100-lead simulation above: remaining ad budget for 42 delivered orders = 39,000 DZD
    // Across 100 leads => maxCplDzd = 390 DZD => maxCplUsd = 390 / 280
    const maxResult = calculateMaxCplUsd({
      sellingPriceDzd: 3500,
      productCostDzd: 1200,
      confirmationRate: 0.6,
      deliveryRate: 0.7,
    });

    expect(maxResult.viable).toBe(true);
    expect(maxResult.targetProfitDzd).toBe(1000);
    expect(maxResult.maxCplDzd).toBeCloseTo(390, 10);
    expect(maxResult.maxCplUsd).toBeCloseTo(390 / 280, 10);
    expect(maxResult.adBudgetPerDeliveredDzd).toBeCloseTo(39000 / 42, 10);

    // Round-trip check: plugging maxCplUsd back gives exactly 1000 DZD profit
    const check = calculateDeliveredOrderProfit({
      sellingPriceDzd: 3500,
      productCostDzd: 1200,
      cplUsd: maxResult.maxCplUsd,
      confirmationRate: 0.6,
      deliveryRate: 0.7,
    });
    expect(check.profitPerDeliveredOrderDzd).toBeCloseTo(1000, 10);
    expect(check.meetsTargetProfit).toBe(true);
  });

  it("marks zero max CPL as viable (break-even with free ads)", () => {
    // At c=1, d=1: packaging=100, confirm=100, refusal=0, target=1000
    // sellingPrice - productCost = 1200 => ad budget = 0
    const result = calculateMaxCplUsd({
      sellingPriceDzd: 2200,
      productCostDzd: 1000,
      confirmationRate: 1,
      deliveryRate: 1,
    });

    expect(result.adBudgetPerDeliveredDzd).toBe(0);
    expect(result.maxCplDzd).toBe(0);
    expect(result.maxCplUsd).toBe(0);
    expect(result.viable).toBe(true);
  });

  it("returns negative maxCplUsd and viable = false when target profit is impossible", () => {
    // At c=0.5, d=0.5: confirmed/delivered = 2, packaging=200, confirm=200, refusal=200
    // Total ops cost per delivered = 600; selling=2000, product=1000, target=1000
    // Ad budget = 2000 - 1000 - 600 - 1000 = -600 DZD per delivered order
    // Across 4 leads per delivered order => maxCplDzd = -150 DZD => maxCplUsd = -150 / 280
    const result = calculateMaxCplUsd({
      sellingPriceDzd: 2000,
      productCostDzd: 1000,
      confirmationRate: 0.5,
      deliveryRate: 0.5,
    });

    expect(result.adBudgetPerDeliveredDzd).toBeCloseTo(-600, 10);
    expect(result.maxCplDzd).toBeCloseTo(-150, 10);
    expect(result.maxCplUsd).toBeCloseTo(-150 / 280, 10);
    expect(result.maxCplUsd).toBeLessThan(0);
    expect(result.viable).toBe(false);
  });

  it("supports custom targetProfitDzd and config overrides", () => {
    const result = calculateMaxCplUsd(
      {
        sellingPriceDzd: 3000,
        productCostDzd: 1000,
        confirmationRate: 1,
        deliveryRate: 1,
        targetProfitDzd: 1500,
      },
      { usdToDzdRate: 250 },
    );

    // 3000 - 1000 - 100 - 100 - 1500 = 300 DZD => 300 / 250 = 1.2 USD
    expect(result.adBudgetPerDeliveredDzd).toBe(300);
    expect(result.maxCplDzd).toBe(300);
    expect(result.maxCplUsd).toBeCloseTo(1.2, 10);
    expect(result.viable).toBe(true);
    expect(result.targetProfitDzd).toBe(1500);
  });

  it("increases max CPL when confirmation or delivery rate improves", () => {
    const low = calculateMaxCplUsd({
      sellingPriceDzd: 3500,
      productCostDzd: 1200,
      confirmationRate: 0.5,
      deliveryRate: 0.6,
    });
    const high = calculateMaxCplUsd({
      sellingPriceDzd: 3500,
      productCostDzd: 1200,
      confirmationRate: 0.75,
      deliveryRate: 0.8,
    });

    expect(high.maxCplUsd).toBeGreaterThan(low.maxCplUsd);
  });

  it("rejects invalid inputs with RangeError", () => {
    expect(() =>
      calculateMaxCplUsd({
        sellingPriceDzd: 3500,
        productCostDzd: 1200,
        confirmationRate: 0,
        deliveryRate: 0.7,
      }),
    ).toThrow(RangeError);
  });
});
