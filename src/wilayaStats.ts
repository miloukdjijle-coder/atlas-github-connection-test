export type OrderStatus =
  | "new"
  | "confirmed"
  | "cancelled"
  | "delivered"
  | "returned";

export interface Order {
  id: string;
  wilaya: string;
  status: OrderStatus;
}

export interface WilayaStats {
  wilaya: string;
  leads: number;
  newOrders: number;
  cancelled: number;
  inTransit: number;
  confirmed: number;
  delivered: number;
  returned: number;
  confirmationRate: number | null;
  deliveryRate: number | null;
  lowSample: boolean;
}

/** الحد الأدنى لعدد الشحنات المحسومة (delivered + returned) لاعتبار العيّنة كافية */
export const MIN_FINALIZED_SHIPMENTS = 10;

/** الاسم المعتمَد عند كون اسم الولاية فارغاً أو مسافات فقط */
export const UNKNOWN_WILAYA = "غير معروفة";

const VALID_STATUSES: ReadonlySet<string> = new Set<OrderStatus>([
  "new",
  "confirmed",
  "cancelled",
  "delivered",
  "returned",
]);

function assertValidOrderStatus(status: unknown, orderId: string): asserts status is OrderStatus {
  if (typeof status !== "string" || !VALID_STATUSES.has(status)) {
    throw new RangeError(
      `حالة طلبية غير معروفة (${String(status)}) للطلبية ${orderId}`,
    );
  }
}

/**
 * ينظّف اسم الولاية بإزالة المسافات الزائدة وتحويل الحروف اللاتينية إلى صغيرة،
 * ويحوّل الاسم الفارغ إلى "غير معروفة".
 */
export function normalizeWilaya(wilaya: string): string {
  const cleaned = wilaya.trim().toLowerCase();
  return cleaned.length === 0 ? UNKNOWN_WILAYA : cleaned;
}

function compareNullableNumberDesc(a: number | null, b: number | null): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return b - a;
}

function compareWilayaStats(a: WilayaStats, b: WilayaStats): number {
  // 1) الولايات بلا شحنات محسومة توضع في آخر الترتيب دائماً.
  if (a.deliveryRate === null && b.deliveryRate !== null) return 1;
  if (a.deliveryRate !== null && b.deliveryRate === null) return -1;

  // 2) الولايات ذات العيّنة الكافية (>= 10) قبل الولايات ذات العيّنة الصغيرة.
  if (a.lowSample !== b.lowSample) {
    return a.lowSample ? 1 : -1;
  }

  // 3) نسبة الاستلام تنازلياً.
  const deliveryDiff = compareNullableNumberDesc(a.deliveryRate, b.deliveryRate);
  if (deliveryDiff !== 0) return deliveryDiff;

  // 4) عدد الشحنات المحسومة تنازلياً.
  const aFinalized = a.delivered + a.returned;
  const bFinalized = b.delivered + b.returned;
  if (aFinalized !== bFinalized) return bFinalized - aFinalized;

  // 5) نسبة التأكيد تنازلياً (null بعد القيم الرقمية).
  const confirmationDiff = compareNullableNumberDesc(
    a.confirmationRate,
    b.confirmationRate,
  );
  if (confirmationDiff !== 0) return confirmationDiff;

  // 6) اسم الولاية أبجدياً تصاعدياً لحسم أي تعادل متبقٍ.
  return a.wilaya.localeCompare(b.wilaya);
}

/**
 * يحسب إحصائيات التأكيد والاستلام لكل ولاية مرتَّبة من الأفضل استلاماً إلى الأسوأ.
 */
export function statsByWilaya(orders: Order[]): WilayaStats[] {
  // نتحقق من صحة كل حالة ونحتفظ بآخر ظهور لكل معرّف طلبية (id).
  const latestOrdersById = new Map<string, Order>();
  for (const order of orders) {
    assertValidOrderStatus(order.status, order.id);
    latestOrdersById.set(order.id, order);
  }

  const map = new Map<string, WilayaStats>();
  for (const order of latestOrdersById.values()) {
    const wilaya = normalizeWilaya(order.wilaya);
    let stats = map.get(wilaya);
    if (!stats) {
      stats = {
        wilaya,
        leads: 0,
        newOrders: 0,
        cancelled: 0,
        inTransit: 0,
        confirmed: 0,
        delivered: 0,
        returned: 0,
        confirmationRate: null,
        deliveryRate: null,
        lowSample: true,
      };
      map.set(wilaya, stats);
    }

    stats.leads++;
    switch (order.status) {
      case "new":
        stats.newOrders++;
        break;
      case "cancelled":
        stats.cancelled++;
        break;
      case "confirmed":
        stats.inTransit++;
        stats.confirmed++;
        break;
      case "delivered":
        stats.delivered++;
        stats.confirmed++;
        break;
      case "returned":
        stats.returned++;
        stats.confirmed++;
        break;
    }
  }

  for (const stats of map.values()) {
    const decidedForConfirmation = stats.leads - stats.newOrders;
    stats.confirmationRate =
      decidedForConfirmation === 0
        ? null
        : stats.confirmed / decidedForConfirmation;

    const finalizedShipments = stats.delivered + stats.returned;
    stats.deliveryRate =
      finalizedShipments === 0 ? null : stats.delivered / finalizedShipments;
    stats.lowSample = finalizedShipments < MIN_FINALIZED_SHIPMENTS;
  }

  return [...map.values()].sort(compareWilayaStats);
}
