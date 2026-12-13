import { useState, useEffect } from 'react';
import { CheckCircle2, FileText, RefreshCw, HeartPulse } from 'lucide-react';
import { FoodLogItem, ExerciseLogItem } from '../types';
import toast from 'react-hot-toast';
import { callAI } from '../utils/aiClient';
import MonthlyReport from './MonthlyReport';
import Skeleton from './micro/Skeleton';

/** Önceki sürümler kaydı olmayan alana da puan yazıyordu; o kayıtlar gösterilmez */
const REPORT_KEY = 'vitacore_ai_health_report';
const VERSION = 2;

interface HealthReport {
  version?: number;
  isAI?: boolean;
  overallScore: number | null;
  metabolismScore: number | null;
  sleepScore: number | null;
  activityScore: number | null;
  summaryText: string;
  strengths: string[];
  weaknesses: string[];
  recommendations: string[];
}

interface ReportGeneratorProps {
  currentWeight: number | null;
  foodLogs?: FoodLogItem[];
  exerciseLogs?: ExerciseLogItem[];
  waterLimit?: number;
  waterConsumed?: number;
}

export default function ReportGenerator({ 
  currentWeight, 
  foodLogs = [], 
  exerciseLogs = [], 
  waterLimit = 3000, 
  waterConsumed = 0,
}: ReportGeneratorProps) {
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<HealthReport | null>(null);

  const [weightHist, setWeightHist] = useState<any[]>([]);
  const [sleepLogs, setSleepLogs] = useState<any[]>([]);

  useEffect(() => {
    // Load local stats and histories
    const storedWeight = localStorage.getItem('vitacore_weight_history');
    if (storedWeight) setWeightHist(JSON.parse(storedWeight));

    const storedSleep = localStorage.getItem('vitacore_sleep_logs');
    if (storedSleep) setSleepLogs(JSON.parse(storedSleep));

    // Try loading last saved AI report
    const storedReport = localStorage.getItem(REPORT_KEY);
    if (storedReport) {
      try {
        const parsedReport = JSON.parse(storedReport);
        if (parsedReport?.version === VERSION) setReport(parsedReport);
        else localStorage.removeItem(REPORT_KEY);
      } catch (e) {
        console.warn(e);
      }
    }
  }, []);

  // Generate Report via Express Backend API
  const generateAIReport = async () => {
    setLoading(true);
    try {
      const data = await callAI('generate-health-report', {
        currentWeight,
        foodLogs,
        exerciseLogs,
        waterConsumed,
        waterLimit,
        weightHistory: weightHist,
        sleepLogs
      });

      if (data.report) {
        const next: HealthReport = { ...data.report, version: VERSION, isAI: data.isAI };
        setReport(next);
        localStorage.setItem(REPORT_KEY, JSON.stringify(next));
      }
    } catch (e: any) {
      console.error(e);
      toast.error(e?.message || 'Rapor hazırlanamadı. Tekrar dene.');
    } finally {
      setLoading(false);
    }
  };

  // Circular progress stroke sizing configs
  const strokeDash = 2 * Math.PI * 40; // radius is 40
  const scorePct = (report?.overallScore ?? 0) / 100;
  const strokeOffset = strokeDash - scorePct * strokeDash;

  return (
    <div className="space-y-6">
      
      <MonthlyReport />

      <div>
        
        {/* COMPREHENSIVE AI ASSESSMENTS RADAR */}
        <div className="bg-[#121620] border border-white/5 rounded-3xl p-6 relative overflow-hidden shadow-xl space-y-5">
          <div className="absolute right-0 top-0 w-32 h-32 bg-purple-500/5 blur-3xl rounded-full pointer-events-none" />

          <div className="flex items-center justify-between border-b border-white/5 pb-4">
            <div className="flex items-center gap-2">
              <HeartPulse className="w-5 h-5 text-purple-400 animate-pulse" />
              <div>
                <h3 className="font-extrabold text-white text-sm uppercase tracking-wider">AI Sağlık Karnesi</h3>
                <p className="text-[10px] text-gray-400 font-sans">Yapay zekâ ile beslenme ve aktivite özeti · tıbbi teşhis değildir</p>
              </div>
            </div>

            <button
              onClick={generateAIReport}
              disabled={loading}
              className="px-4 py-2 bg-purple-500 hover:bg-purple-450 text-black text-xs font-black uppercase tracking-wider rounded-xl transition-all shadow-md shadow-purple-950/20 flex items-center gap-1.5 cursor-pointer"
            >
              {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
              {loading ? "Raporlanıyor..." : "Analiz Et"}
            </button>
          </div>

          {loading ? (
            <div className="py-6"><Skeleton lines={4} /></div>
          ) : report ? (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-center">
              
              {/* Dynamic overall Score gauge wheel */}
              <div className="sm:col-span-4 flex flex-col items-center justify-center space-y-2 select-none">
                <div className="relative w-28 h-28 flex items-center justify-center">
                  <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                    <defs>
                      <linearGradient id="purpleGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#A855F7" />
                        <stop offset="100%" stopColor="#10B981" />
                      </linearGradient>
                    </defs>
                    <circle cx="50" cy="50" r="40" fill="none" stroke="rgba(255,255,255,0.03)" strokeWidth="8" />
                    <circle 
                      cx="50" 
                      cy="50" 
                      r="40" 
                      fill="none" 
                      stroke="url(#purpleGrad)" 
                      strokeWidth="8" 
                      strokeDasharray={strokeDash}
                      strokeDashoffset={strokeOffset}
                      strokeLinecap="round"
                    />
                  </svg>
                  <div className="absolute flex flex-col items-center">
                    <span className="text-2xl font-black text-white">{report.overallScore ?? '—'}</span>
                    <span className="text-[8px] text-gray-500 font-mono font-bold uppercase">Genel Skor</span>
                  </div>
                </div>

                {/* Secondary breakdown wheels */}
                <div className="flex flex-wrap justify-center gap-2 text-[10px] font-mono font-black py-1">
                  <span className="text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full">Beslenme: {report.metabolismScore ?? '—'}</span>
                  <span className="text-indigo-400 bg-indigo-500/10 px-2 py-0.5 rounded-full">Uyku: {report.sleepScore ?? '—'}</span>
                  <span className="text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded-full">Hareket: {report.activityScore ?? '—'}</span>
                </div>
              </div>

              {/* Summary and tips list */}
              <div className="sm:col-span-8 space-y-4">
                <div className="bg-purple-950/10 border border-purple-500/10 p-4 rounded-2xl text-xs text-purple-200 leading-relaxed font-sans">
                  <strong className="font-black text-purple-400 uppercase tracking-wide block mb-1">Değerlendirme Özeti</strong>
                  {report.summaryText}
                  {report.isAI === false && <p className="mt-2 text-[11px] text-amber-400">Yapay zekâ yanıt vermedi; bu özet kayıtlarından basit kurallarla hesaplandı.</p>}
                </div>

                {/* Grid items */}
                <div className="space-y-2">
                  <h4 className="text-[10px] text-gray-400 font-bold uppercase tracking-widest font-mono">Güçlü Yönler</h4>
                  <ul className="space-y-1.5 text-xs text-gray-300 pl-1">
                    {report.strengths.slice(0,3).map((st, idx) => (
                      <li key={idx} className="flex gap-2 items-start py-0.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        <p>{st}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

            </div>
          ) : (
            <div className="flex flex-col items-center justify-center text-center p-6 space-y-3 py-10">
              <div className="p-4 rounded-full bg-[#1A1E29] border border-white/5">
                <HeartPulse className="w-8 h-8 text-purple-400 animate-pulse" />
              </div>
              <h4 className="font-bold text-white text-sm label-font">Özet Henüz Hazırlanmadı</h4>
              <p className="text-xs text-gray-450 max-w-[280px] leading-relaxed">
                Öğün, su, uyku ve hareket kayıtlarından yapay zekâ özeti hazırlanır. Kaydın olmayan alana puan verilmez.
              </p>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
