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
  applyTeamAssignmentsToStudents,
  applyTeamScoreDelta,
  autoDistributeStudentsToTeams,
  buildFallbackNumberedStudents,
  buildInitialTeamAssignments,
  buildTeamRosters,
  extractInitialTeamNames,
  hasClassPreassignedTeams,
  rankTeamStandings,
  renameTeamInState,
  type TeamAssignmentMap,
  type TvClassRecord,
  type TvStudentRecord,
} from "@/lib/play/tvSession";
import { MathText } from "@/components/exams/MathText";
import { LuckyWheelModal } from "./LuckyWheelPanel";
import { TeamAssignmentModal } from "./TeamAssignmentModal";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Crown,
  Dices,
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  Minus,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Shuffle,
  Sparkles,
  Star,
  Trophy,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
  XCircle,
  ZoomIn,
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

/** 4 màu & hình học đặc trưng chuẩn sân khấu Kahoot (Đỏ Tam giác, Xanh Thoi, Vàng Tròn, Lục Vuông). */
const KAHOOT_OPTION_THEMES = [
  {
    bg: "bg-[#e21b3c] hover:bg-[#eb2647]",
    border: "border-b-4 border-[#a5112a]",
    shape: "triangle" as const,
  },
  {
    bg: "bg-[#1368ce] hover:bg-[#1974e0]",
    border: "border-b-4 border-[#0c4a96]",
    shape: "diamond" as const,
  },
  {
    bg: "bg-[#d89e00] hover:bg-[#e5a800]",
    border: "border-b-4 border-[#9f7400]",
    shape: "circle" as const,
  },
  {
    bg: "bg-[#26890c] hover:bg-[#2c9c0e]",
    border: "border-b-4 border-[#195e07]",
    shape: "square" as const,
  },
] as const;

const TIMER_PRESETS = [15, 30, 45, 60] as const;

type FontScale = "normal" | "large" | "xlarge";

const CONFETTI_PIECES = Array.from({ length: 28 }, (_, idx) => ({
  id: idx,
  leftPct: (idx * 3.6 + (idx % 3) * 1.4) % 98,
  color: ["#facc15", "#ef4444", "#3b82f6", "#22c55e", "#f97316", "#ec4899"][
    idx % 6
  ],
  driftPx: ((idx % 2 === 0 ? 1 : -1) * (25 + (idx % 5) * 22)),
  rotDeg: (idx % 2 === 0 ? 1 : -1) * (360 + (idx % 4) * 140),
  durationSec: 1.7 + (idx % 5) * 0.28,
  delaySec: (idx % 7) * 0.06,
  sizePx: 8 + (idx % 3) * 4,
}));

function KahootShapeIcon({
  shape,
  className = "h-6 w-6",
}: {
  shape: "triangle" | "diamond" | "circle" | "square";
  className?: string;
}) {
  if (shape === "triangle") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
        <polygon points="12,3 22,20 2,20" fill="currentColor" />
      </svg>
    );
  }
  if (shape === "diamond") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
        <polygon points="12,2 22,12 12,22 2,12" fill="currentColor" />
      </svg>
    );
  }
  if (shape === "circle") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
        <circle cx="12" cy="12" r="9.5" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <rect x="3.5" y="3.5" width="17" height="17" rx="2.5" fill="currentColor" />
    </svg>
  );
}

function playSoundSequence(
  notes: Array<{ freq: number; delayMs: number; durationMs: number; type?: OscillatorType; volume?: number }>
) {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const maxEnd = Math.max(
      ...notes.map((n) => n.delayMs + n.durationMs),
      200
    );
    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const startAt = ctx.currentTime + note.delayMs / 1000;
      const endAt = startAt + note.durationMs / 1000;
      osc.type = note.type ?? "triangle";
      osc.frequency.setValueAtTime(note.freq, startAt);
      gain.gain.setValueAtTime(note.volume ?? 0.08, startAt);
      gain.gain.exponentialRampToValueAtTime(0.0001, endAt);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startAt);
      osc.stop(endAt);
    }
    setTimeout(() => void ctx.close(), maxEnd + 120);
  } catch {
    // Bỏ qua nếu trình duyệt chặn audio autoplay
  }
}

function ConfettiBurst({ burstKey }: { burstKey: number }) {
  if (burstKey <= 0) return null;
  return (
    <div
      key={burstKey}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 overflow-hidden"
    >
      {CONFETTI_PIECES.map((piece) => (
        <span
          key={piece.id}
          className="kahoot-confetti-piece absolute top-0 rounded-xs"
          style={
            {
              left: `${piece.leftPct}%`,
              width: `${piece.sizePx}px`,
              height: `${Math.round(piece.sizePx * 1.4)}px`,
              backgroundColor: piece.color,
              "--confetti-drift": `${piece.driftPx}px`,
              "--confetti-rot": `${piece.rotDeg}deg`,
              "--confetti-dur": `${piece.durationSec}s`,
              "--confetti-delay": `${piece.delaySec}s`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

const FIREWORK_CLUSTERS = [
  { id: "fw-left", left: "14%", top: "20%", delay: 0.15, colors: ["#facc15", "#f97316", "#fde047"] },
  { id: "fw-right", left: "86%", top: "18%", delay: 0.85, colors: ["#38bdf8", "#a855f7", "#f472b6"] },
  { id: "fw-top", left: "50%", top: "11%", delay: 1.4, colors: ["#34d399", "#facc15", "#fb7185"] },
] as const;

const FIREWORK_SPARK_ANGLES = Array.from({ length: 12 }, (_, i) => i * 30);

/** Nền pháo hoa nổ liên tiếp + mưa pháo giấy liên tục cho lễ Bục Vinh Danh. */
function PodiumCelebrationBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* Mưa pháo giấy rơi liên tục */}
      {CONFETTI_PIECES.map((piece) => (
        <span
          key={`loop-${piece.id}`}
          className="kahoot-confetti-loop absolute top-0 rounded-xs"
          style={
            {
              left: `${piece.leftPct}%`,
              width: `${piece.sizePx}px`,
              height: `${Math.round(piece.sizePx * 1.45)}px`,
              backgroundColor: piece.color,
              "--confetti-drift": `${piece.driftPx}px`,
              "--confetti-rot": `${piece.rotDeg}deg`,
              "--confetti-dur": `${2.8 + (piece.id % 5) * 0.55}s`,
              "--confetti-delay": `${(piece.id % 9) * 0.35}s`,
            } as React.CSSProperties
          }
        />
      ))}

      {/* 3 cụm pháo hoa nổ tỏa tròn 12 tia */}
      {FIREWORK_CLUSTERS.map((cluster) => (
        <div
          key={cluster.id}
          className="absolute h-0 w-0"
          style={{ left: cluster.left, top: cluster.top }}
        >
          {FIREWORK_SPARK_ANGLES.map((angle, idx) => (
            <span
              key={angle}
              className="kahoot-firework-spark absolute -top-1.5 -left-1 h-4 w-2 rounded-full shadow-[0_0_10px_currentColor]"
              style={
                {
                  backgroundColor: cluster.colors[idx % cluster.colors.length],
                  color: cluster.colors[idx % cluster.colors.length],
                  "--fw-angle": `${angle}deg`,
                  "--fw-delay": `${cluster.delay}s`,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      ))}
    </div>
  );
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

  // Chọn lớp cho Vòng quay & Chia đội theo Tổ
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

  // Trạng thái trình chiếu câu hỏi (ghi nhớ từng câu trong phiên để quay lại vẫn thấy đã giải)
  const [currentIndex, setCurrentIndex] = useState(0);
  const [questionProgress, setQuestionProgress] = useState<
    Record<
      string,
      { revealed: boolean; selectedMcIdx: number | null; completed: boolean }
    >
  >({});
  const [fontScale, setFontScale] = useState<FontScale>("large");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [zoomedImageUrl, setZoomedImageUrl] = useState<string | null>(null);
  const [confettiBurstKey, setConfettiBurstKey] = useState(0);

  // Bảng điểm Tổ & Vòng quay may mắn
  const [showScoreboard, setShowScoreboard] = useState(true);
  const [showWheel, setShowWheel] = useState(false);
  const [showTeamModal, setShowTeamModal] = useState(false);
  const [teamModalFocus, setTeamModalFocus] = useState<string | null>(null);
  const [expandedTeams, setExpandedTeams] = useState<Record<string, boolean>>(
    {}
  );
  const [renamingTeam, setRenamingTeam] = useState<string | null>(null);
  const [renamingDraft, setRenamingDraft] = useState("");
  const [showSummary, setShowSummary] = useState(false);
  const [excludeCalled, setExcludeCalled] = useState(true);
  const [calledIds, setCalledIds] = useState<Set<string>>(() => new Set());
  const [activeStudentId, setActiveStudentId] = useState<string | null>(null);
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

  // Danh sách học sinh gốc của lớp đang chọn (chưa áp dụng chỉnh đội tạm)
  const rawStudents = useMemo(() => {
    if (selectedClassId !== "fallback") {
      const real = studentsByClass[selectedClassId] ?? [];
      if (real.length > 0) return real;
    }
    return buildFallbackNumberedStudents(fallbackStudentCount);
  }, [selectedClassId, studentsByClass, fallbackStudentCount]);

  const isUsingRealClassStudents =
    selectedClassId !== "fallback" &&
    (studentsByClass[selectedClassId]?.length ?? 0) > 0;

  const hasPreassignedTeams = useMemo(
    () => hasClassPreassignedTeams(rawStudents),
    [rawStudents]
  );

  // Lưu cấu hình tên đội & gán học sinh tách riêng theo từng lớp đang chọn
  const [teamNamesByClass, setTeamNamesByClass] = useState<
    Record<string, string[]>
  >({});
  const [assignmentsByClass, setAssignmentsByClass] = useState<
    Record<string, TeamAssignmentMap>
  >({});

  const currentTeamNames = useMemo(
    () =>
      teamNamesByClass[selectedClassId] ??
      extractInitialTeamNames(rawStudents, 4),
    [teamNamesByClass, selectedClassId, rawStudents]
  );

  // Lớp có chia Tổ -> tự động map sẵn từ team_name; lớp chưa chia Tổ -> rỗng chờ giáo viên chia hoặc bấm Chia đều
  const currentAssignments = useMemo(
    () =>
      assignmentsByClass[selectedClassId] ??
      buildInitialTeamAssignments(rawStudents),
    [assignmentsByClass, selectedClassId, rawStudents]
  );

  const activeStudents = useMemo(
    () => applyTeamAssignmentsToStudents(rawStudents, currentAssignments),
    [rawStudents, currentAssignments]
  );

  const { rosters: teamRosters, unassigned: unassignedStudents } = useMemo(
    () => buildTeamRosters(rawStudents, currentTeamNames, currentAssignments),
    [rawStudents, currentTeamNames, currentAssignments]
  );

  const standings = useMemo(
    () => rankTeamStandings(teamRosters, teamScores),
    [teamRosters, teamScores]
  );

  const activeStudent = useMemo(
    () =>
      activeStudentId
        ? activeStudents.find((st) => st.id === activeStudentId) ?? null
        : null,
    [activeStudentId, activeStudents]
  );

  const selectedClassLabel = useMemo(() => {
    if (selectedClassId === "fallback") {
      return `Danh sách số 1–${fallbackStudentCount}`;
    }
    const found = classes.find((cls) => cls.id === selectedClassId);
    return found ? `Lớp ${found.name}` : "Lớp học";
  }, [selectedClassId, fallbackStudentCount, classes]);

  const currentQuestion = questions[currentIndex] ?? null;
  const currentProgress = currentQuestion
    ? questionProgress[currentQuestion.id] ?? {
        revealed: false,
        selectedMcIdx: null,
        completed: false,
      }
    : { revealed: false, selectedMcIdx: null, completed: false };
  const revealed = currentProgress.revealed;
  const selectedMcIdx = currentProgress.selectedMcIdx;
  const isCurrentCompleted = currentProgress.completed;

  const completedCount = useMemo(
    () =>
      questions.reduce(
        (sum, q) => sum + (questionProgress[q.id]?.completed ? 1 : 0),
        0
      ),
    [questions, questionProgress]
  );

  const triggerConfetti = useCallback(() => {
    setConfettiBurstKey((prev) => prev + 1);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 2600);
    return () => clearTimeout(t);
  }, [toastMsg]);

  // Đồng hồ đếm ngược kiểu Kahoot (5 giây cuối kêu nhịp nhanh + rung)
  useEffect(() => {
    if (!timerRunning) return;
    const interval = setInterval(() => {
      setTimerLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          if (soundEnabled) {
            playSoundSequence([
              { freq: 330, delayMs: 0, durationMs: 180, type: "sawtooth", volume: 0.08 },
              { freq: 247, delayMs: 160, durationMs: 360, type: "sawtooth", volume: 0.09 },
            ]);
          }
          return 0;
        }
        if (prev <= 6 && soundEnabled) {
          playSoundSequence([
            { freq: prev <= 3 ? 880 : 660, delayMs: 0, durationMs: 90, type: "sine", volume: 0.07 },
          ]);
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [timerRunning, soundEnabled]);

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
      setZoomedImageUrl(null);
      setTimerRunning(false);
      setTimerLeft(timerDuration);
      if (soundEnabled) {
        playSoundSequence([
          { freq: 440, delayMs: 0, durationMs: 90, volume: 0.05 },
          { freq: 587, delayMs: 85, durationMs: 130, volume: 0.06 },
        ]);
      }
    },
    [questions.length, timerDuration, soundEnabled]
  );

  const toggleRevealAnswer = useCallback(() => {
    if (!currentQuestion) return;
    const nextRevealed = !revealed;
    setQuestionProgress((prev) => {
      const prevEntry = prev[currentQuestion.id] ?? {
        revealed: false,
        selectedMcIdx: null,
        completed: false,
      };
      return {
        ...prev,
        [currentQuestion.id]: nextRevealed
          ? { ...prevEntry, revealed: true, completed: true }
          : { revealed: false, selectedMcIdx: null, completed: false },
      };
    });

    if (nextRevealed) {
      setTimerRunning(false);
      triggerConfetti();
      if (soundEnabled) {
        playSoundSequence([
          { freq: 523, delayMs: 0, durationMs: 110, volume: 0.07 },
          { freq: 659, delayMs: 95, durationMs: 110, volume: 0.08 },
          { freq: 784, delayMs: 190, durationMs: 220, volume: 0.09 },
        ]);
      }
    } else {
      setTimerLeft(timerDuration);
    }
  }, [currentQuestion, revealed, soundEnabled, timerDuration, triggerConfetti]);

  const playVictoryFanfare = useCallback(() => {
    triggerConfetti();
    if (soundEnabled) {
      playSoundSequence([
        // Nhịp trống mở màn cho Hạng 3 -> Hạng 2 -> Quán quân #1
        { freq: 392, delayMs: 0, durationMs: 110, volume: 0.07 },
        { freq: 523, delayMs: 140, durationMs: 120, volume: 0.08 },
        { freq: 659, delayMs: 280, durationMs: 130, volume: 0.08 },
        { freq: 784, delayMs: 440, durationMs: 160, volume: 0.09 },
        { freq: 659, delayMs: 620, durationMs: 110, volume: 0.08 },
        { freq: 1046, delayMs: 760, durationMs: 420, volume: 0.11 },
      ]);
    }
  }, [soundEnabled, triggerConfetti]);

  const openSummaryPodium = useCallback(() => {
    setShowSummary(true);
    playVictoryFanfare();
  }, [playVictoryFanfare]);

  const toggleFullscreen = useCallback(async () => {
    if (typeof document === "undefined") return;
    try {
      if (!document.fullscreenElement) {
        await (rootRef.current ?? document.documentElement).requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Bỏ qua nếu trình duyệt chặn fullscreen
    }
  }, []);

  // Phím tắt cho giáo viên dùng điều khiển / bàn phím không dây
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

      if (zoomedImageUrl) {
        if (e.key === "Escape") setZoomedImageUrl(null);
        return;
      }

      if (showWheel || showSummary || showTeamModal) {
        if (e.key === "Escape") {
          setShowWheel(false);
          setShowSummary(false);
          setShowTeamModal(false);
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
        toggleRevealAnswer();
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
  }, [
    currentIndex,
    goToQuestion,
    showSummary,
    showTeamModal,
    showWheel,
    toggleFullscreen,
    toggleRevealAnswer,
    zoomedImageUrl,
  ]);

  function handleChangeClass(nextClassId: string) {
    setSelectedClassId(nextClassId);
    setCalledIds(new Set());
    setActiveStudentId(null);
    setTeamScores({});
    setExpandedTeams({});
    setQuestionProgress({});
  }

  function handleUpdateTeamNames(nextNames: string[]) {
    setTeamNamesByClass((prev) => ({
      ...prev,
      [selectedClassId]: nextNames,
    }));
  }

  function handleUpdateAssignments(nextAssignments: TeamAssignmentMap) {
    setAssignmentsByClass((prev) => ({
      ...prev,
      [selectedClassId]: nextAssignments,
    }));
  }

  function handleRenameTeam(oldName: string, newName: string): string | null {
    const res = renameTeamInState({
      teamNames: currentTeamNames,
      assignments: currentAssignments,
      scores: teamScores,
      oldName,
      newName,
    });
    if (!res.ok) {
      if (res.error) showToast(res.error);
      return res.error ?? "Không đổi được tên đội.";
    }
    handleUpdateTeamNames(res.teamNames);
    handleUpdateAssignments(res.assignments);
    setTeamScores(res.scores);
    if (expandedTeams[oldName]) {
      setExpandedTeams((prev) => {
        const copy = { ...prev };
        const trimmed = newName.trim();
        delete copy[oldName];
        copy[trimmed] = true;
        return copy;
      });
    }
    if (oldName !== newName.trim()) {
      showToast(`Đã đổi tên "${oldName}" thành "${newName.trim()}".`);
    }
    return null;
  }

  function handleRestoreClassTeams() {
    setTeamNamesByClass((prev) => {
      const copy = { ...prev };
      delete copy[selectedClassId];
      return copy;
    });
    setAssignmentsByClass((prev) => {
      const copy = { ...prev };
      delete copy[selectedClassId];
      return copy;
    });
    showToast("Đã khôi phục phân chia tự động theo Tổ gốc của lớp.");
  }

  function handleQuickAutoSplit() {
    const next = autoDistributeStudentsToTeams(
      rawStudents,
      currentTeamNames,
      currentAssignments,
      unassignedStudents.length > 0 ? "unassigned" : "all"
    );
    handleUpdateAssignments(next);
    showToast(
      `Đã tự động chia đều ${rawStudents.length} học sinh vào ${currentTeamNames.length} đội!`
    );
  }

  function handleTeamDelta(teamName: string, delta: number) {
    setTeamScores((prev) => applyTeamScoreDelta(prev, teamName, delta));
    if (soundEnabled && delta > 0) {
      playSoundSequence([
        { freq: 659, delayMs: 0, durationMs: 90, volume: 0.06 },
        { freq: 880, delayMs: 80, durationMs: 140, volume: 0.07 },
      ]);
    }
  }

  async function handleAwardStudent(student: TvStudentRecord, stars: number) {
    const teamName =
      currentAssignments[student.id]?.trim() || student.team_name?.trim() || "";
    if (teamName && teamRosters.some((t) => t.name === teamName)) {
      setTeamScores((prev) => applyTeamScoreDelta(prev, teamName, stars));
    }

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

    triggerConfetti();
    if (soundEnabled) {
      playSoundSequence([
        { freq: 659, delayMs: 0, durationMs: 100, volume: 0.08 },
        { freq: 880, delayMs: 90, durationMs: 110, volume: 0.08 },
        { freq: 1046, delayMs: 180, durationMs: 220, volume: 0.09 },
      ]);
    }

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
    if (!currentQuestion) return;
    const isCorrect = idx === correctIndex;
    setQuestionProgress((prev) => {
      const prevEntry = prev[currentQuestion.id] ?? {
        revealed: false,
        selectedMcIdx: null,
        completed: false,
      };
      return {
        ...prev,
        [currentQuestion.id]: {
          selectedMcIdx: idx,
          revealed: isCorrect ? true : prevEntry.revealed,
          completed: isCorrect ? true : prevEntry.completed,
        },
      };
    });

    if (isCorrect) {
      setTimerRunning(false);
      triggerConfetti();
      if (soundEnabled) {
        playSoundSequence([
          { freq: 523, delayMs: 0, durationMs: 100, volume: 0.08 },
          { freq: 659, delayMs: 90, durationMs: 100, volume: 0.08 },
          { freq: 784, delayMs: 180, durationMs: 240, volume: 0.1 },
        ]);
      }
    } else if (soundEnabled) {
      playSoundSequence([
        { freq: 240, delayMs: 0, durationMs: 140, type: "sawtooth", volume: 0.07 },
        { freq: 185, delayMs: 120, durationMs: 220, type: "sawtooth", volume: 0.07 },
      ]);
    }
  }

  const stemTextClass =
    fontScale === "xlarge"
      ? "text-2xl leading-snug sm:text-4xl sm:leading-tight"
      : fontScale === "large"
        ? "text-xl leading-snug sm:text-3xl sm:leading-snug"
        : "text-lg leading-snug sm:text-2xl sm:leading-snug";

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

  // Tính toán vòng tròn đồng hồ SVG kiểu Kahoot
  const timerProgress =
    timerDuration > 0 ? Math.max(0, Math.min(1, timerLeft / timerDuration)) : 0;
  const ringRadius = 38;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - timerProgress);
  const isTimerUrgent = timerRunning && timerLeft > 0 && timerLeft <= 5;

  if (questions.length === 0) {
    return (
      <div className="tv-stage-bg flex min-h-screen flex-col items-center justify-center px-6 text-center text-white">
        <div className="max-w-md rounded-3xl border border-white/15 bg-zinc-950/75 p-8 shadow-2xl backdrop-blur-md">
          <Dices className="mx-auto h-12 w-12 text-teal-400" />
          <h1 className="mt-4 text-2xl font-bold">
            Đề thi này chưa có câu hỏi để trình chiếu
          </h1>
          <p className="mt-2 text-sm text-zinc-300">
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

  // Sắp xếp 3 vị trí bục vinh danh Kahoot: [Hạng 2 (trái), Hạng 1 (giữa), Hạng 3 (phải)]
  const podiumOrder = [standings[1], standings[0], standings[2]].filter(Boolean);

  return (
    <div
      ref={rootRef}
      className="tv-stage-bg flex min-h-screen flex-col text-white selection:bg-amber-400 selection:text-zinc-950"
    >
      <ConfettiBurst burstKey={confettiBurstKey} />

      {/* Thanh tiến độ thời gian chạy mượt sát mép trên giống Kahoot */}
      <div className="h-1.5 w-full bg-white/10">
        <div
          className={`h-full transition-[width,background-color] duration-700 ease-linear ${
            isTimerUrgent || timerLeft === 0
              ? "bg-[#e21b3c]"
              : "bg-gradient-to-r from-teal-400 via-sky-400 to-violet-400"
          }`}
          style={{ width: `${Math.round(timerProgress * 100)}%` }}
        />
      </div>

      {/* Thanh điều khiển trên cùng */}
      <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-2.5 border-b border-white/10 bg-[#130d29]/90 px-4 py-2.5 backdrop-blur-md sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href={`/exams/${exam.id}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white transition hover:bg-white/20"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Thoát chiếu
          </Link>

          <div className="min-w-0">
            <p className="truncate text-sm font-extrabold text-white sm:text-base">
              {exam.title}
            </p>
            <p className="truncate text-[11px] text-indigo-200/80">
              {[exam.subject, exam.grade].filter(Boolean).join(" · ") ||
                "Trình chiếu ôn tập trên lớp"}
            </p>
          </div>
        </div>

        {/* Bộ chọn lớp, Vòng quay, Điểm tổ, Cỡ chữ, Âm thanh & Toàn màn hình */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs">
            <Users className="h-3.5 w-3.5 shrink-0 text-teal-300" />
            <select
              aria-label="Chọn lớp cho vòng quay và bảng điểm tổ"
              value={selectedClassId}
              onChange={(e) => handleChangeClass(e.target.value)}
              className="bg-[#1b1236] font-semibold text-white outline-none"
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
                className="w-12 rounded-md border border-white/25 bg-[#130d29] px-1.5 py-0.5 text-center text-xs font-bold text-white outline-none"
              />
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowWheel(true)}
            title="Mở Vòng quay may mắn gọi tên học sinh (Phím W)"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border-b-2 border-teal-700 bg-teal-400 px-3.5 text-xs font-black text-zinc-950 shadow-sm transition hover:bg-teal-300 active:translate-y-0.5"
          >
            <Dices className="h-4 w-4" />
            Vòng quay gọi tên
          </button>

          <button
            type="button"
            onClick={() => setShowScoreboard((prev) => !prev)}
            title="Bật/tắt Bảng điểm thi đua theo Tổ (Phím T)"
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
              showScoreboard
                ? "border-amber-400/60 bg-amber-400/20 text-amber-200"
                : "border-white/15 bg-white/10 text-indigo-100 hover:bg-white/20"
            }`}
          >
            <Trophy className="h-3.5 w-3.5" />
            Điểm Tổ
          </button>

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
            className="inline-flex h-9 items-center rounded-xl border border-white/15 bg-white/10 px-2.5 text-xs font-bold text-white hover:bg-white/20"
          >
            {fontScale === "xlarge"
              ? "Chữ Rất lớn"
              : fontScale === "large"
                ? "Chữ Lớn"
                : "Chữ Vừa"}
          </button>

          <button
            type="button"
            onClick={() => setSoundEnabled((prev) => !prev)}
            aria-label={soundEnabled ? "Tắt âm thanh" : "Bật âm thanh"}
            title={soundEnabled ? "Đang bật âm thanh" : "Đang tắt âm thanh"}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white hover:bg-white/20"
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4 text-teal-300" />
            ) : (
              <VolumeX className="h-4 w-4 text-indigo-300/60" />
            )}
          </button>

          <button
            type="button"
            onClick={openSummaryPodium}
            title="Mở Bục Vinh Danh cuối tiết"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border-b-2 border-amber-700 bg-amber-400 px-3 text-xs font-black text-zinc-950 transition hover:bg-amber-300 active:translate-y-0.5"
          >
            <Crown className="h-3.5 w-3.5" />
            Vinh danh
          </button>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label={
              isFullscreen ? "Thoát toàn màn hình" : "Phóng toàn màn hình"
            }
            title="Toàn màn hình (Phím F)"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white hover:bg-white/20"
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
          className="fixed bottom-20 left-1/2 z-40 -translate-x-1/2 rounded-2xl border border-teal-300/60 bg-[#130d29]/95 px-5 py-2.5 text-sm font-bold text-teal-200 shadow-2xl"
        >
          {toastMsg}
        </div>
      )}

      {/* Khu vực sân khấu chính + Cột Bảng điểm Tổ */}
      <main className="mx-auto grid w-full max-w-[1720px] flex-1 gap-5 px-4 py-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_auto]">
        {/* Sân khấu trình chiếu kiểu Kahoot 3 tầng (Câu hỏi trắng ở trên -> Đồng hồ + Hình LỚN ở giữa -> 4 nút màu đậm bên dưới) */}
        <section
          key={currentQuestion?.id ?? currentIndex}
          className="flex min-w-0 flex-col justify-between gap-4 rounded-3xl border border-white/12 bg-black/25 p-4 shadow-2xl backdrop-blur-sm sm:p-6"
        >
          {/* Banner Học sinh đang trả lời (từ Vòng quay may mắn) */}
          {activeStudent && (
            <div className="kahoot-question-in flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-300/50 bg-teal-500/20 px-4 py-2.5 shadow-lg">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-400 font-black text-zinc-950">
                  <Dices className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-teal-200">
                    Đang mời trả lời
                  </p>
                  <p className="text-base font-black text-white sm:text-lg">
                    {activeStudent.full_name}
                    {activeStudent.team_name && (
                      <span className="ml-2 rounded-full bg-black/40 px-2.5 py-0.5 text-xs font-bold text-teal-200">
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
                  className="inline-flex h-9 items-center gap-1 rounded-xl border-b-2 border-teal-700 bg-teal-400 px-3 text-xs font-black text-zinc-950 hover:bg-teal-300"
                >
                  <Star className="h-3.5 w-3.5 fill-current" /> +1 sao
                </button>
                <button
                  type="button"
                  onClick={() => void handleAwardStudent(activeStudent, 2)}
                  className="inline-flex h-9 items-center gap-1 rounded-xl border-b-2 border-amber-700 bg-amber-400 px-3 text-xs font-black text-zinc-950 hover:bg-amber-300"
                >
                  <Star className="h-3.5 w-3.5 fill-current" /> +2 sao
                </button>
                <button
                  type="button"
                  onClick={() => setActiveStudentId(null)}
                  className="inline-flex h-9 items-center rounded-xl border border-white/20 px-2.5 text-xs font-semibold text-white/80 hover:bg-white/10"
                >
                  Ẩn
                </button>
              </div>
            </div>
          )}

          {currentQuestion && (
            <>
              {/* TẦNG 1: Thẻ Câu hỏi nền trắng tương phản cao căn giữa chuẩn Kahoot */}
              <div className="kahoot-question-in rounded-2xl bg-white px-5 py-4 text-center text-zinc-900 shadow-[0_12px_35px_rgba(0,0,0,0.35)] sm:px-8 sm:py-5">
                <div className="mb-2.5 flex flex-wrap items-center justify-center gap-2">
                  <span className="rounded-full bg-[#46178f] px-3.5 py-1 text-xs font-black text-white">
                    Câu {currentIndex + 1} / {questions.length}
                  </span>
                  {isCurrentCompleted && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-black text-emerald-800">
                      <Check className="h-3.5 w-3.5" />
                      Đã xong
                    </span>
                  )}
                  <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-teal-800">
                    {QUESTION_TYPE_LABELS[currentQuestion.question_type].short}
                  </span>
                  <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-bold text-zinc-700">
                    {levelLabels[currentQuestion.cognitive_level].full}
                  </span>
                  <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
                    {formatScoreVi(currentQuestion.points)} điểm
                  </span>
                  {currentQuestion.topic && (
                    <span className="text-xs font-semibold text-zinc-500">
                      · {currentQuestion.topic}
                    </span>
                  )}
                </div>

                <div className={`font-extrabold tracking-tight text-zinc-950 ${stemTextClass}`}>
                  <MathText text={currentQuestion.content} />
                </div>
              </div>

              {/* TẦNG 2: Trung tâm 3 cột kiểu Kahoot — Đồng hồ tròn trái | HÌNH ẢNH TO NẰM CHÍNH GIỮA | Phím điều khiển nhanh phải */}
              <div className="grid items-center gap-4 md:grid-cols-[120px_minmax(0,1fr)_120px] xl:grid-cols-[148px_minmax(0,1fr)_148px]">
                {/* Cột Trái: Đồng hồ tròn đếm ngược SVG kiểu Kahoot */}
                <div className="flex flex-row items-center justify-center gap-3 md:flex-col">
                  <button
                    type="button"
                    onClick={() => {
                      if (timerLeft === 0) setTimerLeft(timerDuration);
                      setTimerRunning((prev) => !prev);
                    }}
                    title={
                      timerRunning
                        ? "Bấm để tạm dừng đồng hồ"
                        : "Bấm để bắt đầu đếm ngược"
                    }
                    className={`group relative flex h-24 w-24 items-center justify-center rounded-full shadow-[0_8px_25px_rgba(0,0,0,0.4)] transition hover:scale-105 ${
                      isTimerUrgent
                        ? "kahoot-timer-urgent bg-[#e21b3c]"
                        : timerLeft === 0
                          ? "bg-[#991b1b]"
                          : "bg-[#46178f]"
                    }`}
                  >
                    <svg
                      viewBox="0 0 92 92"
                      aria-hidden="true"
                      className="absolute inset-0 h-full w-full -rotate-90"
                    >
                      <circle
                        cx="46"
                        cy="46"
                        r={ringRadius}
                        fill="none"
                        stroke="rgba(255,255,255,0.2)"
                        strokeWidth="6"
                      />
                      <circle
                        cx="46"
                        cy="46"
                        r={ringRadius}
                        fill="none"
                        stroke="#ffffff"
                        strokeWidth="6"
                        strokeLinecap="round"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={ringOffset}
                        className="transition-[stroke-dashoffset] duration-700 ease-linear"
                      />
                    </svg>
                    <div className="relative flex flex-col items-center">
                      <span className="font-mono text-3xl font-black leading-none text-white">
                        {timerLeft}
                      </span>
                      <span className="mt-0.5 inline-flex items-center gap-0.5 text-[10px] font-bold uppercase text-white/80">
                        {timerRunning ? (
                          <>
                            <Pause className="h-2.5 w-2.5" /> Dừng
                          </>
                        ) : (
                          <>
                            <Play className="h-2.5 w-2.5" /> Chạy
                          </>
                        )}
                      </span>
                    </div>
                  </button>

                  <div className="flex items-center gap-1">
                    {TIMER_PRESETS.map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => {
                          setTimerDuration(sec);
                          setTimerLeft(sec);
                          setTimerRunning(false);
                        }}
                        className={`rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                          timerDuration === sec
                            ? "bg-white text-[#46178f]"
                            : "bg-white/10 text-indigo-100 hover:bg-white/20"
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>

                {/* Cột Giữa: HÌNH MINH HỌA LỚN NẰM CHÍNH GIỮA (hoặc khoảng sân khấu gọn khi câu không có hình) */}
                <div className="flex w-full items-center justify-center">
                  {questionImage.imageUrl ? (
                    <figure className="kahoot-media-in group relative mx-auto flex w-full max-w-4xl flex-col items-center rounded-2xl border-2 border-white/25 bg-white p-3 shadow-[0_18px_45px_rgba(0,0,0,0.45)] sm:p-4">
                      <button
                        type="button"
                        onClick={() =>
                          setZoomedImageUrl(questionImage.imageUrl ?? null)
                        }
                        title="Bấm để phóng to hình ảnh toàn màn hình"
                        className="relative flex w-full cursor-zoom-in items-center justify-center overflow-hidden rounded-xl bg-white"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={questionImage.imageUrl}
                          alt={
                            questionImage.imageCaption ||
                            `Hình minh họa Câu ${currentIndex + 1}`
                          }
                          className="max-h-[46vh] min-h-[220px] w-auto max-w-full rounded-xl object-contain transition-transform duration-200 group-hover:scale-[1.01]"
                        />
                        <span className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-lg bg-zinc-950/75 px-2.5 py-1 text-xs font-bold text-white opacity-90 shadow-md backdrop-blur-xs transition group-hover:bg-zinc-950">
                          <ZoomIn className="h-3.5 w-3.5" />
                          Phóng to
                        </span>
                      </button>
                      {questionImage.imageCaption && (
                        <figcaption className="mt-2.5 text-center text-sm font-semibold italic text-zinc-700 sm:text-base">
                          {questionImage.imageCaption}
                        </figcaption>
                      )}
                    </figure>
                  ) : (
                    <div className="hidden text-center md:block">
                      <p className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-200/60">
                        {revealed
                          ? "Đáp án đã được mở"
                          : "Sẵn sàng trả lời — bấm chọn đáp án hoặc Space để mở"}
                      </p>
                    </div>
                  )}
                </div>

                {/* Cột Phải: Nút Mở đáp án nổi bật kiểu Kahoot Skip/Reveal */}
                <div className="flex flex-row items-center justify-center gap-2 md:flex-col">
                  <button
                    type="button"
                    onClick={toggleRevealAnswer}
                    className={`flex min-h-12 w-full max-w-[160px] flex-col items-center justify-center gap-1 rounded-2xl border-b-4 px-3.5 py-2.5 text-center text-xs font-black shadow-lg transition active:translate-y-0.5 ${
                      revealed
                        ? "border-zinc-700 bg-white/15 text-white hover:bg-white/25"
                        : "border-amber-700 bg-amber-400 text-zinc-950 hover:bg-amber-300"
                    }`}
                  >
                    {revealed ? (
                      <>
                        <EyeOff className="h-5 w-5" />
                        <span>Ẩn đáp án</span>
                      </>
                    ) : (
                      <>
                        <Eye className="h-5 w-5" />
                        <span>
                          {currentQuestion.question_type === "essay"
                            ? "Mở biểu điểm"
                            : "Hiện đáp án"}
                        </span>
                      </>
                    )}
                  </button>
                  <span className="hidden text-[11px] font-semibold text-indigo-200/75 md:inline">
                    Phím Space
                  </span>
                </div>
              </div>

              {/* TẦNG 3: 4 Khối đáp án màu & hình học kiểu Kahoot */}
              <div className="mt-1">
                {currentQuestion.question_type === "multiple_choice" &&
                  (() => {
                    const mc = normalizeAnswerData(
                      "multiple_choice",
                      currentQuestion.answer_data
                    ) as MultipleChoiceAnswerData;
                    return (
                      <div className="grid gap-3.5 sm:grid-cols-2">
                        {OPTION_LETTERS.map((letter, idx) => {
                          const theme = KAHOOT_OPTION_THEMES[idx];
                          const isCorrect = mc.correctIndex === idx;
                          const isPicked = selectedMcIdx === idx;
                          const showAsCorrect =
                            (revealed && isCorrect) ||
                            (isPicked && isCorrect);
                          const showAsWrong = isPicked && !isCorrect;
                          const dimmed =
                            (revealed && !isCorrect && !isPicked) ||
                            (selectedMcIdx !== null &&
                              selectedMcIdx === mc.correctIndex &&
                              !isCorrect);

                          return (
                            <button
                              key={letter}
                              type="button"
                              onClick={() =>
                                handleSelectMcOption(idx, mc.correctIndex)
                              }
                              style={{
                                animationDelay: `${70 + idx * 75}ms`,
                              }}
                              className={`kahoot-option-pop flex min-h-20 items-center gap-4 rounded-2xl px-5 py-4 text-left text-white shadow-xl transition-all duration-200 active:translate-y-0.5 sm:min-h-24 sm:px-6 ${theme.bg} ${theme.border} ${
                                showAsCorrect
                                  ? "kahoot-correct-pulse ring-4 ring-white shadow-[0_0_35px_rgba(255,255,255,0.5)]"
                                  : showAsWrong
                                    ? "kahoot-wrong-shake opacity-85 ring-4 ring-red-200"
                                    : dimmed
                                      ? "scale-[0.98] opacity-30 saturate-50"
                                      : ""
                              }`}
                            >
                              <span className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-black/20 text-white">
                                <KahootShapeIcon
                                  shape={theme.shape}
                                  className="h-5 w-5"
                                />
                                <span className="text-[10px] font-black leading-none">
                                  {letter}
                                </span>
                              </span>
                              <span
                                className={`min-w-0 flex-1 font-extrabold drop-shadow-xs ${optionTextClass}`}
                              >
                                <MathText text={mc.options[idx]} />
                              </span>
                              {showAsCorrect && (
                                <CheckCircle2 className="h-9 w-9 shrink-0 text-white drop-shadow" />
                              )}
                              {showAsWrong && (
                                <XCircle className="h-9 w-9 shrink-0 text-white/95 drop-shadow" />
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
                      <ul className="grid gap-3 sm:grid-cols-2">
                        {STATEMENT_LETTERS.map((letter, idx) => {
                          const st = tf.statements[idx];
                          const theme = KAHOOT_OPTION_THEMES[idx];
                          return (
                            <li
                              key={letter}
                              style={{ animationDelay: `${70 + idx * 70}ms` }}
                              className={`kahoot-option-pop flex items-center justify-between gap-3 rounded-2xl border-2 px-5 py-4 transition ${
                                revealed
                                  ? st.isTrue
                                    ? "border-emerald-300 bg-[#26890c]/85 text-white shadow-lg"
                                    : "border-rose-300 bg-[#e21b3c]/80 text-white shadow-lg"
                                  : "border-white/15 bg-white/10 text-white"
                              }`}
                            >
                              <div
                                className={`flex items-start gap-3 font-bold ${optionTextClass}`}
                              >
                                <span
                                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm font-black text-white ${theme.bg}`}
                                >
                                  {letter})
                                </span>
                                <MathText text={st.text} />
                              </div>
                              {revealed ? (
                                <span className="shrink-0 rounded-xl bg-white px-3.5 py-1 text-sm font-black uppercase text-zinc-950 shadow">
                                  {st.isTrue ? "Đúng ✓" : "Sai ✗"}
                                </span>
                              ) : (
                                <span className="shrink-0 rounded-xl border border-white/25 bg-black/25 px-3 py-1 text-xs font-bold text-indigo-100">
                                  Đ / S ?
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
                    return revealed ? (
                      <div className="kahoot-correct-pulse rounded-2xl border-2 border-emerald-300 bg-[#26890c]/90 p-6 text-center shadow-xl">
                        <p className="text-xs font-black uppercase tracking-widest text-emerald-100">
                          Đáp án chính xác
                        </p>
                        <p className="mt-2 text-4xl font-black text-white">
                          <MathText text={sa.answer} />
                        </p>
                        {sa.acceptVariants.length > 0 && (
                          <p className="mt-2 text-sm font-semibold text-emerald-100">
                            Chấp nhận thêm: {sa.acceptVariants.join(" · ")}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="rounded-2xl border-2 border-dashed border-white/25 bg-white/5 p-6 text-center text-sm font-semibold text-indigo-100">
                        Đáp án đang ẩn — bấm{" "}
                        <strong className="text-amber-300">
                          Hiện đáp án (Space)
                        </strong>{" "}
                        sau khi học sinh trả lời.
                      </div>
                    );
                  })()}

                {currentQuestion.question_type === "essay" &&
                  (() => {
                    const essay = normalizeAnswerData(
                      "essay",
                      currentQuestion.answer_data
                    ) as EssayAnswerData;
                    return revealed ? (
                      <div className="kahoot-question-in rounded-2xl border-2 border-teal-300/60 bg-white px-6 py-5 text-zinc-900 shadow-xl">
                        <p className="text-xs font-black uppercase tracking-wider text-teal-700">
                          Hướng dẫn chấm / Biểu điểm
                        </p>
                        <div
                          className={`mt-2 leading-relaxed font-medium text-zinc-900 ${optionTextClass}`}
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
                      <div className="rounded-2xl border-2 border-dashed border-white/25 bg-white/5 p-6 text-center text-sm font-semibold text-indigo-100">
                        Câu tự luận — bấm{" "}
                        <strong className="text-amber-300">
                          Mở biểu điểm (Space)
                        </strong>{" "}
                        để chiếu hướng dẫn chữa bài.
                      </div>
                    );
                  })()}

                {/* Lời giải chi tiết */}
                {revealed && currentQuestion.explanation && (
                  <div className="kahoot-question-in mt-3.5 rounded-2xl border border-amber-300/40 bg-[#130d29]/90 px-5 py-3.5 text-base leading-relaxed text-amber-50">
                    <p className="mb-1 text-xs font-black uppercase tracking-wider text-amber-300">
                      Giải thích / Chữa bài
                    </p>
                    <MathText text={currentQuestion.explanation} />
                  </div>
                )}
              </div>
            </>
          )}

          {/* Thanh chuyển câu đáy sân khấu */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3.5">
            <button
              type="button"
              disabled={currentIndex <= 0}
              onClick={() => goToQuestion(currentIndex - 1)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 text-sm font-bold text-white transition hover:bg-white/20 disabled:opacity-35"
            >
              <ChevronLeft className="h-5 w-5" />
              Câu trước
            </button>

            <div className="hidden max-w-2xl flex-wrap items-center justify-center gap-1.5 lg:flex">
              {questions.map((q, idx) => {
                const isDone = Boolean(questionProgress[q.id]?.completed);
                const isCurrent = idx === currentIndex;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => goToQuestion(idx)}
                    aria-label={
                      isDone
                        ? `Chuyển đến câu ${idx + 1} (Đã xong)`
                        : `Chuyển đến câu ${idx + 1}`
                    }
                    title={
                      isDone
                        ? `Câu ${idx + 1} — Đã hoàn thành`
                        : `Câu ${idx + 1} — Chưa làm`
                    }
                    className={`relative flex h-8 w-8 items-center justify-center rounded-lg text-xs font-black transition ${
                      isCurrent
                        ? "scale-110 bg-amber-400 text-zinc-950 shadow"
                        : isDone
                          ? "bg-emerald-500/85 text-white hover:bg-emerald-400 hover:text-zinc-950"
                          : "bg-white/10 text-indigo-100 hover:bg-white/20"
                    }`}
                  >
                    {idx + 1}
                    {isDone && (
                      <span
                        aria-hidden="true"
                        className={`absolute -top-1 -right-1 flex h-3.5 w-3.5 items-center justify-center rounded-full text-[9px] font-black ${
                          isCurrent
                            ? "bg-emerald-600 text-white"
                            : "bg-white text-emerald-700"
                        }`}
                      >
                        ✓
                      </span>
                    )}
                  </button>
                );
              })}

              {completedCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setQuestionProgress({});
                    setTimerRunning(false);
                    setTimerLeft(timerDuration);
                    showToast(
                      "Đã đặt lại trạng thái tất cả câu hỏi về chưa làm."
                    );
                  }}
                  title="Ẩn lại đáp án tất cả câu để chơi lại ván mới"
                  className="ml-2 inline-flex h-8 items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 text-[11px] font-bold text-indigo-100 transition hover:bg-white/15"
                >
                  <RotateCcw className="h-3 w-3" />
                  Đã xong {completedCount}/{questions.length} · Làm lại
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                if (currentIndex >= questions.length - 1) {
                  openSummaryPodium();
                } else {
                  goToQuestion(currentIndex + 1);
                }
              }}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border-b-4 border-teal-700 bg-teal-400 px-5 text-sm font-black text-zinc-950 shadow-lg transition hover:bg-teal-300 active:translate-y-0.5"
            >
              {currentIndex >= questions.length - 1 ? (
                <>
                  <Trophy className="h-4 w-4" />
                  Bục Vinh Danh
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
          <aside className="w-full rounded-3xl border border-white/15 bg-[#130d29]/85 p-5 shadow-2xl backdrop-blur-md lg:w-80">
            <div className="space-y-2.5 border-b border-white/10 pb-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-amber-300">
                  <Trophy className="h-3.5 w-3.5 shrink-0" />
                  Thi đua theo Tổ / Đội
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setTeamModalFocus(null);
                    setShowTeamModal(true);
                  }}
                  title="Quản lý & bổ sung học sinh vào từng đội"
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-teal-400/45 bg-teal-500/15 px-2.5 text-[11px] font-bold text-teal-200 transition hover:bg-teal-500/25"
                >
                  <UserPlus className="h-3.5 w-3.5 shrink-0" />
                  {hasPreassignedTeams ? "Quản lý Tổ" : "Chia HS"}
                </button>
              </div>
              <p className="text-[11px] leading-4 text-indigo-200/80">
                {hasPreassignedTeams
                  ? "Đã tự động ghép học sinh theo Tổ của lớp"
                  : "Lớp chưa chia Tổ — thêm HS hoặc chia đều nhanh"}
              </p>
            </div>

            {/* Banner nhắc 1 chạm khi lớp chưa chia Tổ hoặc còn HS chưa vào đội */}
            {unassignedStudents.length > 0 && (
              <div className="mt-3 rounded-2xl border border-dashed border-teal-400/45 bg-teal-500/10 p-3 text-xs">
                <p className="font-bold text-teal-100">
                  Còn {unassignedStudents.length} / {rawStudents.length} học sinh
                  chưa vào đội
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={handleQuickAutoSplit}
                    className="inline-flex h-7 items-center gap-1 rounded-lg bg-teal-400 px-2.5 text-[11px] font-black text-zinc-950 hover:bg-teal-300"
                  >
                    <Shuffle className="h-3 w-3" />
                    Chia đều tự động
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTeamModalFocus(null);
                      setShowTeamModal(true);
                    }}
                    className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2.5 text-[11px] font-bold text-white hover:bg-white/20"
                  >
                    <UserPlus className="h-3 w-3" />
                    Tự chọn vào đội
                  </button>
                </div>
              </div>
            )}

            <ul className="mt-3.5 space-y-3">
              {standings.map((team) => {
                const palette = TEAM_COLOR_CLASSES[team.colorIndex];
                const isLeader = team.rank === 1 && team.score > 0;
                const isExpanded = Boolean(expandedTeams[team.name]);
                const isRenaming = renamingTeam === team.name;
                return (
                  <li
                    key={team.name}
                    className={`rounded-2xl border p-3.5 transition ${palette.bg} ${palette.border}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        {isRenaming ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              autoFocus
                              maxLength={32}
                              aria-label={`Sửa tên ${team.name}`}
                              value={renamingDraft}
                              onChange={(e) => setRenamingDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  const err = handleRenameTeam(
                                    team.name,
                                    renamingDraft
                                  );
                                  if (!err) setRenamingTeam(null);
                                } else if (e.key === "Escape") {
                                  setRenamingTeam(null);
                                }
                              }}
                              className="h-7 min-w-0 flex-1 rounded-lg border border-white/40 bg-black/45 px-2 text-xs font-bold text-white outline-none focus:border-teal-300"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const err = handleRenameTeam(
                                  team.name,
                                  renamingDraft
                                );
                                if (!err) setRenamingTeam(null);
                              }}
                              aria-label="Lưu tên đội mới"
                              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-teal-400 text-zinc-950 hover:bg-teal-300"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setRenamingTeam(null)}
                              aria-label="Hủy sửa tên đội"
                              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/15 text-white hover:bg-white/25"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            {isLeader && (
                              <Crown className="h-4 w-4 shrink-0 text-amber-300" />
                            )}
                            <span className="truncate text-base font-black text-white">
                              {team.name}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingTeam(team.name);
                                setRenamingDraft(team.name);
                              }}
                              aria-label={`Sửa tên ${team.name}`}
                              title="Sửa tên đội"
                              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-white/60 transition hover:bg-black/30 hover:text-white"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                          </div>
                        )}
                        <div className="mt-0.5 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedTeams((prev) => ({
                                ...prev,
                                [team.name]: !prev[team.name],
                              }))
                            }
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-white/80 hover:text-white"
                          >
                            <span>{team.memberCount} học sinh</span>
                            {team.memberCount > 0 &&
                              (isExpanded ? (
                                <ChevronUp className="h-3 w-3" />
                              ) : (
                                <ChevronDown className="h-3 w-3" />
                              ))}
                          </button>
                          {!hasPreassignedTeams && (
                            <button
                              type="button"
                              onClick={() => {
                                setTeamModalFocus(team.name);
                                setShowTeamModal(true);
                              }}
                              className="text-[11px] font-bold text-teal-200 underline-offset-2 hover:underline"
                            >
                              + Thêm HS
                            </button>
                          )}
                        </div>
                      </div>
                      <span
                        className={`text-3xl font-black tabular-nums ${palette.accent}`}
                      >
                        {team.score}
                      </span>
                    </div>

                    {/* Danh sách thành viên thuộc Tổ / Đội khi mở rộng (hoặc bấm vào tên để gọi nhanh) */}
                    {isExpanded && team.members.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1 border-t border-white/10 pt-2">
                        {team.members.map((member) => (
                          <button
                            key={member.id}
                            type="button"
                            onClick={() => setActiveStudentId(member.id)}
                            title={`Mời ${member.full_name} trả lời`}
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold transition ${
                              activeStudentId === member.id
                                ? "bg-teal-400 text-zinc-950"
                                : "bg-black/30 text-white/90 hover:bg-white/20"
                            }`}
                          >
                            {member.full_name}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="mt-3 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleTeamDelta(team.name, -1)}
                        aria-label={`Trừ 1 điểm cho ${team.name}`}
                        className="inline-flex h-8 flex-1 items-center justify-center rounded-lg border border-white/15 bg-black/30 text-xs font-bold text-white/80 hover:bg-black/45"
                      >
                        <Minus className="h-3.5 w-3.5" />1
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTeamDelta(team.name, 1)}
                        aria-label={`Cộng 1 điểm cho ${team.name}`}
                        className="inline-flex h-8 flex-1 items-center justify-center rounded-lg bg-white/20 text-xs font-black text-white hover:bg-white/30"
                      >
                        <Plus className="h-3.5 w-3.5" />1
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTeamDelta(team.name, 2)}
                        aria-label={`Cộng 2 điểm cho ${team.name}`}
                        className="inline-flex h-8 flex-1 items-center justify-center rounded-lg bg-amber-400 text-xs font-black text-zinc-950 hover:bg-amber-300"
                      >
                        +2
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>

            <button
              type="button"
              disabled={!standings.some((team) => team.score > 0)}
              onClick={() => {
                setTeamScores({});
                showToast(
                  "Đã đặt lại điểm các đội về 0 (giữ nguyên danh sách học sinh)."
                );
              }}
              className="mt-3.5 flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-bold text-indigo-100 transition hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Đặt lại điểm thi đua về 0
            </button>

            <div className="mt-4 rounded-2xl border border-white/10 bg-black/25 p-3.5 text-[11px] leading-5 text-indigo-200/80">
              <p className="font-bold text-white">Phím tắt nhanh trên lớp:</p>
              <p className="mt-1">
                <kbd className="rounded bg-white/15 px-1.5 py-0.5 text-white">
                  ←
                </kbd>{" "}
                <kbd className="rounded bg-white/15 px-1.5 py-0.5 text-white">
                  →
                </kbd>{" "}
                Đổi câu ·{" "}
                <kbd className="rounded bg-white/15 px-1.5 py-0.5 text-white">
                  Space
                </kbd>{" "}
                Đáp án ·{" "}
                <kbd className="rounded bg-white/15 px-1.5 py-0.5 text-white">
                  W
                </kbd>{" "}
                Vòng quay ·{" "}
                <kbd className="rounded bg-white/15 px-1.5 py-0.5 text-white">
                  F
                </kbd>{" "}
                Toàn màn hình
              </p>
            </div>
          </aside>
        )}
      </main>

      {/* Lightbox phóng to hình ảnh toàn màn hình */}
      {zoomedImageUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Phóng to hình ảnh câu hỏi"
          onClick={() => setZoomedImageUrl(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm sm:p-8"
        >
          <button
            type="button"
            onClick={() => setZoomedImageUrl(null)}
            aria-label="Đóng ảnh phóng to"
            className="fixed top-5 right-5 inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
          >
            <X className="h-6 w-6" />
          </button>
          <div
            onClick={(e) => e.stopPropagation()}
            className="kahoot-media-in flex max-h-[92vh] max-w-[94vw] flex-col items-center rounded-2xl bg-white p-3 shadow-2xl sm:p-4"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={zoomedImageUrl}
              alt={questionImage.imageCaption || "Hình minh họa phóng to"}
              className="max-h-[82vh] w-auto max-w-full rounded-xl object-contain"
            />
            {questionImage.imageCaption && (
              <p className="mt-2.5 text-center text-base font-semibold italic text-zinc-800">
                {questionImage.imageCaption}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Modal Chia đội & Bổ sung học sinh vào từng Đội */}
      {showTeamModal && (
        <TeamAssignmentModal
          classLabel={selectedClassLabel}
          students={rawStudents}
          hasPreassignedTeams={hasPreassignedTeams}
          teamNames={currentTeamNames}
          assignments={currentAssignments}
          initialFocusTeam={teamModalFocus}
          onChangeTeamNames={handleUpdateTeamNames}
          onChangeAssignments={handleUpdateAssignments}
          onRenameTeam={handleRenameTeam}
          onRestoreClassTeams={handleRestoreClassTeams}
          onClose={() => setShowTeamModal(false)}
        />
      )}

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
            setActiveStudentId(student.id);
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

      {/* Modal Bục Vinh Danh Podium 1-2-3 phong cách Kahoot kèm Pháo hoa & Mưa pháo giấy */}
      {showSummary && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="tv-summary-title"
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#120b26]/92 p-4 backdrop-blur-md"
        >
          <PodiumCelebrationBackdrop />

          <div className="relative z-10 my-auto w-full max-w-3xl overflow-hidden rounded-3xl border border-amber-400/50 bg-[#1e1440]/95 p-6 text-white shadow-[0_0_70px_rgba(251,191,36,0.28)] sm:p-8">
            <div className="text-center">
              {/* Hào quang xoay quanh chiếc Cúp Vàng */}
              <div className="relative mx-auto flex h-24 w-24 items-center justify-center">
                <div
                  aria-hidden="true"
                  className="kahoot-sunburst-spin absolute inset-0 rounded-full opacity-55"
                  style={{
                    background:
                      "conic-gradient(from 0deg, rgba(251,191,36,0.55) 0deg 20deg, transparent 20deg 45deg, rgba(251,191,36,0.55) 45deg 65deg, transparent 65deg 90deg, rgba(251,191,36,0.55) 90deg 110deg, transparent 110deg 135deg, rgba(251,191,36,0.55) 135deg 155deg, transparent 155deg 180deg, rgba(251,191,36,0.55) 180deg 200deg, transparent 200deg 225deg, rgba(251,191,36,0.55) 225deg 245deg, transparent 245deg 270deg, rgba(251,191,36,0.55) 270deg 290deg, transparent 290deg 315deg, rgba(251,191,36,0.55) 315deg 335deg, transparent 335deg 360deg)",
                  }}
                />
                <span className="kahoot-winner-glow relative flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 to-amber-500 text-zinc-950">
                  <Trophy className="h-9 w-9" />
                </span>
              </div>
              <h2
                id="tv-summary-title"
                className="kahoot-question-in mt-2 text-3xl font-black tracking-tight text-amber-100 sm:text-4xl"
              >
                Bục Vinh Danh Tiết Ôn Tập
              </h2>
              <p className="mt-1 text-sm text-indigo-200">{exam.title}</p>
            </div>

            {/* Bục Podium 2 - 1 - 3 trồi theo nhịp hồi hộp (Hạng 3 -> Hạng 2 -> Quán quân #1) */}
            {podiumOrder.length > 0 && (
              <div className="mt-8 grid grid-cols-3 items-end gap-3 sm:gap-5">
                {podiumOrder.map((team) => {
                  const isFirst = team.rank === 1;
                  const isSecond = team.rank === 2;
                  const heightClass = isFirst
                    ? "kahoot-winner-glow min-h-48 bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 text-zinc-950"
                    : isSecond
                      ? "min-h-36 bg-gradient-to-b from-slate-100 to-slate-300 text-zinc-950"
                      : "min-h-28 bg-gradient-to-b from-orange-300 to-orange-500 text-zinc-950";
                  const delayMs = isFirst ? 850 : isSecond ? 450 : 120;

                  return (
                    <div
                      key={team.name}
                      style={{ animationDelay: `${delayMs}ms` }}
                      className="kahoot-podium-rise flex flex-col items-center"
                    >
                      {isFirst && (
                        <>
                          <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-amber-400/25 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-widest text-amber-200 ring-1 ring-amber-300/60">
                            <Sparkles className="h-3 w-3" />
                            Quán quân
                          </span>
                          <Crown className="kahoot-crown-float mb-1 h-9 w-9 text-amber-300 drop-shadow-[0_0_12px_rgba(251,191,36,0.85)]" />
                        </>
                      )}
                      <p className="mb-2 text-center text-base font-black text-white sm:text-lg">
                        {team.name}
                      </p>
                      <div
                        className={`relative flex w-full flex-col items-center justify-center overflow-hidden rounded-t-2xl px-2 py-4 shadow-xl ${heightClass}`}
                      >
                        {isFirst && (
                          <span
                            aria-hidden="true"
                            className="kahoot-shimmer-sweep pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/45 to-transparent"
                          />
                        )}
                        <span className="relative text-3xl font-black sm:text-4xl">
                          #{team.rank}
                        </span>
                        <span className="relative mt-1 text-lg font-extrabold">
                          {team.score} điểm
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Các đội hạng 4 trở đi nếu có */}
            {standings.length > 3 && (
              <div className="mt-4 space-y-2">
                {standings.slice(3).map((team) => (
                  <div
                    key={team.name}
                    className="flex items-center justify-between rounded-xl border border-white/10 bg-black/25 px-4 py-2.5 text-sm"
                  >
                    <span className="font-bold">
                      #{team.rank} · {team.name}
                    </span>
                    <span className="font-black text-amber-300">
                      {team.score} điểm
                    </span>
                  </div>
                ))}
              </div>
            )}

            {topStudentsInSession.length > 0 && (
              <div className="mt-6 rounded-2xl border border-white/15 bg-black/25 p-4">
                <p className="text-xs font-black uppercase tracking-wider text-teal-300">
                  Học sinh tích cực nhất tiết học
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {topStudentsInSession.map((st) => (
                    <span
                      key={st.name}
                      className="inline-flex items-center gap-1.5 rounded-full border border-teal-400/50 bg-teal-400/20 px-3 py-1 text-xs font-bold text-teal-100"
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
                onClick={playVictoryFanfare}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border-b-4 border-amber-700 bg-amber-400 px-5 text-sm font-black text-zinc-950 shadow-lg transition hover:bg-amber-300 active:translate-y-0.5"
              >
                <Sparkles className="h-4 w-4" />
                Bắn pháo hoa
              </button>
              <button
                type="button"
                onClick={() => setShowSummary(false)}
                className="inline-flex min-h-11 items-center rounded-xl border border-white/20 bg-white/10 px-5 text-sm font-bold text-white hover:bg-white/20"
              >
                Quay lại câu hỏi
              </button>
              <Link
                href={`/exams/${exam.id}`}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border-b-4 border-teal-700 bg-teal-400 px-5 text-sm font-black text-zinc-950 hover:bg-teal-300"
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
