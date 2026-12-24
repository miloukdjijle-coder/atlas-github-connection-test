export interface CodCostConfig {
  /** تكلفة التغليف بالدينار الجزائري لكل طلبية مؤكَّدة ومُرسَلة */
  packagingCostDzd: number;
  /** تكلفة التأكيد بالدينار الجزائري لكل طلبية مؤكَّدة */
  confirmationCostDzd: number;
  /** تكلفة الطرد المرفوض بالدينار الجزائري */
  refusedParcelCostDzd: number;
  /** رسوم الدفع عند الاستلام بالدينار الجزائري (يتحمل الزبون التوصيل) */
  codFeeDzd: number;
  /** سعر صرف الدولار الأمريكي مقابل الدينار الجزائري */
  usdToDzdRate: number;
  /** الحد الأدنى للربح المستهدف بالدينار الجزائري لكل طلبية مستلَمة */
  targetProfitDzd: number;
}

export const DEFAULT_COD_CONFIG: Readonly<CodCostConfig> = Object.freeze({
  packagingCostDzd: 100,
  confirmationCostDzd: 100,
  refusedParcelCostDzd: 200,
  codFeeDzd: 0,
  usdToDzdRate: 280,
  targetProfitDzd: 1000,
});

export interface ProfitCalculationInput {
  /** سعر البيع بالدينار الجزائري */
  sellingPriceDzd: number;
  /** تكلفة المنتج بالدينار الجزائري */
  productCostDzd: number;
  /** تكلفة الإعلان لكل طلب (CPL) بالدولار الأمريكي */
  cplUsd: number;
  /** نسبة التأكيد كقيمة عشرية ضمن المجال (0, 1] */
  confirmationRate: number;
  /** نسبة الاستلام من الطلبيات المؤكَّدة كقيمة عشرية ضمن المجال (0, 1] */
  deliveryRate: number;
}

export interface MaxCplInput {
  /** سعر البيع بالدينار الجزائري */
  sellingPriceDzd: number;
  /** تكلفة المنتج بالدينار الجزائري */
  productCostDzd: number;
  /** نسبة التأكيد كقيمة عشرية ضمن المجال (0, 1] */
  confirmationRate: number;
  /** نسبة الاستلام من الطلبيات المؤكَّدة كقيمة عشرية ضمن المجال (0, 1] */
  deliveryRate: number;
  /** الحد الأدنى للربح المستهدف (اختياري، الافتراضي من الإعدادات: 1000 دج) */
  targetProfitDzd?: number;
}

export interface ProfitBreakdown {
  /** صافي الربح لكل طلبية مستلَمة بالدينار الجزائري */
  profitPerDeliveredOrderDzd: number;
  /** تكلفة التغليف الموزَّعة على الطلبية المستلَمة الواحدة */
  packagingCostPerDeliveredDzd: number;
  /** تكلفة التأكيد الموزَّعة على الطلبية المستلَمة الواحدة */
  confirmationCostPerDeliveredDzd: number;
  /** تكلفة الطرود المرفوضة الموزَّعة على الطلبية المستلَمة الواحدة */
  refusalCostPerDeliveredDzd: number;
  /** رسوم الدفع عند الاستلام لكل طلبية مستلَمة */
  codFeePerDeliveredDzd: number;
  /** تكلفة الإعلان بالدينار الجزائري لكل طلبية مستلَمة */
  adCostPerDeliveredDzd: number;
  /** إجمالي التكاليف لكل طلبية مستلَمة شاملاً تكلفة المنتج */
  totalCostPerDeliveredDzd: number;
  /** عدد الطلبات الواردة المطلوبة لتحقيق طلبية مستلَمة واحدة */
  leadsPerDeliveredOrder: number;
  /** عدد الطلبيات المؤكَّدة المطلوبة لتحقيق طلبية مستلَمة واحدة */
  confirmedPerDeliveredOrder: number;
  /** هل يحقق الربح الحد الأدنى المستهدف أم لا */
  meetsTargetProfit: boolean;
}

export interface MaxCplResult {
  /** أقصى تكلفة إعلان للطلب (CPL) بالدولار تحافظ على الربح المستهدف (سالبة عند العجز) */
  maxCplUsd: number;
  /** أقصى تكلفة إعلان للطلب (CPL) بالدينار الجزائري (سالبة عند العجز) */
  maxCplDzd: number;
  /** هل العرض قابل لتحقيق الربح المستهدف (false إذا كان maxCplUsd أقل من 0) */
  viable: boolean;
  /** الربح المستهدف المستخدم في الحساب بالدينار الجزائري */
  targetProfitDzd: number;
  /** الميزانية المتاحة للإعلان لكل طلبية مستلَمة بالدينار الجزائري */
  adBudgetPerDeliveredDzd: number;
}

const FLOAT_EPSILON = 1e-9;

function assertFinite(value: number, name: string): void {
  if (!Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
}

function assertNonNegative(value: number, name: string): void {
  assertFinite(value, name);
  if (value < 0) {
    throw new RangeError(`${name} must be non-negative`);
  }
}

function assertPositive(value: number, name: string): void {
  assertFinite(value, name);
  if (value <= 0) {
    throw new RangeError(`${name} must be greater than 0`);
  }
}

function assertRate(value: number, name: string): void {
  assertFinite(value, name);
  if (value <= 0 || value > 1) {
    throw new RangeError(`${name} must be in the range (0, 1]`);
  }
}

function normalizeZero(value: number): number {
  return value === 0 ? 0 : value;
}

function resolveConfig(configOverrides?: Partial<CodCostConfig>): CodCostConfig {
  return {
    ...DEFAULT_COD_CONFIG,
    ...configOverrides,
  };
}

/**
 * يتحقق من صحة مدخلات الحساب والإعدادات ويرمي خطأ RangeError عند وجود قيم غير صالحة.
 */
export function validateProfitInputs(
  input: Pick<
    ProfitCalculationInput,
    "sellingPriceDzd" | "productCostDzd" | "confirmationRate" | "deliveryRate"
  > & { cplUsd?: number },
  config: CodCostConfig = DEFAULT_COD_CONFIG,
): void {
  assertNonNegative(input.sellingPriceDzd, "sellingPriceDzd");
  assertNonNegative(input.productCostDzd, "productCostDzd");
  if (input.cplUsd !== undefined) {
    assertNonNegative(input.cplUsd, "cplUsd");
  }
  assertRate(input.confirmationRate, "confirmationRate");
  assertRate(input.deliveryRate, "deliveryRate");

  assertNonNegative(config.packagingCostDzd, "packagingCostDzd");
  assertNonNegative(config.confirmationCostDzd, "confirmationCostDzd");
  assertNonNegative(config.refusedParcelCostDzd, "refusedParcelCostDzd");
  assertNonNegative(config.codFeeDzd, "codFeeDzd");
  assertPositive(config.usdToDzdRate, "usdToDzdRate");
  assertFinite(config.targetProfitDzd, "targetProfitDzd");
}

function computeOrderOperationsCosts(
  deliveryRate: number,
  config: CodCostConfig,
): {
  confirmedPerDeliveredOrder: number;
  packagingCostPerDeliveredDzd: number;
  confirmationCostPerDeliveredDzd: number;
  refusalCostPerDeliveredDzd: number;
} {
  const confirmedPerDeliveredOrder = 1 / deliveryRate;
  const packagingCostPerDeliveredDzd =
    config.packagingCostDzd * confirmedPerDeliveredOrder;
  const confirmationCostPerDeliveredDzd =
    config.confirmationCostDzd * confirmedPerDeliveredOrder;
  const refusalCostPerDeliveredDzd =
    config.refusedParcelCostDzd * ((1 - deliveryRate) / deliveryRate);

  return {
    confirmedPerDeliveredOrder,
    packagingCostPerDeliveredDzd,
    confirmationCostPerDeliveredDzd,
    refusalCostPerDeliveredDzd,
  };
}

/**
 * يحسب صافي الربح وتفصيل التكاليف لكل طلبية مستلَمة بالدينار الجزائري.
 */
export function calculateDeliveredOrderProfit(
  input: ProfitCalculationInput,
  configOverrides?: Partial<CodCostConfig>,
): ProfitBreakdown {
  const config = resolveConfig(configOverrides);
  validateProfitInputs(input, config);

  const {
    confirmedPerDeliveredOrder,
    packagingCostPerDeliveredDzd,
    confirmationCostPerDeliveredDzd,
    refusalCostPerDeliveredDzd,
  } = computeOrderOperationsCosts(input.deliveryRate, config);

  const leadsPerDeliveredOrder =
    1 / (input.confirmationRate * input.deliveryRate);
  const codFeePerDeliveredDzd = config.codFeeDzd;
  const adCostPerDeliveredDzd =
    input.cplUsd * config.usdToDzdRate * leadsPerDeliveredOrder;

  const totalCostPerDeliveredDzd =
    input.productCostDzd +
    packagingCostPerDeliveredDzd +
    confirmationCostPerDeliveredDzd +
    refusalCostPerDeliveredDzd +
    codFeePerDeliveredDzd +
    adCostPerDeliveredDzd;

  const profitPerDeliveredOrderDzd = normalizeZero(
    input.sellingPriceDzd - totalCostPerDeliveredDzd,
  );

  // نسمح بهامش خطأ عشري ضئيل جداً لتفادي أخطاء التمثيل الثنائي عند نقطة التعادل.
  const meetsTargetProfit =
    profitPerDeliveredOrderDzd + FLOAT_EPSILON >= config.targetProfitDzd;

  return {
    profitPerDeliveredOrderDzd,
    packagingCostPerDeliveredDzd,
    confirmationCostPerDeliveredDzd,
    refusalCostPerDeliveredDzd,
    codFeePerDeliveredDzd,
    adCostPerDeliveredDzd,
    totalCostPerDeliveredDzd,
    leadsPerDeliveredOrder,
    confirmedPerDeliveredOrder,
    meetsTargetProfit,
  };
}

/**
 * يحسب أقصى تكلفة إعلان للطلب (CPL) بالدولار تحافظ على الربح المستهدف.
 * تُرجِع قيمة سالبة لتوضيح مقدار العجز عندما يكون الربح المستهدف غير ممكن،
 * مع ضبط الحقل viable على false.
 */
export function calculateMaxCplUsd(
  input: MaxCplInput,
  configOverrides?: Partial<CodCostConfig>,
): MaxCplResult {
  const baseConfig = resolveConfig(configOverrides);
  const config: CodCostConfig = {
    ...baseConfig,
    targetProfitDzd: input.targetProfitDzd ?? baseConfig.targetProfitDzd,
  };
  validateProfitInputs(input, config);

  const {
    packagingCostPerDeliveredDzd,
    confirmationCostPerDeliveredDzd,
    refusalCostPerDeliveredDzd,
  } = computeOrderOperationsCosts(input.deliveryRate, config);

  const adBudgetPerDeliveredDzd = normalizeZero(
    input.sellingPriceDzd -
      input.productCostDzd -
      packagingCostPerDeliveredDzd -
      confirmationCostPerDeliveredDzd -
      refusalCostPerDeliveredDzd -
      config.codFeeDzd -
      config.targetProfitDzd,
  );

  const maxCplDzd = normalizeZero(
    adBudgetPerDeliveredDzd * input.confirmationRate * input.deliveryRate,
  );
  const maxCplUsd = normalizeZero(maxCplDzd / config.usdToDzdRate);
  const viable = maxCplUsd >= 0;

  return {
    maxCplUsd,
    maxCplDzd,
    viable,
    targetProfitDzd: config.targetProfitDzd,
    adBudgetPerDeliveredDzd,
  };
}
