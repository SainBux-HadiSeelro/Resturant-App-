export type Role = "owner" | "cashier";

/** Maalik jo access cashier/staff ko dena chahe. Order lena aur bill print har staff kar sakta hai. */
export const PERMISSIONS = {
  dashboard: "View dashboard (live sales)",
  reports: "Reports and PDF export",
  bills: "Bills screen (see every bill, print duplicate copy)",
  expenses: "Expenses (add daily expenses)",
  dues: "Dues / udhar (give credit on a bill, receive payments)",
  closing: "Cash closing (count the cash drawer at day end)",
  menu: "Edit menu and prices",
  settings: "Edit settings (name, tables, discount limit)",
  voidBill: "Void, cancel or reduce printed bills (no PIN)",
  discountNoLimit: "Discount above limit (no PIN)",
} as const;
export type Permission = keyof typeof PERMISSIONS;
export type Perms = Partial<Record<Permission, boolean>>;

export interface UserProfile {
  uid: string;
  name: string;
  username: string;
  role: Role;
  active: boolean;
  perms: Perms;
  /** Online website (sirf dekhna) */
  cloud?: boolean;
}

export interface MenuItem {
  id: string;
  name: string;
  category: string;
  price: number;
  active: boolean;
  /** Lagat (cost price), sirf maalik / menu wale ko milti hai */
  cost?: number;
}

export interface Menu {
  categories: string[];
  items: MenuItem[];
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
  /** Din kitne baje khatam hota hai: 0 = raat 12, 3 = subah 3 baje */
  dayEndHour: number;
}

export const DEFAULT_SETTINGS: Settings = {
  name: "My Restaurant",
  address: "",
  phone: "",
  footer: "Thank you, please visit again",
  tables: Array.from({ length: 10 }, (_, i) => ({ id: i + 1, name: String(i + 1) })),
  discountLimitType: "rs",
  discountLimitValue: 200,
  paperWidth: 80,
  dayEndHour: 0,
};

export type PayMethod = "cash" | "online" | "card" | "jazzcash" | "easypaisa";
export const PAY_METHODS: Record<PayMethod, string> = {
  cash: "Cash",
  online: "Online",
  // Purane bills ke liye (ab payment screen par sirf Cash aur Online)
  card: "Card",
  jazzcash: "JazzCash",
  easypaisa: "Easypaisa",
};
/** Payment screen par yehi do options */
export const PAY_CHOICES: PayMethod[] = ["cash", "online"];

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
  /** When the unpaid bill was last printed for the customer (null = not printed yet) */
  billPrintedAt: string | null;
  /** Subtotal on that printed bill, to detect changes after printing */
  billPrintedTotal: number | null;
  /** Is raqam se neeche jaane ke liye wajah aur ijazat chahiye (null = bill print nahi hua) */
  billFloor: number | null;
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
  /** Udhar: total me se jo raqam customer ke naam baqi rahi */
  dueAmount: number;
  dueCustomerId: number | null;
  dueCustomerName: string | null;
  /** ISO waqt */
  createdAt: string;
  closedAt: string | null;
  createdBy: string | null;
  createdByName: string;
  closedBy: string | null;
  voidReason: string | null;
  voidedAt: string | null;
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
  /** Cash ke ilawa sab (online + purane card/JazzCash/Easypaisa) */
  online: number;
  cashBills: number;
  onlineBills: number;
  voidCount: number;
  voidTotal: number;
  /** Is din diya gaya udhar (sale me shamil hai, cash/online me nahi) */
  dueGiven: number;
  dueBills: number;
  /** Is din purane udhar ki wasooli (sale me shamil nahi) */
  dueReceivedCash: number;
  dueReceivedOnline: number;
  /** Bechi gayi cheezon ki lagat */
  itemsCost: number;
  expenses: number;
  items: Record<string, number>;
  itemNames?: Record<string, string>;
}
