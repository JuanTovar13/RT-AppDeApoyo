import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { connectFirestoreEmulator, initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';

/**
 * Configuración web de Firebase. Estos valores son públicos por diseño (identifican el proyecto, no dan acceso):
 * la protección de los datos está en las reglas de Firestore (firestore.rules) y en el inicio de sesión.
 */
const useEmulators = import.meta.env.VITE_USE_EMULATORS === '1';

const app = initializeApp({
  apiKey: 'AIzaSyB5DEkXA7hPlkjY7CRur37K6_S4Oo_fPeA',
  authDomain: 'rt-link-890dc.firebaseapp.com',
  // con emuladores se usa un proyecto "demo-" que nunca toca la nube
  projectId: useEmulators ? 'demo-rt-link' : 'rt-link-890dc',
  storageBucket: 'rt-link-890dc.firebasestorage.app',
  messagingSenderId: '263081676911',
  appId: '1:263081676911:web:a4f36f867600da1a06bd9a',
});

export const auth = getAuth(app);

// Caché local persistente: el técnico puede llenar órdenes de servicio sin señal y se sincronizan al volver la conexión.
export const db = initializeFirestore(app, {
  ignoreUndefinedProperties: true,
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

if (useEmulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}
