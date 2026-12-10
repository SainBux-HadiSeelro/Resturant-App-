# Restaurant POS

Restaurant POS jo Mandi App ki tarah isi PC par chalta hai: Next.js server + PostgreSQL. Internet ki zaroorat nahi, koi monthly kharcha nahi. Maalik usi WiFi par phone se live sale dekh sakta hai.

**Stack:** Next.js 16 (App Router, server actions) + TypeScript · PostgreSQL (`pg`, seedhi SQL) · bcrypt login + session cookie · Tailwind CSS · Recharts · jsPDF

Setup aur deploy ke qadam: **[SETUP.md](SETUP.md)**

## Screens

| Screen | Kaun | Kaam |
| --- | --- | --- |
| `/login` | Sab | Username/password login |
| `/setup` | Pehli dafa | Maalik ka account + namoona menu (sirf jab koi maalik na ho) |
| `/tables` | Sab staff | Tables, kaun sa busy, kitna bill |
| `/order?table=5` / `?id=…` | Sab staff | Menu se items, qty, note, table badalna, cancel |
| `/takeaway` | Sab staff | Takeaway orders |
| `/bill?id=…` | Sab staff | Discount, cash/card/JazzCash/Easypaisa/mix, kam paise, wapsi, 80mm print; paid bill dobara print / void |
| `/dashboard` | Maalik + ijazat | Aaj ki sale, cash vs online vs discount, 7/30/180 din chart, top items |
| `/reports` | Maalik + ijazat | Date range, roz ka hisaab, item-wise, bills list (50 per page), PDF export |
| `/menu` | Maalik + ijazat | Items/categories add/edit/delete, chalu/band, Excel (CSV) import/export |
| `/settings` | Maalik + ijazat | Naam/address/phone/footer, tables add/rename, discount had, PIN, 80/58mm |
| `/users` | Sirf maalik | Staff accounts (username + password), har ek ki ijazat, band karna, naya password |

## Zaroori rules jo code me lage hain

- Har kaam server action se; login aur ijazat server par check (`src/server/auth.ts`, `src/server/actions.ts`).
- Bill number server par usi transaction me: `YYMMDD-001`, roz 1 se (`bill_counters` table). Kisi bhi device se bill banayein, number nahi takrata.
- Paid bill cashier edit nahi kar sakta; sirf void (wajah ke saath), jise `voidBill` ijazat ho. Database trigger bill delete nahi hone deta.
- Har bill me us waqt ki price save hoti hai; menu badalne se purane bills nahi badalte.
- Total = Mila + Discount. Kam paise discount me jate hain. Had se zyada discount par maalik ka PIN (server par check). Hisaab browser aur server dono `src/lib/payment.ts` se.
- Reports aur dashboard seedha `orders` table se SQL se banate hain; dashboard har 5 second taaza.
- 5 ghalat password par account 15 minute lock; session 12 ghante.

## Folder

```
db/migrations/      PostgreSQL tables (npm run db:migrate)
src/server/         db.ts, auth.ts, actions.ts (saara backend)
src/app/(cashier)/  tables, order, takeaway, bill
src/app/(owner)/    dashboard, reports, menu, settings, users
src/app/login, setup
src/components/     AppShell, MenuGrid, OrderPanel, Receipt, PinDialog, ui/
start-restaurant.bat · backup-restaurant.bat
```
