'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Edit3, Plus, ShieldCheck, Loader2, Cloud, CheckCircle2, Clock } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import TimetableEditorModal from '@/components/jadual/TimetableEditorModal';
import { TIMETABLE_PERIODS, buildDayTimelineCells } from '@/lib/timetable-utils';

export default function JadualPage() {
  const router = useRouter();
  const { user, timetable, teacherName, teacherEmail, isDeLIMA, loading, cloudSyncStatus } = useAuth();
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [initialEditIndex, setInitialEditIndex] = useState<number | null>(null);
  const [initialAddSlot, setInitialAddSlot] = useState<{
    day: string;
    startTime: string;
    endTime?: string;
  } | null>(null);

  useEffect(() => {
    if (!loading && (!user || !isDeLIMA)) {
      router.push('/login');
    }
  }, [user, isDeLIMA, loading, router]);

  const days = ['ISNIN', 'SELASA', 'RABU', 'KHAMIS', 'JUMAAT'];

  const dayRows = useMemo(() => {
    return days.map((day) => {
      const daySlots = timetable
        .map((slot, globalIndex) => ({ slot, globalIndex }))
        .filter((item) => item.slot.hari === day);
      const { cells, extraSlots } = buildDayTimelineCells(daySlots);
      const firstSlotIdx = daySlots.length > 0 ? daySlots[0].globalIndex : -1;
      return { day, daySlots, cells, extraSlots, firstSlotIdx };
    });
  }, [timetable]);

  const allExtraSlots = useMemo(
    () => dayRows.flatMap((row) => row.extraSlots),
    [dayRows]
  );

  const openEditorGeneral = () => {
    setInitialEditIndex(null);
    setInitialAddSlot(null);
    setIsEditorOpen(true);
  };

  const openEditorForSlot = (globalIndex: number) => {
    setInitialAddSlot(null);
    setInitialEditIndex(globalIndex);
    setIsEditorOpen(true);
  };

  const openEditorForNewPeriod = (day: string, startTime: string, endTime: string) => {
    setInitialEditIndex(null);
    setInitialAddSlot({ day, startTime, endTime });
    setIsEditorOpen(true);
  };

  if (loading || !user || !isDeLIMA) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center space-y-3">
        <Loader2 className="w-8 h-8 text-emerald-600 animate-spin" />
        <p className="text-xs text-slate-500 font-medium">Memuatkan profil cloud jadual guru...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Butang Ubah Jadual */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
              Jadual Waktu Mengajar Guru
            </h1>
            <span className="px-2.5 py-0.5 text-[11px] font-bold bg-emerald-100 text-emerald-800 rounded-full flex items-center space-x-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>ID DeLIMA Aktif</span>
            </span>
            <span
              className="px-2.5 py-0.5 text-[11px] font-bold bg-blue-100 text-blue-800 rounded-full flex items-center space-x-1"
              title="Data jadual disimpan dalam profil cloud masing-masing, bukan local"
            >
              <Cloud className="w-3.5 h-3.5 text-blue-600" />
              <span>Profil Cloud DeLIMA (Bukan Local)</span>
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 flex flex-wrap items-center gap-2">
            <span>
              Pendidik: <strong className="text-slate-800">{teacherName}</strong> &bull; ({teacherEmail})
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
              <Clock className="w-3 h-3 text-emerald-600" />
              0730–1430 (30 Minit / Masa)
            </span>
            {cloudSyncStatus === 'synced' && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md">
                <CheckCircle2 className="w-3 h-3" />
                Diselaraskan ke Cloud
              </span>
            )}
            {cloudSyncStatus === 'saving' && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-md animate-pulse">
                <Loader2 className="w-3 h-3 animate-spin" />
                Menyimpan ke Cloud...
              </span>
            )}
          </p>
        </div>

        <div className="flex items-center space-x-2 w-full sm:w-auto justify-end">
          <button
            type="button"
            onClick={openEditorGeneral}
            className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 flex items-center space-x-2 transition-all hover:scale-105"
          >
            <Edit3 className="w-4 h-4" />
            <span>Ubah Suai Jadual Saya</span>
          </button>
        </div>
      </div>

      {/* Jadual Melintang (Hari Menegak: Isnin - Jumaat, Masa Melintang: 0730 - 1430) */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-emerald-900 text-white">
                <th className="sticky left-0 z-20 bg-emerald-950 px-3 py-3 text-left font-extrabold uppercase tracking-wider border-b border-r border-emerald-800 min-w-[120px]">
                  <div className="text-[11px]">HARI</div>
                  <div className="text-[9px] font-semibold text-emerald-300 normal-case">
                    Menegak &darr;
                  </div>
                </th>
                {TIMETABLE_PERIODS.map((period) => (
                  <th
                    key={period.index}
                    className="px-1.5 py-2.5 text-center border-b border-r border-emerald-800/80 min-w-[76px]"
                  >
                    <div className="text-[10px] font-extrabold text-emerald-200">
                      M{period.number}
                    </div>
                    <div className="text-[10px] font-bold leading-tight whitespace-nowrap mt-0.5">
                      {period.start24}
                    </div>
                    <div className="text-[9px] font-medium text-emerald-200/90 leading-tight whitespace-nowrap">
                      {period.end24}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {dayRows.map(({ day, daySlots, cells, firstSlotIdx }) => (
                <tr key={day} className="group/row hover:bg-slate-50/40">
                  {/* Lajur Hari (Menegak) */}
                  <td className="sticky left-0 z-10 bg-slate-50 group-hover/row:bg-slate-100/90 border-r border-slate-200 px-3 py-3 align-middle">
                    <div className="flex flex-col space-y-1.5">
                      <span className="font-extrabold text-xs text-slate-900 tracking-wide">
                        {day}
                      </span>
                      <span className="inline-block w-fit text-[10px] font-bold text-slate-600 bg-white border border-slate-200 px-2 py-0.5 rounded-full">
                        {daySlots.length} Waktu
                      </span>
                      <Link
                        href={`/rph/baharu?hari=${day}${firstSlotIdx !== -1 ? `&slot=${firstSlotIdx}` : ''}`}
                        className="inline-block w-fit px-2 py-1 bg-emerald-100 hover:bg-emerald-600 text-emerald-800 hover:text-white rounded-lg text-[10px] font-bold transition-colors whitespace-nowrap"
                      >
                        Bina e-RPH &rarr;
                      </Link>
                    </div>
                  </td>

                  {/* Lajur Masa Melintang (0730 - 1430) */}
                  {cells.map((cell, cellIdx) => {
                    if (cell.type === 'empty') {
                      const { period } = cell;
                      return (
                        <td
                          key={`${day}-empty-${period.index}`}
                          className="border-r border-slate-200/80 p-1 align-middle text-center bg-white hover:bg-emerald-50/50 transition-colors"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              openEditorForNewPeriod(
                                day,
                                period.startFormatted,
                                period.endFormatted
                              )
                            }
                            className="w-full h-20 rounded-xl border border-dashed border-transparent hover:border-emerald-300 flex flex-col items-center justify-center text-slate-300 hover:text-emerald-600 transition-all group/add"
                            title={`Tambah kelas ${day} (${period.start24} - ${period.end24})`}
                          >
                            <Plus className="w-3.5 h-3.5 opacity-0 group-hover/add:opacity-100 transition-opacity" />
                            <span className="text-[9px] font-bold opacity-0 group-hover/add:opacity-100">
                              {period.start24}
                            </span>
                          </button>
                        </td>
                      );
                    }

                    const { slot, colSpan, globalIndex } = cell;
                    return (
                      <td
                        key={`${day}-slot-${globalIndex}-${cellIdx}`}
                        colSpan={colSpan}
                        className="border-r border-slate-200/80 p-1.5 align-stretch bg-emerald-50/30"
                      >
                        <div className="h-full min-h-[82px] p-2.5 rounded-xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-white hover:border-emerald-400 hover:shadow-sm transition-all flex flex-col justify-between gap-1.5">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[9px] font-extrabold text-emerald-800 bg-emerald-100 px-1.5 py-0.5 rounded uppercase whitespace-nowrap">
                              {slot.masa_mula} – {slot.masa_tamat}
                            </span>
                            <button
                              type="button"
                              onClick={() => openEditorForSlot(globalIndex)}
                              className="p-1 rounded-md text-slate-400 hover:text-emerald-700 hover:bg-emerald-100 transition-colors"
                              title="Edit slot ini"
                            >
                              <Edit3 className="w-3 h-3" />
                            </button>
                          </div>

                          <div
                            dir="auto"
                            className="font-extrabold text-xs text-slate-900 leading-snug line-clamp-2"
                          >
                            {slot.subjek}
                          </div>

                          <div className="flex items-center justify-between gap-1 pt-0.5 border-t border-emerald-100">
                            <div className="flex items-center gap-1 min-w-0">
                              <span className="text-[10px] font-bold text-slate-700 truncate">
                                {slot.kelas}
                              </span>
                              <span className="text-[9px] bg-slate-200 text-slate-700 px-1.5 py-0.2 rounded font-bold shrink-0">
                                T{slot.tingkatan}
                              </span>
                            </div>
                            <Link
                              href={`/rph/baharu?hari=${day}&slot=${globalIndex}`}
                              className="text-[9px] font-bold text-emerald-700 hover:underline shrink-0"
                            >
                              e-RPH
                            </Link>
                          </div>
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Slot Tambahan (jika ada waktu di luar 0730-1430 atau bertindih) */}
      {allExtraSlots.length > 0 && (
        <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-extrabold text-amber-900 uppercase tracking-wide">
              Slot Di Luar Julat 0730–1430 / Bertindih ({allExtraSlots.length})
            </h2>
            <span className="text-[11px] text-amber-700">
              Klik edit untuk melaraskan waktu ke julat 0730–1430
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {allExtraSlots.map(({ slot, globalIndex }) => (
              <div
                key={globalIndex}
                className="bg-white border border-amber-200 rounded-xl p-3 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-[10px] font-bold text-amber-800">
                    {slot.hari} &bull; {slot.masa_mula} – {slot.masa_tamat}
                  </div>
                  <div className="text-xs font-extrabold text-slate-900 truncate">
                    {slot.subjek}
                  </div>
                  <div className="text-[10px] text-slate-600">
                    {slot.kelas} (T{slot.tingkatan})
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openEditorForSlot(globalIndex)}
                  className="px-2.5 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-900 rounded-lg text-[10px] font-bold shrink-0"
                >
                  Edit
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal Editor Jadual Waktu */}
      <TimetableEditorModal
        isOpen={isEditorOpen}
        onClose={() => setIsEditorOpen(false)}
        initialEditIndex={initialEditIndex}
        initialAddSlot={initialAddSlot}
      />
    </div>
  );
}
