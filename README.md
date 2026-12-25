# Restaurant POS

A restaurant point-of-sale that runs on one Windows PC: a Next.js server with a local Turso (SQLite) database file. Billing works without internet; with Turso Cloud set up, data is also synced to the cloud whenever there is internet. The owner can watch live sales from a phone on the same WiFi, or from anywhere through the read-only online website (`POS_CLOUD=1`, e.g. on Vercel) that reads from Turso Cloud.

**Stack:** Next.js 16 (App Router, server actions) + TypeScript · Turso (`@tursodatabase/sync`, plain SQL, offline-first sync to Turso Cloud) · bcrypt login + session cookie · Tailwind CSS · Recharts · jsPDF

Setup steps: **[SETUP.md](SETUP.md)**

## Screens

| Screen | Who | What |
| --- | --- | --- |
| `/login` | Everyone | Username/password login |
| `/setup` | First run | Owner account + sample menu (only while no owner exists) |
| `/tables` | All staff | Tables, which are busy, running total |
| `/order?table=5` / `?id=…` | All staff | Add items, qty, notes, move table, cancel |
| `/takeaway` | All staff | Takeaway orders |
| `/bill?id=…` | All staff | Discount, cash/card/JazzCash/Easypaisa/split, short payment, change, 80mm print; reprint / void paid bills |
| `/dashboard` | Owner + permission | Today's sales, cash vs online vs discount, 7/30/180-day chart, top items |
| `/closing` | Owner + permission | Count the cash drawer: expected vs counted, short or extra |
| `/reports` | Owner + permission | Date range, daily breakdown, items sold, bills list (50 per page), PDF export |
| `/menu` | Owner + permission | Add/edit/delete items and categories, active/inactive, Excel (CSV) import/export |
| `/settings` | Owner + permission | Name/address/phone/footer, tables, discount limit, owner PIN, 80/58mm paper |
| `/developer` | Developer code only | Gets new code from GitHub and updates the app with one button (`scripts/update.mjs`). Code set with `npm run dev:code` |
| `/users` | Owner only | Staff accounts (username + password), per-user permissions, disable, reset password |

## Business rules in the code

- Every action is a server action; login and permissions are checked on the server (`src/server/auth.ts`, `src/server/actions.ts`).
- Bill numbers are created on the server in the same transaction: `YYMMDD-001`, restarting at 1 each day (`bill_counters` table). Bills from any device never collide.
- A paid bill cannot be edited by the cashier; it can only be voided (with a reason) by a user with the `voidBill` permission. A database trigger prevents deleting bills.
- Every cancel needs a reason. Cancelling or reducing a bill already given to the customer also needs the owner's PIN (or the `voidBill` permission). All of these are listed on the Bills screen.
- 5 wrong owner PINs lock PIN entry for that user for 15 minutes.
- The business day can end after midnight (Settings, "Day ends at").
- Each bill stores the price at the time of sale; changing the menu never changes old bills.
- Total = Received + Discount. A short payment is recorded as discount. A discount above the limit needs the owner's PIN (checked on the server). Browser and server share the same calculation (`src/lib/payment.ts`).
- Reports and the dashboard are computed with SQL from the `orders` table; the dashboard refreshes every 5 seconds.
- 5 wrong passwords lock an account for 15 minutes; sessions last 12 hours.

## Folders

```
db/migrations/      Turso/SQLite tables (npm run db:migrate)
src/server/         db.ts (database + cloud sync), time.ts, auth.ts, actions.ts (the whole backend)
data/               restaurant.db (not in Git)
src/app/(cashier)/  tables, order, takeaway, bill
src/app/(owner)/    dashboard, reports, menu, settings, users
src/app/login, setup
src/components/     AppShell, MenuGrid, OrderPanel, Receipt, PinDialog, ui/
start-restaurant.bat · backup-restaurant.bat
```
