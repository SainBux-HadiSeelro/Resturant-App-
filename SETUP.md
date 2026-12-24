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

## Updating
1. Push the new code to GitHub (branch `main`).
2. On the restaurant PC, open the **Developer** screen (link at the bottom of the login page and of the owner's sidebar, or `http://localhost:3002/developer`), enter the developer code, press **Check for updates**, then **Update now**. The PC needs internet only for this.

The developer code is set once on the restaurant PC with `npm run dev:code` (at least 6 characters). Only its hash is kept, in `.env`, never on GitHub; the owner cannot see or change it from the app. Run the command again to change it. 5 wrong codes lock the screen for 15 minutes. The screen locks itself as soon as you leave it (back, another screen, closing or refreshing the tab), and after 2 hours.

The app makes a backup, builds the new version while it keeps running, restarts for about a minute, and the open screens reload by themselves. If anything fails, it goes back to the old version and Settings shows what went wrong (the full log is in `.update\update.log`).

The restaurant PC needs Git, and this folder must be a clone of the GitHub repository. Do not edit the code on the restaurant PC: the update stops if the PC has changes that are not on GitHub.

By hand instead: `git pull`, `npm install`, `npm run db:migrate`, `npm run build`, then restart.

## Backup
A backup is made by itself every day while Restaurant POS is running, in the `backups\` folder (the newest 60 are kept). Settings shows when the last one was made and has a "Back up now" button; `backup-restaurant.bat` still works too.

For a second copy on a USB drive or in a Google Drive folder, add this to `.env` and restart the app (the folder must already exist):
```
BACKUP_COPY_DIR=E:\restaurant-backups
```

To restore: `pg_restore -d "<DATABASE_URL>" -c backups\<file>.backup`
