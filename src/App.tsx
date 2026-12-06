import React, { Suspense } from 'react';
import { ThemeProvider } from './contexts/ThemeContext';
import { AuthProvider } from './contexts/AuthContext';
import { NotificationProvider } from './contexts/NotificationContext';
import { NutritionProvider } from './contexts/NutritionContext';
import { RecipeProvider } from './contexts/RecipeContext';
import MainLayout from './components/MainLayout';
import { ErrorBoundary } from './components/ErrorBoundary';
import SplashIntro from './components/SplashIntro';
import AppLockGate from './components/AppLockGate';

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <NotificationProvider>
          <AuthProvider>
            <NutritionProvider>
              <RecipeProvider>
                <MainLayout />
                <SplashIntro />
                <AppLockGate />
              </RecipeProvider>
            </NutritionProvider>
          </AuthProvider>
        </NotificationProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
