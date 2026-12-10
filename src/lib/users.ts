"use client";
import { deleteApp, initializeApp } from "firebase/app";
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth, signOut } from "firebase/auth";
import { doc, setDoc, updateDoc } from "firebase/firestore";
import { db, firebaseConfig } from "./firebase";
import { trackWrite } from "./sync";
import type { Perms, Role } from "./types";

/**
 * Naya staff account app ke andar se. Ek alag (secondary) Firebase app instance use hota hai
 * taake maalik khud logout na ho. Iske liye internet chahiye.
 */
export async function createStaffUser(input: { name: string; email: string; password: string; role: Role; perms: Perms }) {
  const secondary = initializeApp(firebaseConfig, `create-user-${Date.now()}`);
  try {
    const secAuth = getAuth(secondary);
    if (process.env.NEXT_PUBLIC_USE_EMULATOR === "1") connectAuthEmulator(secAuth, "http://127.0.0.1:9099", { disableWarnings: true });
    const cred = await createUserWithEmailAndPassword(secAuth, input.email, input.password);
    await signOut(secAuth);
    const uid = cred.user.uid;
    // Online hain, is liye yahan await theek hai (foran pata chale ke save hua)
    await setDoc(doc(db(), "users", uid), {
      name: input.name,
      email: input.email,
      role: input.role,
      active: true,
      perms: input.role === "owner" ? {} : input.perms,
    });
    return uid;
  } finally {
    await deleteApp(secondary);
  }
}

export function updateStaffUser(uid: string, patch: { name?: string; role?: Role; active?: boolean; perms?: Perms }) {
  trackWrite(updateDoc(doc(db(), "users", uid), patch), "updateUser");
}
