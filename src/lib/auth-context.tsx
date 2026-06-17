'use client';

import { createContext, useContext, useEffect, useState, useCallback, ReactNode } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as firebaseSignOut,
  GoogleAuthProvider,
  signInWithPopup,
  sendPasswordResetEmail,
} from 'firebase/auth';
import { auth } from './firebase';
import { getFirestore, doc, setDoc, getDoc } from 'firebase/firestore';
import { getApp } from 'firebase/app';

async function trackSigninOrigin(uid: string) {
  try {
    const db = getFirestore(getApp());
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    const origin = typeof window !== 'undefined' ? window.location.hostname : 'unknown';
    if (snap.exists() && snap.data().signupOrigin) {
      await setDoc(ref, { lastSeenOrigin: origin, lastSeenAt: new Date().toISOString() }, { merge: true });
    } else {
      await setDoc(ref, { signupOrigin: origin, lastSeenOrigin: origin, lastSeenAt: new Date().toISOString() }, { merge: true });
    }
  } catch (e) {
    console.error('Origin tracking error:', e);
  }
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  credits: number | null; // null = loading, -1 = unlimited, 0+ = count
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshCredits: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [credits, setCredits] = useState<number | null>(null);

  const fetchCredits = useCallback(async (uid?: string) => {
    try {
      const url = uid ? `/api/credits?userId=${uid}` : '/api/credits';
      const res = await fetch(url);
      const data = await res.json();
      if (data.unlimited) {
        setCredits(-1);
      } else {
        // For IP-based: credits field. For user-based: credits field.
        setCredits(data.credits ?? 10);
      }
    } catch {
      // Fail-open
      setCredits(10);
    }
  }, []);

  const refreshCredits = useCallback(async () => {
    await fetchCredits(user?.uid);
  }, [fetchCredits, user]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
      fetchCredits(u?.uid);
      if (u) trackSigninOrigin(u.uid);
    });

    return () => unsubscribe();
  }, [fetchCredits]);

  const signIn = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email, password);
  };

  const signUp = async (email: string, password: string) => {
    await createUserWithEmailAndPassword(auth, email, password);
  };

  const signInWithGoogle = async () => {
    const provider = new GoogleAuthProvider();
    await signInWithPopup(auth, provider);
  };

  const resetPassword = async (email: string) => {
    await sendPasswordResetEmail(auth, email);
  };

  const signOut = async () => {
    await firebaseSignOut(auth);
    setCredits(null);
    // Fetch IP-based credits after sign out
    fetchCredits();
  };

  return (
    <AuthContext.Provider value={{
      user,
      loading,
      credits,
      signIn,
      signUp,
      signInWithGoogle,
      resetPassword,
      signOut,
      refreshCredits,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
