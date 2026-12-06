import React, { Suspense } from 'react';
import { ThemeProvider } from './contexts/ThemeContext';
import { AuthProvider } from './contexts/AuthContext';
import { NotificationProvider } from './contexts/NotificationContext';
import { NutritionProvider } from './contexts/NutritionContext';
import { RecipeProvider } from './contexts/RecipeContext';
import MainLayout from './components/MainLayout';
import { ErrorBoundary } from './components/ErrorBoundary';
import SplashIntro from './components/SplashIntro';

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
              </RecipeProvider>
            </NutritionProvider>
          </AuthProvider>
        </NotificationProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
