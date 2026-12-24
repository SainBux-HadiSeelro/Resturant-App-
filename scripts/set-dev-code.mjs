// Developer screen ka code set ya badalna (sirf is PC par, .env me). Chalane ka tareeqa:
//   npm run dev:code            (code poochega)
//   npm run dev:code -- 482913  (seedha)
import { randomBytes, scryptSync } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";

let code = process.argv[2];
if (!code) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  code = (await rl.question("New developer code (at least 6 characters): ")).trim();
  rl.close();
}
if (!code || code.length < 6) {
  console.error("The code must be at least 6 characters.");
  process.exit(1);
}
const salt = randomBytes(16);
const line = `DEV_CODE_HASH=${salt.toString("hex")}:${scryptSync(code, salt, 32).toString("hex")}`;
const file = path.resolve(".env");
const env = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
const nl = env.includes("\r\n") ? "\r\n" : "\n";
const next = /^\s*DEV_CODE_HASH\s*=.*$/m.test(env)
  ? env.replace(/^\s*DEV_CODE_HASH\s*=.*$/m, line)
  : `${env}${env && !env.endsWith("\n") ? nl : ""}# Developer screen code (hash only; set with npm run dev:code)${nl}${line}${nl}`;
fs.writeFileSync(file, next);
console.log("Developer code saved in .env. Anyone already on the Developer screen is logged out.");
