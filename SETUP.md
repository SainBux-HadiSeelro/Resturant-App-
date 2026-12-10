# Setup (Windows, isi PC par)

Yeh app Mandi App ki tarah chalti hai: Next.js khud server hai aur data **PostgreSQL** me isi PC par rehta hai. Internet ki zaroorat nahi.

## Pehli dafa (ek hi dafa)
1. PostgreSQL pehle se is PC par hai (Mandi App wala). Naya install nahi chahiye.
2. Is folder me `.env.example` ko copy kar ke `.env` banayein aur `APNA_PASSWORD` ki jagah PostgreSQL ka password likhein (wahi jo Mandi App ki `.env` me hai).
   Database ka naam `restaurant` hai, Mandi ka `mandi`. Dono ka data alag rehta hai.
3. Terminal me:
   ```
   npm install
   npm run db:migrate
   npm run build
   ```
4. `start-restaurant.bat` par double-click. Browser me http://localhost:3002 khulega.
5. Pehli dafa "Pehli dafa setup" page aayega: restaurant ka naam, aapka naam, username, password. Yeh maalik ka account hai.
6. Settings me address, phone, footer, tables, discount ki had aur **maalik ka PIN** set kar ke Save karein. Menu screen se apna menu bharein.
7. Users screen se cashier ka account (username + password) banayein aur us ki ijazat chunein.

## Roz ka kaam
- `start-restaurant.bat` par double-click (ya Windows startup me shortcut rakh dein).
- Mandi App port 3000 par aur Restaurant POS port 3002 par, dono saath chal sakte hain.

## Phone / doosre computer se
Yeh PC on ho aur phone usi WiFi par ho. Phone ke browser me `http://<is-PC-ka-IP>:3002` kholein (IP: `ipconfig` me "IPv4 Address"). Windows Firewall pehli dafa ijazat maange to "Private network" allow karein.

## Thermal printer (80mm)
1. Printer ka Windows driver install, **Default printer**, paper 80mm aur margins zero.
2. Bina popup print ke liye Chrome shortcut (Target):
   ```
   "C:\Program Files\Google\Chrome\Application\chrome.exe" --kiosk-printing --app=http://localhost:3002
   ```
   Is se pehle Chrome ki saari windows band karein. 58mm printer ho to Settings me paper 58mm chunein.

## Backup
Har hafte `backup-restaurant.bat` chalayein. File `backups\` folder me banti hai; use USB ya Google Drive me bhi rakhein.
Wapis lane ke liye: `pg_restore -h localhost -U postgres -d restaurant -c backups\<file>.backup`
