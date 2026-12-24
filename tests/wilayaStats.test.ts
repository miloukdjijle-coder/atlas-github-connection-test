import { describe, expect, it } from "vitest";
import {
  MIN_FINALIZED_SHIPMENTS,
  UNKNOWN_WILAYA,
  normalizeWilaya,
  statsByWilaya,
  type Order,
  type OrderStatus,
} from "../src/wilayaStats.js";

function makeOrders(
  wilaya: string,
  prefix: string,
  counts: Partial<Record<OrderStatus, number>>,
): Order[] {
  const result: Order[] = [];
  let index = 0;
  for (const [status, count] of Object.entries(counts) as [OrderStatus, number][]) {
    for (let i = 0; i < count; i++) {
      index++;
      result.push({
        id: `${prefix}-${index}`,
        wilaya,
        status,
      });
    }
  }
  return result;
}

describe("normalizeWilaya (تنظيف وتوحيد اسم الولاية)", () => {
  it("يزيل المسافات الزائدة ويحوّل الحروف اللاتينية إلى صغيرة", () => {
    expect(normalizeWilaya("  Algiers  ")).toBe("algiers");
    expect(normalizeWilaya("  وهران ")).toBe("وهران");
  });

  it("يحوّل الاسم الفارغ أو المكون من مسافات إلى غير معروفة", () => {
    expect(normalizeWilaya("")).toBe(UNKNOWN_WILAYA);
    expect(normalizeWilaya("   ")).toBe(UNKNOWN_WILAYA);
  });
});

describe("statsByWilaya (إحصائيات الولايات)", () => {
  it("يُرجع مصفوفة فارغة عند تمرير قائمة طلبيات فارغة", () => {
    expect(statsByWilaya([])).toEqual([]);
  });

  it("يعدّ الحالات الخمس بدقة ويحسب المؤكَّدة كلها شاملة المستلَم والمرتجع", () => {
    const orders = makeOrders("الجزائر", "dz", {
      new: 2,
      cancelled: 2,
      confirmed: 3, // في الطريق
      delivered: 7,
      returned: 3,
    });

    const [stats] = statsByWilaya(orders);
    expect(stats).toEqual({
      wilaya: "الجزائر",
      leads: 17,
      newOrders: 2,
      cancelled: 2,
      inTransit: 3,
      confirmed: 13, // 3 + 7 + 3
      delivered: 7,
      returned: 3,
      confirmationRate: 13 / 15, // يستبعد 2 new
      deliveryRate: 7 / 10, // يستبعد 3 في الطريق
      lowSample: false, // 7 + 3 = 10 >= MIN_FINALIZED_SHIPMENTS
    });
    expect(MIN_FINALIZED_SHIPMENTS).toBe(10);
  });

  it("يُرجع confirmationRate = null عندما تكون كل الطلبيات جديدة", () => {
    const orders = makeOrders("بجاية", "bj", { new: 4 });
    const [stats] = statsByWilaya(orders);

    expect(stats?.leads).toBe(4);
    expect(stats?.newOrders).toBe(4);
    expect(stats?.confirmed).toBe(0);
    expect(stats?.confirmationRate).toBeNull();
    expect(stats?.deliveryRate).toBeNull();
    expect(stats?.lowSample).toBe(true);
  });

  it("يُرجع deliveryRate = null عندما لا توجد شحنات محسومة بعد", () => {
    const orders = makeOrders("سطيف", "st", {
      cancelled: 3,
      confirmed: 5, // كلها في الطريق
    });
    const [stats] = statsByWilaya(orders);

    expect(stats?.confirmationRate).toBeCloseTo(5 / 8, 10);
    expect(stats?.deliveryRate).toBeNull();
    expect(stats?.lowSample).toBe(true);
  });

  it("يعيد نسبة استلام 100% ولا ينتج Infinity إذا كانت كل الطلبيات مستلَمة", () => {
    const orders = makeOrders("تلمسان", "tl", { delivered: 10 });
    const [stats] = statsByWilaya(orders);

    expect(stats?.confirmed).toBe(10);
    expect(stats?.inTransit).toBe(0);
    expect(stats?.confirmationRate).toBe(1);
    expect(stats?.deliveryRate).toBe(1);
    expect(stats?.lowSample).toBe(false);
  });

  it("يحتفظ بآخر ظهور عند تكرار معرّف الطلبية (id) لأنها آخر حالة", () => {
    const orders: Order[] = [
      { id: "ord-1", wilaya: "وهران", status: "new" },
      { id: "ord-1", wilaya: "وهران", status: "confirmed" },
      { id: "ord-1", wilaya: "وهران", status: "delivered" },
      { id: "ord-2", wilaya: "وهران", status: "new" },
      { id: "ord-2", wilaya: "قسنطينة", status: "returned" },
    ];

    const results = statsByWilaya(orders);
    expect(results).toHaveLength(2);

    const oran = results.find((r) => r.wilaya === "وهران");
    const constantine = results.find((r) => r.wilaya === "قسنطينة");

    expect(oran).toMatchObject({
      leads: 1,
      newOrders: 0,
      confirmed: 1,
      delivered: 1,
      deliveryRate: 1,
      lowSample: true,
    });
    expect(constantine).toMatchObject({
      leads: 1,
      newOrders: 0,
      confirmed: 1,
      returned: 1,
      deliveryRate: 0,
      lowSample: true,
    });
  });

  it("يدمج الأسماء المتطابقة بعد التنظيف ويجمع الفارغة تحت غير معروفة", () => {
    const orders: Order[] = [
      { id: "1", wilaya: "Algiers", status: "delivered" },
      { id: "2", wilaya: "  algiers ", status: "returned" },
      { id: "3", wilaya: "", status: "delivered" },
      { id: "4", wilaya: "   ", status: "cancelled" },
    ];

    const results = statsByWilaya(orders);
    expect(results).toHaveLength(2);
    expect(results.find((r) => r.wilaya === "algiers")).toMatchObject({
      leads: 2,
      delivered: 1,
      returned: 1,
      deliveryRate: 0.5,
    });
    expect(results.find((r) => r.wilaya === UNKNOWN_WILAYA)).toMatchObject({
      leads: 2,
      delivered: 1,
      cancelled: 1,
      deliveryRate: 1,
    });
  });

  it("يرتّب الولايات الكافية قبل العيّنة الصغيرة ويضع null في الآخر", () => {
    const orders: Order[] = [
      // عيّنة صغيرة لكن استلامها 100% -> يجب أن تأتي بعد الكافية
      ...makeOrders("أدرار", "ad", { delivered: 2 }),
      // بلا شحنات محسومة (null) -> يجب أن تكون في آخر القائمة
      ...makeOrders("تمنراست", "tm", { new: 5, confirmed: 3 }),
      // عيّنة كافية 80%
      ...makeOrders("وهران", "or", { delivered: 8, returned: 2 }),
      // عيّنة كافية 90%
      ...makeOrders("الجزائر", "dz", { delivered: 9, returned: 1 }),
      // عيّنة صغيرة 0% -> قبل null وبعد العيّنة الصغيرة 100%
      ...makeOrders("ورقلة", "ou", { returned: 2 }),
    ];

    const results = statsByWilaya(orders);
    expect(results.map((r) => r.wilaya)).toEqual([
      "الجزائر", // كافية 90%
      "وهران", // كافية 80%
      "أدرار", // صغيرة 100%
      "ورقلة", // صغيرة 0%
      "تمنراست", // null
    ]);
    expect(results.map((r) => r.lowSample)).toEqual([
      false,
      false,
      true,
      true,
      true,
    ]);
  });

  it("يحسم التعادل بعدد الشحنات المحسومة ثم نسبة التأكيد ثم الاسم أبجدياً", () => {
    const orders: Order[] = [
      // تعادل 80%: بجاية 16/20 محسومة (يجب أن تسبق 8/10)
      ...makeOrders("بجاية", "bj", { delivered: 16, returned: 4 }),
      // تعادل 80% و10 محسومة، نسبة تأكيد 50% (10/20)
      ...makeOrders("باتنة", "bt", { delivered: 8, returned: 2, cancelled: 10 }),
      // تعادل 80% و10 محسومة، نسبة تأكيد 100% (10/10) -> تسبق باتنة
      ...makeOrders("عنابة", "an", { delivered: 8, returned: 2 }),
      // تعادل كامل مع عنابة (80%، 10 محسومة، تأكيد 100%) -> الترتيب الأبجدي يحسم
      ...makeOrders("جيجل", "jj", { delivered: 8, returned: 2 }),
    ];

    const results = statsByWilaya(orders);
    expect(results.map((r) => r.wilaya)).toEqual([
      "بجاية",
      "جيجل",
      "عنابة",
      "باتنة",
    ]);
  });

  it("يرمي خطأ RangeError عند وصول حالة طلبية غير معروفة وقت التشغيل", () => {
    const invalidOrder = {
      id: "bad-1",
      wilaya: "الجزائر",
      status: "shipped" as OrderStatus,
    };

    expect(() => statsByWilaya([invalidOrder])).toThrow(RangeError);
  });

  it("يرمي خطأ حتى لو جاءت الحالة غير المعروفة في سجل سابق لنفس المعرّف", () => {
    const orders = [
      { id: "dup-1", wilaya: "الجزائر", status: "unknown" as OrderStatus },
      { id: "dup-1", wilaya: "الجزائر", status: "delivered" as OrderStatus },
    ];

    expect(() => statsByWilaya(orders)).toThrow(RangeError);
  });

  it("لا يعدّل المصفوفة الأصلية ولا كائنات الطلبيات", () => {
    const orders: Order[] = [
      { id: "1", wilaya: "  Algiers ", status: "delivered" },
    ];
    const snapshot = structuredClone(orders);

    statsByWilaya(orders);
    expect(orders).toEqual(snapshot);
  });
});
