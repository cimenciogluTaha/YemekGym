import type { Micros } from './utils/micros';

export interface Recipe {
  recipeName: string;
  prepTime: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  ingredients: string[];
  steps: string[];
  tips?: string;
  imageUrl?: string;
}

export interface Exercise {
  name: string;
  setsReps: string;
  instructions: string;
}

export interface Workout {
  workoutName: string;
  totalDuration: number;
  targetRegion: string;
  difficulty: string;
  caloriesBurned: number;
  exercises: Exercise[];
}

export interface FoodLogItem {
  id: string;
  name: string;
  calories: number;
  protein: number; // in grams
  carbs: number;   // in grams
  fat: number;     // in grams
  time: string;    // e.g. "08:30"
  /** Mikro besinler (porsiyon başına); yalnızca değeri bilinenler. Bkz. src/utils/micros.ts */
  micros?: Micros;
}

export interface ExerciseLogItem {
  id: string;
  name: string;
  duration: number; // in minutes
  caloriesBurned: number;
  time: string;
}

export interface DailyLog {
  date: string; // YYYY-MM-DD
  waterLimit: number; // target in ml (e.g. 2500)
  waterConsumed: number; // consumed in ml (e.g. 1500)
  calorieGoal: number; // target in kcal (e.g. 2000)
  stepsGoal: number; // target step count (e.g. 10000)
  stepsCount: number; // current step count
  foodLogs: FoodLogItem[];
  exerciseLogs: ExerciseLogItem[];
}

export type ActiveTab = 'dashboard' | 'plan' | 'recipes' | 'workouts' | 'profile' | 'photos' | 'fridge' | 'voice' | 'premium' | 'social';
export type MuscleGroup = 'gogus' | 'sirt' | 'bacak' | 'omuz' | 'karin';
