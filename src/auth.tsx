import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as fbSignOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { auth, db } from './firebase';
import type { UserProfile } from './types';

export type AuthStatus = 'loading' | 'signedOut' | 'pending' | 'ready';

interface AuthCtx {
  status: AuthStatus;
  user: User | null;
  profile: UserProfile | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);

const MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'Correo o contraseña incorrectos.',
  'auth/wrong-password': 'Correo o contraseña incorrectos.',
  'auth/user-not-found': 'No hay una cuenta con ese correo.',
  'auth/invalid-email': 'El correo no es válido.',
  'auth/email-already-in-use': 'Ya existe una cuenta con ese correo. Inicie sesión.',
  'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres.',
  'auth/too-many-requests': 'Demasiados intentos. Espere unos minutos e intente de nuevo.',
  'auth/network-request-failed': 'Sin conexión a internet.',
  'auth/operation-not-allowed': 'El inicio de sesión con correo no está habilitado en Firebase.',
};

/** Traduce los errores de Firebase Auth a mensajes para el usuario. */
export const authErrorMessage = (e: unknown) => {
  const code = (e as { code?: string })?.code ?? '';
  return MESSAGES[code] ?? `No se pudo completar la operación (${code || (e as Error)?.message}).`;
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [profile, setProfile] = useState<UserProfile | null | undefined>(undefined);
  const pendingName = useRef<string | null>(null);

  useEffect(() => onAuthStateChanged(auth, setUser), []);

  useEffect(() => {
    if (!user) {
      setProfile(user === null ? null : undefined);
      return;
    }
    setProfile(undefined);
    const ref = doc(db, 'users', user.uid);
    let hadProfile = false;
    return onSnapshot(
      ref,
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.exists()) {
          hadProfile = true;
          setProfile({ ...(snap.data() as Omit<UserProfile, 'uid'>), uid: user.uid });
          return;
        }
        // Solo se crea el perfil si el servidor confirma que no existe (la caché local puede estar vacía).
        if (snap.metadata.fromCache) return;
        // la oficina eliminó este usuario mientras tenía la sesión abierta: sacarlo en vez de recrear el perfil
        if (hadProfile) {
          setProfile(null);
          void fbSignOut(auth);
          return;
        }
        setProfile(null);
        const profileData: Omit<UserProfile, 'uid'> = {
          name: pendingName.current || user.displayName || (user.email ?? '').split('@')[0],
          email: user.email ?? '',
          role: 'tecnico',
          active: false,
          createdAt: new Date().toISOString(),
        };
        setDoc(ref, profileData).catch((e) => console.error('No se pudo crear el perfil', e));
      },
      (e) => {
        console.error(e);
        setProfile(null);
      },
    );
  }, [user]);

  const status: AuthStatus =
    user === undefined ? 'loading' : user === null ? 'signedOut' : profile === undefined ? 'loading' : profile?.active ? 'ready' : 'pending';

  const value: AuthCtx = {
    status,
    user: user ?? null,
    profile: profile ?? null,
    signIn: async (email, password) => {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    },
    signUp: async (name, email, password) => {
      pendingName.current = name.trim();
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(cred.user, { displayName: name.trim() });
    },
    resetPassword: (email) => sendPasswordResetEmail(auth, email.trim()),
    signOut: () => fbSignOut(auth),
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const a = useContext(Ctx);
  if (!a) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return a;
}
