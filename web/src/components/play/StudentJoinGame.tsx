"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { OPTION_LETTERS, STATEMENT_LETTERS } from "@/lib/exams/questions";
import {
  formatPinDisplay,
  normalizePinCode,
  type AdmissionStatus,
  type LiveGameStatus,
  type LiveLeaderboardEntry,
  type LiveSubmittedAnswer,
  type StudentQuestionReviewItem,
  type StudentSafeQuestion,
} from "@/lib/game/liveGame";
import { MathText } from "@/components/exams/MathText";
import {
  AlertCircle,
  BookOpenCheck,
  CheckCircle2,
  Clock,
  Gamepad2,
  Loader2,
  Lock,
  Send,
  Trophy,
  XCircle,
} from "lucide-react";

interface StudentSessionState {
  sessionId: string;
  pinCode: string;
  examTitle: string;
  submissionId: string;
  playerToken: string;
  studentName: string;
  className: string | null;
}

const STUDENT_KAHOOT_THEMES = [
  "bg-[#e21b3c] border-b-4 border-[#a5112a] active:translate-y-0.5",
  "bg-[#1368ce] border-b-4 border-[#0c4a96] active:translate-y-0.5",
  "bg-[#d89e00] border-b-4 border-[#9f7400] active:translate-y-0.5",
  "bg-[#26890c] border-b-4 border-[#195e07] active:translate-y-0.5",
] as const;

export function StudentJoinGame({ initialPin = "" }: { initialPin?: string }) {
  const supabase = useMemo(() => createClient(), []);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const questionOpenedAtRef = useRef<number>(0);

  const [pinInput, setPinInput] = useState(() => normalizePinCode(initialPin));
  const [nameInput, setNameInput] = useState("");
  const [classInput, setClassInput] = useState("");
  const [joining, setJoining] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [player, setPlayer] = useState<StudentSessionState | null>(null);
  const [status, setStatus] = useState<LiveGameStatus>("waiting");
  const [admissionStatus, setAdmissionStatus] =
    useState<AdmissionStatus>("approved");
  const [questions, setQuestions] = useState<StudentSafeQuestion[]>([]);
  const [answeredIds, setAnsweredIds] = useState<string[]>([]);
  const [totalQuestions, setTotalQuestions] = useState(0);
  const [playerCount, setPlayerCount] = useState(1);
  const [submitting, setSubmitting] = useState(false);

  // Chỉ nhận được từ server khi status === "finished"
  const [myStats, setMyStats] = useState<{
    livePoints: number;
    score: number;
    correctCount: number;
    streak: number;
    rank: number;
  } | null>(null);
  const [topLeaderboard, setTopLeaderboard] = useState<LiveLeaderboardEntry[]>(
    []
  );
  const [reviewItems, setReviewItems] = useState<StudentQuestionReviewItem[]>(
    []
  );

  // Input cho dạng Đúng/Sai 4 ý & Trả lời ngắn
  const [tfChoices, setTfChoices] = useState<
    [boolean | null, boolean | null, boolean | null, boolean | null]
  >([null, null, null, null]);
  const [shortText, setShortText] = useState("");

  // Câu hỏi tiếp theo học sinh chưa trả lời (tự động tiến tới ngay sau mỗi câu!)
  const nextQuestion = useMemo(() => {
    const doneSet = new Set(answeredIds);
    return questions.find((q) => !doneSet.has(q.id)) ?? null;
  }, [questions, answeredIds]);

  const finishedAllQuestions =
    status === "playing" &&
    admissionStatus === "approved" &&
    questions.length > 0 &&
    !nextQuestion;

  const syncFromServer = useCallback(
    async (sessionInfo: StudentSessionState) => {
      try {
        const qs = new URLSearchParams({
          pin: sessionInfo.pinCode,
          submissionId: sessionInfo.submissionId,
          token: sessionInfo.playerToken,
        });
        const res = await fetch(`/api/game/state?${qs.toString()}`, {
          cache: "no-store",
        });
        const data = (await res.json()) as {
          error?: string;
          kicked?: boolean;
          status?: LiveGameStatus;
          admissionStatus?: AdmissionStatus;
          totalQuestions?: number;
          playerCount?: number;
          questions?: StudentSafeQuestion[];
          answeredQuestionIds?: string[];
          myStats?: NonNullable<typeof myStats>;
          topLeaderboard?: LiveLeaderboardEntry[];
          reviewItems?: StudentQuestionReviewItem[];
        };

        if (!res.ok) {
          if (data.kicked) {
            setErrorMsg(
              data.error ?? "Bạn đã bị mời ra khỏi phòng Game này."
            );
            setPlayer(null);
            setQuestions([]);
            setAnsweredIds([]);
          }
          return;
        }

        if (data.status) setStatus(data.status);
        if (data.admissionStatus) setAdmissionStatus(data.admissionStatus);
        if (typeof data.totalQuestions === "number") {
          setTotalQuestions(data.totalQuestions);
        }
        if (typeof data.playerCount === "number") {
          setPlayerCount(data.playerCount);
        }
        if (Array.isArray(data.questions)) {
          setQuestions((prev) =>
            prev.length === 0 && data.questions && data.questions.length > 0
              ? data.questions
              : data.questions && data.questions.length > 0
                ? data.questions
                : prev
          );
          if (questionOpenedAtRef.current === 0 && data.questions.length > 0) {
            questionOpenedAtRef.current = new Date().getTime();
          }
        }
        if (Array.isArray(data.answeredQuestionIds)) {
          setAnsweredIds((prev) => {
            const merged = new Set([...prev, ...data.answeredQuestionIds!]);
            return Array.from(merged);
          });
        }
        if (data.myStats) setMyStats(data.myStats);
        if (Array.isArray(data.topLeaderboard)) {
          setTopLeaderboard(data.topLeaderboard);
        }
        if (Array.isArray(data.reviewItems)) {
          setReviewItems(data.reviewItems);
        }
      } catch {
        // Bỏ qua lỗi mạng tạm thời
      }
    },
    []
  );

  // Kết nối Supabase Realtime Broadcast + polling dự phòng 2.5s
  useEffect(() => {
    if (!player) return;

    const channel = supabase.channel(`game:pin:${player.pinCode}`, {
      config: { broadcast: { self: false } },
    });

    channel
      .on("broadcast", { event: "state_changed" }, () => {
        void syncFromServer(player);
      })
      .subscribe((subStatus) => {
        if (subStatus === "SUBSCRIBED") {
          void channel.send({
            type: "broadcast",
            event: "player_joined",
            payload: { submissionId: player.submissionId },
          });
        }
        void syncFromServer(player);
      });

    channelRef.current = channel;

    const interval = setInterval(() => {
      if (status !== "finished") {
        void syncFromServer(player);
      }
    }, 2500);

    return () => {
      clearInterval(interval);
      void supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [player, status, supabase, syncFromServer]);

  async function handleJoinSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);
    const cleanPin = normalizePinCode(pinInput);
    if (cleanPin.length !== 6) {
      setErrorMsg("Vui lòng nhập đủ 6 chữ số mã PIN.");
      return;
    }
    if (nameInput.trim().length < 2) {
      setErrorMsg("Vui lòng nhập họ tên của bạn.");
      return;
    }

    setJoining(true);
    try {
      const res = await fetch("/api/game/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pinCode: cleanPin,
          studentName: nameInput.trim(),
          className: classInput.trim(),
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        sessionId?: string;
        pinCode?: string;
        examTitle?: string;
        status?: LiveGameStatus;
        admissionStatus?: AdmissionStatus;
        totalQuestions?: number;
        submissionId?: string;
        playerToken?: string;
        studentName?: string;
        className?: string | null;
      };

      if (
        !res.ok ||
        !data.submissionId ||
        !data.playerToken ||
        !data.sessionId
      ) {
        setErrorMsg(data.error ?? "Không thể tham gia phòng Game.");
        return;
      }

      const nextPlayer: StudentSessionState = {
        sessionId: data.sessionId,
        pinCode: data.pinCode ?? cleanPin,
        examTitle: data.examTitle ?? "Phòng Game LớpHọcSố",
        submissionId: data.submissionId,
        playerToken: data.playerToken,
        studentName: data.studentName ?? nameInput.trim(),
        className: data.className ?? null,
      };

      setPlayer(nextPlayer);
      setStatus(data.status ?? "waiting");
      setAdmissionStatus(data.admissionStatus ?? "approved");
      setTotalQuestions(data.totalQuestions ?? 0);
      setAnsweredIds([]);
      setQuestions([]);
      setMyStats(null);
      setReviewItems([]);
      setTopLeaderboard([]);
      questionOpenedAtRef.current = new Date().getTime();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Lỗi kết nối. Vui lòng thử lại."
      );
    } finally {
      setJoining(false);
    }
  }

  async function submitAnswer(answer: LiveSubmittedAnswer) {
    if (!player || !nextQuestion || submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    const openedAt = questionOpenedAtRef.current;
    const elapsedMs =
      openedAt > 0 ? Math.max(0, new Date().getTime() - openedAt) : 0;

    try {
      const res = await fetch("/api/game/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: player.sessionId,
          submissionId: player.submissionId,
          playerToken: player.playerToken,
          questionId: nextQuestion.id,
          answer,
          elapsedMs,
          timeLimitSec: 30,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        kicked?: boolean;
        accepted?: boolean;
      };

      if (!res.ok) {
        if (data.kicked) {
          setErrorMsg(data.error ?? "Bạn đã bị mời ra khỏi phòng Game này.");
          setPlayer(null);
          return;
        }
        setErrorMsg(data.error ?? "Không gửi được câu trả lời.");
        void syncFromServer(player);
        return;
      }

      // Chuyển thẳng sang câu hỏi tiếp theo ngay lập tức (chưa hiện kết quả đúng/sai!)
      setAnsweredIds((prev) =>
        prev.includes(nextQuestion.id) ? prev : [...prev, nextQuestion.id]
      );
      setTfChoices([null, null, null, null]);
      setShortText("");
      questionOpenedAtRef.current = new Date().getTime();

      if (channelRef.current) {
        void channelRef.current.send({
          type: "broadcast",
          event: "answer_submitted",
          payload: { submissionId: player.submissionId },
        });
      }
    } catch {
      setErrorMsg("Mất kết nối khi gửi đáp án. Vui lòng thử lại.");
    } finally {
      setSubmitting(false);
    }
  }

  // MÀN HÌNH 1: NHẬP MÃ PIN 6 SỐ + HỌ TÊN
  if (!player) {
    return (
      <div className="tv-stage-bg flex min-h-screen flex-col items-center justify-center px-4 py-8 text-white">
        <div className="w-full max-w-md rounded-3xl border border-white/15 bg-[#130d29]/90 p-6 shadow-2xl backdrop-blur-md sm:p-8">
          <div className="text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-400 text-zinc-950 shadow-lg">
              <BookOpenCheck className="h-7 w-7" />
            </span>
            <h1 className="mt-3 text-2xl font-black tracking-tight">
              Tham gia Game LớpHọcSố
            </h1>
            <p className="mt-1 text-xs text-indigo-200">
              Nhập mã PIN 6 số trên màn hình Tivi (không cần tạo tài khoản)
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-2xl border border-orange-400/50 bg-orange-500/20 px-4 py-3 text-xs font-semibold text-orange-100"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleJoinSubmit} className="mt-5 space-y-4">
            <label className="block text-xs font-bold text-indigo-100">
              Mã PIN phòng Game (6 số) *
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={pinInput}
                onChange={(e) => setPinInput(normalizePinCode(e.target.value))}
                placeholder="VD: 482915"
                className="mt-1.5 w-full rounded-2xl border-2 border-white/20 bg-white px-4 py-3 text-center font-mono text-2xl font-black tracking-[0.25em] text-zinc-950 outline-none focus:border-teal-400"
              />
            </label>

            <label className="block text-xs font-bold text-indigo-100">
              Họ và tên học sinh *
              <input
                type="text"
                required
                maxLength={50}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="VD: Nguyễn Văn An"
                className="mt-1.5 w-full rounded-2xl border-2 border-white/20 bg-white px-4 py-3 text-base font-bold text-zinc-950 outline-none focus:border-teal-400"
              />
            </label>

            <label className="block text-xs font-bold text-indigo-100">
              Lớp / Tổ (không bắt buộc)
              <input
                type="text"
                maxLength={30}
                value={classInput}
                onChange={(e) => setClassInput(e.target.value)}
                placeholder="VD: 8A1 · Tổ 2"
                className="mt-1.5 w-full rounded-2xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white placeholder:text-indigo-200/60 outline-none focus:border-teal-400"
              />
            </label>

            <button
              type="submit"
              disabled={joining}
              className="flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl border-b-4 border-teal-700 bg-teal-400 px-5 text-base font-black text-zinc-950 shadow-xl transition hover:bg-teal-300 active:translate-y-0.5 disabled:opacity-50"
            >
              {joining ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Đang vào phòng...
                </>
              ) : (
                <>
                  <Gamepad2 className="h-5 w-5" />
                  Vào phòng chơi ngay
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="tv-stage-bg flex min-h-screen flex-col text-white">
      <header className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#130d29]/90 px-4 py-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-black text-white">
            {player.studentName}
          </p>
          <p className="truncate text-[11px] text-indigo-200">
            PIN {formatPinDisplay(player.pinCode)} · {player.examTitle}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {status === "playing" && admissionStatus === "approved" && (
            <span className="rounded-xl bg-white/10 px-3 py-1 font-mono text-xs font-black text-teal-200">
              {answeredIds.length} / {questions.length || totalQuestions} câu
            </span>
          )}
          {status === "finished" && myStats && (
            <span className="rounded-xl bg-amber-400 px-3 py-1 font-mono text-sm font-black text-zinc-950">
              {myStats.livePoints} đ
            </span>
          )}
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-6">
        {errorMsg && (
          <div
            role="alert"
            className="mb-4 rounded-2xl border border-orange-400/50 bg-orange-500/20 px-4 py-3 text-xs font-semibold text-orange-100"
          >
            {errorMsg}
          </div>
        )}

        {/* MÀN HÌNH 2A: ĐANG CHỜ THẦY CÔ DUYỆT VÀO PHÒNG ĐÃ KHÓA */}
        {admissionStatus === "pending" && status !== "finished" && (
          <div className="rounded-3xl border border-amber-400/50 bg-[#130d29]/90 p-8 text-center shadow-2xl">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-300">
              <Lock className="h-9 w-9" />
            </span>
            <h1 className="mt-4 text-2xl font-black text-white">
              Đang chờ thầy cô chấp nhận vào phòng
            </h1>
            <p className="mt-2 text-sm leading-6 text-indigo-200">
              Phòng Game đã bắt đầu và đang ở chế độ khóa. Yêu cầu của bạn đã
              gửi lên màn hình thầy cô — khi được duyệt, màn hình sẽ tự động mở
              bài làm ngay nhé!
            </p>
            <div className="mt-5 inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-xs font-bold text-amber-200">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Đang chờ xét duyệt...
            </div>
          </div>
        )}

        {/* MÀN HÌNH 2B: PHÒNG CHỜ TRƯỚC KHI BẮT ĐẦU */}
        {admissionStatus === "approved" && status === "waiting" && (
          <div className="rounded-3xl border border-white/15 bg-[#130d29]/85 p-8 text-center shadow-2xl">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-teal-400/20 text-teal-300">
              <CheckCircle2 className="h-9 w-9" />
            </span>
            <h1 className="mt-4 text-2xl font-black text-white">
              Bạn đã vào phòng thành công!
            </h1>
            <p className="mt-2 text-sm text-indigo-200">
              Hãy nhìn lên màn hình Tivi và chờ thầy cô bấm{" "}
              <strong className="text-amber-300">Bắt đầu &amp; Khóa phòng</strong>{" "}
              nhé.
            </p>
            <p className="mt-4 inline-flex rounded-full bg-white/10 px-4 py-1.5 text-xs font-bold text-teal-200">
              Hiện có {playerCount} bạn trong phòng
            </p>
          </div>
        )}

        {/* MÀN HÌNH 3A: ĐANG LÀM BÀI TỰ TỐC ĐỘ (CHỌN XONG TỰ QUA CÂU TIẾP, CHƯA LỘ KẾT QUẢ!) */}
        {admissionStatus === "approved" &&
          status === "playing" &&
          nextQuestion && (
            <div key={nextQuestion.id} className="kahoot-question-in space-y-4">
              {/* Thanh tiến độ làm bài cá nhân */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-indigo-200">
                  <span>
                    Câu {nextQuestion.index + 1} / {nextQuestion.total}
                  </span>
                  <span>
                    Đã làm {answeredIds.length}/{nextQuestion.total} câu
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-teal-400 transition-[width] duration-300"
                    style={{
                      width: `${Math.round(
                        (answeredIds.length / Math.max(1, nextQuestion.total)) *
                          100
                      )}%`,
                    }}
                  />
                </div>
              </div>

              <div className="rounded-2xl bg-white p-4 text-zinc-900 shadow-xl">
                <p className="text-xs font-black uppercase text-[#46178f]">
                  Câu {nextQuestion.index + 1} / {nextQuestion.total}
                </p>
                <div className="mt-1.5 text-base font-extrabold text-zinc-950 sm:text-lg">
                  <MathText text={nextQuestion.content} />
                </div>
                {nextQuestion.imageUrl && (
                  <div className="mt-3 flex justify-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={nextQuestion.imageUrl}
                      alt={nextQuestion.imageCaption || "Hình minh họa"}
                      className="max-h-56 w-auto max-w-full rounded-xl object-contain"
                    />
                  </div>
                )}
              </div>

              {/* Trắc nghiệm A/B/C/D: bấm phát ghi nhận & qua câu tiếp ngay */}
              {nextQuestion.question_type === "multiple_choice" &&
                nextQuestion.options && (
                  <div className="grid gap-3">
                    {OPTION_LETTERS.map((letter, idx) => (
                      <button
                        key={letter}
                        type="button"
                        disabled={submitting}
                        onClick={() =>
                          void submitAnswer({
                            type: "multiple_choice",
                            selectedIndex: idx,
                          })
                        }
                        className={`flex min-h-16 items-center gap-3.5 rounded-2xl px-4 py-3 text-left text-white shadow-lg transition disabled:opacity-60 ${STUDENT_KAHOOT_THEMES[idx]}`}
                      >
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-black/25 text-lg font-black">
                          {letter}
                        </span>
                        <span className="min-w-0 flex-1 text-base font-extrabold">
                          <MathText text={nextQuestion.options![idx]} />
                        </span>
                      </button>
                    ))}
                  </div>
                )}

              {/* Đúng / Sai 4 ý */}
              {nextQuestion.question_type === "true_false_4" &&
                nextQuestion.statements && (
                  <div className="space-y-3">
                    {STATEMENT_LETTERS.map((letter, idx) => (
                      <div
                        key={letter}
                        className="rounded-2xl border border-white/15 bg-white/10 p-3.5"
                      >
                        <p className="text-sm font-bold text-white">
                          {letter}){" "}
                          <MathText text={nextQuestion.statements![idx]} />
                        </p>
                        <div className="mt-2.5 grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const next = [...tfChoices] as typeof tfChoices;
                              next[idx] = true;
                              setTfChoices(next);
                            }}
                            className={`h-10 rounded-xl text-xs font-black transition ${
                              tfChoices[idx] === true
                                ? "bg-emerald-400 text-zinc-950"
                                : "bg-white/10 text-white"
                            }`}
                          >
                            Đúng
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const next = [...tfChoices] as typeof tfChoices;
                              next[idx] = false;
                              setTfChoices(next);
                            }}
                            className={`h-10 rounded-xl text-xs font-black transition ${
                              tfChoices[idx] === false
                                ? "bg-rose-400 text-zinc-950"
                                : "bg-white/10 text-white"
                            }`}
                          >
                            Sai
                          </button>
                        </div>
                      </div>
                    ))}

                    <button
                      type="button"
                      disabled={submitting || tfChoices.some((c) => c === null)}
                      onClick={() =>
                        void submitAnswer({
                          type: "true_false_4",
                          choices: tfChoices.map(Boolean) as [
                            boolean,
                            boolean,
                            boolean,
                            boolean,
                          ],
                        })
                      }
                      className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border-b-4 border-teal-700 bg-teal-400 text-sm font-black text-zinc-950 disabled:opacity-45"
                    >
                      <Send className="h-4 w-4" />
                      Gửi &amp; Sang câu tiếp theo
                    </button>
                  </div>
                )}

              {/* Trả lời ngắn */}
              {nextQuestion.question_type === "short_answer" && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!shortText.trim()) return;
                    void submitAnswer({
                      type: "short_answer",
                      text: shortText.trim(),
                    });
                  }}
                  className="space-y-3"
                >
                  <input
                    type="text"
                    required
                    value={shortText}
                    onChange={(e) => setShortText(e.target.value)}
                    placeholder="Nhập câu trả lời ngắn của bạn..."
                    className="w-full rounded-2xl border-2 border-white/25 bg-white px-4 py-3.5 text-center text-lg font-extrabold text-zinc-950 outline-none focus:border-teal-400"
                  />
                  <button
                    type="submit"
                    disabled={submitting || !shortText.trim()}
                    className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border-b-4 border-teal-700 bg-teal-400 text-sm font-black text-zinc-950 disabled:opacity-45"
                  >
                    <Send className="h-4 w-4" />
                    Gửi &amp; Sang câu tiếp theo
                  </button>
                </form>
              )}

              <p className="text-center text-[11px] text-indigo-200/75">
                Đáp án được ghi nhận bí mật — kết quả sẽ hiển thị khi hết giờ
                hoặc thầy cô kết thúc bài.
              </p>
            </div>
          )}

        {/* MÀN HÌNH 3B: ĐÃ LÀM XONG HẾT CÂU -> CHỜ HẾT GIỜ HOẶC GV KẾT THÚC SỚM ĐỂ XEM KẾT QUẢ */}
        {finishedAllQuestions && (
          <div className="kahoot-question-in rounded-3xl border border-teal-400/45 bg-[#130d29]/90 p-8 text-center shadow-2xl">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-teal-400/20 text-teal-300">
              <CheckCircle2 className="h-9 w-9" />
            </span>
            <h1 className="mt-4 text-2xl font-black text-white">
              Bạn đã hoàn thành toàn bộ {questions.length}/{questions.length}{" "}
              câu!
            </h1>
            <p className="mt-2 text-sm leading-6 text-indigo-200">
              Toàn bộ câu trả lời của bạn đã được lưu an toàn. Hãy chờ hết giờ
              hoặc chờ thầy cô bấm{" "}
              <strong className="text-amber-300">Kết thúc &amp; Công bố kết quả</strong>{" "}
              để xem điểm số và bảng xếp hạng nhé!
            </p>
            <div className="mt-5 inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-xs font-bold text-teal-200">
              <Clock className="h-3.5 w-3.5" />
              Đang chờ công bố kết quả...
            </div>
          </div>
        )}

        {/* MÀN HÌNH 4: CÔNG BỐ KẾT QUẢ CHUNG CUỘC (CHỈ KHI HẾT GIỜ HOẶC GV KẾT THÚC SỚM) */}
        {status === "finished" && (
          <div className="space-y-4">
            <div className="rounded-3xl border border-amber-400/45 bg-[#130d29]/90 p-6 text-center shadow-2xl">
              <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-400 text-zinc-950 shadow-lg">
                <Trophy className="h-9 w-9" />
              </span>
              <h1 className="mt-3 text-2xl font-black text-amber-100">
                Kết Quả Bài Làm Của Bạn
              </h1>

              {myStats ? (
                <>
                  <p className="mt-1 text-lg font-black text-white">
                    Hạng #{myStats.rank} · {myStats.livePoints} điểm Game
                  </p>
                  <p className="mt-1 text-xs text-teal-200">
                    Đúng{" "}
                    <strong>
                      {myStats.correctCount}/{totalQuestions}
                    </strong>{" "}
                    câu · Quy đổi thang 10:{" "}
                    <strong>
                      {myStats.score.toFixed(2).replace(".", ",")} điểm
                    </strong>
                  </p>
                </>
              ) : (
                <p className="mt-2 text-sm text-indigo-200">
                  Phòng Game đã kết thúc trước khi bạn kịp vào làm bài.
                </p>
              )}

              {topLeaderboard.length > 0 && (
                <div className="mt-5 rounded-2xl border border-white/10 bg-white/5 p-4 text-left">
                  <p className="text-xs font-black uppercase text-amber-300">
                    Top 5 chung cuộc
                  </p>
                  <ul className="mt-2.5 space-y-1.5 text-sm">
                    {topLeaderboard.map((item) => (
                      <li
                        key={item.submissionId}
                        className={`flex items-center justify-between rounded-xl px-3 py-1.5 ${
                          item.submissionId === player.submissionId
                            ? "bg-teal-400/20 font-black text-teal-200"
                            : "text-white"
                        }`}
                      >
                        <span>
                          #{item.rank} {item.studentName}
                        </span>
                        <span className="font-mono font-black text-amber-300">
                          {item.livePoints}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setPlayer(null);
                  setPinInput("");
                  setQuestions([]);
                  setAnsweredIds([]);
                  setMyStats(null);
                  setReviewItems([]);
                }}
                className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl bg-teal-400 px-5 text-sm font-black text-zinc-950 hover:bg-teal-300"
              >
                Tham gia phòng khác
              </button>
            </div>

            {/* Chi tiết xem lại từng câu Đúng / Sai sau khi công bố kết quả */}
            {reviewItems.length > 0 && (
              <div className="rounded-3xl border border-white/15 bg-[#130d29]/85 p-5 shadow-xl">
                <p className="text-xs font-black uppercase tracking-wider text-teal-300">
                  Xem lại đáp án từng câu ({reviewItems.length} câu)
                </p>
                <ul className="mt-3 space-y-2.5">
                  {reviewItems.map((item) => (
                    <li
                      key={item.questionId}
                      className={`rounded-2xl border p-3.5 text-xs ${
                        item.isCorrect
                          ? "border-emerald-400/40 bg-emerald-500/10"
                          : "border-rose-400/40 bg-rose-500/10"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-bold text-white">
                          Câu {item.index + 1}:{" "}
                          <MathText text={item.content} />
                        </p>
                        {item.isCorrect ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
                        ) : (
                          <XCircle className="h-4 w-4 shrink-0 text-rose-300" />
                        )}
                      </div>
                      <p className="mt-1.5 text-teal-200">
                        Đáp án đúng:{" "}
                        <strong className="text-white">
                          <MathText text={item.correctAnswerText} />
                        </strong>
                      </p>
                      {item.explanation && (
                        <p className="mt-1 text-indigo-200/85">
                          Giải thích: <MathText text={item.explanation} />
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
