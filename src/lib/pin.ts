"use client";
import { doc, getDocFromCache, getDoc, setDoc } from "firebase/firestore";
import { db } from "./firebase";
import { trackWrite } from "./sync";

async function hash(pin: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`restaurant-pos-pin:${pin}`));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function setOwnerPin(pin: string) {
  trackWrite(setDoc(doc(db(), "settings", "pin"), { hash: await hash(pin) }), "setPin");
}

/** Maalik ka PIN offline bhi check ho sake, is liye uska hash Firestore cache se padha jata hai. */
export async function checkOwnerPin(pin: string): Promise<boolean | "unset"> {
  const ref = doc(db(), "settings", "pin");
  let data: { hash?: string } | undefined;
  try {
    data = (await getDocFromCache(ref)).data() as { hash?: string } | undefined;
  } catch {
    try {
      data = (await getDoc(ref)).data() as { hash?: string } | undefined;
    } catch {
      data = undefined;
    }
  }
  if (!data?.hash) return "unset";
  return data.hash === (await hash(pin));
}
