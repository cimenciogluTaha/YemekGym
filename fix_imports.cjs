const fs = require('fs');
const filepath = 'src/components/MainLayout.tsx';

let content = fs.readFileSync(filepath, 'utf8');

// Fix paths
content = content.replace(/from '\.\/data'/g, "from '../data'");
content = content.replace(/from '\.\/types'/g, "from '../types'");
content = content.replace(/from '\.\/firebase'/g, "from '../firebase'");
content = content.replace(/from '\.\/components\//g, "from './");

// Add hook imports at the top
const hookImports = `import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useNotification } from '../contexts/NotificationContext';
import { useNutrition } from '../contexts/NutritionContext';
import { useRecipes } from '../contexts/RecipeContext';
`;

content = hookImports + content;

fs.writeFileSync(filepath, content);
console.log("Imports fixed successfully.");
