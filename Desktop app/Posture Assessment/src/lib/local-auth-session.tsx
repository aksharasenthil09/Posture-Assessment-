// Local desktop session state. Authentication status lives in React memory
// only: it is never written to localStorage, sessionStorage or disk, so the
// session ends when the application window closes.
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { localAccountExists } from "./localAuth";

type LocalAuthState = {
  /** true once the clinician signed in during this run of the app */
  signedIn: boolean;
  username: string | null;
  /** null while still being determined */
  accountExists: boolean | null;
  loading: boolean;
  signIn: (username: string) => void;
  signOut: () => void;
  refreshAccountState: () => Promise<void>;
};

const LocalAuthContext = createContext<LocalAuthState>({
  signedIn: false,
  username: null,
  accountExists: null,
  loading: true,
  signIn: () => {},
  signOut: () => {},
  refreshAccountState: async () => {},
});

export function LocalAuthProvider({ children }: { children: ReactNode }) {
  const [signedIn, setSignedIn] = useState(false);
  const [username, setUsername] = useState<string | null>(null);
  const [accountExists, setAccountExists] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshAccountState = useCallback(async () => {
    try {
      setAccountExists(await localAccountExists());
    } catch {
      setAccountExists(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAccountState();
  }, [refreshAccountState]);

  const value = useMemo<LocalAuthState>(
    () => ({
      signedIn,
      username,
      accountExists,
      loading,
      signIn: (name: string) => {
        setUsername(name);
        setSignedIn(true);
      },
      signOut: () => {
        setUsername(null);
        setSignedIn(false);
      },
      refreshAccountState,
    }),
    [signedIn, username, accountExists, loading, refreshAccountState],
  );

  return <LocalAuthContext.Provider value={value}>{children}</LocalAuthContext.Provider>;
}

export function useLocalAuth() {
  return useContext(LocalAuthContext);
}
