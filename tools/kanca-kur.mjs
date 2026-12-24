// npm install sonrası: commit öncesi anahtar taramasını bu bilgisayarda açar (Vercel/GitHub derlemesinde gerekmez)
import { execFileSync } from 'node:child_process';
if (!process.env.CI && !process.env.VERCEL) try { execFileSync('git', ['config', 'core.hooksPath', '.githooks'], { stdio: 'ignore' }); } catch { /* git yoksa geç */ }
