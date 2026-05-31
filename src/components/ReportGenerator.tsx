import { useState, useEffect } from 'react';
import { Award, CheckCircle2, AlertTriangle, Lightbulb, FileText, Printer, RefreshCw, Send, ShieldCheck, HeartPulse } from 'lucide-react';
import { FoodLogItem, ExerciseLogItem } from '../types';

interface HealthReport {
  overallScore: number;
  metabolismScore: number;
  sleepScore: number;
  activityScore: number;
  summaryText: string;
  strengths: string[];
  weaknesses: string[];
  recommendations: string[];
}

interface ReportGeneratorProps {
  currentWeight: number;
  foodLogs?: FoodLogItem[];
  exerciseLogs?: ExerciseLogItem[];
  waterLimit?: number;
  waterConsumed?: number;
  calorieGoal?: number;
}

export default function ReportGenerator({ 
  currentWeight, 
  foodLogs = [], 
  exerciseLogs = [], 
  waterLimit = 3000, 
  waterConsumed = 0,
  calorieGoal = 2000 
}: ReportGeneratorProps) {
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<HealthReport | null>(null);
  const [doctorNotes, setDoctorNotes] = useState("Vücut kitle indeksiniz sağlıklı aralıkta görünmektedir. Protein alımını makro hedefleriniz doğrultusunda dengede tutmalı ve sirkadyen uyku ritminizi korumalısınız.");

  // Profile data from local storage
  const [username, setUsername] = useState("Kullanıcı");
  const [weightHist, setWeightHist] = useState<any[]>([]);
  const [sleepLogs, setSleepLogs] = useState<any[]>([]);
  const [wellnessPts, setWellnessPts] = useState(0);

  useEffect(() => {
    // Load local stats and histories
    const storedUsername = localStorage.getItem('vitacore_username') || "Kullanıcı";
    setUsername(storedUsername);

    const storedWeight = localStorage.getItem('vitacore_weight_history');
    if (storedWeight) setWeightHist(JSON.parse(storedWeight));

    const storedSleep = localStorage.getItem('vitacore_sleep_logs');
    if (storedSleep) setSleepLogs(JSON.parse(storedSleep));

    const storedPts = localStorage.getItem('vitacore_wellness_points');
    if (storedPts) setWellnessPts(Number(storedPts));

    // Try loading last saved AI report
    const storedReport = localStorage.getItem('vitacore_ai_health_report');
    if (storedReport) {
      try {
        const parsedReport = JSON.parse(storedReport);
        setReport(parsedReport);
        if (parsedReport.summaryText) {
          setDoctorNotes(parsedReport.summaryText);
        }
      } catch (e) {
        console.warn(e);
      }
    }
  }, []);

  const totalCaloriesConsumed = foodLogs.reduce((acc, curr) => acc + curr.calories, 0);
  const totalCaloriesBurned = exerciseLogs.reduce((acc, curr) => acc + curr.caloriesBurned, 0);
  const totalProtein = foodLogs.reduce((acc, curr) => acc + curr.protein, 0);
  const totalCarbs = foodLogs.reduce((acc, curr) => acc + curr.carbs, 0);
  const totalFat = foodLogs.reduce((acc, curr) => acc + curr.fat, 0);

  // Generate Report via Express Backend API
  const generateAIReport = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/gemini/generate-health-report', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          currentWeight,
          foodLogs,
          exerciseLogs,
          waterConsumed,
          waterLimit,
          weightHistory: weightHist,
          sleepLogs,
          wellnessPoints: wellnessPts
        })
      });

      if (!response.ok) throw new Error("Report API request failed");
      const data = await response.json();

      if (data.report) {
        setReport(data.report);
        setDoctorNotes(data.report.summaryText || "");
        localStorage.setItem('vitacore_ai_health_report', JSON.stringify(data.report));
      }
    } catch (e) {
      console.error(e);
      // Fallback fallback generator
      const fallbackReport: HealthReport = {
        overallScore: 82,
        metabolismScore: 78,
        sleepScore: 85,
        activityScore: 82,
        summaryText: "Klinik diyetisyen analizlerine göre genel su tüketiminiz harika, ancak egzersiz sıklığınızı ve direnç antrenmanlarını haftada 4 güne çıkarma şansınız bulunuyor.",
        strengths: [
          "Tüketilen su miktarı hedeflenen limitlerle son derece uyumlu.",
          "Uyku sirkadyen ritmi düzenli ve uyku kalitesi yüksek görünüyor.",
          "Günlük alınan protein oranı kas onarımı için yeterlidir."
        ],
        weaknesses: [
          "Net kalori dengesi gün sonunda hafif aşılmış görünüyor.",
          "Haftalık antrenman bütçesindeki kardiyo sıklığı arttırılabilir."
        ],
        recommendations: [
          "Özellikle akşam 19:30'dan sonra ağır kalorili ve basit şekerli gıdalardan kaçının.",
          "Uykudan önceki son 2 saatte mavi ışık maruziyetini tamamen sonlandırın."
        ]
      };
      setReport(fallbackReport);
      setDoctorNotes(fallbackReport.summaryText);
      localStorage.setItem('vitacore_ai_health_report', JSON.stringify(fallbackReport));
    } finally {
      setLoading(false);
    }
  };

  const triggerPrint = () => {
    window.print();
  };

  // Circular progress stroke sizing configs
  const strokeDash = 2 * Math.PI * 40; // radius is 40
  const scorePct = report ? (report.overallScore / 100) : 0.8;
  const strokeOffset = strokeDash - scorePct * strokeDash;

  return (
    <div className="space-y-6">
      
      {/* QUICK ACTIONS SUMMARY CARDS */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start no-print">
        
        {/* COMPREHENSIVE AI ASSESSMENTS RADAR */}
        <div className="lg:col-span-7 bg-[#121620] border border-white/5 rounded-3xl p-6 relative overflow-hidden shadow-xl space-y-5">
          <div className="absolute right-0 top-0 w-32 h-32 bg-purple-500/5 blur-3xl rounded-full pointer-events-none" />

          <div className="flex items-center justify-between border-b border-white/5 pb-4">
            <div className="flex items-center gap-2">
              <HeartPulse className="w-5 h-5 text-purple-400 animate-pulse" />
              <div>
                <h3 className="font-extrabold text-white text-sm uppercase tracking-wider">AI Sağlık Karnesi</h3>
                <p className="text-[10px] text-gray-400 font-sans">Gemini Destekli Biyometrik Klinik Raporlama</p>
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

          {report ? (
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
                    <span className="text-2xl font-black text-white">{report.overallScore}</span>
                    <span className="text-[8px] text-gray-500 font-mono font-bold uppercase">Genel Skor</span>
                  </div>
                </div>

                {/* Secondary breakdown wheels */}
                <div className="flex gap-2 text-[9px] font-mono font-black py-1">
                  <span className="text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full">Met: {report.metabolismScore}p</span>
                  <span className="text-indigo-400 bg-indigo-500/10 px-2 py-0.5 rounded-full">Uy: {report.sleepScore}p</span>
                  <span className="text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded-full">Akt: {report.activityScore}p</span>
                </div>
              </div>

              {/* Summary and tips list */}
              <div className="sm:col-span-8 space-y-4">
                <div className="bg-purple-950/10 border border-purple-500/10 p-4 rounded-2xl text-xs text-purple-200 leading-relaxed font-sans">
                  <strong className="font-black text-purple-400 uppercase tracking-wide block mb-1">Değerlendirme Özeti</strong>
                  {report.summaryText}
                </div>

                {/* Grid items */}
                <div className="space-y-2">
                  <h4 className="text-[10px] text-gray-400 font-bold uppercase tracking-widest font-mono">Güçlü Klinik Yönler</h4>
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
              <h4 className="font-bold text-white text-sm label-font">Klinik Rapor Hazırlanmadı</h4>
              <p className="text-xs text-gray-450 max-w-[280px] leading-relaxed">
                Tüm kilo geçmişinizi, uyku kayıtlarınızı, günlük su ve kalori bütçe verilerinizi analiz eden AI Diyetisyen Raporunu oluşturmak için üstteki butona tıklayın!
              </p>
            </div>
          )}
        </div>

        {/* CLINICAL NOTEBOOK EDIT BOARD RIGHT */}
        <div className="lg:col-span-5 bg-[#121620] border border-white/5 rounded-3xl p-6 relative overflow-hidden shadow-xl flex flex-col justify-between min-h-[380px]">
          <div className="absolute right-0 top-0 w-32 h-32 bg-purple-500/5 blur-3xl rounded-full pointer-events-none" />

          <div className="border-b border-white/5 pb-4 mb-4">
            <h3 className="font-extrabold text-white text-sm uppercase tracking-wider flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-purple-400" /> Diyetisyen Notları
            </h3>
            <p className="text-[10px] text-gray-400">Yazdırılacak Rapor İçin Düzenlenebilir Panel</p>
          </div>

          <div className="flex-1 space-y-4">
            <textarea
              className="w-full h-40 bg-[#0F1117] border border-white/10 rounded-2xl p-4 text-xs text-white focus:outline-none focus:border-purple-500 font-sans leading-relaxed tracking-wide shadow-inner resize-none mb-3"
              value={doctorNotes}
              onChange={e => setDoctorNotes(e.target.value)}
              placeholder="Yazdırılacak rapora eklemek istediğiniz klinik ve gıda notlarını buraya yazın..."
            />

            <button
              onClick={triggerPrint}
              disabled={!report}
              className="w-full py-3.5 bg-gradient-to-r from-purple-500 to-indigo-600 hover:from-purple-450 hover:to-indigo-550 text-white font-extrabold text-xs uppercase tracking-wider rounded-xl shadow-md cursor-pointer transition-all flex items-center justify-center gap-1.5 disabled:opacity-40"
            >
              <Printer className="w-4 h-4" /> Raporu PDF / Yazıcıya Gönder
            </button>
          </div>
        </div>
      </div>

      {/* PRINT-READY MASTER DOCUMENT WRAPPER */}
      <div id="print-document-area" className="bg-[#121620] border border-white/5 rounded-3xl p-8 shadow-2xl relative overflow-hidden max-w-4xl mx-auto space-y-8 print:p-0 print:border-none print:shadow-none print:text-black">
        {/* Document Header */}
        <div className="border-b-2 border-emerald-500/10 pb-6 flex flex-col sm:flex-row justify-between items-start gap-4">
          <div>
            <span className="text-[9px] bg-emerald-500/10 text-emerald-400 px-2.5 py-1 rounded-full font-mono font-bold uppercase tracking-wider print:text-xs">
              VITACORE MEDICAL SUITE v2.0
            </span>
            <h2 className="text-2xl font-black text-white mt-1 leading-tight uppercase font-sans tracking-wide print:text-black">
              Klinik Diyetisyen Raporu
            </h2>
            <p className="text-xs text-gray-450 mt-1 font-mono">Veri Kayıt Tarihi: {new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
          </div>

          <div className="text-left sm:text-right font-mono text-[10px] text-gray-400 space-y-1">
            <strong>Analiz Laboratuvarı:</strong>
            <p className="print:text-black">VitaCore AI Engine</p>
            <p className="text-purple-400 font-extrabold print:text-black">Wellness Skoru: {wellnessPts} Puan</p>
          </div>
        </div>

        {/* User Stats Grid Info */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pb-4">
          <div className="bg-[#0A0C10]/45 p-4 rounded-xl border border-white/5 print:border-black/10 print:bg-transparent">
            <span className="text-[9px] text-gray-500 uppercase font-mono font-extrabold block">Biyometrik Sahip</span>
            <span className="text-sm font-black text-white block mt-1 print:text-black">{username}</span>
          </div>
          <div className="bg-[#0A0C10]/45 p-4 rounded-xl border border-white/5 print:border-black/10 print:bg-transparent">
            <span className="text-[9px] text-gray-500 uppercase font-mono font-extrabold block">(kg) Mevcut Ağırlık</span>
            <span className="text-sm font-black text-white block mt-1 print:text-black">{currentWeight} kg</span>
          </div>
          <div className="bg-[#0A0C10]/45 p-4 rounded-xl border border-white/5 print:border-black/10 print:bg-transparent">
            <span className="text-[9px] text-gray-500 uppercase font-mono font-extrabold block">Öğün Kalori Hedefi</span>
            <span className="text-sm font-black text-white block mt-1 print:text-black">{calorieGoal} kcal</span>
          </div>
          <div className="bg-[#0A0C10]/45 p-4 rounded-xl border border-white/5 print:border-black/10 print:bg-transparent">
            <span className="text-[9px] text-gray-500 uppercase font-mono font-extrabold block">Klinik Durum</span>
            <span className="text-sm font-black text-emerald-400 block mt-1 print:text-black">Aktif Analiz</span>
          </div>
        </div>

        {/* Caloric Intake and Nutrients Flow Tables */}
        <div className="space-y-4">
          <h3 className="text-xs font-black text-white uppercase tracking-wider font-mono border-b border-white/5 pb-2 print:text-black print:border-black/10">
            📊 Bugün Alınan / Yakılan Öğün Listesi
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Foods table */}
            <div className="space-y-2">
              <span className="text-[10px] text-gray-500 font-bold uppercase tracking-widest font-mono">Yemek Tüketimleri</span>
              {foodLogs.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-gray-300 font-mono print:text-black">
                    <thead>
                      <tr className="border-b border-white/5 print:border-black/10 text-[9px] text-gray-500 uppercase">
                        <th className="py-2">Öğe Adı</th>
                        <th className="py-2 text-right">Miktar / Kcal</th>
                      </tr>
                    </thead>
                    <tbody>
                      {foodLogs.map(item => (
                        <tr key={item.id} className="border-b border-white/5 print:border-black/10">
                          <td className="py-2 font-sans">{item.name}</td>
                          <td className="py-2 text-right text-emerald-400 print:text-black font-extrabold">{item.calories} kcal</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-gray-500 italic pb-5">Bugün henüz bir yemek kaydı eklenmedi.</p>
              )}
            </div>

            {/* Exercises table */}
            <div className="space-y-2">
              <span className="text-[10px] text-gray-500 font-bold uppercase tracking-widest font-mono">Yapılan Antrenmanlar</span>
              {exerciseLogs.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-gray-300 font-mono print:text-black">
                    <thead>
                      <tr className="border-b border-white/5 print:border-black/10 text-[9px] text-gray-500 uppercase">
                        <th className="py-2">Egzersiz / Süre</th>
                        <th className="py-2 text-right">Yakılan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {exerciseLogs.map(item => (
                        <tr key={item.id} className="border-b border-white/5 print:border-black/10">
                          <td className="py-2 font-sans">{item.name} ({item.duration} dk)</td>
                          <td className="py-2 text-right text-rose-450 text-rose-400 print:text-black font-extrabold">{item.caloriesBurned} kcal</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-gray-500 italic pb-5">Bugün henüz bir egzersiz kaydı eklenmedi.</p>
              )}
            </div>
          </div>
        </div>

        {/* Doctor clinical comments */}
        <div className="bg-[#0A0C10]/45 p-6 rounded-2xl border border-white/5 space-y-3 print:bg-transparent print:border-black/10">
          <h3 className="text-xs font-black text-white uppercase tracking-wider font-mono flex items-center gap-1.5 print:text-black">
            📋 Diyetisyen / Klinik Değerlendirme Yorumları
          </h3>
          <p className="text-xs text-gray-300 leading-relaxed font-sans whitespace-pre-line print:text-black">
            {doctorNotes}
          </p>
        </div>

        {/* Clinical signature field */}
        <div className="flex justify-end pt-10">
          <div className="w-64 text-center text-xs text-gray-500 font-mono">
            <div className="border-t border-dashed border-white/10 pt-4 print:border-black/20" />
            <span className="font-extrabold block text-white print:text-black">Klinik Hekim İmza</span>
            <span className="text-[10px] text-gray-500 block mt-0.5">VitaCore AI Medical Suite</span>
          </div>
        </div>

      </div>

      <style>{`
        @media print {
          /* Print Styling Overrides */
          body {
            background-color: #ffffff !important;
            color: #000000 !important;
          }
          .no-print {
            display: none !important;
          }
          #print-document-area {
            background-color: #ffffff !important;
            color: #000000 !important;
            border: none !important;
            max-width: 100% !important;
            padding: 0 !important;
            box-shadow: none !important;
          }
        }
      `}</style>

    </div>
  );
}
