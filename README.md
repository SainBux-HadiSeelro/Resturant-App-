# Restaurant POS

Offline-first restaurant POS: counter laptop par internet ke bina chalta hai, internet aate hi khud Firebase par sync hota hai, aur maalik phone/laptop se live sale dekhta hai. Free tier (Rs 0/mahina).

**Stack:** Next.js 16 (App Router, static export) + TypeScript · Tailwind CSS · Serwist (PWA/offline) · Firebase Firestore (persistent offline cache) · Firebase Auth · Firebase Hosting · Recharts · jsPDF

Setup aur deploy ke qadam: **[SETUP.md](SETUP.md)**

## Screens

| Screen | Kaun | Kaam |
| --- | --- | --- |
| `/login` | Sab | Email/password login |
| `/setup` | Pehli dafa | Maalik ka account + namoona menu (sirf jab koi maalik na ho) |
| `/tables` | Sab staff | Tables, kaun sa busy, kitna bill |
| `/order?table=5` / `?id=…` | Sab staff | Menu se items, qty, note, table badalna, cancel |
| `/takeaway` | Sab staff | Takeaway orders |
| `/bill?id=…` | Sab staff | Discount, cash/card/JazzCash/Easypaisa/mix, kam paise, wapsi, 80mm print; paid bill dobara print / void |
| `/dashboard` | Maalik + ijazat | Aaj ki sale, cash vs online vs discount, 7/30/180 din chart, top items |
| `/reports` | Maalik + ijazat | Date range, roz ka hisaab, item-wise, bills list (50 per page), PDF export |
| `/menu` | Maalik + ijazat | Items/categories add/edit/delete, chalu/band, Excel (CSV) import/export |
| `/settings` | Maalik + ijazat | Naam/address/phone/footer, tables add/rename, discount had, PIN, 80/58mm |
| `/users` | Sirf maalik | Staff accounts banana, har ek ki ijazat chunna, band karna, password reset |

## Zaroori rules jo code me lage hain

- Writes `await` nahi hoti (offline UI nahi atakti); data `onSnapshot` se; order ID client par banti hai.
- Bill number laptop par: `YYMMDD-001`, roz 1 se (IndexedDB counter, `src/lib/billNo.ts`).
- Paid bill cashier edit nahi kar sakta; sirf void (wajah ke saath), woh bhi jise `voidBill` ijazat ho. Bills kabhi delete nahi hote (`firestore.rules`).
- Har bill me us waqt ki price save hoti hai; menu badalne se purane bills nahi badalte.
- Total = Mila + Discount. Kam paise discount me jate hain. Discount had se zyada ho to maalik ka PIN.
- Bill paid hote hi `dailySummary/YYYY-MM-DD` me `increment()`, order ke saath ek hi batch me. Dashboard sirf summary padhta hai.
- Header me sync badge: green (sab sync), orange (sync ho raha, pending ginti), red (offline, laptop par save).

## Folder

```
src/app/(cashier)/  tables, order, takeaway, bill
src/app/(owner)/    dashboard, reports, menu, settings, users
src/app/login, setup, manifest.ts
src/sw.ts           Serwist service worker (build ke baad out/sw.js banta hai)
src/components/     AppShell, MenuGrid, OrderPanel, Receipt, SyncBadge, PinDialog, ui/
src/lib/            firebase, orders, summary, billNo, money, pin, users, pdf, hooks
firestore.rules · firestore.indexes.json · firebase.json
```
