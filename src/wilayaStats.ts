export type OrderStatus = "new" | "confirmed" | "cancelled" | "delivered" | "returned";

export interface Order {
  id: string;
  wilaya: string;
  status: OrderStatus;
}

export interface WilayaStats {
  wilaya: string;
  leads: number;
  confirmed: number;
  delivered: number;
  confirmationRate: number;
  deliveryRate: number;
}

export function statsByWilaya(orders: Order[]): WilayaStats[] {
  const map = new Map<string, WilayaStats>();
  for (const o of orders) {
    let s = map.get(o.wilaya);
    if (!s) {
      s = { wilaya: o.wilaya, leads: 0, confirmed: 0, delivered: 0, confirmationRate: 0, deliveryRate: 0 };
      map.set(o.wilaya, s);
    }
    s.leads++;
    if (o.status === "confirmed") s.confirmed++;
    if (o.status === "delivered") s.delivered++;
  }
  for (const s of map.values()) {
    s.confirmationRate = s.confirmed / s.leads;
    s.deliveryRate = s.delivered / s.confirmed;
  }
  return [...map.values()].sort((a, b) => b.deliveryRate - a.deliveryRate);
}
