# Setup (Windows, on this PC)

The app runs like the Mandi App: Next.js is the server and the data lives in **PostgreSQL** on this PC. No internet is needed.

## First time (once)
1. PostgreSQL is already installed on this PC (used by the Mandi App). No new install is needed.
2. Copy `.env.example` to `.env` and replace `YOUR_PASSWORD`/user with your PostgreSQL credentials (the same as in the Mandi App's `.env`).
   The database is called `restaurant`; the Mandi App uses `mandi`. Their data stays separate.
3. In a terminal:
   ```
   npm install
   npm run db:migrate
   npm run build
   ```
4. Double-click `start-restaurant.bat`. The browser opens http://localhost:3002.
5. On first run you see "First-time setup": enter the restaurant name, your name, a username and a password. This is the owner account.
6. In Settings, set the address, phone, footer, tables, discount limit and the **owner PIN**, then Save. Fill in your menu from the Menu screen.
7. Create cashier accounts (username + password) from the Users screen and choose their permissions.

## Daily use
- Double-click `start-restaurant.bat` (or put a shortcut in Windows Startup).
- The Mandi App runs on port 3000 and Restaurant POS on port 3002; both can run together.

## From a phone or another computer
This PC must be on, and the phone on the same WiFi. Open `http://<this-PC's-IP>:3002` in the phone's browser (find the IP with `ipconfig`, "IPv4 Address"). If Windows Firewall asks the first time, allow "Private networks".

## Thermal printer (80mm)
1. Install the printer's Windows driver, set it as the **default printer**, paper 80mm and margins zero.
2. For one-click printing without a dialog, create a Chrome shortcut with this Target:
   ```
   "C:\Program Files\Google\Chrome\Application\chrome.exe" --kiosk-printing --app=http://localhost:3002
   ```
   Close all Chrome windows before using it. For a 58mm printer, choose 58mm paper in Settings.

## Backup
Run `backup-restaurant.bat` every week. The file is created in the `backups\` folder; also copy it to a USB drive or Google Drive.
To restore: `pg_restore -d "<DATABASE_URL>" -c backups\<file>.backup`
