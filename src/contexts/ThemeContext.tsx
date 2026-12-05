import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { setSystemBars } from '../utils/native';

type Theme = 'light' | 'dark';

interface ThemeContextType {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => {
    if (typeof window !== 'undefined') {
      // Yeni "adaçayı" açık tema varsayılan; kullanıcı daha sonra koyuya geçerse tercihi saklanır.
      const saved = localStorage.getItem('vitacore_theme_v2');
      return (saved as Theme) || 'light';
    }
    return 'light';
  });

  useEffect(() => {
    localStorage.setItem('vitacore_theme_v2', theme);
    document.documentElement.classList.toggle('theme-sage', theme === 'light');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#EDF0EE' : '#0A0B0E');
    setSystemBars(theme === 'light' ? '#EDF0EE' : '#0A0B0E', theme === 'light');
    // Apply theme to body/html if needed globally
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prev => prev === 'light' ? 'dark' : 'light');
  };

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
