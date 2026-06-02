import React, { createContext, useContext, useState, useEffect, useMemo, ReactNode } from 'react';
import { Recipe } from '../types';
import { PRELOADED_RECIPES } from '../data';

interface RecipeContextType {
  recipesList: Recipe[];
  setRecipesList: React.Dispatch<React.SetStateAction<Recipe[]>>;
}

const RecipeContext = createContext<RecipeContextType | undefined>(undefined);

export function RecipeProvider({ children }: { children: ReactNode }) {
  const [recipesList, setRecipesList] = useState<Recipe[]>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('vitacore_custom_recipes');
      if (saved) {
        try { return [...PRELOADED_RECIPES, ...JSON.parse(saved)]; } catch (e) { }
      }
    }
    return PRELOADED_RECIPES;
  });

  const PRELOADED_NAMES = useMemo(() => new Set(PRELOADED_RECIPES.map(r => r.recipeName)), []);
  
  useEffect(() => {
    const customOnly = recipesList.filter(r => !PRELOADED_NAMES.has(r.recipeName));
    localStorage.setItem('vitacore_custom_recipes', JSON.stringify(customOnly));
  }, [recipesList, PRELOADED_NAMES]);

  return (
    <RecipeContext.Provider value={{ recipesList, setRecipesList }}>
      {children}
    </RecipeContext.Provider>
  );
}

export function useRecipes() {
  const context = useContext(RecipeContext);
  if (context === undefined) {
    throw new Error('useRecipes must be used within a RecipeProvider');
  }
  return context;
}
