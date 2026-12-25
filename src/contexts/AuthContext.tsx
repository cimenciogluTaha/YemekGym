import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { User, onAuthStateChanged, signOut, updateProfile } from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import toast from 'react-hot-toast';
import { claimLocalData } from '../utils/localOwner';
import { takeDeleteResult } from '../utils/account';
import { clearPushToken } from '../utils/push';
import { startCloudBackup } from '../utils/cloudBackup';

interface AuthContextType {
  currentUser: User | null;
  checkingAuth: boolean;
  userName: string;
  setUserName: (name: string) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [userName, setNameState] = useState('');

  useEffect(() => {
    const deleted = takeDeleteResult(); // hesap silindi, uygulama baştan açıldı
    if (deleted) (deleted.ok ? toast.success : toast.error)(deleted.text, { duration: 8000 });
    let stopBackup: (() => void) | null = null;
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      stopBackup?.();
      stopBackup = null;
      // Önceki hesabın yerel verileri temizlendiyse, bellekteki eski durumla devam etmemek için yeniden yükle
      if (user && claimLocalData(user.uid)) {
        window.location.reload();
        return;
      }
      setCurrentUser(user);
      if (user) {
        // Telefonda tutulan kişisel veriler kullanıcının kendi bulut yedeğine (yeni cihazda geri yüklenir)
        stopBackup = startCloudBackup(user.uid);
        const pending = sessionStorage.getItem('vitacore_pending_name');
        if (pending) sessionStorage.removeItem('vitacore_pending_name');
        // Ad yoksa e-postadan türetilmez: bu ad liderlikte ve toplulukta herkese görünür
        const name = user.displayName || pending || 'Sporcu';
        setNameState(name);
        localStorage.setItem('vitacore_username', name); // topluluk tarifleri ve yorumları bu adı kullanır
        // Liderlik tablosunda görünmek için yalnızca isim içeren herkese açık profil (sağlık verisi yok)
        setDoc(doc(db, 'publicProfiles', user.uid), { displayName: name.slice(0, 100), updatedAt: new Date().toISOString() }, { merge: true })
          .catch(err => console.warn('Herkese açık profil yazılamadı:', err?.message));
      }
      setCheckingAuth(false);
    });

    return () => { unsubscribe(); stopBackup?.(); };
  }, []);

  /** Adı her yerde değiştirir: ekran, bu cihaz, hesap (yeniden açılışta kalsın) ve liderlikteki herkese açık profil */
  const setUserName = (value: string) => {
    const name = value.trim().slice(0, 100);
    if (!name || name === userName) return;
    setNameState(name);
    localStorage.setItem('vitacore_username', name);
    const user = auth.currentUser;
    if (!user) return;
    Promise.all([
      updateProfile(user, { displayName: name }),
      setDoc(doc(db, 'users', user.uid), { displayName: name }, { merge: true }),
      setDoc(doc(db, 'publicProfiles', user.uid), { displayName: name, updatedAt: new Date().toISOString() }, { merge: true }),
    ]).catch(err => console.warn('Ad hesaba yazılamadı:', err?.message));
  };

  const logout = async () => {
    try {
      await clearPushToken(auth.currentUser?.uid);
      await signOut(auth);
    } catch (error) {
      console.error("Çıkış yapılırken hata oluştu:", error);
    }
  };

  return (
    <AuthContext.Provider value={{ currentUser, checkingAuth, userName, setUserName, logout }}>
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
