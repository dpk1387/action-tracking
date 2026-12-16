import React, { createContext, useState, useContext, useEffect } from 'react';
import { appParams } from '@/lib/app-params';
import { db, syncRemoteSavedSessions } from '@/api/base44Client';
import { auth } from '@/lib/firebaseClient';
import { onAuthStateChanged } from 'firebase/auth';
import { syncRemoteCompletedSessions } from '@/lib/completedSessionsStore';

/** @type {React.Context<{ user: any, isAuthenticated: boolean, isLoadingAuth: boolean, isLoadingPublicSettings: boolean, authError: any, appPublicSettings: any, authChecked: boolean, logout: (shouldRedirect?: boolean) => void, navigateToLogin: () => void, checkUserAuth: () => Promise<void>, checkAppState: () => Promise<void> } | null>} */
const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [isLoadingPublicSettings, setIsLoadingPublicSettings] = useState(false);
  const [authError, setAuthError] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [appPublicSettings, setAppPublicSettings] = useState(null);

  useEffect(() => {
    checkAppState();
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser) {
        const userObj = {
          id: fbUser.uid,
          email: fbUser.email,
          full_name: fbUser.displayName || fbUser.email?.split('@')[0] || 'Poker Player',
          photoURL: fbUser.photoURL,
          role: 'user',
          emailVerified: fbUser.emailVerified,
        };
        setUser(userObj);
        setIsAuthenticated(true);
        localStorage.setItem('poker_auth_user', JSON.stringify(userObj));
        syncRemoteCompletedSessions();
        syncRemoteSavedSessions(true);
      } else {
        // Signed out (or the cached user was never a real Firebase sign-in):
        // clear the stale cache instead of resurrecting it as "signed in".
        // Guest use still works — data simply stays in this browser until
        // the user signs in for real.
        localStorage.removeItem('poker_auth_user');
        localStorage.removeItem('base44_access_token');
        setUser(null);
        setIsAuthenticated(false);
      }
      setIsLoadingAuth(false);
      setAuthChecked(true);
    });
    return () => unsubscribe();
  }, []);

  const checkAppState = async () => {
    try {
      setIsLoadingPublicSettings(true);
      setAuthError(null);
      try {
        const publicSettings = await db.app.getPublicSettings();
        setAppPublicSettings(publicSettings);
        if (appParams.token || (await db.auth.isAuthenticated())) {
          await checkUserAuth();
        } else {
          setIsLoadingAuth(false);
          setIsAuthenticated(false);
          setAuthChecked(true);
        }
        setIsLoadingPublicSettings(false);
      } catch (appError) {
        console.error('App state check failed:', appError);
        setIsLoadingPublicSettings(false);
        setIsLoadingAuth(false);
        setAuthChecked(true);
      }
    } catch (error) {
      console.error('Unexpected error:', error);
      setIsLoadingPublicSettings(false);
      setIsLoadingAuth(false);
      setAuthChecked(true);
    }
  };

  const checkUserAuth = async () => {
    try {
      setIsLoadingAuth(true);
      const currentUser = await db.auth.me();
      if (currentUser) {
        setUser(currentUser);
        setIsAuthenticated(true);
      } else {
        setUser(null);
        setIsAuthenticated(false);
      }
      setIsLoadingAuth(false);
      setAuthChecked(true);
    } catch (error) {
      console.error('User auth check failed:', error);
      setIsLoadingAuth(false);
      setIsAuthenticated(false);
      setAuthChecked(true);
    }
  };

  const logout = (shouldRedirect = true) => {
    setUser(null);
    setIsAuthenticated(false);
    localStorage.removeItem('poker_auth_user');
    localStorage.removeItem('base44_access_token');
    db.auth.logout(shouldRedirect ? window.location.origin : undefined);
  };

  const navigateToLogin = () => {
    db.auth.redirectToLogin(window.location.href);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated,
        isLoadingAuth,
        isLoadingPublicSettings,
        authError,
        appPublicSettings,
        authChecked,
        logout,
        navigateToLogin,
        checkUserAuth,
        checkAppState,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
