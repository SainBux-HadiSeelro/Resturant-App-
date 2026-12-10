# Setup aur deploy (ek dafa)

## 1. Zaroori cheezein
- Node.js 20 ya naya (https://nodejs.org)
- Google account (Firebase ke liye)

## 2. Firebase project
1. https://console.firebase.google.com par **Add project** (Google Analytics ki zaroorat nahi). Plan **Spark (free)** hi rehne dein, Blaze par **na** jayein.
2. **Build > Authentication > Get started > Email/Password** ko Enable karein.
3. **Build > Firestore Database > Create database** (location: `asia-south1` Mumbai ya qareeb wali), production mode.
4. **Project settings (⚙) > General > Your apps > Web (</>)** se app register karein. Jo `firebaseConfig` mile uski values agle qadam me chahiye.

## 3. Project chalayein
```bash
npm install
cp .env.example .env.local     # Windows: copy .env.example .env.local
```
`.env.local` me Firebase config ki values bharein.

```bash
npx firebase login
npx firebase use --add          # apna project chunein
npx firebase deploy --only firestore   # security rules + indexes
npm run deploy                  # build + Firebase Hosting par upload
```
Deploy ke baad link milega: `https://<project-id>.web.app`

## 4. Pehli dafa login
1. Link kholein. Login screen par **"Maalik ka account banayein"** aayega: restaurant ka naam, aapka naam, email, password bharein.
2. Settings me: address, phone, footer, tables, discount ki had aur **Maalik ka PIN** set karein, phir **Save settings**.
3. **Menu** screen se apna poora menu bharein (ya Excel me `naam, category, price` likh kar CSV import karein).
4. **Users** screen se cashier ka account banayein aur chunein ke woh kya kya kar sakta hai.

## 5. Counter laptop
1. Chrome me link kholein, cashier se login karein (pehli dafa internet chahiye).
2. Address bar me **Install app** dabayein, desktop par icon ban jayega.
3. Printer: Windows driver install, **Default printer** banayein, paper 80mm aur margins zero.
4. Bina popup print ke liye Chrome ka shortcut banayein (Target me):
   ```
   "C:\Program Files\Google\Chrome\Application\chrome.exe" --kiosk-printing --app=https://<project-id>.web.app
   ```
   Is shortcut se kholne se pehle Chrome ki saari windows band karein.
5. Test: internet band kar ke app kholein, order banayein, bill print karein. Header red ("Offline") dikhayega. Internet chalayein, kuch second me green ho jayega aur maalik ke dashboard par sale aa jayegi.

## Ahem baatein
- **Chrome ka "Clear browsing data" na karein** jab tak header green na ho; warna jo bills abhi sync nahi hue woh mit jayenge.
- **Bill sirf ek counter laptop se banayein.** Bill number us laptop par banta hai; agar do devices se bill print hon to number takra sakte hain (hisaab phir bhi sahi rehta hai).
- Maalik ka dashboard sirf sync shuda data dikhata hai.
- Har mahine Reports se PDF export kar ke laptop par rakhein. Firebase Console me Firestore ka storage dekhte rahein (1 GiB free).
- Naya staff account banane ke liye internet chahiye. Account band karna ho to Users me "Account chalu" ka tick hata dein.

## Local testing (developer ke liye)
```bash
# .env.local me NEXT_PUBLIC_USE_EMULATOR=1 aur NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-pos (baqi koi bhi values)
npm run emulators        # doosri terminal me (Java 21+ chahiye)
npm run build && npm start   # http://localhost:3000
```
