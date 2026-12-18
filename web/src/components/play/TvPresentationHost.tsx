"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import {
  QUESTION_TYPE_LABELS,
  formatScoreVi,
  getCognitiveLabels,
  type StandardType,
} from "@/lib/exams/matrix";
import {
  OPTION_LETTERS,
  STATEMENT_LETTERS,
  extractQuestionImage,
  normalizeAnswerData,
  type EssayAnswerData,
  type ExamQuestionRecord,
  type MultipleChoiceAnswerData,
  type ShortAnswerData,
  type TrueFalse4AnswerData,
} from "@/lib/exams/questions";
import {
  TEAM_COLOR_CLASSES,
  applyTeamScoreDelta,
  buildFallbackNumberedStudents,
  extractTeamsFromStudents,
  rankTeamStandings,
  type TvClassRecord,
  type TvStudentRecord,
} from "@/lib/play/tvSession";
import { MathText } from "@/components/exams/MathText";
import { LuckyWheelModal } from "./LuckyWheelPanel";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crown,
  Dices,
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Star,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  XCircle,
} from "lucide-react";

interface TvPresentationHostProps {
  userId: string;
  exam: {
    id: string;
    title: string;
    subject: string;
    grade: string;
    standard: StandardType;
    linkedClassId: string | null;
    linkedClassName: string;
  };
  questions: readonly ExamQuestionRecord[];
  classes: readonly TvClassRecord[];
  studentsByClass: Record<string, TvStudentRecord[]>;
}

const MC_OPTION_STYLES = [
  {
    badge: "bg-sky-500 text-zinc-950",
    idle: "border-sky-500/35 bg-sky-500/10 hover:border-sky-400 hover:bg-sky-500/20",
  },
  {
    badge: "bg-teal-400 text-zinc-950",
    idle: "border-teal-500/35 bg-teal-500/10 hover:border-teal-400 hover:bg-teal-500/20",
  },
  {
    badge: "bg-amber-400 text-zinc-950",
    idle: "border-amber-500/35 bg-amber-500/10 hover:border-amber-400 hover:bg-amber-500/20",
  },
  {
    badge: "bg-violet-400 text-zinc-950",
    idle: "border-violet-500/35 bg-violet-500/10 hover:border-violet-400 hover:bg-violet-500/20",
  },
] as const;

const TIMER_PRESETS = [15, 30, 45, 60] as const;

type FontScale = "normal" | "large" | "xlarge";

function playBeep(freq: number, durationMs: number, volume = 0.08) {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.value = volume;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      ctx.currentTime + durationMs / 1000
    );
    osc.stop(ctx.currentTime + durationMs / 1000);
    setTimeout(() => void ctx.close(), durationMs + 100);
  } catch {
    // Bỏ qua nếu trình duyệt chặn audio
  }
}

export function TvPresentationHost({
  userId,
  exam,
  questions,
  classes,
  studentsByClass,
}: TvPresentationHostProps) {
  const supabase = useMemo(() => createClient(), []);
  const rootRef = useRef<HTMLDivElement>(null);

  // Chọn lớp để dùng cho Vòng quay & Chia đội theo Tổ
  const [selectedClassId, setSelectedClassId] = useState<string>(() => {
    if (
      exam.linkedClassId &&
      classes.some((cls) => cls.id === exam.linkedClassId)
    ) {
      return exam.linkedClassId;
    }
    return classes[0]?.id ?? "fallback";
  });
  const [fallbackStudentCount, setFallbackStudentCount] = useState<number>(30);

  // Trạng thái trình chiếu câu hỏi
  const [currentIndex, setCurrentIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [selectedMcIdx, setSelectedMcIdx] = useState<number | null>(null);
  const [fontScale, setFontScale] = useState<FontScale>("large");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Bảng điểm Tổ & Vòng quay may mắn
  const [showScoreboard, setShowScoreboard] = useState(true);
  const [showWheel, setShowWheel] = useState(false);
  const [showSummary, setShowSummary] = useState(false);
  const [excludeCalled, setExcludeCalled] = useState(true);
  const [calledIds, setCalledIds] = useState<Set<string>>(() => new Set());
  const [activeStudent, setActiveStudent] = useState<TvStudentRecord | null>(
    null
  );
  const [teamScores, setTeamScores] = useState<Record<string, number>>({});
  const [sessionStarsByStudent, setSessionStarsByStudent] = useState<
    Record<string, { name: string; team: string | null; stars: number }>
  >({});
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Đồng hồ đếm ngược
  const [timerDuration, setTimerDuration] = useState<number>(30);
  const [timerLeft, setTimerLeft] = useState<number>(30);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);

  const levelLabels = useMemo(
    () => getCognitiveLabels(exam.standard),
    [exam.standard]
  );

  const activeStudents = useMemo(() => {
    if (selectedClassId !== "fallback") {
      const real = studentsByClass[selectedClassId] ?? [];
      if (real.length > 0) return real;
    }
    return buildFallbackNumberedStudents(fallbackStudentCount);
  }, [selectedClassId, studentsByClass, fallbackStudentCount]);

  const isUsingRealClassStudents =
    selectedClassId !== "fallback" &&
    (studentsByClass[selectedClassId]?.length ?? 0) > 0;

  const teams = useMemo(
    () => extractTeamsFromStudents(activeStudents, 4),
    [activeStudents]
  );

  const standings = useMemo(
    () => rankTeamStandings(teams, teamScores),
    [teams, teamScores]
  );

  const currentQuestion = questions[currentIndex] ?? null;

  // Hiện thông báo ngắn gọn tự tắt
  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 2600);
    return () => clearTimeout(t);
  }, [toastMsg]);

  // Đồng hồ đếm ngược
  useEffect(() => {
    if (!timerRunning) return;
    const interval = setInterval(() => {
      setTimerLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          if (soundEnabled) playBeep(320, 420, 0.1);
          return 0;
        }
        if (prev <= 4 && soundEnabled) {
          playBeep(520, 80, 0.05);
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [timerRunning, soundEnabled]);

  // Theo dõi trạng thái Fullscreen
  useEffect(() => {
    function onFsChange() {
      setIsFullscreen(Boolean(document.fullscreenElement));
    }
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const goToQuestion = useCallback(
    (nextIdx: number) => {
      if (questions.length === 0) return;
      const clamped = Math.max(0, Math.min(questions.length - 1, nextIdx));
      setCurrentIndex(clamped);
      setRevealed(false);
      setSelectedMcIdx(null);
      setTimerRunning(false);
      setTimerLeft(timerDuration);
    },
    [questions.length, timerDuration]
  );

  const toggleFullscreen = useCallback(async () => {
    if (typeof document === "undefined") return;
    try {
      if (!document.fullscreenElement) {
        await (rootRef.current ?? document.documentElement).requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Trình duyệt không cho phép fullscreen
    }
  }, []);

  // Phím tắt tiện dụng khi giáo viên dùng bàn phím không dây / chuột bay trên lớp
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "SELECT" ||
          target.tagName === "TEXTAREA")
      ) {
        return;
      }

      if (showWheel || showSummary) {
        if (e.key === "Escape") {
          setShowWheel(false);
          setShowSummary(false);
        }
        return;
      }

      if (e.key === "ArrowRight") {
        e.preventDefault();
        goToQuestion(currentIndex + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        goToQuestion(currentIndex - 1);
      } else if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        setRevealed((prev) => !prev);
      } else if (e.key === "w" || e.key === "W") {
        e.preventDefault();
        setShowWheel(true);
      } else if (e.key === "t" || e.key === "T") {
        e.preventDefault();
        setShowScoreboard((prev) => !prev);
      } else if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        void toggleFullscreen();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentIndex, goToQuestion, showSummary, showWheel, toggleFullscreen]);

  function handleChangeClass(nextClassId: string) {
    setSelectedClassId(nextClassId);
    setCalledIds(new Set());
    setActiveStudent(null);
    setTeamScores({});
  }

  function handleTeamDelta(teamName: string, delta: number) {
    setTeamScores((prev) => applyTeamScoreDelta(prev, teamName, delta));
    if (soundEnabled && delta > 0) {
      playBeep(700, 120, 0.06);
    }
  }

  async function handleAwardStudent(student: TvStudentRecord, stars: number) {
    // 1. Cộng điểm vào Tổ của học sinh (nếu học sinh thuộc 1 tổ trong bảng điểm)
    const teamName = student.team_name?.trim();
    if (teamName && teams.some((t) => t.name === teamName)) {
      setTeamScores((prev) => applyTeamScoreDelta(prev, teamName, stars));
    }

    // 2. Ghi nhận thành tích trong buổi ôn tập
    setSessionStarsByStudent((prev) => {
      const existing = prev[student.id];
      return {
        ...prev,
        [student.id]: {
          name: student.full_name,
          team: teamName || null,
          stars: (existing?.stars ?? 0) + stars,
        },
      };
    });

    if (soundEnabled) {
      playBeep(784, 150, 0.08);
    }

    // 3. Nếu là học sinh thật từ /classes -> cộng luôn sao vào Supabase students.total_stars
    if (isUsingRealClassStudents && !student.id.startsWith("fallback-")) {
      const currentTotal =
        (student.total_stars ?? 0) +
        (sessionStarsByStudent[student.id]?.stars ?? 0);
      const { error } = await supabase
        .from("students")
        .update({ total_stars: currentTotal + stars })
        .eq("id", student.id)
        .eq("user_id", userId);
      if (error) {
        showToast(
          `Đã cộng +${stars} điểm trên Tivi (chưa đồng bộ sao lớp: ${error.message})`
        );
        return;
      }
      showToast(
        `+${stars} sao cho ${student.full_name}${teamName ? ` (${teamName})` : ""} — đã lưu vào lớp!`
      );
      return;
    }

    showToast(
      `Đã cộng +${stars} điểm cho ${student.full_name}${teamName ? ` (${teamName})` : ""}!`
    );
  }

  function handleSelectMcOption(idx: number, correctIndex: number) {
    setSelectedMcIdx(idx);
    if (soundEnabled) {
      if (idx === correctIndex) {
        playBeep(660, 120, 0.07);
        setTimeout(() => playBeep(880, 200, 0.08), 110);
      } else {
        playBeep(240, 220, 0.07);
      }
    }
  }

  const stemTextClass =
    fontScale === "xlarge"
      ? "text-2xl leading-relaxed sm:text-4xl sm:leading-snug"
      : fontScale === "large"
        ? "text-xl leading-relaxed sm:text-3xl sm:leading-snug"
        : "text-lg leading-relaxed sm:text-2xl sm:leading-snug";

  const optionTextClass =
    fontScale === "xlarge"
      ? "text-xl sm:text-2xl"
      : fontScale === "large"
        ? "text-lg sm:text-xl"
        : "text-base sm:text-lg";

  const topStudentsInSession = useMemo(
    () =>
      Object.values(sessionStarsByStudent)
        .sort((a, b) => b.stars - a.stars || a.name.localeCompare(b.name, "vi"))
        .slice(0, 6),
    [sessionStarsByStudent]
  );

  if (questions.length === 0) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 px-6 text-center text-white">
        <div className="max-w-md rounded-3xl border border-zinc-800 bg-zinc-900 p-8 shadow-2xl">
          <Dices className="mx-auto h-12 w-12 text-teal-400" />
          <h1 className="mt-4 text-2xl font-bold">
            Đề thi này chưa có câu hỏi để trình chiếu
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            Thầy cô hãy quay lại Ngân hàng câu hỏi để thêm câu hỏi thủ công hoặc
            dùng Trợ lý AI sinh câu trước khi chiếu lên Tivi nhé.
          </p>
          <Link
            href={`/exams/${exam.id}`}
            className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl bg-teal-500 px-5 py-2.5 text-sm font-bold text-zinc-950 transition hover:bg-teal-400"
          >
            <ArrowLeft className="h-4 w-4" />
            Quay về Ngân hàng câu hỏi
          </Link>
        </div>
      </div>
    );
  }

  const questionImage = currentQuestion
    ? extractQuestionImage(currentQuestion.answer_data)
    : {};

  return (
    <div
      ref={rootRef}
      className="flex min-h-screen flex-col bg-zinc-950 text-white selection:bg-teal-500 selection:text-zinc-950"
    >
      {/* Thanh điều khiển trên cùng */}
      <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/90 bg-zinc-900/95 px-4 py-2.5 backdrop-blur-md sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href={`/exams/${exam.id}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800 px-3 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-700 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Thoát chiếu
          </Link>

          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-white sm:text-base">
              {exam.title}
            </p>
            <p className="truncate text-[11px] text-zinc-400">
              {[exam.subject, exam.grade].filter(Boolean).join(" · ") ||
                "Trình chiếu ôn tập trên lớp"}
            </p>
          </div>
        </div>

        {/* Bộ chọn lớp, Vòng quay, Điểm tổ, Đồng hồ & Toàn màn hình */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Chọn lớp cho Vòng quay & Tổ */}
          <div className="flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800 px-2.5 py-1.5 text-xs">
            <Users className="h-3.5 w-3.5 shrink-0 text-teal-400" />
            <select
              aria-label="Chọn lớp cho vòng quay và bảng điểm tổ"
              value={selectedClassId}
              onChange={(e) => handleChangeClass(e.target.value)}
              className="bg-zinc-800 font-semibold text-zinc-100 outline-none"
            >
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  Lớp {cls.name} ({studentsByClass[cls.id]?.length ?? 0} HS)
                </option>
              ))}
              <option value="fallback">
                Quay theo số thứ tự (1–{fallbackStudentCount})
              </option>
            </select>
            {selectedClassId === "fallback" && (
              <input
                type="number"
                min={2}
                max={60}
                aria-label="Sĩ số lớp quay theo số thứ tự"
                value={fallbackStudentCount}
                onChange={(e) =>
                  setFallbackStudentCount(
                    Math.max(2, Math.min(60, Number(e.target.value) || 30))
                  )
                }
                className="w-12 rounded-md border border-zinc-600 bg-zinc-900 px-1.5 py-0.5 text-center text-xs font-bold text-white outline-none"
              />
            )}
          </div>

          {/* Nút Vòng quay may mắn */}
          <button
            type="button"
            onClick={() => setShowWheel(true)}
            title="Mở Vòng quay may mắn gọi tên học sinh (Phím W)"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 px-3.5 text-xs font-extrabold text-zinc-950 shadow-sm transition hover:brightness-110"
          >
            <Dices className="h-4 w-4" />
            Vòng quay gọi tên
          </button>

          {/* Nút Bảng điểm Tổ */}
          <button
            type="button"
            onClick={() => setShowScoreboard((prev) => !prev)}
            title="Bật/tắt Bảng điểm thi đua theo Tổ (Phím T)"
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
              showScoreboard
                ? "border-amber-400/50 bg-amber-400/15 text-amber-200"
                : "border-zinc-700 bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
            }`}
          >
            <Trophy className="h-3.5 w-3.5" />
            Điểm Tổ
          </button>

          {/* Đồng hồ đếm ngược mini */}
          <div className="flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-800 px-2 py-1 text-xs">
            <Clock
              className={`h-3.5 w-3.5 ${
                timerLeft <= 5 && timerRunning
                  ? "animate-pulse text-orange-400"
                  : "text-zinc-400"
              }`}
            />
            <span
              className={`min-w-8 text-center font-mono text-sm font-bold ${
                timerLeft === 0
                  ? "text-orange-400"
                  : timerLeft <= 5 && timerRunning
                    ? "text-amber-300"
                    : "text-white"
              }`}
            >
              {timerLeft}s
            </span>
            <button
              type="button"
              onClick={() => {
                if (timerLeft === 0) setTimerLeft(timerDuration);
                setTimerRunning((prev) => !prev);
              }}
              aria-label={timerRunning ? "Tạm dừng đồng hồ" : "Chạy đồng hồ"}
              className="rounded-lg bg-zinc-700 p-1 text-zinc-100 hover:bg-zinc-600"
            >
              {timerRunning ? (
                <Pause className="h-3 w-3" />
              ) : (
                <Play className="h-3 w-3" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                const nextIdx =
                  (TIMER_PRESETS.indexOf(
                    timerDuration as (typeof TIMER_PRESETS)[number]
                  ) +
                    1) %
                  TIMER_PRESETS.length;
                const nextSec = TIMER_PRESETS[nextIdx];
                setTimerDuration(nextSec);
                setTimerLeft(nextSec);
                setTimerRunning(false);
              }}
              title="Đổi thời gian đếm ngược (15s / 30s / 45s / 60s)"
              className="rounded-lg px-1.5 py-0.5 text-[10px] font-bold text-zinc-300 hover:bg-zinc-700"
            >
              {timerDuration}s
            </button>
          </div>

          {/* Cỡ chữ */}
          <button
            type="button"
            onClick={() =>
              setFontScale((prev) =>
                prev === "normal"
                  ? "large"
                  : prev === "large"
                    ? "xlarge"
                    : "normal"
              )
            }
            title="Đổi cỡ chữ hiển thị trên Tivi"
            className="inline-flex h-9 items-center rounded-xl border border-zinc-700 bg-zinc-800 px-2.5 text-xs font-bold text-zinc-200 hover:bg-zinc-700"
          >
            {fontScale === "xlarge"
              ? "Chữ Rất lớn"
              : fontScale === "large"
                ? "Chữ Lớn"
                : "Chữ Vừa"}
          </button>

          {/* Âm thanh */}
          <button
            type="button"
            onClick={() => setSoundEnabled((prev) => !prev)}
            aria-label={soundEnabled ? "Tắt âm thanh" : "Bật âm thanh"}
            title={soundEnabled ? "Đang bật âm thanh" : "Đang tắt âm thanh"}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4 text-teal-400" />
            ) : (
              <VolumeX className="h-4 w-4 text-zinc-500" />
            )}
          </button>

          {/* Tổng kết vinh danh */}
          <button
            type="button"
            onClick={() => setShowSummary(true)}
            title="Xem tổng kết & vinh danh cuối tiết"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800 px-3 text-xs font-semibold text-zinc-200 hover:bg-zinc-700"
          >
            <Crown className="h-3.5 w-3.5 text-amber-400" />
            Vinh danh
          </button>

          {/* Toàn màn hình */}
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label={
              isFullscreen ? "Thoát toàn màn hình" : "Phóng toàn màn hình"
            }
            title="Toàn màn hình (Phím F)"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </button>
        </div>
      </header>

      {/* Thông báo nhanh nổi */}
      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 z-40 -translate-x-1/2 rounded-2xl border border-teal-400/50 bg-zinc-900/95 px-5 py-2.5 text-sm font-bold text-teal-200 shadow-2xl"
        >
          {toastMsg}
        </div>
      )}

      {/* Khu vực chiếu chính + Bảng điểm Tổ */}
      <main className="mx-auto grid w-full max-w-[1680px] flex-1 gap-5 px-4 py-5 sm:px-6 lg:grid-cols-[minmax(0,1fr)_auto]">
        {/* Cột Trái: Sân khấu trình chiếu câu hỏi */}
        <section className="flex min-w-0 flex-col justify-between rounded-3xl border border-zinc-800 bg-zinc-900/80 p-6 shadow-2xl sm:p-8">
          <div>
            {/* Banner Học sinh đang được gọi từ Vòng quay */}
            {activeStudent && (
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-400/40 bg-teal-500/15 px-4 py-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-400 text-zinc-950 font-extrabold">
                    <Dices className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-teal-300">
                      Học sinh đang trả lời
                    </p>
                    <p className="text-lg font-extrabold text-white">
                      {activeStudent.full_name}
                      {activeStudent.team_name && (
                        <span className="ml-2 rounded-full bg-zinc-900/80 px-2.5 py-0.5 text-xs font-semibold text-teal-300">
                          {activeStudent.team_name}
                        </span>
                      )}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleAwardStudent(activeStudent, 1)}
                    className="inline-flex h-9 items-center gap-1 rounded-xl bg-teal-500 px-3 text-xs font-extrabold text-zinc-950 hover:bg-teal-400"
                  >
                    <Star className="h-3.5 w-3.5 fill-current" /> +1 sao
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleAwardStudent(activeStudent, 2)}
                    className="inline-flex h-9 items-center gap-1 rounded-xl bg-amber-400 px-3 text-xs font-extrabold text-zinc-950 hover:bg-amber-300"
                  >
                    <Star className="h-3.5 w-3.5 fill-current" /> +2 sao
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveStudent(null)}
                    className="inline-flex h-9 items-center rounded-xl border border-zinc-700 px-2.5 text-xs font-semibold text-zinc-300 hover:bg-zinc-800"
                  >
                    Ẩn
                  </button>
                </div>
              </div>
            )}

            {/* Nhãn thông tin câu hỏi */}
            {currentQuestion && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-xl bg-teal-500 px-3.5 py-1 text-sm font-extrabold text-zinc-950">
                      Câu {currentIndex + 1} / {questions.length}
                    </span>
                    <span className="rounded-lg bg-zinc-800 px-3 py-1 text-xs font-semibold text-teal-300">
                      {QUESTION_TYPE_LABELS[currentQuestion.question_type].short}
                    </span>
                    <span className="rounded-lg bg-zinc-800 px-3 py-1 text-xs font-semibold text-zinc-300">
                      {levelLabels[currentQuestion.cognitive_level].full}
                    </span>
                    <span className="rounded-lg bg-orange-500/20 px-3 py-1 text-xs font-semibold text-orange-300">
                      {formatScoreVi(currentQuestion.points)} điểm
                    </span>
                    {currentQuestion.topic && (
                      <span className="text-xs font-medium text-zinc-400">
                        · {currentQuestion.topic}
                      </span>
                    )}
                  </div>
                </div>

                {/* Nội dung đề bài */}
                <div
                  className={`mt-6 font-semibold tracking-tight text-white ${stemTextClass}`}
                >
                  <MathText text={currentQuestion.content} />
                </div>

                {/* Hình ảnh minh họa câu hỏi (nền trắng sắc nét trên Tivi) */}
                {questionImage.imageUrl && (
                  <figure className="mt-5 inline-block max-w-full rounded-2xl border border-zinc-700 bg-white p-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={questionImage.imageUrl}
                      alt={
                        questionImage.imageCaption ||
                        `Hình minh họa Câu ${currentIndex + 1}`
                      }
                      className="max-h-72 w-auto max-w-full rounded-lg object-contain"
                    />
                    {questionImage.imageCaption && (
                      <figcaption className="mt-2 text-center text-sm italic text-zinc-700">
                        {questionImage.imageCaption}
                      </figcaption>
                    )}
                  </figure>
                )}

                {/* 4 dạng câu hỏi tương tác trực tiếp */}
                {currentQuestion.question_type === "multiple_choice" &&
                  (() => {
                    const mc = normalizeAnswerData(
                      "multiple_choice",
                      currentQuestion.answer_data
                    ) as MultipleChoiceAnswerData;
                    return (
                      <div className="mt-7 grid gap-4 sm:grid-cols-2">
                        {OPTION_LETTERS.map((letter, idx) => {
                          const isCorrect = mc.correctIndex === idx;
                          const isPicked = selectedMcIdx === idx;
                          const showAsCorrect =
                            (revealed && isCorrect) ||
                            (isPicked && isCorrect);
                          const showAsWrong = isPicked && !isCorrect;
                          const dimmed = revealed && !isCorrect && !isPicked;

                          return (
                            <button
                              key={letter}
                              type="button"
                              onClick={() =>
                                handleSelectMcOption(idx, mc.correctIndex)
                              }
                              className={`flex items-start gap-4 rounded-2xl border-2 p-4 text-left transition sm:p-5 ${
                                showAsCorrect
                                  ? "border-emerald-400 bg-emerald-500/25 shadow-[0_0_25px_rgba(16,185,129,0.25)]"
                                  : showAsWrong
                                    ? "border-red-400 bg-red-500/20"
                                    : dimmed
                                      ? "border-zinc-800 bg-zinc-900/40 opacity-45"
                                      : MC_OPTION_STYLES[idx].idle
                              }`}
                            >
                              <span
                                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg font-black ${
                                  showAsCorrect
                                    ? "bg-emerald-400 text-zinc-950"
                                    : showAsWrong
                                      ? "bg-red-500 text-white"
                                      : MC_OPTION_STYLES[idx].badge
                                }`}
                              >
                                {letter}
                              </span>
                              <span
                                className={`min-w-0 flex-1 pt-1 font-semibold text-white ${optionTextClass}`}
                              >
                                <MathText text={mc.options[idx]} />
                              </span>
                              {showAsCorrect && (
                                <CheckCircle2 className="mt-1 h-7 w-7 shrink-0 text-emerald-300" />
                              )}
                              {showAsWrong && (
                                <XCircle className="mt-1 h-7 w-7 shrink-0 text-red-300" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })()}

                {currentQuestion.question_type === "true_false_4" &&
                  (() => {
                    const tf = normalizeAnswerData(
                      "true_false_4",
                      currentQuestion.answer_data
                    ) as TrueFalse4AnswerData;
                    return (
                      <ul className="mt-7 space-y-3">
                        {STATEMENT_LETTERS.map((letter, idx) => {
                          const st = tf.statements[idx];
                          return (
                            <li
                              key={letter}
                              className={`flex items-center justify-between gap-4 rounded-2xl border px-5 py-4 transition ${
                                revealed
                                  ? st.isTrue
                                    ? "border-emerald-400/60 bg-emerald-500/15"
                                    : "border-orange-400/60 bg-orange-500/15"
                                  : "border-zinc-700/80 bg-zinc-800/60"
                              }`}
                            >
                              <div
                                className={`flex items-start gap-3 font-medium text-white ${optionTextClass}`}
                              >
                                <span className="font-extrabold text-teal-300">
                                  {letter})
                                </span>
                                <MathText text={st.text} />
                              </div>
                              {revealed ? (
                                <span
                                  className={`shrink-0 rounded-full px-4 py-1 text-sm font-black uppercase ${
                                    st.isTrue
                                      ? "bg-emerald-400 text-zinc-950"
                                      : "bg-orange-400 text-zinc-950"
                                  }`}
                                >
                                  {st.isTrue ? "Đúng" : "Sai"}
                                </span>
                              ) : (
                                <span className="shrink-0 rounded-full border border-zinc-600 px-3 py-1 text-xs font-semibold text-zinc-400">
                                  Đúng / Sai ?
                                </span>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    );
                  })()}

                {currentQuestion.question_type === "short_answer" &&
                  (() => {
                    const sa = normalizeAnswerData(
                      "short_answer",
                      currentQuestion.answer_data
                    ) as ShortAnswerData;
                    return (
                      <div className="mt-7">
                        {revealed ? (
                          <div className="rounded-2xl border-2 border-emerald-400 bg-emerald-500/15 p-6">
                            <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                              Đáp án chính xác
                            </p>
                            <p className="mt-2 text-3xl font-extrabold text-white">
                              <MathText text={sa.answer} />
                            </p>
                            {sa.acceptVariants.length > 0 && (
                              <p className="mt-2 text-sm text-emerald-200">
                                Chấp nhận thêm: {sa.acceptVariants.join(" · ")}
                              </p>
                            )}
                          </div>
                        ) : (
                          <div className="rounded-2xl border border-dashed border-zinc-700 bg-zinc-950/50 p-6 text-center text-sm text-zinc-400">
                            Đáp án đang được ẩn. Bấm{" "}
                            <strong className="text-white">
                              Hiện đáp án (Space)
                            </strong>{" "}
                            sau khi học sinh trả lời.
                          </div>
                        )}
                      </div>
                    );
                  })()}

                {currentQuestion.question_type === "essay" &&
                  (() => {
                    const essay = normalizeAnswerData(
                      "essay",
                      currentQuestion.answer_data
                    ) as EssayAnswerData;
                    return (
                      <div className="mt-7">
                        {revealed ? (
                          <div className="rounded-2xl border border-teal-400/50 bg-teal-500/10 p-6">
                            <p className="text-xs font-bold uppercase tracking-wider text-teal-300">
                              Hướng dẫn chấm / Biểu điểm
                            </p>
                            <div
                              className={`mt-2 leading-relaxed text-zinc-100 ${optionTextClass}`}
                            >
                              <MathText
                                text={
                                  essay.rubric ||
                                  "Chưa nhập hướng dẫn chấm chi tiết."
                                }
                              />
                            </div>
                          </div>
                        ) : (
                          <div className="rounded-2xl border border-dashed border-zinc-700 bg-zinc-950/50 p-6 text-center text-sm text-zinc-400">
                            Câu tự luận — bấm{" "}
                            <strong className="text-white">
                              Hiện hướng dẫn chấm (Space)
                            </strong>{" "}
                            để chiếu biểu điểm chữa bài.
                          </div>
                        )}
                      </div>
                    );
                  })()}

                {/* Lời giải chi tiết (hiện khi mở đáp án) */}
                {revealed && currentQuestion.explanation && (
                  <div className="mt-5 rounded-2xl border border-zinc-700 bg-zinc-950/70 px-5 py-4 text-base leading-relaxed text-zinc-200">
                    <p className="mb-1 text-xs font-bold uppercase tracking-wider text-amber-300">
                      Giải thích / Chữa bài
                    </p>
                    <MathText text={currentQuestion.explanation} />
                  </div>
                )}
              </>
            )}
          </div>

          {/* Thanh điều hướng dưới cùng của sân khấu */}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 pt-5">
            <button
              type="button"
              disabled={currentIndex <= 0}
              onClick={() => goToQuestion(currentIndex - 1)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800 px-4 text-sm font-bold text-white transition hover:bg-zinc-700 disabled:opacity-35"
            >
              <ChevronLeft className="h-5 w-5" />
              Câu trước
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setRevealed((prev) => !prev)}
                className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-5 text-sm font-extrabold transition ${
                  revealed
                    ? "border border-zinc-600 bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
                    : "bg-amber-400 text-zinc-950 hover:bg-amber-300"
                }`}
              >
                {revealed ? (
                  <>
                    <EyeOff className="h-4 w-4" />
                    Ẩn đáp án
                  </>
                ) : (
                  <>
                    <Eye className="h-4 w-4" />
                    {currentQuestion?.question_type === "essay"
                      ? "Hiện hướng dẫn chấm"
                      : "Hiện đáp án"}
                  </>
                )}
              </button>

              {/* Thanh chấm tiến độ chọn nhanh câu */}
              <div className="hidden max-w-md flex-wrap items-center justify-center gap-1.5 xl:flex">
                {questions.map((q, idx) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => goToQuestion(idx)}
                    aria-label={`Chuyển đến câu ${idx + 1}`}
                    className={`flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold transition ${
                      idx === currentIndex
                        ? "bg-teal-400 text-zinc-950"
                        : "bg-zinc-800 text-zinc-400 hover:bg-zinc-700 hover:text-white"
                    }`}
                  >
                    {idx + 1}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                if (currentIndex >= questions.length - 1) {
                  setShowSummary(true);
                } else {
                  goToQuestion(currentIndex + 1);
                }
              }}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-teal-500 px-5 text-sm font-extrabold text-zinc-950 transition hover:bg-teal-400"
            >
              {currentIndex >= questions.length - 1 ? (
                <>
                  <Trophy className="h-4 w-4" />
                  Tổng kết tiết
                </>
              ) : (
                <>
                  Câu tiếp theo
                  <ChevronRight className="h-5 w-5" />
                </>
              )}
            </button>
          </div>
        </section>

        {/* Cột Phải: Bảng điểm Chia đội theo Tổ */}
        {showScoreboard && (
          <aside className="w-full rounded-3xl border border-zinc-800 bg-zinc-900/90 p-5 lg:w-80">
            <div className="flex items-center justify-between gap-2 border-b border-zinc-800 pb-3.5">
              <div>
                <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-400">
                  <Trophy className="h-3.5 w-3.5" />
                  Thi đua theo Tổ / Đội
                </p>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Bấm +1 / +2 để cộng điểm trực tiếp
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTeamScores({})}
                title="Đặt lại điểm tất cả các đội về 0"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-700 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>

            <ul className="mt-4 space-y-3">
              {standings.map((team) => {
                const palette = TEAM_COLOR_CLASSES[team.colorIndex];
                const isLeader = team.rank === 1 && team.score > 0;
                return (
                  <li
                    key={team.name}
                    className={`rounded-2xl border p-3.5 transition ${palette.bg} ${palette.border}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {isLeader && (
                            <Crown className="h-4 w-4 shrink-0 text-amber-300" />
                          )}
                          <span className="truncate text-base font-extrabold text-white">
                            {team.name}
                          </span>
                        </div>
                        {team.memberCount > 0 && (
                          <p className="text-[11px] text-zinc-300/80">
                            {team.memberCount} học sinh
                          </p>
                        )}
                      </div>
                      <span
                        className={`text-3xl font-black tabular-nums ${palette.accent}`}
                      >
                        {team.score}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleTeamDelta(team.name, -1)}
                        aria-label={`Trừ 1 điểm cho ${team.name}`}
                        className="inline-flex h-8 flex-1 items-center justify-center rounded-lg border border-zinc-700/80 bg-zinc-900/70 text-xs font-bold text-zinc-300 hover:bg-zinc-800"
                      >
                        <Minus className="h-3.5 w-3.5" />1
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTeamDelta(team.name, 1)}
                        aria-label={`Cộng 1 điểm cho ${team.name}`}
                        className="inline-flex h-8 flex-1 items-center justify-center rounded-lg bg-white/15 text-xs font-extrabold text-white hover:bg-white/25"
                      >
                        <Plus className="h-3.5 w-3.5" />1
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTeamDelta(team.name, 2)}
                        aria-label={`Cộng 2 điểm cho ${team.name}`}
                        className="inline-flex h-8 flex-1 items-center justify-center rounded-lg bg-amber-400 text-xs font-extrabold text-zinc-950 hover:bg-amber-300"
                      >
                        +2
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="mt-5 rounded-2xl border border-zinc-800 bg-zinc-950/60 p-3.5 text-[11px] leading-5 text-zinc-400">
              <p className="font-bold text-zinc-300">Phím tắt nhanh trên lớp:</p>
              <p className="mt-1">
                <kbd className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-200">
                  ←
                </kbd>{" "}
                <kbd className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-200">
                  →
                </kbd>{" "}
                Đổi câu ·{" "}
                <kbd className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-200">
                  Space
                </kbd>{" "}
                Đáp án ·{" "}
                <kbd className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-200">
                  W
                </kbd>{" "}
                Vòng quay ·{" "}
                <kbd className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-200">
                  F
                </kbd>{" "}
                Toàn màn hình
              </p>
            </div>
          </aside>
        )}
      </main>

      {/* Modal Vòng quay may mắn */}
      {showWheel && (
        <LuckyWheelModal
          students={activeStudents}
          calledIds={calledIds}
          excludeCalled={excludeCalled}
          soundEnabled={soundEnabled}
          canPersistStars={isUsingRealClassStudents}
          onToggleExcludeCalled={setExcludeCalled}
          onResetCalled={() => setCalledIds(new Set())}
          onSelectWinner={(student) => {
            setActiveStudent(student);
            setCalledIds((prev) => {
              const next = new Set(prev);
              next.add(student.id);
              return next;
            });
          }}
          onAwardStudent={handleAwardStudent}
          onClose={() => setShowWheel(false)}
        />
      )}

      {/* Modal Tổng kết Vinh danh cuối tiết */}
      {showSummary && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="tv-summary-title"
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-zinc-950/85 p-4 backdrop-blur-sm"
        >
          <div className="my-auto w-full max-w-2xl rounded-3xl border border-amber-400/40 bg-zinc-900 p-6 text-white shadow-2xl sm:p-8">
            <div className="text-center">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-300">
                <Trophy className="h-8 w-8" />
              </span>
              <h2
                id="tv-summary-title"
                className="mt-3 text-2xl font-extrabold tracking-tight"
              >
                Tổng kết &amp; Vinh danh tiết ôn tập
              </h2>
              <p className="mt-1 text-sm text-zinc-400">{exam.title}</p>
            </div>

            <div className="mt-6 space-y-2.5">
              {standings.map((team) => (
                <div
                  key={team.name}
                  className={`flex items-center justify-between rounded-2xl border px-4 py-3 ${
                    team.rank === 1 && team.score > 0
                      ? "border-amber-400 bg-amber-400/15"
                      : "border-zinc-800 bg-zinc-950/60"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`flex h-8 w-8 items-center justify-center rounded-xl text-sm font-black ${
                        team.rank === 1 && team.score > 0
                          ? "bg-amber-400 text-zinc-950"
                          : "bg-zinc-800 text-zinc-300"
                      }`}
                    >
                      #{team.rank}
                    </span>
                    <span className="text-base font-bold">{team.name}</span>
                  </div>
                  <span className="text-xl font-black text-amber-300">
                    {team.score} điểm
                  </span>
                </div>
              ))}
            </div>

            {topStudentsInSession.length > 0 && (
              <div className="mt-6 rounded-2xl border border-zinc-800 bg-zinc-950/60 p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-teal-300">
                  Học sinh tích cực trong tiết học
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {topStudentsInSession.map((st) => (
                    <span
                      key={st.name}
                      className="inline-flex items-center gap-1.5 rounded-full border border-teal-500/40 bg-teal-500/15 px-3 py-1 text-xs font-bold text-teal-100"
                    >
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                      {st.name} (+{st.stars})
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setShowSummary(false)}
                className="inline-flex min-h-11 items-center rounded-xl border border-zinc-700 bg-zinc-800 px-5 text-sm font-bold text-white hover:bg-zinc-700"
              >
                Quay lại câu hỏi
              </button>
              <Link
                href={`/exams/${exam.id}`}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-teal-500 px-5 text-sm font-extrabold text-zinc-950 hover:bg-teal-400"
              >
                <ArrowLeft className="h-4 w-4" />
                Về Ngân hàng câu hỏi
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

