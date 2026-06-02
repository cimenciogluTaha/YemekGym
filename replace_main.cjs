const fs = require('fs');
const filepath = 'src/components/MainLayout.tsx';

let content = fs.readFileSync(filepath, 'utf8');
const lines = content.split('\n');

let startIdx = -1;
let endIdx = -1;

for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes('export default function App() {')) {
    startIdx = i;
  }
  if (startIdx !== -1 && lines[i].includes('// --- SUBMISSION FORMS STATE ---')) {
    endIdx = i;
    break;
  }
}

if (startIdx !== -1 && endIdx !== -1) {
  const newContent = `export default function MainLayout() {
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

`;
  lines.splice(startIdx, endIdx - startIdx, newContent);
  fs.writeFileSync(filepath, lines.join('\n'));
  console.log("Replaced successfully.");
} else {
  console.log("Could not find start or end index.");
  console.log("Start:", startIdx, "End:", endIdx);
}
