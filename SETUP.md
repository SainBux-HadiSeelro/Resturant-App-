# Setup (Windows, on this PC)

Next.js is the server and the data lives in a **Turso** database file on this PC (`data\restaurant.db`). Billing never needs internet. If Turso Cloud is set up (below), every bill is also sent to the cloud whenever there is internet, and changes made elsewhere come back.

## First time (once)
1. Install Node.js (LTS) and Git. No database server is needed.
2. Clone the GitHub repository into a folder (for example `C:\RestaurantPOS`) and copy `.env.example` to `.env`.
   For Turso Cloud, fill in `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` now (see "Turso Cloud"); the very first start then needs internet once, to connect to the cloud database.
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

## Turso Cloud (optional, recommended)
Each restaurant gets its own Turso account and database, made with the restaurant's own Gmail.
1. Sign up at https://app.turso.tech/signup (free plan: 100 databases, 5 GB, no card needed).
2. Create a database and a token. With the Turso CLI (on Windows it runs inside WSL: `wsl`, then `curl -sSfL https://get.tur.so/install.sh | bash`):
   ```
   turso auth login
   turso db create restaurant --tursodb
   turso db show restaurant --url
   turso db tokens create restaurant
   ```
   The token has full access and does not expire. Keep it secret: anyone with it can read and change the data.
3. Put both into `.env` on the restaurant PC:
   ```
   TURSO_DATABASE_URL=<the URL from turso db show>
   TURSO_AUTH_TOKEN=<the token>
   ```
4. Close Restaurant POS, run `npm run db:migrate` (this sends the existing data to Turso), then start it again.
5. Nothing else to do: every 15 seconds the app sends new bills and changes to Turso when there is internet, and takes changes from Turso every minute. Without internet it keeps working; the bills are sent as soon as the internet is back.

Turso Sync is still marked beta by Turso. The data on this PC is always the main copy, and the daily backups are made from it.

## Online website (view from anywhere)
The same app can run as a website that reads from Turso Cloud. The owner opens it from any phone or computer, even when the restaurant PC is off. It is **read only**: Dashboard, Reports, Bills, Dues and Expenses. Billing and every change happen only on the restaurant PC. A bar at the top shows when the restaurant PC was last online; bills made while its internet was off appear as soon as it is back.

Needs Turso Cloud first (above). Then, once:
1. Sign in at https://vercel.com with GitHub (free "Hobby" plan) and choose **Add New → Project**, then import this GitHub repository.
2. Before **Deploy**, add these Environment Variables:
   ```
   POS_CLOUD=1   (optional on Vercel: it switches to the online view by itself)
   TURSO_DATABASE_URL=<same as in the restaurant PC's .env>
   TURSO_AUTH_TOKEN=<same as in the restaurant PC's .env>
   APP_TZ=Asia/Karachi
   ```
   After adding or changing a variable later, open **Deployments** and choose **Redeploy**: the website only sees variables from the time it was built.
3. Press **Deploy**. Vercel gives a link like `https://restaurant-pos-xyz.vercel.app`. Log in with the same username and password as on the restaurant PC (owner, or staff with Dashboard, Reports, Bills, Dues or Expenses permission).
4. On a phone, open the link in Chrome and choose **Add to Home screen / Install app**.

Every push to GitHub `main` updates the website by itself. 5 wrong passwords lock the online login for 15 minutes. Anyone who has the link sees only the login page; use strong passwords for accounts that can log in online.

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

By hand instead: close the app, then `git pull`, `npm install`, `npm run db:migrate`, `npm run build`, then start it again. (`npm run db:migrate` cannot run while the app is open: the database file is in use.)

## Backup
A backup is made by itself every day while Restaurant POS is running, in the `backups\` folder (the newest 60 are kept). Each backup is one complete database file (`.db`). If a backup fails or is older than a day and a half, the owner's dashboard shows a warning. `backup-restaurant.bat` makes one by hand while the app is closed.

For a second copy on a USB drive or in a Google Drive folder, add this to `.env` and restart the app (the folder must already exist):
```
BACKUP_COPY_DIR=E:\restaurant-backups
```

To restore (without Turso Cloud): close the app, move the `data` folder somewhere safe, create a new `data` folder, copy the backup into it as `restaurant.db`, and start the app.
With Turso Cloud, the cloud already has the latest data: on a new PC just set `.env`, run `npm run db:migrate` and start the app.
