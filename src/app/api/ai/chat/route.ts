import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';

export interface ChatMessageInput {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatContextInput {
  teacherName?: string;
  currentWeek?: number;
  selectedWeek?: number;
  subjects?: string[];
  activeSubject?: string;
  activeForm?: string;
}

const apiKey = process.env.GEMINI_API_KEY || '';
const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;

function buildSystemInstruction(context?: ChatContextInput): string {
  const teacherLabel = context?.teacherName ? context.teacherName : 'Guru';
  const weekInfo = context?.selectedWeek
    ? `Minggu ${context.selectedWeek}`
    : context?.currentWeek
      ? `Minggu ${context.currentWeek}`
      : 'Minggu semasa';
  const subjectsList =
    context?.subjects && context.subjects.length > 0
      ? context.subjects.join(', ')
      : 'Pelbagai subjek KSSM & KBD';

  return `Anda ialah Pembantu AI Guru Rasmi bagi Sistem e-RPH Digital SMA Al-Hasanah (mematuhi piawaian KPM, SPI Bil. 3/1999, DSKP KSSM & KBD, serta Inisiatif TS25).

PERANAN ANDA:
1. Membantu guru (${teacherLabel}) merangka dan menjana draf RPH lengkap:
   - Objektif Pembelajaran (SMART / ABCD: Audience, Behavior, Condition, Degree)
   - Kriteria Kejayaan yang boleh diukur
   - 5 fasa aktiviti PdPc (Set Induksi, Langkah 1, Langkah 2, Langkah 3, Penutup) berserta anggaran minit
   - Cadangan BBM, EMK, Nilai Murni, Peta i-Think, Pentaksiran Formatif, dan Refleksi
2. Menjadi rakan brainstorm idea pengajaran yang kreatif, praktikal, dan sesuai dengan konteks bilik darjah Malaysia (aktiviti PAK-21, permainan pembelajaran, soalan KBAT, pembezaan murid lemah vs cemerlang, projek mini).
3. Membantu guru menyemak kelengkapan RPH mingguan dan mencadangkan cara menyesuaikan RPH jika PdP ditangguhkan atau perlu dibawa ke kelas seterusnya.

KONTEKS SEMASA GURU:
- Minggu aktif: ${weekInfo}
- Subjek diajar guru: ${subjectsList}
${context?.activeSubject ? `- Fokus subjek semasa: ${context.activeSubject}` : ''}
${context?.activeForm ? `- Fokus tingkatan: Tingkatan ${context.activeForm}` : ''}

ARAHAN GAYA & BAHASA:
- Balas secara mesra, profesional, tersusun, dan ringkas tetapi padat dengan isi berguna.
- Gunakan Bahasa Melayu standard rasmi KPM sebagai bahasa utama. Jika guru meminta atau bertanya dalam Bahasa Arab (KBD / LAM / Bahasa Arab) atau Bahasa Inggeris, jawab dalam bahasa tersebut dengan tepat.
- Gunakan format Markdown ringkas (tajuk kecil, senarai bernombor, poin bullet, dan **tebal** untuk isi penting) supaya mudah dibaca dan disalin ke dalam borang e-RPH.
- Jangan reka pautan palsu atau mendakwa telah menyimpan fail ke pangkalan data secara automatik; sebaliknya galakkan guru menyalin atau menggunakan Borang e-RPH Pintar.`;
}

function generateFallbackReply(userMessage: string, context?: ChatContextInput): string {
  const lower = userMessage.toLowerCase();
  const subjek = context?.activeSubject || context?.subjects?.[0] || 'subjek anda';
  const tingkatan = context?.activeForm ? `Tingkatan ${context.activeForm}` : 'kelas anda';
  const minggu = context?.selectedWeek || context?.currentWeek || 1;

  if (lower.includes('set induksi') || lower.includes('permulaan') || lower.includes('hook')) {
    return `Berikut ialah **3 idea Set Induksi menarik (5 minit)** untuk **${subjek} (${tingkatan})**:

1. **Teka Gambar / Video Misteri**
   - Paparkan satu gambar kabur atau klip video pendek berkaitan tajuk. Minta murid meneka 3 perkara yang mereka nampak dalam masa 60 saat.
2. **Soalan "Bagaimana Jika?" (KBAT)**
   - Kemukakan satu situasi kehidupan harian yang mencetuskan rasa ingin tahu dan minta murid bincang secara berpasangan (*Think-Pair-Share*).
3. **Imbas Kembali Pantas (Mini Kuiz Lisan)**
   - Ajukan 3 soalan pantas menggunakan kaedah *Showdown* atau angkat tangan (Kad Merah / Hijau) untuk mengaktifkan pengetahuan sedia ada.

Nyatakan **tajuk / SP** sebenar anda jika mahu saya sesuaikan ayat Set Induksi siap untuk disalin ke borang e-RPH.`;
  }

  if (lower.includes('pak-21') || lower.includes('pak21') || lower.includes('aktiviti') || lower.includes('brainstorm') || lower.includes('idea')) {
    return `Berikut ialah **cadangan aktiviti PAK-21** yang mudah dilaksanakan untuk **${subjek} (${tingkatan}, Minggu ${minggu})**:

1. **Gallery Walk (Jelajah Galeri)**
   - Murid dalam kumpulan kecil menghasilkan peta pemikiran **i-Think (Peta Buih / Peta Pokok)** di atas kertas sebak atau papan mini. Satu wakil menerangkan hasil kepada kumpulan pelawat.
2. **Think-Pair-Share**
   - Murid berfikir sendiri (2 minit), berbincang dengan rakan sebelah (3 minit), dan berkongsi jawapan dengan kelas.
3. **Round Table**
   - Setiap ahli kumpulan menulis satu idea secara bergilir-gilir pada sekeping kertas bagi soalan terbuka atau latihan pengukuhan.
4. **Exit Ticket (Penutup)**
   - Sebelum kelas tamat, murid menulis 1 perkara baharu yang dipelajari dan 1 soalan yang masih belum jelas.

Beritahu saya **tajuk, tempoh masa (30/60 minit), dan tahap penguasaan murid** supaya saya boleh susunkan langkah aktiviti yang lebih terperinci.`;
  }

  if (lower.includes('kbat') || lower.includes('pentaksiran') || lower.includes('soalan') || lower.includes('tp')) {
    return `Berikut ialah **contoh rangka soalan KBAT & Pentaksiran Formatif** untuk **${subjek}**:

- **Aplikasi (TP3–TP4):** "Bagaimanakah konsep ini boleh digunakan dalam situasi harian di sekolah atau di rumah?"
- **Analisis (TP4–TP5):** "Bandingkan dua contoh yang telah dibincangkan dan nyatakan perbezaan utama serta kesannya."
- **Menilai / Mencipta (TP5–TP6):** "Cadangkan satu penambahbaikan atau penyelesaian kreatif bagi masalah berikut dan berikan alasan anda."

**Kaedah Pentaksiran Pantas:**
- Lisan / soal jawab rawak (*No Hands Up*)
- Semakan lembaran kerja atau peta i-Think
- Refleksi kendiri murid (*Traffic Light*: Hijau / Kuning / Merah)`;
  }

  return `**Draf Ringkas RPH — ${subjek} (${tingkatan}, Minggu ${minggu})**

- **Objektif Pembelajaran (SMART):**
  Pada akhir sesi PdPc, sekurang-kurangnya 85% murid dapat:
  1. Menjelaskan konsep utama tajuk yang dipelajari dengan tepat.
  2. Melengkapkan tugasan kumpulan menggunakan kaedah **Think-Pair-Share** dengan betul.

- **Kriteria Kejayaan:**
  Murid berjaya apabila dapat menyenaraikan sekurang-kurangnya 3 isi penting dan menjawab latihan pengukuhan dengan tepat.

- **Cadangan 5 Fasa Aktiviti (60 minit):**
  1. **Set Induksi (5 minit):** Tayangan bahan rangsangan / soalan pencetus minda untuk mengaitkan pengetahuan sedia ada.
  2. **Langkah 1 (15 minit):** Penerangan konsep utama dan pemodelan oleh guru berserta contoh.
  3. **Langkah 2 (20 minit):** Aktiviti kolaboratif murid (*Gallery Walk* / *Think-Pair-Share*) menggunakan **Peta Buih**.
  4. **Langkah 3 (15 minit):** Latihan pengukuhan bertulis / pentaksiran formatif individu.
  5. **Penutup (5 minit):** Rumusan oleh murid dan *Exit Ticket*.

*(Nota: Sambungan AI sedang menggunakan mod luar talian/templat asas. Sila kongsikan **Subjek, Tingkatan, SK, dan SP** untuk bantuan yang lebih khusus.)*`;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const messages: ChatMessageInput[] = Array.isArray(body.messages) ? body.messages : [];
    const context: ChatContextInput | undefined = body.context;

    if (messages.length === 0) {
      return NextResponse.json(
        { error: 'Mesej perbualan diperlukan.' },
        { status: 400 }
      );
    }

    const lastUserMessage =
      [...messages].reverse().find((m) => m.role === 'user')?.content || '';

    if (!apiKey || !ai) {
      return NextResponse.json({
        reply: generateFallbackReply(lastUserMessage, context),
        source: 'fallback',
      });
    }

    const systemInstruction = buildSystemInstruction(context);

    // Format sejarah perbualan untuk @google/genai
    const contents = messages.slice(-16).map((msg) => ({
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: msg.content }],
    }));

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents,
      config: {
        systemInstruction,
        temperature: 0.7,
      },
    });

    const replyText = response.text?.trim();
    if (!replyText) {
      return NextResponse.json({
        reply: generateFallbackReply(lastUserMessage, context),
        source: 'fallback',
      });
    }

    return NextResponse.json({
      reply: replyText,
      source: 'gemini',
    });
  } catch (error: any) {
    console.error('Ralat AI Chat API Route:', error);
    try {
      // Cubaan kedua tanpa gagal total: pulangkan fallback yang masih membantu guru
      return NextResponse.json({
        reply: generateFallbackReply('bantu jana rph dan idea pengajaran'),
        source: 'fallback',
      });
    } catch {
      return NextResponse.json(
        { error: error?.message || 'Gagal menghubungi Pembantu AI.' },
        { status: 500 }
      );
    }
  }
}
