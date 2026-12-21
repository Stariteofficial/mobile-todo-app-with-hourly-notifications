import { initializeApp } from "firebase/app";
import { connectAuthEmulator, indexedDBLocalPersistence, initializeAuth } from "firebase/auth";
import {
  connectFirestoreEmulator, initializeFirestore, persistentLocalCache, persistentSingleTabManager,
} from "firebase/firestore";
import { firebaseConfig } from "./firebase-config";

const useEmulator = import.meta.env.VITE_USE_EMULATOR === "1";

export const configured = useEmulator || !firebaseConfig.apiKey.startsWith("PASTE");

const app = initializeApp(useEmulator ? { apiKey: "demo", projectId: "demo-todo", appId: "demo" } : firebaseConfig);

// IndexedDB persistence keeps you signed in inside the Android WebView and Electron too.
export const auth = initializeAuth(app, { persistence: indexedDBLocalPersistence });

// Offline-first: reads/writes go to the local cache and sync when back online.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentSingleTabManager({}) }),
});

if (useEmulator) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
}
