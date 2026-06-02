import os

filepath = 'src/components/MainLayout.tsx'

with open(filepath, 'r', encoding='utf-8') as f:
    lines = f.readlines()

# Find the start line: "export default function App() {"
start_idx = -1
for i, line in enumerate(lines):
    if "export default function App() {" in line:
        start_idx = i
        break

# Find the end line: "// --- SUBMISSION FORMS STATE ---"
end_idx = -1
for i in range(start_idx, len(lines)):
    if "// --- SUBMISSION FORMS STATE ---" in lines[i]:
        end_idx = i
        break

if start_idx != -1 and end_idx != -1:
    new_content = """export default function MainLayout() {
  const { theme, setTheme } = useTheme();
  const { currentUser, checkingAuth, userName, setUserName, logout } = useAuth();
  const { notification, triggerNotification, clearNotification } = useNotification();
  const { dailyLog, setDailyLog, todayStr } = useNutrition();
  const { recipesList, setRecipesList } = useRecipes();

  // --- LOCAL PERSISTENCE STATE ---
  const [currentWeight, setCurrentWeight] = useState<number>(() => {
    return Number(localStorage.getItem('vitacore_current_weight')) || 72.5;
  });

  const handleWeightUpdated = (newW: number) => {
    setCurrentWeight(newW);
    localStorage.setItem('vitacore_current_weight', newW.toString());
  };

  const handleThemeChange = (newTheme: 'light' | 'dark') => {
    setTheme(newTheme);
  };

  const [logoError, setLogoError] = useState(false);

  // Track user-added custom workouts
  const [customWorkouts, setCustomWorkouts] = useState<Workout[]>([]);

  // Selected Tab
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [workoutSubTab, setWorkoutSubTab] = useState<'trainer' | 'library'>('trainer');
  const [recipesSubTab, setRecipesSubTab] = useState<'catalog' | 'fridge' | 'community' | 'photo'>('catalog');

"""
    lines[start_idx:end_idx] = [new_content]
    
    # Write back
    with open(filepath, 'w', encoding='utf-8') as f:
        f.writelines(lines)
    print("Replaced successfully.")
else:
    print("Could not find start or end index.")
    print("Start:", start_idx, "End:", end_idx)
