import type { Timestamp } from "firebase/firestore";

export type Role = "owner" | "cashier";

/** Maalik jo access cashier/staff ko dena chahe. Order lena aur bill print har staff kar sakta hai. */
export const PERMISSIONS = {
  dashboard: "Dashboard (live sale) dekhna",
  reports: "Reports aur PDF export",
  menu: "Menu aur prices badalna",
  settings: "Settings badalna (naam, tables, discount had)",
  voidBill: "Print shuda bill void karna",
  discountNoLimit: "Had se zyada discount (bina PIN)",
} as const;
export type Permission = keyof typeof PERMISSIONS;
export type Perms = Partial<Record<Permission, boolean>>;

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  perms: Perms;
}

export interface MenuItem {
  id: string;
  name: string;
  category: string;
  price: number;
  active: boolean;
}

export interface Menu {
  categories: string[];
  items: MenuItem[];
  updatedAt?: Timestamp;
}

export interface TableDef {
  id: number;
  name: string;
}

export interface Settings {
  name: string;
  address: string;
  phone: string;
  footer: string;
  tables: TableDef[];
  discountLimitType: "rs" | "pct";
  discountLimitValue: number;
  paperWidth: 80 | 58;
}

export const DEFAULT_SETTINGS: Settings = {
  name: "Mera Restaurant",
  address: "",
  phone: "",
  footer: "Shukriya, phir tashreef laayein",
  tables: Array.from({ length: 10 }, (_, i) => ({ id: i + 1, name: String(i + 1) })),
  discountLimitType: "rs",
  discountLimitValue: 200,
  paperWidth: 80,
};

export type PayMethod = "cash" | "card" | "jazzcash" | "easypaisa";
export const PAY_METHODS: Record<PayMethod, string> = {
  cash: "Cash",
  card: "Card",
  jazzcash: "JazzCash",
  easypaisa: "Easypaisa",
};

export interface OrderLine {
  itemId: string;
  name: string;
  price: number;
  qty: number;
  note: string;
}

export type OrderStatus = "open" | "paid" | "void" | "cancelled";

export interface Payment {
  method: PayMethod;
  amount: number;
}

export interface Order {
  id: string;
  billNo: string | null;
  type: "dine_in" | "takeaway";
  table: number | null;
  tableName: string | null;
  status: OrderStatus;
  items: OrderLine[];
  subtotal: number;
  discount: number;
  /** Discount me se kitna "paise kam diye" ki wajah se tha */
  shortPaid: number;
  total: number;
  payments: Payment[];
  received: number;
  change: number;
  createdAt: Timestamp;
  closedAt: Timestamp | null;
  createdBy: string;
  createdByName: string;
  closedBy: string | null;
  voidReason: string | null;
  voidedAt: Timestamp | null;
  voidedBy: string | null;
}

export interface DailySummary {
  date: string;
  totalSales: number;
  billCount: number;
  dineIn: number;
  takeaway: number;
  discount: number;
  cash: number;
  card: number;
  jazzcash: number;
  easypaisa: number;
  voidCount: number;
  voidTotal: number;
  items: Record<string, number>;
  itemNames?: Record<string, string>;
}
