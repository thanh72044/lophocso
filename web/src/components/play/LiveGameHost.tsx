"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { createClient } from "@/lib/supabase/client";
import {
  QUESTION_TYPE_LABELS,
  formatScoreVi,
  type StandardType,
} from "@/lib/exams/matrix";
import {
  OPTION_LETTERS,
  STATEMENT_LETTERS,
  extractQuestionImage,
  normalizeAnswerData,
  type ExamQuestionRecord,
  type MultipleChoiceAnswerData,
  type ShortAnswerData,
  type TrueFalse4AnswerData,
} from "@/lib/exams/questions";
import {
  formatPinDisplay,
  type LiveGameStatus,
  type LiveLeaderboardEntry,
} from "@/lib/game/liveGame";
import { MathText } from "@/components/exams/MathText";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Crown,
  ExternalLink,
  Eye,
  Gamepad2,
  Loader2,
  Play,
  QrCode,
  Sparkles,
  Trophy,
  Tv,
  Users,
  X,
} from "lucide-react";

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
  maxPlayers: number;
  isPro: boolean;
}

interface ActiveSessionInfo {
  id: string;
  pin_code: string;
  status: LiveGameStatus;
  current_question_index: number;
}

const KAHOOT_COLORS = [
  { bg: "bg-[#e21b3c]", border: "border-b-4 border-[#a5112a]", label: "▲" },
  { bg: "bg-[#1368ce]", border: "border-b-4 border-[#0c4a96]", label: "◆" },
  { bg: "bg-[#d89e00]", border: "border-b-4 border-[#9f7400]", label: "●" },
  { bg: "bg-[#26890c]", border: "border-b-4 border-[#195e07]", label: "■" },
] as const;

const TIMER_OPTIONS = [20, 30, 45, 60] as const;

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

export function LiveGameHost({
  exam,
  gradableQuestions,
  skippedEssayCount,
  skippedEssayQuestions = [],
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

  const [session, setSession] = useState<ActiveSessionInfo | null>(null);
  const [showEssayNotice, setShowEssayNotice] = useState<boolean>(
    () => effectiveSkippedCount > 0 && gradableQuestions.length > 0
  );
  const [creating, setCreating] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [qrDataUrl, setQrDataUrl] = useState("");
  const [copiedLink, setCopiedLink] = useState(false);

  const [leaderboard, setLeaderboard] = useState<LiveLeaderboardEntry[]>([]);
  const [playerCount, setPlayerCount] = useState(0);
  const [responseStats, setResponseStats] = useState<{
    answeredCount: number;
    correctCount: number;
    mcCounts: [number, number, number, number];
  }>({ answeredCount: 0, correctCount: 0, mcCounts: [0, 0, 0, 0] });

  const [revealed, setRevealed] = useState(false);
  const [timerDuration, setTimerDuration] = useState<number>(30);
  const [timerLeft, setTimerLeft] = useState<number>(30);
  const [timerRunning, setTimerRunning] = useState(false);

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

  // Đồng bộ bảng điểm & số người trả lời từ server
  const refreshSessionState = useCallback(async (sessionId: string) => {
    try {
      const res = await fetch(`/api/game/sessions/${sessionId}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        session?: ActiveSessionInfo;
        playerCount?: number;
        leaderboard?: LiveLeaderboardEntry[];
        responseStats?: {
          answeredCount: number;
          correctCount: number;
          mcCounts: [number, number, number, number];
        };
      };
      if (typeof data.playerCount === "number") {
        setPlayerCount(data.playerCount);
      }
      if (Array.isArray(data.leaderboard)) {
        setLeaderboard(data.leaderboard);
      }
      if (data.responseStats) {
        setResponseStats(data.responseStats);
      }
    } catch {
      // Bỏ qua lỗi mạng thoáng qua, lần đồng bộ sau sẽ cập nhật
    }
  }, []);

  // Kết nối kênh Supabase Realtime Broadcast + polling dự phòng 2.5s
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

  // Đồng hồ đếm ngược khi đang mở câu hỏi
  useEffect(() => {
    if (!timerRunning || session?.status !== "playing") return;
    const id = setInterval(() => {
      setTimerLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          setRevealed(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning, session?.status]);

  async function broadcastStateChange(payload: {
    status: LiveGameStatus;
    currentQuestionIndex: number;
  }) {
    if (!channelRef.current) return;
    try {
      await channelRef.current.send({
        type: "broadcast",
        event: "state_changed",
        payload,
      });
    } catch {
      // Học sinh vẫn có polling dự phòng nên không bị kẹt
    }
  }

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
      setPlayerCount(0);
      setRevealed(false);
      setResponseStats({ answeredCount: 0, correctCount: 0, mcCounts: [0, 0, 0, 0] });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Lỗi kết nối khi tạo phòng Game."
      );
    } finally {
      setCreating(false);
    }
  }

  async function updateRoomState(
    nextStatus: LiveGameStatus,
    nextQuestionIndex: number
  ) {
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
      setRevealed(false);
      setResponseStats({ answeredCount: 0, correctCount: 0, mcCounts: [0, 0, 0, 0] });

      if (nextStatus === "playing") {
        setTimerLeft(timerDuration);
        setTimerRunning(true);
      } else {
        setTimerRunning(false);
      }

      await broadcastStateChange({
        status: data.session.status,
        currentQuestionIndex: data.session.current_question_index,
      });
      void refreshSessionState(data.session.id);
    } finally {
      setUpdating(false);
    }
  }

  async function handleKickPlayer(submissionId: string) {
    if (!session) return;
    await fetch(`/api/game/sessions/${session.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kickSubmissionId: submissionId }),
    });
    void refreshSessionState(session.id);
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

  const currentQuestion = session
    ? gradableQuestions[session.current_question_index] ?? null
    : null;
  const questionImage = currentQuestion
    ? extractQuestionImage(currentQuestion.answer_data)
    : {};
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
              {gradableQuestions.length} / {totalExamQuestions} câu tự chấm realtime
              {effectiveSkippedCount > 0
                ? ` (bỏ qua ${effectiveSkippedCount} câu tự luận)`
                : ""}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {session && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-400/50 bg-amber-400/15 px-3 py-1.5 text-xs font-black text-amber-200">
              <span>PIN:</span>
              <span className="font-mono text-base tracking-wider text-white">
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

      {/* TRẠNG THÁI 0: Chưa mở phòng -> Chọn cấu hình & Bấm mở phòng Game Live */}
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
              Học sinh quét mã QR hoặc mở trang <strong>/join</strong> nhập mã
              PIN 6 số (không cần đăng nhập). Hệ thống chấm điểm bảo mật trên
              máy chủ và cập nhật bảng xếp hạng trực tiếp lên Tivi!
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
                  Thời gian mỗi câu
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {TIMER_OPTIONS.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setTimerDuration(sec)}
                      className={`rounded-lg px-2 py-1 text-xs font-black transition ${
                        timerDuration === sec
                          ? "bg-teal-400 text-zinc-950"
                          : "bg-white/10 text-indigo-100 hover:bg-white/20"
                      }`}
                    >
                      {sec}s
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

      {/* TRẠNG THÁI 1: PHÒNG CHỜ (WAITING) — Mã PIN 6 số lớn + QR + Danh sách HS đang vào */}
      {session && session.status === "waiting" && (
        <main className="mx-auto grid w-full max-w-[1440px] flex-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[420px_minmax(0,1fr)]">
          {/* Cột Trái: Mã PIN + Mã QR */}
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
              Bảo mật đáp án: trình duyệt học sinh chỉ nhận đề bài, server tự
              chấm điểm 100%.
            </p>
          </section>

          {/* Cột Phải: Phòng chờ học sinh & nút Bắt đầu */}
          <section className="flex flex-col justify-between rounded-3xl border border-white/15 bg-[#130d29]/85 p-6 shadow-2xl backdrop-blur-md">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div>
                  <p className="text-xs font-black uppercase tracking-wider text-teal-300">
                    Phòng chờ học sinh
                  </p>
                  <h2 className="mt-0.5 text-2xl font-black text-white">
                    {playerCount} / {maxPlayers} học sinh đã tham gia
                  </h2>
                </div>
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
                  Bắt đầu Game ({gradableQuestions.length} câu)
                </button>
              </div>

              {leaderboard.length === 0 ? (
                <div className="flex min-h-72 flex-col items-center justify-center text-center">
                  <Users className="h-12 w-12 text-indigo-300/60" />
                  <p className="mt-3 text-lg font-bold text-white">
                    Đang chờ học sinh quét QR hoặc nhập mã PIN...
                  </p>
                  <p className="mt-1 max-w-md text-sm text-indigo-200/80">
                    Thầy cô có thể bấm <strong>“Mở thử màn hình HS”</strong> ở
                    cột trái trong 1 tab mới để tự trải nghiệm luồng chơi ngay!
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
                        onClick={() => void handleKickPlayer(player.submissionId)}
                        title={`Mời ${player.studentName} ra khỏi phòng`}
                        className="inline-flex h-6 w-6 items-center justify-center rounded-lg text-white/60 hover:bg-rose-500 hover:text-white"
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
                Đáp án sẽ tự động chấm khi học sinh nộp bài trên điện thoại.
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

      {/* TRẠNG THÁI 2: ĐANG CHƠI (PLAYING) — Sân khấu câu hỏi + Đếm số HS trả lời + BXH realtime */}
      {session && session.status === "playing" && currentQuestion && (
        <main className="mx-auto grid w-full max-w-[1680px] flex-1 gap-5 px-4 py-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <section
            key={currentQuestion.id}
            className="flex min-w-0 flex-col justify-between gap-4 rounded-3xl border border-white/12 bg-black/25 p-5 shadow-2xl backdrop-blur-sm sm:p-6"
          >
            {/* Tầng 1: Câu hỏi trắng căn giữa */}
            <div className="kahoot-question-in rounded-2xl bg-white px-6 py-4 text-center text-zinc-900 shadow-xl">
              <div className="mb-2 flex flex-wrap items-center justify-center gap-2">
                <span className="rounded-full bg-[#46178f] px-3.5 py-1 text-xs font-black text-white">
                  Câu {session.current_question_index + 1} /{" "}
                  {gradableQuestions.length}
                </span>
                <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-teal-800">
                  {QUESTION_TYPE_LABELS[currentQuestion.question_type].short}
                </span>
                <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
                  {formatScoreVi(currentQuestion.points)} điểm
                </span>
              </div>
              <div className="text-xl font-extrabold text-zinc-950 sm:text-3xl">
                <MathText text={currentQuestion.content} />
              </div>
            </div>

            {/* Tầng 2: Đồng hồ | Hình ảnh lớn ở giữa | Bộ đếm số HS đã trả lời */}
            <div className="grid items-center gap-4 md:grid-cols-[130px_minmax(0,1fr)_165px]">
              <div className="flex flex-col items-center">
                <div
                  className={`flex h-22 w-22 items-center justify-center rounded-full font-mono text-3xl font-black shadow-xl ${
                    timerRunning && timerLeft <= 5
                      ? "kahoot-timer-urgent bg-[#e21b3c]"
                      : "bg-[#46178f]"
                  }`}
                >
                  {timerLeft}s
                </div>
                <p className="mt-1.5 text-[11px] font-bold text-indigo-200">
                  {revealed ? "Đã chốt câu" : "Đang nhận đáp án"}
                </p>
              </div>

              <div className="flex items-center justify-center">
                {questionImage.imageUrl ? (
                  <figure className="kahoot-media-in mx-auto flex max-w-3xl flex-col items-center rounded-2xl bg-white p-3 shadow-xl">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={questionImage.imageUrl}
                      alt={questionImage.imageCaption || "Hình minh họa"}
                      className="max-h-[38vh] w-auto max-w-full rounded-xl object-contain"
                    />
                    {questionImage.imageCaption && (
                      <figcaption className="mt-2 text-center text-sm italic text-zinc-700">
                        {questionImage.imageCaption}
                      </figcaption>
                    )}
                  </figure>
                ) : (
                  <p className="text-center text-sm font-semibold text-indigo-200/80">
                    Học sinh đang chọn đáp án trên điện thoại...
                  </p>
                )}
              </div>

              <div className="flex flex-col items-center gap-2 rounded-2xl border border-white/15 bg-white/10 p-3 text-center">
                <span className="text-3xl font-black text-teal-300 tabular-nums">
                  {responseStats.answeredCount}
                  <span className="text-base text-white/60">
                    /{playerCount}
                  </span>
                </span>
                <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-100">
                  Đã trả lời
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setRevealed(true);
                    setTimerRunning(false);
                  }}
                  disabled={revealed}
                  className="inline-flex h-9 w-full items-center justify-center gap-1 rounded-xl bg-amber-400 px-2.5 text-xs font-black text-zinc-950 hover:bg-amber-300 disabled:opacity-45"
                >
                  <Eye className="h-3.5 w-3.5" />
                  {revealed ? "Đã mở đáp án" : "Chốt & Mở đáp án"}
                </button>
              </div>
            </div>

            {/* Tầng 3: Các lựa chọn + biểu đồ phân bố khi mở đáp án */}
            <div>
              {currentQuestion.question_type === "multiple_choice" &&
                (() => {
                  const mc = normalizeAnswerData(
                    "multiple_choice",
                    currentQuestion.answer_data
                  ) as MultipleChoiceAnswerData;
                  return (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {OPTION_LETTERS.map((letter, idx) => {
                        const isCorrect = mc.correctIndex === idx;
                        const pickedCount = responseStats.mcCounts[idx];
                        const theme = KAHOOT_COLORS[idx];
                        return (
                          <div
                            key={letter}
                            className={`flex items-center justify-between gap-3 rounded-2xl px-5 py-4 text-white shadow-lg transition ${theme.bg} ${theme.border} ${
                              revealed
                                ? isCorrect
                                  ? "kahoot-correct-pulse ring-4 ring-white"
                                  : "opacity-35 saturate-50"
                                : ""
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-black/25 text-base font-black">
                                {letter}
                              </span>
                              <span className="min-w-0 text-lg font-extrabold">
                                <MathText text={mc.options[idx]} />
                              </span>
                            </div>
                            {revealed && (
                              <div className="flex shrink-0 items-center gap-2">
                                <span className="rounded-lg bg-black/30 px-2.5 py-1 text-xs font-black">
                                  {pickedCount} bạn
                                </span>
                                {isCorrect && (
                                  <CheckCircle2 className="h-7 w-7 text-white" />
                                )}
                              </div>
                            )}
                          </div>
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
                    <ul className="grid gap-2.5 sm:grid-cols-2">
                      {STATEMENT_LETTERS.map((letter, idx) => {
                        const st = tf.statements[idx];
                        return (
                          <li
                            key={letter}
                            className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-base font-bold ${
                              revealed
                                ? st.isTrue
                                  ? "border-emerald-300 bg-[#26890c]/85"
                                  : "border-rose-300 bg-[#e21b3c]/80"
                                : "border-white/15 bg-white/10"
                            }`}
                          >
                            <span>
                              {letter}) <MathText text={st.text} />
                            </span>
                            {revealed && (
                              <span className="shrink-0 rounded-lg bg-white px-2.5 py-0.5 text-xs font-black text-zinc-950">
                                {st.isTrue ? "Đúng" : "Sai"}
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
                    <div className="rounded-2xl border-2 border-emerald-300 bg-[#26890c]/90 p-5 text-center">
                      <p className="text-xs font-black uppercase text-emerald-100">
                        Đáp án chính xác ({responseStats.correctCount}/
                        {responseStats.answeredCount} bạn đúng)
                      </p>
                      <p className="mt-1 text-3xl font-black text-white">
                        <MathText text={sa.answer} />
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-dashed border-white/25 bg-white/5 p-5 text-center text-sm text-indigo-100">
                      Học sinh đang gõ câu trả lời ngắn trên điện thoại...
                    </div>
                  );
                })()}
            </div>

            {/* Điều hướng sang câu tiếp theo hoặc Kết thúc */}
            <div className="flex items-center justify-between border-t border-white/10 pt-3">
              <span className="text-xs font-semibold text-indigo-200/80">
                {revealed
                  ? `Có ${responseStats.correctCount} / ${responseStats.answeredCount} học sinh trả lời đúng câu này.`
                  : "Bấm “Chốt & Mở đáp án” khi hết giờ hoặc cả lớp đã nộp."}
              </span>

              {session.current_question_index < gradableQuestions.length - 1 ? (
                <button
                  type="button"
                  disabled={updating}
                  onClick={() =>
                    void updateRoomState(
                      "playing",
                      session.current_question_index + 1
                    )
                  }
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border-b-4 border-teal-700 bg-teal-400 px-5 text-sm font-black text-zinc-950 hover:bg-teal-300 disabled:opacity-50"
                >
                  Câu tiếp theo
                  <ChevronRight className="h-5 w-5" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={updating}
                  onClick={() =>
                    void updateRoomState(
                      "finished",
                      session.current_question_index
                    )
                  }
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border-b-4 border-amber-700 bg-amber-400 px-5 text-sm font-black text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
                >
                  <Trophy className="h-4 w-4" />
                  Kết thúc &amp; Vinh danh Top 3
                </button>
              )}
            </div>
          </section>

          {/* Cột Phải: Bảng xếp hạng Realtime */}
          <aside className="rounded-3xl border border-white/15 bg-[#130d29]/85 p-5 shadow-2xl backdrop-blur-md">
            <p className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-amber-300">
              <Trophy className="h-4 w-4" />
              Bảng xếp hạng trực tiếp
            </p>
            <ul className="mt-4 space-y-2">
              {leaderboard.slice(0, 10).map((entry) => (
                <li
                  key={entry.submissionId}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs ${
                    entry.rank === 1 && entry.livePoints > 0
                      ? "border-amber-400/60 bg-amber-400/15"
                      : "border-white/10 bg-white/5"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-black ${
                        entry.rank === 1
                          ? "bg-amber-400 text-zinc-950"
                          : entry.rank === 2
                            ? "bg-slate-200 text-zinc-950"
                            : entry.rank === 3
                              ? "bg-orange-400 text-zinc-950"
                              : "bg-white/10 text-indigo-100"
                      }`}
                    >
                      {entry.rank}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-extrabold text-white">
                        {entry.studentName}
                      </p>
                      <p className="text-[10px] text-indigo-200/75">
                        Đúng {entry.correctCount}/{gradableQuestions.length}
                        {entry.streak >= 2 ? ` · 🔥${entry.streak}` : ""}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-sm font-black text-amber-300">
                    {entry.livePoints}
                  </span>
                </li>
              ))}
            </ul>
          </aside>
        </main>
      )}

      {/* TRẠNG THÁI 3: KẾT THÚC — BỤC VINH DANH PODIUM TOP 3 + BẢNG ĐIỂM TOÀN LỚP */}
      {session && session.status === "finished" && (
        <main className="relative mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6">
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
                Vinh Danh Bảng Vàng Game Live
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
                      <td className="px-4 py-2.5 text-right font-semibold">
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

      {/* Hộp thoại lưu ý khi đề có câu Tự luận: hiển thị câu tự luận để giáo viên quyết định Tiếp tục hay chuyển sang Chiếu Tivi */}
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
                độ <strong className="text-amber-300">Chiếu Tivi &amp; Vòng quay</strong>.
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

