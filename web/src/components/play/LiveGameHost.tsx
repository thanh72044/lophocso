"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { createClient } from "@/lib/supabase/client";
import { formatScoreVi, type StandardType } from "@/lib/exams/matrix";
import { type ExamQuestionRecord } from "@/lib/exams/questions";
import {
  formatPinDisplay,
  type LiveGameStatus,
  type LiveLeaderboardEntry,
  type PendingPlayerEntry,
} from "@/lib/game/liveGame";
import { MathText } from "@/components/exams/MathText";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  ExternalLink,
  Flag,
  Gamepad2,
  Loader2,
  Lock,
  Play,
  QrCode,
  Sparkles,
  Trophy,
  Tv,
  UserCheck,
  UserX,
  Users,
  X,
} from "lucide-react";

interface InitialSessionSnapshot {
  playerCount: number;
  completedAllCount: number;
  pendingPlayers: PendingPlayerEntry[];
  leaderboard: LiveLeaderboardEntry[];
  questionStats: QuestionStatItem[];
}

interface LiveGameHostProps {
  exam: {
    id: string;
    title: string;
    subject: string;
    grade: string;
    standard: StandardType;
  };
  gradableQuestions: readonly ExamQuestionRecord[];
  skippedEssayCount: number;
  skippedEssayQuestions?: readonly ExamQuestionRecord[];
  initialSession?: ActiveSessionInfo | null;
  initialSnapshot?: InitialSessionSnapshot;
  maxPlayers: number;
  isPro: boolean;
}

interface ActiveSessionInfo {
  id: string;
  pin_code: string;
  status: LiveGameStatus;
  current_question_index: number;
}

interface QuestionStatItem {
  questionId: string;
  index: number;
  content: string;
  answeredCount: number;
  correctCount: number;
}

const DURATION_MINUTE_OPTIONS = [3, 5, 10, 15] as const;

const CONFETTI_ITEMS = Array.from({ length: 24 }, (_, idx) => ({
  id: idx,
  leftPct: (idx * 4.1 + (idx % 3) * 1.3) % 98,
  color: ["#facc15", "#ef4444", "#3b82f6", "#22c55e", "#f97316", "#ec4899"][
    idx % 6
  ],
  driftPx: (idx % 2 === 0 ? 1 : -1) * (25 + (idx % 5) * 18),
  rotDeg: (idx % 2 === 0 ? 1 : -1) * (360 + (idx % 4) * 120),
  durationSec: 2.6 + (idx % 5) * 0.45,
  delaySec: (idx % 8) * 0.3,
  sizePx: 8 + (idx % 3) * 4,
}));

function formatCountdownMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function readStoredEndsAt(sessionId: string): number | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(`lophocso_live_ends_${sessionId}`);
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : null;
  } catch {
    return null;
  }
}

function saveStoredEndsAt(sessionId: string, endsAtMs: number | null) {
  if (typeof window === "undefined") return;
  try {
    const key = `lophocso_live_ends_${sessionId}`;
    if (endsAtMs === null) {
      window.sessionStorage.removeItem(key);
    } else {
      window.sessionStorage.setItem(key, String(endsAtMs));
    }
  } catch {
    // Bỏ qua nếu trình duyệt chặn sessionStorage
  }
}

export function LiveGameHost({
  exam,
  gradableQuestions,
  skippedEssayCount,
  skippedEssayQuestions = [],
  initialSession = null,
  initialSnapshot,
  maxPlayers,
  isPro,
}: LiveGameHostProps) {
  const supabase = useMemo(() => createClient(), []);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  const effectiveSkippedCount = Math.max(
    skippedEssayCount,
    skippedEssayQuestions.length
  );
  const totalExamQuestions = gradableQuestions.length + effectiveSkippedCount;

  const [session, setSession] = useState<ActiveSessionInfo | null>(
    () => initialSession
  );
  const [showEssayNotice, setShowEssayNotice] = useState<boolean>(
    () =>
      !initialSession &&
      effectiveSkippedCount > 0 &&
      gradableQuestions.length > 0
  );
  const [creating, setCreating] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [qrDataUrl, setQrDataUrl] = useState("");
  const [copiedLink, setCopiedLink] = useState(false);

  const [leaderboard, setLeaderboard] = useState<LiveLeaderboardEntry[]>(
    () => initialSnapshot?.leaderboard ?? []
  );
  const [pendingPlayers, setPendingPlayers] = useState<PendingPlayerEntry[]>(
    () => initialSnapshot?.pendingPlayers ?? []
  );
  const [playerCount, setPlayerCount] = useState(
    () => initialSnapshot?.playerCount ?? 0
  );
  const [completedAllCount, setCompletedAllCount] = useState(
    () => initialSnapshot?.completedAllCount ?? 0
  );
  const [questionStats, setQuestionStats] = useState<QuestionStatItem[]>(
    () => initialSnapshot?.questionStats ?? []
  );

  // Tổng thời gian làm bài cho cả ván (phút) & mốc thời gian kết thúc chuẩn theo đồng hồ thực
  const [durationMinutes, setDurationMinutes] = useState<number>(5);
  const [endsAtMs, setEndsAtMs] = useState<number | null>(() => {
    if (initialSession?.status === "playing") {
      return readStoredEndsAt(initialSession.id);
    }
    return null;
  });
  const [secondsLeft, setSecondsLeft] = useState<number>(() => {
    if (initialSession?.status === "playing") {
      const stored = readStoredEndsAt(initialSession.id);
      if (stored) {
        return Math.max(0, Math.ceil((stored - new Date().getTime()) / 1000));
      }
    }
    return 5 * 60;
  });
  const autoFinishingRef = useRef(false);

  // Tạo QR code khi có mã PIN
  useEffect(() => {
    if (!session?.pin_code || typeof window === "undefined") return;
    let cancelled = false;
    const url = `${window.location.origin}/join?pin=${session.pin_code}`;
    void QRCode.toDataURL(url, {
      width: 280,
      margin: 2,
      color: { dark: "#130d29", light: "#ffffff" },
    })
      .then((dataUrl) => {
        if (!cancelled) setQrDataUrl(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl("");
      });
    return () => {
      cancelled = true;
    };
  }, [session?.pin_code]);

  const broadcastStateChange = useCallback(
    async (payload: { status: LiveGameStatus; currentQuestionIndex: number }) => {
      if (!channelRef.current) return;
      try {
        await channelRef.current.send({
          type: "broadcast",
          event: "state_changed",
          payload,
        });
      } catch {
        // Học sinh có polling dự phòng nên không bị mất đồng bộ
      }
    },
    []
  );

  const refreshSessionState = useCallback(async (sessionId: string) => {
    try {
      const res = await fetch(`/api/game/sessions/${sessionId}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        playerCount?: number;
        completedAllCount?: number;
        pendingPlayers?: PendingPlayerEntry[];
        leaderboard?: LiveLeaderboardEntry[];
        questionStats?: QuestionStatItem[];
      };
      if (typeof data.playerCount === "number") {
        setPlayerCount(data.playerCount);
      }
      if (typeof data.completedAllCount === "number") {
        setCompletedAllCount(data.completedAllCount);
      }
      if (Array.isArray(data.pendingPlayers)) {
        setPendingPlayers(data.pendingPlayers);
      }
      if (Array.isArray(data.leaderboard)) {
        setLeaderboard(data.leaderboard);
      }
      if (Array.isArray(data.questionStats)) {
        setQuestionStats(data.questionStats);
      }
    } catch {
      // Bỏ qua lỗi mạng thoáng qua
    }
  }, []);

  const updateRoomState = useCallback(
    async (nextStatus: LiveGameStatus, nextQuestionIndex = 0) => {
      if (!session) return;
      setUpdating(true);
      setErrorMsg(null);
      try {
        const res = await fetch(`/api/game/sessions/${session.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: nextStatus,
            currentQuestionIndex: nextQuestionIndex,
          }),
        });
        const data = (await res.json()) as {
          session?: ActiveSessionInfo;
          error?: string;
        };
        if (!res.ok || !data.session) {
          setErrorMsg(data.error ?? "Không cập nhật được trạng thái phòng.");
          return;
        }

        setSession(data.session);
        if (nextStatus === "playing") {
          autoFinishingRef.current = false;
          const nextEndsAt = new Date().getTime() + durationMinutes * 60 * 1000;
          saveStoredEndsAt(data.session.id, nextEndsAt);
          setEndsAtMs(nextEndsAt);
          setSecondsLeft(durationMinutes * 60);
        } else {
          saveStoredEndsAt(data.session.id, null);
          setEndsAtMs(null);
        }

        await broadcastStateChange({
          status: data.session.status,
          currentQuestionIndex: data.session.current_question_index,
        });
        void refreshSessionState(data.session.id);
      } finally {
        setUpdating(false);
      }
    },
    [session, durationMinutes, broadcastStateChange, refreshSessionState]
  );

  // Kết nối Supabase Realtime Broadcast + polling dự phòng 2.5s
  useEffect(() => {
    if (!session) return;

    const channel = supabase.channel(`game:pin:${session.pin_code}`, {
      config: { broadcast: { self: false } },
    });

    channel
      .on("broadcast", { event: "player_joined" }, () => {
        void refreshSessionState(session.id);
      })
      .on("broadcast", { event: "answer_submitted" }, () => {
        void refreshSessionState(session.id);
      })
      .subscribe(() => {
        void refreshSessionState(session.id);
      });

    channelRef.current = channel;

    const pollInterval = setInterval(() => {
      if (session.status !== "finished") {
        void refreshSessionState(session.id);
      }
    }, 2500);

    return () => {
      clearInterval(pollInterval);
      void supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [session, supabase, refreshSessionState]);

  // Đồng hồ đếm ngược theo mốc thời gian thực (chính xác kể cả khi chuyển tab nền)
  useEffect(() => {
    if (session?.status !== "playing" || endsAtMs === null) return;
    const id = setInterval(() => {
      const remaining = Math.max(
        0,
        Math.ceil((endsAtMs - new Date().getTime()) / 1000)
      );
      setSecondsLeft(remaining);
    }, 500);
    return () => clearInterval(id);
  }, [session?.status, endsAtMs]);

  // Tự động công bố kết quả an toàn khi đồng hồ về 00:00 (tách riêng ngoài updater state)
  useEffect(() => {
    if (
      session?.status === "playing" &&
      endsAtMs !== null &&
      secondsLeft === 0 &&
      !autoFinishingRef.current
    ) {
      autoFinishingRef.current = true;
      void updateRoomState("finished", 0);
    }
  }, [session?.status, endsAtMs, secondsLeft, updateRoomState]);

  async function handleCreateRoom() {
    setErrorMsg(null);
    setCreating(true);
    try {
      const res = await fetch("/api/game/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ examId: exam.id }),
      });
      const data = (await res.json()) as {
        session?: ActiveSessionInfo;
        error?: string;
      };
      if (!res.ok || !data.session) {
        setErrorMsg(data.error ?? "Không tạo được phòng Game Live.");
        return;
      }
      setSession(data.session);
      setLeaderboard([]);
      setPendingPlayers([]);
      setPlayerCount(0);
      setCompletedAllCount(0);
      setQuestionStats([]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Lỗi kết nối khi tạo phòng Game."
      );
    } finally {
      setCreating(false);
    }
  }

  async function handleApprovePlayer(submissionId: string) {
    if (!session) return;
    setActionBusyId(submissionId);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/game/sessions/${session.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approveSubmissionId: submissionId }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "Không chấp nhận được học sinh này.");
        return;
      }
      await broadcastStateChange({
        status: session.status,
        currentQuestionIndex: session.current_question_index,
      });
      void refreshSessionState(session.id);
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleKickOrRejectPlayer(submissionId: string) {
    if (!session) return;
    setActionBusyId(submissionId);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/game/sessions/${session.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kickSubmissionId: submissionId }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorMsg(data.error ?? "Không thể mời học sinh này ra khỏi phòng.");
        return;
      }
      await broadcastStateChange({
        status: session.status,
        currentQuestionIndex: session.current_question_index,
      });
      void refreshSessionState(session.id);
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleCopyJoinUrl() {
    if (!session?.pin_code || typeof window === "undefined") return;
    const url = `${window.location.origin}/join?pin=${session.pin_code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Bỏ qua nếu trình duyệt không hỗ trợ clipboard
    }
  }

  async function handleCloseRoomAndReset() {
    if (!session) return;
    const ok = window.confirm(
      `Đóng phòng PIN ${formatPinDisplay(session.pin_code)} và tạo mã PIN mới?`
    );
    if (!ok) return;
    setUpdating(true);
    setErrorMsg(null);
    try {
      await fetch(`/api/game/sessions/${session.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "finished" }),
      });
      await broadcastStateChange({
        status: "finished",
        currentQuestionIndex: session.current_question_index,
      });
      saveStoredEndsAt(session.id, null);
      setEndsAtMs(null);
      setSession(null);
      setLeaderboard([]);
      setPendingPlayers([]);
      setPlayerCount(0);
      setCompletedAllCount(0);
      setQuestionStats([]);
    } finally {
      setUpdating(false);
    }
  }

  if (gradableQuestions.length === 0) {
    return (
      <div className="tv-stage-bg flex min-h-screen flex-col items-center justify-center px-6 text-center text-white">
        <div className="max-w-md rounded-3xl border border-white/15 bg-[#130d29]/85 p-8 shadow-2xl">
          <Gamepad2 className="mx-auto h-12 w-12 text-teal-400" />
          <h1 className="mt-4 text-2xl font-black">
            Đề chưa có câu hỏi trắc nghiệm để mở Game Live
          </h1>
          <p className="mt-2 text-sm text-indigo-200">
            Phòng Game Live quét QR hỗ trợ chấm tự động cho câu{" "}
            <strong>Nhiều lựa chọn A/B/C/D</strong>,{" "}
            <strong>Đúng/Sai 4 ý</strong> và <strong>Trả lời ngắn</strong>.
            Thầy cô hãy thêm câu hỏi ở Ngân hàng câu hỏi trước nhé.
          </p>
          <Link
            href={`/exams/${exam.id}`}
            className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl bg-teal-400 px-5 text-sm font-black text-zinc-950 hover:bg-teal-300"
          >
            <ArrowLeft className="h-4 w-4" />
            Quay về Ngân hàng câu hỏi
          </Link>
        </div>
      </div>
    );
  }

  // Khi đang làm bài, sắp xếp danh sách học sinh theo tiến độ số câu đã làm (không lộ điểm/đúng sai!)
  const progressOrderedPlayers = [...leaderboard].sort(
    (a, b) =>
      b.answeredCount - a.answeredCount ||
      a.studentName.localeCompare(b.studentName, "vi")
  );

  const podiumOrder = [leaderboard[1], leaderboard[0], leaderboard[2]].filter(
    Boolean
  );

  return (
    <div className="tv-stage-bg flex min-h-screen flex-col text-white">
      {/* Thanh trên cùng */}
      <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#130d29]/90 px-4 py-2.5 backdrop-blur-md sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href={`/exams/${exam.id}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/20"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Quay lại đề
          </Link>
          <div className="min-w-0">
            <p className="truncate text-sm font-extrabold text-white sm:text-base">
              Game Live QR · {exam.title}
            </p>
            <p className="truncate text-[11px] text-indigo-200/80">
              {gradableQuestions.length} / {totalExamQuestions} câu tự chấm
              {effectiveSkippedCount > 0
                ? ` (bỏ qua ${effectiveSkippedCount} câu tự luận)`
                : ""}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {session && session.status === "playing" && (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/20 px-3 py-1.5 text-xs font-black text-amber-200">
              <Lock className="h-3.5 w-3.5" />
              Phòng đã khóa
            </span>
          )}
          {session && (
            <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-black text-indigo-100">
              <span>PIN:</span>
              <span className="font-mono text-base tracking-wider text-amber-300">
                {formatPinDisplay(session.pin_code)}
              </span>
            </div>
          )}
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-bold text-indigo-100">
            <Users className="h-3.5 w-3.5 text-teal-300" />
            {playerCount} / {maxPlayers} HS
          </span>
        </div>
      </header>

      {errorMsg && (
        <div
          role="alert"
          className="mx-auto mt-4 w-full max-w-4xl rounded-2xl border border-orange-400/50 bg-orange-500/20 px-4 py-3 text-sm font-semibold text-orange-100"
        >
          {errorMsg}
        </div>
      )}

      {/* TRẠNG THÁI 0: CHỌN THỜI GIAN & TẠO PHÒNG */}
      {!session && (
        <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-4 py-10">
          <div className="w-full rounded-3xl border border-white/15 bg-[#130d29]/85 p-7 text-center shadow-2xl backdrop-blur-md sm:p-10">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-400 to-emerald-500 text-zinc-950 shadow-lg">
              <QrCode className="h-9 w-9" />
            </span>
            <h1 className="mt-4 text-3xl font-black tracking-tight text-white">
              Mở Phòng Game Live Quét QR
            </h1>
            <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-indigo-200">
              Học sinh quét QR / nhập PIN 6 số và tự làm lần lượt từng câu theo
              tốc độ riêng. Phòng <strong>tự động khóa</strong> khi bắt đầu (người
              vào sau chờ thầy cô duyệt), và chỉ công bố kết quả khi hết giờ
              hoặc thầy cô bấm kết thúc sớm!
            </p>

            <div className="mt-6 grid gap-3 text-left sm:grid-cols-3">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5">
                <p className="text-[11px] font-bold uppercase text-teal-300">
                  Số câu tự chấm
                </p>
                <p className="mt-1 text-2xl font-black text-white">
                  {effectiveSkippedCount > 0
                    ? `${gradableQuestions.length} / ${totalExamQuestions} câu`
                    : `${gradableQuestions.length} câu`}
                </p>
                {effectiveSkippedCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowEssayNotice(true)}
                    className="mt-0.5 text-left text-[11px] font-semibold text-amber-300 underline-offset-2 hover:underline"
                  >
                    Bỏ qua {effectiveSkippedCount} câu Tự luận (xem)
                  </button>
                )}
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5">
                <p className="text-[11px] font-bold uppercase text-amber-300">
                  Sức chứa phòng
                </p>
                <p className="mt-1 text-2xl font-black text-white">
                  Tối đa {maxPlayers} HS
                </p>
                <p className="text-[11px] text-indigo-200/75">
                  {isPro ? "Gói Pro / Admin" : "Gói Miễn phí"}
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5">
                <p className="text-[11px] font-bold uppercase text-sky-300">
                  Tổng thời gian làm bài
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {DURATION_MINUTE_OPTIONS.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setDurationMinutes(mins)}
                      className={`rounded-lg px-2 py-1 text-xs font-black transition ${
                        durationMinutes === mins
                          ? "bg-teal-400 text-zinc-950"
                          : "bg-white/10 text-indigo-100 hover:bg-white/20"
                      }`}
                    >
                      {mins}p
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={creating}
              onClick={() => void handleCreateRoom()}
              className="mt-7 inline-flex min-h-13 items-center justify-center gap-2 rounded-2xl border-b-4 border-teal-700 bg-teal-400 px-8 text-base font-black text-zinc-950 shadow-xl transition hover:bg-teal-300 active:translate-y-0.5 disabled:opacity-50"
            >
              {creating ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Đang tạo mã PIN 6 số...
                </>
              ) : (
                <>
                  <Sparkles className="h-5 w-5" />
                  Tạo phòng Game Live ngay
                </>
              )}
            </button>
          </div>
        </main>
      )}

      {/* TRẠNG THÁI 1: PHÒNG CHỜ (WAITING) */}
      {session && session.status === "waiting" && (
        <main className="mx-auto grid w-full max-w-[1440px] flex-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[420px_minmax(0,1fr)]">
          <section className="flex flex-col items-center justify-between rounded-3xl border border-white/15 bg-white p-6 text-center text-zinc-900 shadow-2xl">
            <div className="w-full">
              <p className="text-xs font-black uppercase tracking-widest text-[#46178f]">
                Quét mã QR hoặc truy cập /join
              </p>
              <div className="mt-3 rounded-2xl bg-[#1b1236] px-4 py-4 text-white">
                <p className="text-[11px] font-bold uppercase tracking-wider text-teal-300">
                  Mã PIN phòng Game
                </p>
                <p className="mt-1 font-mono text-5xl font-black tracking-[0.14em] text-amber-300">
                  {formatPinDisplay(session.pin_code)}
                </p>
              </div>

              {qrDataUrl && (
                <div className="mt-4 flex justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={qrDataUrl}
                    alt={`Mã QR tham gia phòng ${session.pin_code}`}
                    className="h-60 w-60 rounded-2xl border-2 border-zinc-200 p-2"
                  />
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyJoinUrl()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-100 px-3 text-xs font-bold text-zinc-800 hover:bg-zinc-200"
                >
                  {copiedLink ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-teal-600" />
                      Đã chép link
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Sao chép link
                    </>
                  )}
                </button>
                <a
                  href={`/join?pin=${session.pin_code}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 text-xs font-bold text-teal-800 hover:bg-teal-100"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Mở thử màn hình HS
                </a>
              </div>
            </div>

            <p className="mt-4 text-xs text-zinc-500">
              Khi bấm <strong>Bắt đầu</strong>, phòng sẽ tự khóa — bạn nào vào
              sau phải chờ thầy cô chấp nhận.
            </p>
          </section>

          <section className="flex flex-col justify-between rounded-3xl border border-white/15 bg-[#130d29]/85 p-6 shadow-2xl backdrop-blur-md">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div>
                  <p className="text-xs font-black uppercase tracking-wider text-teal-300">
                    Phòng chờ học sinh · Thời gian làm bài: {durationMinutes}{" "}
                    phút
                  </p>
                  <h2 className="mt-0.5 text-2xl font-black text-white">
                    {playerCount} / {maxPlayers} học sinh đã tham gia
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={updating}
                    onClick={() => void handleCloseRoomAndReset()}
                    className="inline-flex min-h-12 items-center gap-1.5 rounded-2xl border border-white/20 bg-white/10 px-4 text-xs font-bold text-indigo-100 transition hover:bg-white/20 disabled:opacity-45"
                  >
                    Đóng &amp; Đổi PIN mới
                  </button>
                  <button
                    type="button"
                    disabled={updating || playerCount === 0}
                    onClick={() => void updateRoomState("playing", 0)}
                    className="inline-flex min-h-12 items-center gap-2 rounded-2xl border-b-4 border-teal-700 bg-teal-400 px-7 text-base font-black text-zinc-950 shadow-xl transition hover:bg-teal-300 active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {updating ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <Play className="h-5 w-5 fill-current" />
                    )}
                    Bắt đầu &amp; Khóa phòng
                  </button>
                </div>
              </div>

              {leaderboard.length === 0 ? (
                <div className="flex min-h-72 flex-col items-center justify-center text-center">
                  <Users className="h-12 w-12 text-indigo-300/60" />
                  <p className="mt-3 text-lg font-bold text-white">
                    Đang chờ học sinh quét QR hoặc nhập mã PIN...
                  </p>
                  <p className="mt-1 max-w-md text-sm text-indigo-200/80">
                    Bấm <strong>“Mở thử màn hình HS”</strong> ở cột trái để test
                    luồng học sinh làm bài, hoặc bấm dấu <strong>×</strong> trên
                    tên bất kỳ bạn nào để mời ra khỏi phòng.
                  </p>
                </div>
              ) : (
                <div className="mt-5 flex flex-wrap gap-3">
                  {leaderboard.map((player) => (
                    <div
                      key={player.submissionId}
                      className="kahoot-option-pop inline-flex items-center gap-2 rounded-2xl border border-white/15 bg-white/10 py-2 pr-2.5 pl-4 text-base font-extrabold text-white shadow"
                    >
                      <span>{player.studentName}</span>
                      {player.className && (
                        <span className="rounded-lg bg-black/30 px-2 py-0.5 text-xs font-semibold text-teal-200">
                          {player.className}
                        </span>
                      )}
                      <button
                        type="button"
                        disabled={actionBusyId === player.submissionId}
                        onClick={() =>
                          void handleKickOrRejectPlayer(player.submissionId)
                        }
                        title={`Mời ${player.studentName} ra khỏi phòng`}
                        className="inline-flex h-6 w-6 items-center justify-center rounded-lg text-white/60 hover:bg-rose-500 hover:text-white disabled:opacity-40"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4 text-xs text-indigo-200/80">
              <span>
                Học sinh làm tự tốc độ qua từng câu; kết quả chỉ công bố khi hết
                giờ hoặc thầy cô kết thúc sớm.
              </span>
              {!isPro && (
                <span className="font-semibold text-amber-300">
                  Gói Miễn phí: tối đa 15 HS/phòng (Pro hỗ trợ 60 HS).
                </span>
              )}
            </div>
          </section>
        </main>
      )}

      {/* TRẠNG THÁI 2: ĐANG LÀM BÀI (PLAYING — PHÒNG ĐÃ TỰ KHÓA, THEO DÕI TIẾN ĐỘ + DUYỆT NGƯỜI VÀO SAU + KICK OUT) */}
      {session && session.status === "playing" && (
        <main className="mx-auto grid w-full max-w-[1520px] flex-1 gap-5 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          {/* Cột Trái: Đồng hồ tổng + Bảng tiến độ làm bài trực tiếp toàn lớp */}
          <section className="flex flex-col gap-5 rounded-3xl border border-white/15 bg-[#130d29]/85 p-6 shadow-2xl backdrop-blur-md">
            {/* Thanh đồng hồ + nút Kết thúc sớm */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/12 bg-black/30 p-5">
              <div className="flex items-center gap-4">
                <div
                  className={`flex h-20 w-28 items-center justify-center rounded-2xl font-mono text-3xl font-black shadow-lg ${
                    endsAtMs !== null && secondsLeft <= 30
                      ? "kahoot-timer-urgent bg-[#e21b3c] text-white"
                      : "bg-[#46178f] text-amber-300"
                  }`}
                >
                  {endsAtMs !== null
                    ? formatCountdownMmSs(secondsLeft)
                    : "Đang mở"}
                </div>
                <div>
                  <p className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-teal-300">
                    <Clock className="h-3.5 w-3.5" />
                    Cả lớp đang làm bài ({gradableQuestions.length} câu)
                  </p>
                  <h2 className="mt-1 text-xl font-black text-white sm:text-2xl">
                    {completedAllCount} / {playerCount} học sinh đã làm xong hết
                  </h2>
                  <p className="mt-0.5 text-xs text-indigo-200/80">
                    Kết quả &amp; bảng xếp hạng đang được giữ kín cho đến khi
                    hết giờ hoặc thầy cô kết thúc sớm.
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={updating}
                onClick={() => void updateRoomState("finished", 0)}
                className="inline-flex min-h-12 items-center gap-2 rounded-2xl border-b-4 border-amber-700 bg-amber-400 px-5 text-sm font-black text-zinc-950 shadow-xl transition hover:bg-amber-300 active:translate-y-0.5 disabled:opacity-50"
              >
                {updating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Flag className="h-4 w-4" />
                )}
                Kết thúc sớm &amp; Công bố kết quả
              </button>
            </div>

            {playerCount > 0 && completedAllCount >= playerCount && (
              <div className="kahoot-question-in flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400/55 bg-emerald-500/20 px-5 py-3.5 text-sm">
                <div className="flex items-center gap-2.5 font-bold text-emerald-100">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-300" />
                  <span>
                    Tất cả {completedAllCount}/{playerCount} học sinh đã hoàn
                    thành hết bài! Thầy cô có thể bấm Công bố kết quả ngay.
                  </span>
                </div>
                <button
                  type="button"
                  disabled={updating}
                  onClick={() => void updateRoomState("finished", 0)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-400 px-4 text-xs font-black text-zinc-950 hover:bg-emerald-300 disabled:opacity-50"
                >
                  <Trophy className="h-4 w-4" />
                  Công bố kết quả ngay
                </button>
              </div>
            )}

            {/* Danh sách tiến độ làm bài từng học sinh + nút Kick out */}
            <div>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-black uppercase tracking-wider text-indigo-100">
                  Tiến độ trực tiếp ({playerCount} học sinh trong phòng)
                </h3>
                <span className="text-xs text-indigo-200/75">
                  Tự động cập nhật realtime
                </span>
              </div>

              {progressOrderedPlayers.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/15 p-10 text-center text-sm text-indigo-200/75">
                  Chưa có học sinh nào trong phòng.
                </div>
              ) : (
                <ul className="grid gap-3 sm:grid-cols-2">
                  {progressOrderedPlayers.map((entry) => {
                    const pct =
                      gradableQuestions.length > 0
                        ? Math.min(
                            100,
                            Math.round(
                              (entry.answeredCount / gradableQuestions.length) *
                                100
                            )
                          )
                        : 0;
                    const doneAll =
                      gradableQuestions.length > 0 &&
                      entry.answeredCount >= gradableQuestions.length;

                    return (
                      <li
                        key={entry.submissionId}
                        className={`rounded-2xl border p-4 transition ${
                          doneAll
                            ? "border-emerald-400/50 bg-emerald-500/15"
                            : "border-white/12 bg-white/5"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-base font-extrabold text-white">
                              {entry.studentName}
                            </p>
                            <p className="text-xs text-indigo-200/80">
                              {entry.className ? `${entry.className} · ` : ""}
                              {doneAll
                                ? "Đã hoàn thành tất cả câu ✓"
                                : `Đã trả lời ${entry.answeredCount} / ${gradableQuestions.length} câu`}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span
                              className={`rounded-lg px-2.5 py-1 font-mono text-xs font-black ${
                                doneAll
                                  ? "bg-emerald-400 text-zinc-950"
                                  : "bg-white/10 text-teal-200"
                              }`}
                            >
                              {entry.answeredCount}/{gradableQuestions.length}
                            </span>
                            <button
                              type="button"
                              disabled={actionBusyId === entry.submissionId}
                              onClick={() =>
                                void handleKickOrRejectPlayer(entry.submissionId)
                              }
                              title={`Mời ${entry.studentName} ra khỏi phòng (Kick out)`}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-400/35 bg-rose-500/15 px-2 text-[11px] font-bold text-rose-200 transition hover:bg-rose-500 hover:text-white disabled:opacity-40"
                            >
                              <UserX className="h-3.5 w-3.5" />
                              Mời ra
                            </button>
                          </div>
                        </div>

                        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-black/35">
                          <div
                            className={`h-full rounded-full transition-[width] duration-500 ${
                              doneAll ? "bg-emerald-400" : "bg-teal-400"
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>

          {/* Cột Phải: Phòng chờ duyệt học sinh vào sau khi đã khóa phòng */}
          <aside className="flex flex-col gap-4 rounded-3xl border border-white/15 bg-[#130d29]/85 p-5 shadow-2xl backdrop-blur-md">
            <div className="border-b border-white/10 pb-3.5">
              <p className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-amber-300">
                <Lock className="h-3.5 w-3.5" />
                Phòng chờ duyệt ({pendingPlayers.length})
              </p>
              <p className="mt-1 text-xs leading-5 text-indigo-200/80">
                Phòng đã tự khóa khi bắt đầu. Học sinh vào sau sẽ hiện ở đây chờ
                thầy cô bấm <strong>Chấp nhận</strong> mới được làm bài.
              </p>
            </div>

            {pendingPlayers.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/15 bg-black/20 p-6 text-center text-xs text-indigo-200/75">
                Hiện không có yêu cầu xin vào phòng nào.
              </div>
            ) : (
              <ul className="space-y-2.5">
                {pendingPlayers.map((req) => (
                  <li
                    key={req.submissionId}
                    className="kahoot-option-pop rounded-2xl border border-amber-400/45 bg-amber-500/15 p-3.5"
                  >
                    <p className="text-sm font-black text-white">
                      {req.studentName}
                    </p>
                    {req.className && (
                      <p className="text-xs text-amber-100/80">
                        {req.className}
                      </p>
                    )}
                    <div className="mt-2.5 flex items-center gap-2">
                      <button
                        type="button"
                        disabled={actionBusyId === req.submissionId}
                        onClick={() =>
                          void handleApprovePlayer(req.submissionId)
                        }
                        className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-xl bg-teal-400 px-2.5 text-xs font-black text-zinc-950 hover:bg-teal-300 disabled:opacity-45"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        Chấp nhận
                      </button>
                      <button
                        type="button"
                        disabled={actionBusyId === req.submissionId}
                        onClick={() =>
                          void handleKickOrRejectPlayer(req.submissionId)
                        }
                        className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-xl border border-rose-400/40 bg-rose-500/20 px-2.5 text-xs font-bold text-rose-100 hover:bg-rose-500 hover:text-white disabled:opacity-45"
                      >
                        <X className="h-3.5 w-3.5" />
                        Từ chối
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-auto rounded-2xl border border-white/10 bg-black/25 p-3.5 text-xs text-indigo-200/85">
              <p className="font-bold text-white">Mã PIN cho bạn vào muộn:</p>
              <p className="mt-1 font-mono text-2xl font-black tracking-widest text-amber-300">
                {formatPinDisplay(session.pin_code)}
              </p>
              <a
                href={`/join?pin=${session.pin_code}`}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-teal-300 hover:underline"
              >
                <ExternalLink className="h-3 w-3" />
                Mở thử yêu cầu vào muộn
              </a>
            </div>
          </aside>
        </main>
      )}

      {/* TRẠNG THÁI 3: KẾT THÚC — CÔNG BỐ KẾT QUẢ, PODIUM TOP 3, BẢNG ĐIỂM & THỐNG KÊ TỪNG CÂU */}
      {session && session.status === "finished" && (
        <main className="relative mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
          >
            {CONFETTI_ITEMS.map((piece) => (
              <span
                key={piece.id}
                className="kahoot-confetti-loop absolute top-0 rounded-xs"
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

          <div className="relative z-10 rounded-3xl border border-amber-400/45 bg-[#1e1440]/95 p-6 shadow-2xl sm:p-8">
            <div className="text-center">
              <span className="kahoot-winner-glow mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-400 text-zinc-950">
                <Trophy className="h-9 w-9" />
              </span>
              <h1 className="mt-3 text-3xl font-black text-amber-100">
                Công Bố Kết Quả &amp; Vinh Danh
              </h1>
              <p className="mt-1 text-sm text-indigo-200">
                {exam.title} · {playerCount} học sinh tham gia
              </p>
            </div>

            {podiumOrder.length > 0 && (
              <div className="mt-8 grid grid-cols-3 items-end gap-3 sm:gap-5">
                {podiumOrder.map((player) => {
                  const isFirst = player.rank === 1;
                  const isSecond = player.rank === 2;
                  const heightClass = isFirst
                    ? "kahoot-winner-glow min-h-44 bg-gradient-to-b from-amber-300 to-amber-500 text-zinc-950"
                    : isSecond
                      ? "min-h-34 bg-gradient-to-b from-slate-100 to-slate-300 text-zinc-950"
                      : "min-h-28 bg-gradient-to-b from-orange-300 to-orange-500 text-zinc-950";
                  return (
                    <div
                      key={player.submissionId}
                      style={{
                        animationDelay: `${isFirst ? 700 : isSecond ? 350 : 100}ms`,
                      }}
                      className="kahoot-podium-rise flex flex-col items-center"
                    >
                      {isFirst && (
                        <Crown className="kahoot-crown-float mb-1 h-9 w-9 text-amber-300" />
                      )}
                      <p className="mb-2 text-center text-base font-black text-white">
                        {player.studentName}
                      </p>
                      <div
                        className={`flex w-full flex-col items-center justify-center rounded-t-2xl px-2 py-4 ${heightClass}`}
                      >
                        <span className="text-3xl font-black">
                          #{player.rank}
                        </span>
                        <span className="mt-1 font-mono text-base font-black">
                          {player.livePoints} đ
                        </span>
                        <span className="text-xs font-bold opacity-80">
                          Đúng {player.correctCount}/{gradableQuestions.length}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Bảng kết quả toàn bộ học sinh */}
            <div className="mt-8 overflow-x-auto rounded-2xl border border-white/10 bg-black/25">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="border-b border-white/10 text-[11px] uppercase text-indigo-200">
                  <tr>
                    <th className="px-4 py-3">Hạng</th>
                    <th className="px-4 py-3">Học sinh</th>
                    <th className="px-4 py-3">Lớp / Tổ</th>
                    <th className="px-4 py-3 text-right">Đã làm</th>
                    <th className="px-4 py-3 text-right">Câu đúng</th>
                    <th className="px-4 py-3 text-right">Điểm Game</th>
                    <th className="px-4 py-3 text-right">Thang 10</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {leaderboard.map((entry) => (
                    <tr key={entry.submissionId}>
                      <td className="px-4 py-2.5 font-black text-amber-300">
                        #{entry.rank}
                      </td>
                      <td className="px-4 py-2.5 font-bold text-white">
                        {entry.studentName}
                      </td>
                      <td className="px-4 py-2.5 text-indigo-200">
                        {entry.className || "—"}
                      </td>
                      <td className="px-4 py-2.5 text-right text-indigo-200">
                        {entry.answeredCount}/{gradableQuestions.length}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold text-emerald-300">
                        {entry.correctCount}/{gradableQuestions.length}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-black text-teal-300">
                        {entry.livePoints}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-white">
                        {formatScoreVi(entry.score)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Thống kê tỷ lệ đúng theo từng câu hỏi */}
            {questionStats.length > 0 && (
              <div className="mt-6 rounded-2xl border border-white/12 bg-black/25 p-4">
                <p className="text-xs font-black uppercase tracking-wider text-teal-300">
                  Thống kê tỷ lệ làm đúng từng câu hỏi
                </p>
                <ul className="mt-3 space-y-2">
                  {questionStats.map((qs) => {
                    const rate =
                      qs.answeredCount > 0
                        ? Math.round((qs.correctCount / qs.answeredCount) * 100)
                        : 0;
                    return (
                      <li
                        key={qs.questionId}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <span className="mr-2 font-black text-amber-300">
                            Câu {qs.index + 1}:
                          </span>
                          <span className="text-white">
                            <MathText text={qs.content} />
                          </span>
                        </div>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 font-black ${
                            rate >= 70
                              ? "bg-emerald-500/25 text-emerald-200"
                              : rate >= 40
                                ? "bg-amber-500/25 text-amber-200"
                                : "bg-rose-500/25 text-rose-200"
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {qs.correctCount}/{qs.answeredCount} đúng ({rate}%)
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setSession(null)}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-5 text-sm font-bold text-white hover:bg-white/20"
              >
                Tạo phòng chơi ván mới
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
        </main>
      )}

      {/* Hộp thoại lưu ý khi đề có câu Tự luận */}
      {showEssayNotice && effectiveSkippedCount > 0 && !session && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="live-essay-notice-title"
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#120b26]/85 p-4 backdrop-blur-sm"
        >
          <div className="my-auto flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-amber-400/45 bg-[#1b1236] text-white shadow-2xl">
            <div className="flex items-start gap-3 border-b border-white/10 px-6 py-4">
              <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300">
                <AlertTriangle className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-black uppercase tracking-wider text-amber-300">
                  Lưu ý trước khi mở Game Live QR
                </p>
                <h2
                  id="live-essay-notice-title"
                  className="mt-0.5 text-lg font-extrabold text-white"
                >
                  Đề có {effectiveSkippedCount} câu Tự luận sẽ không đưa vào
                  Game Live QR
                </h2>
              </div>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
              <p className="text-sm leading-6 text-indigo-100">
                Game Live QR chỉ chơi và chấm tự động nhanh trên điện thoại cho{" "}
                <strong className="text-teal-300">
                  {gradableQuestions.length} / {totalExamQuestions} câu
                </strong>{" "}
                (Trắc nghiệm A/B/C/D, Đúng/Sai 4 ý, Trả lời ngắn). Nếu thầy cô
                muốn chiếu chữa đủ cả câu Tự luận trên lớp, hãy chuyển sang chế
                độ{" "}
                <strong className="text-amber-300">
                  Chiếu Tivi &amp; Vòng quay
                </strong>
                .
              </p>

              {skippedEssayQuestions.length > 0 && (
                <div className="space-y-2.5 rounded-2xl border border-white/12 bg-black/25 p-4">
                  <p className="text-xs font-black uppercase tracking-wider text-amber-200">
                    Danh sách {skippedEssayQuestions.length} câu Tự luận được
                    tạm bỏ qua:
                  </p>
                  <ul className="space-y-2.5">
                    {skippedEssayQuestions.map((q, idx) => (
                      <li
                        key={q.id}
                        className="rounded-xl border border-white/10 bg-white/5 p-3 text-sm"
                      >
                        <div className="mb-1 flex flex-wrap items-center gap-2 text-[11px]">
                          <span className="rounded-md bg-amber-400/20 px-2 py-0.5 font-bold text-amber-200">
                            Câu tự luận {idx + 1}
                          </span>
                          <span className="rounded-md bg-white/10 px-2 py-0.5 font-semibold text-indigo-200">
                            {formatScoreVi(q.points)} điểm
                          </span>
                          {q.topic && (
                            <span className="text-indigo-200/75">
                              · {q.topic}
                            </span>
                          )}
                        </div>
                        <div className="font-semibold leading-6 text-white">
                          <MathText text={q.content} />
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <p className="text-xs text-indigo-200/80">
                Thầy cô muốn tiếp tục mở Game Live QR với{" "}
                <strong className="text-white">
                  {gradableQuestions.length} câu
                </strong>{" "}
                hay chuyển sang màn hình Chiếu Tivi để dùng đủ cả{" "}
                <strong className="text-white">
                  {totalExamQuestions} câu
                </strong>
                ?
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-white/10 px-6 py-4">
              <Link
                href={`/play/${exam.id}/host`}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-amber-300/60 bg-amber-400/15 px-4 text-xs font-black text-amber-200 transition hover:bg-amber-400/25 sm:text-sm"
              >
                <Tv className="h-4 w-4" />
                Không, chuyển sang Chiếu Tivi ({totalExamQuestions} câu)
              </Link>
              <button
                type="button"
                onClick={() => setShowEssayNotice(false)}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border-b-4 border-teal-700 bg-teal-400 px-5 text-xs font-black text-zinc-950 transition hover:bg-teal-300 active:translate-y-0.5 sm:text-sm"
              >
                <Gamepad2 className="h-4 w-4" />
                Tiếp tục Game Live QR ({gradableQuestions.length} câu)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
