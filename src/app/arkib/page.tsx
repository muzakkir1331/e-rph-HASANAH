'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Calendar,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  Sparkles,
  FileText,
  Printer,
  FileDown,
  Eye,
  Edit3,
  Trash2,
  Search,
  AlertCircle,
  Clock,
  Share2,
  Loader2,
  X,
  ArrowRight,
  Bot,
  CheckSquare,
  Square,
  Filter
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getSynchronizedWeeks, getCurrentWeekFromDate } from '@/lib/rpt-helper';
import { RPHRecord, JadualSlot } from '@/types/erph';
import { downloadRPHPdf, printOrSaveRPH } from '@/lib/print-rph';
import RPHGeneratedTableView from '@/components/form/RPHGeneratedTableView';
import ShareReviewModal from '@/components/review/ShareReviewModal';
import { openTeacherAIChatbot } from '@/components/ai/TeacherAIChatbot';

interface WeekChecklistState {
  checked: boolean;
  updatedAt?: string;
}

interface IndexedRecord {
  key: string;
  record: RPHRecord;
  slotIndex: number | null;
  isCustom: boolean;
}

const DAYS = ['SEMUA', 'ISNIN', 'SELASA', 'RABU', 'KHAMIS', 'JUMAAT'];

export default function ArkibMingguanPage() {
  const router = useRouter();
  const {
    user,
    timetable,
    teacherName,
    teacherEmail,
    userProfile,
    planType,
    loading
  } = useAuth();

  const synchronizedWeeks = useMemo(() => getSynchronizedWeeks(), []);
  const teachingWeeks = useMemo(
    () => synchronizedWeeks.filter((w) => !w.adalah_cuti && w.minggu_ke !== null),
    [synchronizedWeeks]
  );

  const currentWeekInfo = useMemo(() => getCurrentWeekFromDate(), []);
  const currentWeek = currentWeekInfo?.minggu_ke || 1;
  const todayIso = useMemo(() => new Date().toISOString().split('T')[0], []);
  const isBeforeSessionStart = todayIso < '2027-01-04';

  const [selectedWeek, setSelectedWeek] = useState<number>(currentWeek);
  const [savedRecordsMap, setSavedRecordsMap] = useState<Record<string, RPHRecord>>({});
  const [checklistMap, setChecklistMap] = useState<Record<number, WeekChecklistState>>({});

  const [weekFilter, setWeekFilter] = useState<
    'all' | 'p1' | 'p2' | 'p3' | 'has_records' | 'incomplete' | 'checked'
  >('all');
  const [slotTab, setSlotTab] = useState<'generated' | 'missing' | 'all'>('generated');
  const [dayFilter, setDayFilter] = useState<string>('SEMUA');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [previewRecord, setPreviewRecord] = useState<RPHRecord | null>(null);
  const [isShareModalOpen, setIsShareModalOpen] = useState<boolean>(false);
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);

  const recordsStorageKey = `erph_saved_records_${user?.uid || teacherEmail || 'alhasanah'}`;
  const checklistStorageKey = `erph_week_checklist_${user?.uid || teacherEmail || 'alhasanah'}`;

  useEffect(() => {
    if (!loading && !user) {
      router.push('/login');
    }
  }, [user, loading, router]);

  // Muat rekod e-RPH tersimpan & checklist mingguan
  useEffect(() => {
    if (!user) return;
    try {
      const rawRecords = localStorage.getItem(recordsStorageKey);
      if (rawRecords) {
        const parsed = JSON.parse(rawRecords);
        if (parsed && typeof parsed === 'object') {
          setSavedRecordsMap(parsed);
        }
      }
      const rawChecklist = localStorage.getItem(checklistStorageKey);
      if (rawChecklist) {
        const parsed = JSON.parse(rawChecklist);
        if (parsed && typeof parsed === 'object') {
          setChecklistMap(parsed);
        }
      }
    } catch {}
  }, [recordsStorageKey, checklistStorageKey, user]);

  // Indeks semua rekod mengikut minggu
  const recordsByWeek = useMemo(() => {
    const grouped: Record<number, IndexedRecord[]> = {};
    Object.entries(savedRecordsMap).forEach(([key, record]) => {
      if (!record) return;
      const keyMatch = key.match(/^week_(\d+)_/);
      const weekNum = record.minggu_ke || (keyMatch ? parseInt(keyMatch[1], 10) : 0);
      if (!weekNum) return;

      const slotMatch = key.match(/^week_\d+_slot_(\d+)$/);
      const slotIndex = slotMatch ? parseInt(slotMatch[1], 10) : null;
      const isCustom = !slotMatch;

      if (!grouped[weekNum]) grouped[weekNum] = [];
      grouped[weekNum].push({ key, record, slotIndex, isCustom });
    });

    // Susun mengikut hari dan masa
    const dayOrder: Record<string, number> = {
      ISNIN: 1,
      SELASA: 2,
      RABU: 3,
      KHAMIS: 4,
      JUMAAT: 5
    };
    Object.values(grouped).forEach((list) => {
      list.sort((a, b) => {
        const da = dayOrder[(a.record.hari || '').toUpperCase()] || 99;
        const db = dayOrder[(b.record.hari || '').toUpperCase()] || 99;
        if (da !== db) return da - db;
        return (a.slotIndex ?? 999) - (b.slotIndex ?? 999);
      });
    });

    return grouped;
  }, [savedRecordsMap]);

  const totalTimetableSlots = timetable.length;

  const getWeekStats = (weekNo: number) => {
    const list = recordsByWeek[weekNo] || [];
    const slotSavedCount = list.filter((i) => !i.isCustom).length;
    const totalSavedCount = list.length;
    const isManualChecked = !!checklistMap[weekNo]?.checked;
    const pct =
      totalTimetableSlots > 0
        ? Math.min(100, Math.round((slotSavedCount / totalTimetableSlots) * 100))
        : totalSavedCount > 0
          ? 100
          : 0;
    const isAutoComplete = totalTimetableSlots > 0 && slotSavedCount >= totalTimetableSlots;
    return {
      list,
      slotSavedCount,
      totalSavedCount,
      pct,
      isAutoComplete,
      isManualChecked
    };
  };

  // Statistik keseluruhan
  const overallStats = useMemo(() => {
    const totalSavedAll = Object.keys(savedRecordsMap).length;
    let weeksWithRecords = 0;
    let weeksCheckedOrComplete = 0;

    teachingWeeks.forEach((w) => {
      if (!w.minggu_ke) return;
      const stats = getWeekStats(w.minggu_ke);
      if (stats.totalSavedCount > 0) weeksWithRecords++;
      if (stats.isManualChecked || stats.isAutoComplete) weeksCheckedOrComplete++;
    });

    return {
      totalSavedAll,
      weeksWithRecords,
      weeksCheckedOrComplete
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedRecordsMap, checklistMap, teachingWeeks, totalTimetableSlots]);

  // Penapis senarai minggu untuk checklist
  const filteredWeeks = useMemo(() => {
    return teachingWeeks.filter((w) => {
      if (!w.minggu_ke) return false;
      const stats = getWeekStats(w.minggu_ke);
      if (weekFilter === 'p1') return w.penggal?.includes('Penggal 1');
      if (weekFilter === 'p2') return w.penggal?.includes('Penggal 2');
      if (weekFilter === 'p3') return w.penggal?.includes('Penggal 3');
      if (weekFilter === 'has_records') return stats.totalSavedCount > 0;
      if (weekFilter === 'incomplete') return !stats.isAutoComplete && !stats.isManualChecked;
      if (weekFilter === 'checked') return stats.isManualChecked || stats.isAutoComplete;
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teachingWeeks, weekFilter, savedRecordsMap, checklistMap, totalTimetableSlots]);

  const toggleWeekChecklist = (weekNo: number, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setChecklistMap((prev) => {
      const next = {
        ...prev,
        [weekNo]: {
          checked: !prev[weekNo]?.checked,
          updatedAt: new Date().toISOString()
        }
      };
      try {
        localStorage.setItem(checklistStorageKey, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const handleDeleteRecord = (key: string) => {
    if (!window.confirm('Adakah anda pasti mahu memadam rekod e-RPH ini?')) return;
    setSavedRecordsMap((prev) => {
      const next = { ...prev };
      delete next[key];
      try {
        localStorage.setItem(recordsStorageKey, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const currentWeekStats = getWeekStats(currentWeek);
  const selectedWeekInfo =
    synchronizedWeeks.find((w) => w.minggu_ke === selectedWeek) || currentWeekInfo;
  const selectedWeekStats = getWeekStats(selectedWeek);

  // Slot jadual yang belum dijana bagi minggu dipilih
  const missingSlots = useMemo(() => {
    const savedSlotIndices = new Set(
      selectedWeekStats.list
        .filter((i) => i.slotIndex !== null)
        .map((i) => i.slotIndex as number)
    );
    return timetable
      .map((slot, idx) => ({ slot, idx }))
      .filter(({ idx }) => !savedSlotIndices.has(idx));
  }, [timetable, selectedWeekStats.list]);

  // Tapis rekod dijana & slot belum dijana mengikut carian dan hari
  const q = searchQuery.trim().toLowerCase();

  const filteredGenerated = useMemo(() => {
    return selectedWeekStats.list.filter(({ record }) => {
      if (dayFilter !== 'SEMUA' && (record.hari || '').toUpperCase() !== dayFilter) {
        return false;
      }
      if (!q) return true;
      return (
        (record.subjek || '').toLowerCase().includes(q) ||
        (record.kelas || '').toLowerCase().includes(q) ||
        (record.tajuk || '').toLowerCase().includes(q) ||
        (record.tema || '').toLowerCase().includes(q) ||
        (record.sk || '').toLowerCase().includes(q) ||
        (record.sp || '').toLowerCase().includes(q)
      );
    });
  }, [selectedWeekStats.list, dayFilter, q]);

  const filteredMissing = useMemo(() => {
    return missingSlots.filter(({ slot }) => {
      if (dayFilter !== 'SEMUA' && (slot.hari || '').toUpperCase() !== dayFilter) {
        return false;
      }
      if (!q) return true;
      return (
        (slot.subjek || '').toLowerCase().includes(q) ||
        (slot.kelas || '').toLowerCase().includes(q) ||
        (slot.tingkatan || '').toLowerCase().includes(q)
      );
    });
  }, [missingSlots, dayFilter, q]);

  const handleExportWeekPdf = async () => {
    if (selectedWeekStats.list.length === 0) return;
    setIsExportingPdf(true);
    try {
      await downloadRPHPdf({
        rphList: selectedWeekStats.list.map((i) => i.record),
        teacherName: teacherName || 'Guru',
        teacherEmail: teacherEmail || '',
        weekNo: selectedWeek,
        schoolName: userProfile?.school_name || 'SMA Al-Hasanah',
        schoolLogo: userProfile?.school_logo,
        planType: planType || 'free',
        teacherSignature: userProfile?.teacher_signature
      });
    } finally {
      setIsExportingPdf(false);
    }
  };

  if (loading || !user) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center space-y-3">
        <Loader2 className="w-8 h-8 text-emerald-600 animate-spin" />
        <p className="text-xs text-slate-500 font-medium">Memuatkan rekod e-RPH mingguan...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Halaman */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <ClipboardCheck className="w-6 h-6 text-emerald-700" />
            <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
              Rekod &amp; Semakan e-RPH Mingguan
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Pantau semua RPH yang telah dijana mengikut minggu, tandakan checklist mingguan, dan dapatkan bantuan AI Chatbot.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              openTeacherAIChatbot({
                week: selectedWeek,
                prompt: `Bantu saya brainstorm idea pengajaran dan draf e-RPH untuk Minggu ${selectedWeek}.`
              })
            }
            className="inline-flex items-center space-x-2 px-4 py-2.5 bg-gradient-to-r from-emerald-700 to-teal-700 hover:from-emerald-800 hover:to-teal-800 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-700/20 transition-all"
          >
            <Bot className="w-4 h-4 text-amber-300" />
            <span>Tanya AI Chatbot</span>
          </button>

          <Link
            href={`/rph/baharu?minggu=${selectedWeek}`}
            className="inline-flex items-center space-x-2 px-4 py-2.5 bg-white hover:bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-bold shadow-xs transition-all"
          >
            <Sparkles className="w-4 h-4 text-emerald-600" />
            <span>Jana RPH M{selectedWeek}</span>
          </Link>
        </div>
      </div>

      {/* Makluman Minggu Semasa (Banner Utama) */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-emerald-900 via-teal-900 to-emerald-800 text-white p-5 sm:p-6 shadow-lg">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-white/15 border border-white/25 text-[11px] font-extrabold text-amber-300">
                <span className="w-2 h-2 rounded-full bg-amber-300 animate-pulse" />
                <span>MAKLUMAN MINGGU SEMASA</span>
              </span>
              <span className="px-2.5 py-1 rounded-full bg-emerald-700/60 border border-emerald-400/30 text-[11px] font-bold text-emerald-100">
                {currentWeekInfo?.penggal || 'Penggal 1'}
              </span>
              {isBeforeSessionStart && (
                <span className="px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-300/40 text-[10.5px] font-semibold text-amber-100">
                  Pra-sesi: Bermula 04.01.2027
                </span>
              )}
            </div>

            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              {currentWeekInfo?.label_minggu || `Minggu ${currentWeek}`} &bull;{' '}
              <span className="text-emerald-200 font-semibold text-base sm:text-lg">
                {currentWeekInfo?.tarikh_teks || `${currentWeekInfo?.tarikh_mula} – ${currentWeekInfo?.tarikh_tamat}`}
              </span>
            </h2>

            <p className="text-xs sm:text-sm text-emerald-100/90">
              {currentWeekStats.isAutoComplete || currentWeekStats.isManualChecked
                ? `Tahniah! Semua e-RPH bagi Minggu ${currentWeek} telah lengkap atau ditandakan selesai.`
                : currentWeekStats.slotSavedCount > 0
                  ? `Anda telah menjana ${currentWeekStats.slotSavedCount} daripada ${totalTimetableSlots} slot jadual untuk minggu ini. Baki ${Math.max(0, totalTimetableSlots - currentWeekStats.slotSavedCount)} slot lagi menunggu.`
                  : `Belum ada e-RPH dijana untuk Minggu ${currentWeek} (${totalTimetableSlots} waktu dalam jadual anda).`}
            </p>

            {/* Bar Kemajuan Minggu Semasa */}
            <div className="pt-1 max-w-md space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold text-emerald-100">
                <span>Kemajuan Minggu {currentWeek}</span>
                <span>
                  {currentWeekStats.slotSavedCount} / {totalTimetableSlots} Waktu ({currentWeekStats.pct}%)
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-300 to-emerald-300 transition-all duration-500"
                  style={{ width: `${currentWeekStats.pct}%` }}
                />
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={() => setSelectedWeek(currentWeek)}
              className="px-4 py-2.5 rounded-xl bg-white text-emerald-900 hover:bg-emerald-50 font-bold text-xs shadow-sm flex items-center justify-center space-x-1.5 transition-colors"
            >
              <Calendar className="w-4 h-4 text-emerald-700" />
              <span>Lihat Minggu Semasa (M{currentWeek})</span>
            </button>
            <Link
              href={`/rph/baharu?minggu=${currentWeek}`}
              className="px-4 py-2.5 rounded-xl bg-emerald-700/80 hover:bg-emerald-600 text-white border border-white/20 font-bold text-xs flex items-center justify-center space-x-1.5 transition-colors"
            >
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span>Lengkapkan e-RPH Sekarang</span>
            </Link>
          </div>
        </div>
        <div className="absolute -right-12 -bottom-16 w-72 h-72 bg-emerald-500/15 rounded-full blur-3xl pointer-events-none" />
      </div>

      {/* Kad Ringkasan Statistik */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase">Jumlah RPH Dijana</span>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{overallStats.totalSavedAll}</p>
          <span className="text-[11px] text-emerald-700 font-medium">Tersimpan dalam peranti ini</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase">Minggu Ada Rekod</span>
          <p className="text-2xl font-extrabold text-blue-700 mt-1">
            {overallStats.weeksWithRecords}{' '}
            <span className="text-sm font-semibold text-slate-400">/ {teachingWeeks.length}</span>
          </p>
          <span className="text-[11px] text-slate-500 font-medium">Minggu dengan sekurang-kurangnya 1 RPH</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase">Checklist Selesai</span>
          <p className="text-2xl font-extrabold text-emerald-700 mt-1">
            {overallStats.weeksCheckedOrComplete}{' '}
            <span className="text-sm font-semibold text-slate-400">/ {teachingWeeks.length}</span>
          </p>
          <span className="text-[11px] text-emerald-600 font-medium">Lengkap atau ditandakan guru</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase">Minggu Dipilih</span>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">M{selectedWeek}</p>
          <span className="text-[11px] text-slate-500 font-medium truncate block">
            {selectedWeekStats.totalSavedCount} RPH direkodkan
          </span>
        </div>
      </div>

      {/* Seksyen Checklist Mengikut Minggu */}
      <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-extrabold text-base text-slate-900 flex items-center space-x-2">
              <CheckSquare className="w-5 h-5 text-emerald-600" />
              <span>Checklist Mengikut Minggu (M1 &ndash; M{teachingWeeks.length})</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Klik mana-mana minggu untuk melihat RPH yang telah dijana. Klik ikon kotak untuk tanda selesai secara manual.
            </p>
          </div>
        </div>

        {/* Penapis Minggu */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
          {[
            { id: 'all', label: `Semua (${teachingWeeks.length})` },
            { id: 'p1', label: 'Penggal 1' },
            { id: 'p2', label: 'Penggal 2' },
            { id: 'p3', label: 'Penggal 3' },
            { id: 'has_records', label: 'Ada RPH' },
            { id: 'checked', label: 'Selesai ✓' },
            { id: 'incomplete', label: 'Belum Lengkap' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setWeekFilter(tab.id as any)}
              className={`px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition-all ${
                weekFilter === tab.id
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Grid Checklist Minggu */}
        {filteredWeeks.length === 0 ? (
          <div className="text-center py-8 text-xs text-slate-400">
            Tiada minggu sepadan dengan penapis yang dipilih.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2">
            {filteredWeeks.map((w) => {
              const wk = w.minggu_ke!;
              const stats = getWeekStats(wk);
              const isCurrent = wk === currentWeek;
              const isSelected = wk === selectedWeek;
              const isDone = stats.isManualChecked || stats.isAutoComplete;

              return (
                <div
                  key={wk}
                  onClick={() => setSelectedWeek(wk)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedWeek(wk);
                    }
                  }}
                  className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer select-none flex flex-col justify-between space-y-2 ${
                    isSelected
                      ? 'bg-emerald-700 text-white border-emerald-700 shadow-md shadow-emerald-700/25 ring-2 ring-emerald-300'
                      : isCurrent
                        ? 'bg-amber-50 border-amber-400 text-slate-900 hover:bg-amber-100/70'
                        : isDone
                          ? 'bg-emerald-50/70 border-emerald-200 text-slate-800 hover:border-emerald-400'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center space-x-1 min-w-0">
                      <span className="font-extrabold text-xs">M{wk}</span>
                      {isCurrent && (
                        <span
                          className={`px-1 py-0.2 rounded text-[8px] font-black uppercase ${
                            isSelected
                              ? 'bg-amber-400 text-slate-900'
                              : 'bg-amber-500 text-white'
                          }`}
                        >
                          Kini
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => toggleWeekChecklist(wk, e)}
                      className={`p-0.5 rounded transition-colors ${
                        isSelected
                          ? 'text-white hover:bg-white/20'
                          : isDone
                            ? 'text-emerald-700 hover:bg-emerald-100'
                            : 'text-slate-400 hover:text-emerald-700 hover:bg-slate-200'
                      }`}
                      title={
                        stats.isManualChecked
                          ? 'Buang tanda selesai'
                          : 'Tandakan minggu ini selesai'
                      }
                      aria-label={`Checklist Minggu ${wk}`}
                    >
                      {stats.isManualChecked ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : isDone ? (
                        <CheckCircle2 className="w-4 h-4 opacity-80" />
                      ) : (
                        <Circle className="w-4 h-4" />
                      )}
                    </button>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-semibold opacity-90">
                      <span>
                        {stats.slotSavedCount}/{totalTimetableSlots}
                      </span>
                      <span>{stats.pct}%</span>
                    </div>
                    <div
                      className={`h-1.5 w-full rounded-full overflow-hidden ${
                        isSelected ? 'bg-white/25' : 'bg-slate-200'
                      }`}
                    >
                      <div
                        className={`h-full rounded-full transition-all ${
                          isSelected
                            ? 'bg-amber-300'
                            : isDone
                              ? 'bg-emerald-600'
                              : stats.slotSavedCount > 0
                                ? 'bg-blue-500'
                                : 'bg-transparent'
                        }`}
                        style={{ width: `${stats.pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Paparan Terperinci RPH Minggu Dipilih */}
      <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-extrabold text-slate-900">
                RPH {selectedWeekInfo?.label_minggu || `Minggu ${selectedWeek}`}
              </h2>
              {selectedWeek === currentWeek && (
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-black uppercase">
                  Minggu Semasa
                </span>
              )}
              {(selectedWeekStats.isManualChecked || selectedWeekStats.isAutoComplete) && (
                <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>{selectedWeekStats.isManualChecked ? 'Ditanda Selesai' : 'Lengkap'}</span>
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              {selectedWeekInfo?.tarikh_teks || `${selectedWeekInfo?.tarikh_mula} – ${selectedWeekInfo?.tarikh_tamat}`} &bull;{' '}
              {selectedWeekInfo?.penggal || 'Penggal 1'} &bull;{' '}
              <span className="font-semibold text-slate-700">
                {selectedWeekStats.totalSavedCount} RPH dijana ({selectedWeekStats.slotSavedCount}/{totalTimetableSlots} slot jadual)
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => toggleWeekChecklist(selectedWeek)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border flex items-center space-x-1.5 transition-all ${
                selectedWeekStats.isManualChecked
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {selectedWeekStats.isManualChecked ? (
                <CheckSquare className="w-4 h-4 text-emerald-600" />
              ) : (
                <Square className="w-4 h-4 text-slate-400" />
              )}
              <span>
                {selectedWeekStats.isManualChecked ? 'Selesai Disemak' : 'Tandakan Selesai'}
              </span>
            </button>

            {selectedWeekStats.list.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleExportWeekPdf}
                  disabled={isExportingPdf}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center space-x-1.5 transition-colors disabled:opacity-60"
                >
                  {isExportingPdf ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileDown className="w-3.5 h-3.5" />
                  )}
                  <span>Muat Turun PDF Minggu Ini</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsShareModalOpen(true)}
                  className="px-3.5 py-2 rounded-xl bg-purple-50 hover:bg-purple-100 border border-purple-200 text-purple-800 text-xs font-bold flex items-center space-x-1.5 transition-colors"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Magic Link</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Bar Tab & Carian */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center space-x-1.5 bg-slate-100 p-1 rounded-xl self-start">
            <button
              type="button"
              onClick={() => setSlotTab('generated')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                slotTab === 'generated'
                  ? 'bg-white text-emerald-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              RPH Dijana ({selectedWeekStats.totalSavedCount})
            </button>
            <button
              type="button"
              onClick={() => setSlotTab('missing')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                slotTab === 'missing'
                  ? 'bg-white text-amber-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Belum Dijana ({missingSlots.length})
            </button>
            <button
              type="button"
              onClick={() => setSlotTab('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                slotTab === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua ({selectedWeekStats.totalSavedCount + missingSlots.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-60">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari subjek, kelas, tajuk..."
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="flex items-center space-x-1 overflow-x-auto">
              {DAYS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDayFilter(d)}
                  className={`px-2.5 py-1.5 rounded-lg text-[10.5px] font-bold transition-all ${
                    dayFilter === d
                      ? 'bg-emerald-700 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {d === 'SEMUA' ? 'Semua' : d.slice(0, 3)}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Senarai RPH Yang Telah Dijana */}
        {(slotTab === 'generated' || slotTab === 'all') && (
          <div className="space-y-3">
            {slotTab === 'all' && (
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-emerald-800 flex items-center space-x-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>RPH Telah Dijana ({filteredGenerated.length})</span>
              </h3>
            )}

            {filteredGenerated.length === 0 ? (
              slotTab === 'generated' && (
                <div className="rounded-2xl border-2 border-dashed border-slate-200 p-8 text-center space-y-3 bg-slate-50/50">
                  <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                    <FileText className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <p className="font-bold text-slate-700 text-sm">
                      Tiada RPH dijumpai untuk Minggu {selectedWeek}
                    </p>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      Mulakan dengan menjana e-RPH di Borang Pintar, atau gunakan AI Chatbot untuk brainstorm idea pengajaran terlebih dahulu.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <Link
                      href={`/rph/baharu?minggu=${selectedWeek}`}
                      className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center space-x-1.5 transition-colors"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Jana RPH Minggu {selectedWeek}</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() =>
                        openTeacherAIChatbot({
                          week: selectedWeek,
                          prompt: `Bantu saya merangka RPH dan idea aktiviti menarik untuk Minggu ${selectedWeek}.`
                        })
                      }
                      className="px-4 py-2 rounded-xl bg-white border border-emerald-200 text-emerald-800 hover:bg-emerald-50 text-xs font-bold inline-flex items-center space-x-1.5 transition-colors"
                    >
                      <Bot className="w-3.5 h-3.5" />
                      <span>Brainstorm dengan AI</span>
                    </button>
                  </div>
                </div>
              )
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredGenerated.map(({ key, record, slotIndex, isCustom }) => {
                  const isKarakter =
                    record.jenis_rph === 'karakter' ||
                    (record.subjek || '').toLowerCase().includes('karakter');
                  const editHref = isKarakter
                    ? `/rph/baharu?minggu=${selectedWeek}&mode=karakter`
                    : slotIndex !== null
                      ? `/rph/baharu?minggu=${selectedWeek}&slot=${slotIndex}`
                      : `/rph/baharu?minggu=${selectedWeek}&subjek=${encodeURIComponent(record.subjek || '')}`;

                  return (
                    <div
                      key={key}
                      className="p-4 rounded-2xl border border-emerald-200/90 bg-emerald-50/30 hover:bg-emerald-50/70 transition-all flex flex-col justify-between space-y-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-md bg-emerald-700 text-white text-[10px] font-extrabold uppercase">
                              {record.hari || 'ISNIN'}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700 text-[10px] font-bold">
                              {record.kelas || 'Kelas'}
                            </span>
                            {isCustom && (
                              <span className="px-2 py-0.5 rounded-md bg-purple-100 text-purple-800 text-[10px] font-bold">
                                {isKarakter ? 'Karakter' : 'Kustom'}
                              </span>
                            )}
                          </div>
                          <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold flex-shrink-0">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>{record.status || 'SELESAI'}</span>
                          </span>
                        </div>

                        <div>
                          <h4 className="font-extrabold text-slate-900 text-sm">
                            {record.subjek}
                          </h4>
                          <p className="text-[11px] text-slate-500 flex items-center space-x-1 mt-0.5">
                            <Clock className="w-3 h-3" />
                            <span>
                              {record.masa_mula} &ndash; {record.masa_tamat}
                            </span>
                            {record.tarikh && (
                              <span>&bull; {record.tarikh}</span>
                            )}
                          </p>
                        </div>

                        <div className="bg-white/80 rounded-xl p-2.5 border border-emerald-100 text-[11px] text-slate-600 space-y-1">
                          {(record.tajuk || record.tema) && (
                            <p className="font-semibold text-slate-800 line-clamp-1">
                              {record.tajuk || record.tema}
                            </p>
                          )}
                          {record.sp && (
                            <p className="line-clamp-2 text-slate-500">
                              <span className="font-bold text-slate-700">SP:</span> {record.sp}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-emerald-100">
                        <div className="flex items-center space-x-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewRecord(record)}
                            className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-emerald-100 border border-slate-200 text-slate-700 text-[11px] font-bold inline-flex items-center space-x-1 transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5 text-emerald-700" />
                            <span>Lihat</span>
                          </button>
                          <Link
                            href={editHref}
                            className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-blue-50 border border-slate-200 text-slate-700 text-[11px] font-bold inline-flex items-center space-x-1 transition-colors"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-blue-600" />
                            <span>Sunting</span>
                          </Link>
                          <button
                            type="button"
                            onClick={() =>
                              printOrSaveRPH({
                                rphList: [record],
                                teacherName: teacherName || 'Guru',
                                teacherEmail: teacherEmail || '',
                                weekNo: selectedWeek,
                                schoolName: userProfile?.school_name || 'SMA Al-Hasanah',
                                schoolLogo: userProfile?.school_logo,
                                planType: planType || 'free',
                                teacherSignature: userProfile?.teacher_signature
                              })
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-bold inline-flex items-center space-x-1 transition-colors"
                          >
                            <Printer className="w-3.5 h-3.5 text-slate-600" />
                            <span>Cetak</span>
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteRecord(key)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                          title="Padam rekod e-RPH ini"
                          aria-label="Padam rekod"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Senarai Slot Jadual Yang Belum Dijana */}
        {(slotTab === 'missing' || slotTab === 'all') && (
          <div className={`space-y-3 ${slotTab === 'all' && filteredGenerated.length > 0 ? 'pt-4 border-t border-slate-100' : ''}`}>
            {slotTab === 'all' && (
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-amber-800 flex items-center space-x-1.5">
                <AlertCircle className="w-4 h-4" />
                <span>Slot Jadual Belum Dijana ({filteredMissing.length})</span>
              </h3>
            )}

            {filteredMissing.length === 0 ? (
              slotTab === 'missing' && (
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-6 text-center space-y-1.5">
                  <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                  <p className="font-bold text-emerald-900 text-sm">
                    Semua slot jadual untuk Minggu {selectedWeek} telah dijana!
                  </p>
                  <p className="text-xs text-emerald-700">
                    Anda boleh mencetak PDF minggu ini atau berkongsi pautan semakan kepada Pengetua.
                  </p>
                </div>
              )
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredMissing.map(({ slot, idx }) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50 hover:border-amber-300 hover:bg-amber-50/40 transition-all flex flex-col justify-between space-y-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-800 text-[10px] font-extrabold uppercase">
                          {slot.hari} (Slot {slot.slot_ke})
                        </span>
                        <span className="text-[10px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                          Belum Dijana
                        </span>
                      </div>
                      <h4 className="font-bold text-slate-900 text-sm mt-2 truncate">
                        {slot.subjek}
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {slot.kelas} (T{slot.tingkatan}) &bull; {slot.masa_mula} &ndash; {slot.masa_tamat}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <Link
                        href={`/rph/baharu?minggu=${selectedWeek}&slot=${idx}`}
                        className="flex-1 px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold flex items-center justify-center space-x-1 transition-colors"
                      >
                        <span>Jana RPH</span>
                        <ArrowRight className="w-3 h-3" />
                      </Link>
                      <button
                        type="button"
                        onClick={() =>
                          openTeacherAIChatbot({
                            week: selectedWeek,
                            subject: slot.subjek,
                            form: slot.tingkatan,
                            prompt: `Brainstorm idea aktiviti PAK-21 dan bantu bina draf RPH untuk ${slot.subjek} Tingkatan ${slot.tingkatan} (${slot.kelas}) bagi Minggu ${selectedWeek}.`
                          })
                        }
                        className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold flex items-center justify-center space-x-1 transition-colors"
                        title="Brainstorm idea dengan AI"
                      >
                        <Bot className="w-3.5 h-3.5" />
                        <span>AI</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal Pratonton Jadual Rasmi e-RPH */}
      {previewRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-900/70 backdrop-blur-xs">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="font-extrabold text-sm text-slate-900">
                  Pratonton e-RPH: {previewRecord.subjek}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Minggu {previewRecord.minggu_ke} &bull; {previewRecord.hari} &bull; {previewRecord.kelas}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewRecord(null)}
                className="p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors"
                aria-label="Tutup pratonton"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-100">
              <RPHGeneratedTableView
                rph={previewRecord}
                teacherName={teacherName || 'Guru'}
                teacherEmail={teacherEmail || ''}
                schoolName={userProfile?.school_name || 'SMA Al-Hasanah'}
                schoolLogo={userProfile?.school_logo}
                planType={planType || 'free'}
                teacherSignature={userProfile?.teacher_signature}
              />
            </div>
          </div>
        </div>
      )}

      {/* Modal Kongsi Semakan Pengetua */}
      <ShareReviewModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        currentWeek={selectedWeek}
        rphList={selectedWeekStats.list.map((i) => i.record)}
      />
    </div>
  );
}
