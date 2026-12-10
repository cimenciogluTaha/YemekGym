import { LazyMotion } from 'motion/react';
import { ThemeProvider } from './contexts/ThemeContext';
import { AuthProvider } from './contexts/AuthContext';
import { NotificationProvider } from './contexts/NotificationContext';
import { NutritionProvider } from './contexts/NutritionContext';
import { RecipeProvider } from './contexts/RecipeContext';
import MainLayout from './components/MainLayout';
import { ErrorBoundary } from './components/ErrorBoundary';
import SplashIntro from './components/SplashIntro';

const motionFeatures = () => import('./utils/motionFeatures').then((m) => m.default);

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <NotificationProvider>
          <AuthProvider>
            <NutritionProvider>
              <RecipeProvider>
                <LazyMotion features={motionFeatures}>
                  <MainLayout />
                </LazyMotion>
                <SplashIntro />
              </RecipeProvider>
            </NutritionProvider>
          </AuthProvider>
        </NotificationProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
