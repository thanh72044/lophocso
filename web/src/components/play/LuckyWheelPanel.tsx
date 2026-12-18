"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  WHEEL_SLICE_COLORS,
  computeWheelSpin,
  formatWheelLabel,
  type TvStudentRecord,
} from "@/lib/play/tvSession";
import {
  CheckCircle2,
  RotateCcw,
  Sparkles,
  Star,
  Users,
  X,
} from "lucide-react";

interface LuckyWheelModalProps {
  students: readonly TvStudentRecord[];
  calledIds: ReadonlySet<string>;
  excludeCalled: boolean;
  soundEnabled: boolean;
  canPersistStars: boolean;
  onToggleExcludeCalled: (next: boolean) => void;
  onResetCalled: () => void;
  onSelectWinner: (student: TvStudentRecord) => void;
  onAwardStudent: (student: TvStudentRecord, stars: number) => Promise<void>;
  onClose: () => void;
}

function polarToCartesian(
  cx: number,
  cy: number,
  radius: number,
  angleDegFromTop: number
) {
  const rad = ((angleDegFromTop - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

function describeWheelSlice(
  cx: number,
  cy: number,
  radius: number,
  startAngle: number,
  endAngle: number
): string {
  const start = polarToCartesian(cx, cy, radius, endAngle);
  const end = polarToCartesian(cx, cy, radius, startAngle);
  const largeArc = endAngle - startAngle > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} 0 ${end.x.toFixed(2)} ${end.y.toFixed(2)} Z`;
}

function playTone(freq: number, durationMs: number, volume = 0.08) {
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
    osc.type = "triangle";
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
    // Bỏ qua nếu trình duyệt chặn autoplay audio
  }
}

export function LuckyWheelModal({
  students,
  calledIds,
  excludeCalled,
  soundEnabled,
  canPersistStars,
  onToggleExcludeCalled,
  onResetCalled,
  onSelectWinner,
  onAwardStudent,
  onClose,
}: LuckyWheelModalProps) {
  const [rotationDeg, setRotationDeg] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState<TvStudentRecord | null>(null);
  const [awarding, setAwarding] = useState(false);
  const [awardedNote, setAwardedNote] = useState<string | null>(null);
  const spinTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const candidates = useMemo(() => {
    if (!excludeCalled) return [...students];
    const remaining = students.filter((st) => !calledIds.has(st.id));
    return remaining;
  }, [students, calledIds, excludeCalled]);

  useEffect(() => {
    return () => {
      if (spinTimerRef.current) clearTimeout(spinTimerRef.current);
    };
  }, []);

  function handleSpin() {
    if (spinning || candidates.length === 0) return;

    const result = computeWheelSpin(candidates, rotationDeg, Math.random(), 6);
    if (!result) return;

    setSpinning(true);
    setWinner(null);
    setAwardedNote(null);
    setRotationDeg(result.targetRotationDeg);

    if (soundEnabled) {
      playTone(440, 120, 0.06);
    }

    spinTimerRef.current = setTimeout(() => {
      setSpinning(false);
      setWinner(result.winner);
      onSelectWinner(result.winner);
      if (soundEnabled) {
        playTone(660, 140, 0.08);
        setTimeout(() => playTone(880, 260, 0.09), 140);
      }
    }, 3600);
  }

  async function handleQuickAward(stars: number) {
    if (!winner || awarding) return;
    setAwarding(true);
    try {
      await onAwardStudent(winner, stars);
      setAwardedNote(
        `Đã cộng +${stars} sao cho ${winner.full_name}${winner.team_name ? ` (${winner.team_name})` : ""}!`
      );
    } finally {
      setAwarding(false);
    }
  }

  const sliceAngle = candidates.length > 0 ? 360 / candidates.length : 360;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lucky-wheel-title"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-zinc-950/80 p-4 backdrop-blur-sm"
    >
      <div className="my-auto w-full max-w-4xl overflow-hidden rounded-3xl border border-zinc-700/80 bg-zinc-900 text-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-teal-400">
              <Sparkles className="h-3.5 w-3.5" />
              Vòng quay may mắn gọi tên học sinh
            </p>
            <h2 id="lucky-wheel-title" className="mt-0.5 text-xl font-bold">
              Còn {candidates.length} / {students.length} học sinh trong vòng quay
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng vòng quay may mắn"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-800 text-zinc-300 transition hover:bg-zinc-700 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid gap-6 p-6 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
          {/* Vòng quay SVG */}
          <div className="relative mx-auto flex w-full max-w-[380px] flex-col items-center">
            {/* Kim chỉ 12 giờ */}
            <div
              aria-hidden="true"
              className="z-10 -mb-3 h-0 w-0 border-x-[14px] border-t-[24px] border-x-transparent border-t-amber-400 drop-shadow-[0_3px_6px_rgba(0,0,0,0.6)]"
            />

            <div className="relative aspect-square w-full rounded-full border-4 border-zinc-700 bg-zinc-800 p-1.5 shadow-[0_0_50px_rgba(13,148,136,0.28)]">
              {candidates.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center rounded-full bg-zinc-900/90 p-6 text-center">
                  <Users className="h-10 w-10 text-teal-400" />
                  <p className="mt-3 text-base font-bold">
                    Cả lớp đã được gọi hết lượt!
                  </p>
                  <p className="mt-1 text-xs text-zinc-400">
                    Bấm “Đặt lại danh sách” để quay lại từ đầu.
                  </p>
                </div>
              ) : (
                <svg
                  viewBox="0 0 320 320"
                  className="h-full w-full"
                  style={{
                    transform: `rotate(${rotationDeg}deg)`,
                    transition: spinning
                      ? "transform 3.6s cubic-bezier(0.12, 0.85, 0.18, 1)"
                      : "none",
                  }}
                >
                  {candidates.length === 1 ? (
                    <g>
                      <circle
                        cx="160"
                        cy="160"
                        r="154"
                        fill={WHEEL_SLICE_COLORS[0]}
                      />
                      <text
                        x="160"
                        y="110"
                        textAnchor="middle"
                        fill="#ffffff"
                        fontSize="16"
                        fontWeight="700"
                      >
                        {formatWheelLabel(candidates[0].full_name, 1)}
                      </text>
                    </g>
                  ) : (
                    candidates.map((student, idx) => {
                      const startAngle = idx * sliceAngle;
                      const endAngle = (idx + 1) * sliceAngle;
                      const midAngle = startAngle + sliceAngle / 2;
                      const color =
                        WHEEL_SLICE_COLORS[idx % WHEEL_SLICE_COLORS.length];
                      const fontSize =
                        candidates.length > 30
                          ? 7.5
                          : candidates.length > 20
                            ? 9
                            : candidates.length > 12
                              ? 10.5
                              : 12.5;
                      return (
                        <g key={student.id}>
                          <path
                            d={describeWheelSlice(
                              160,
                              160,
                              154,
                              startAngle,
                              endAngle
                            )}
                            fill={color}
                            stroke="#18181b"
                            strokeWidth="1.5"
                          />
                          <text
                            x="160"
                            y="160"
                            fill="#ffffff"
                            fontSize={fontSize}
                            fontWeight="700"
                            textAnchor="end"
                            dominantBaseline="middle"
                            transform={`rotate(${midAngle - 90} 160 160) translate(142 0)`}
                          >
                            {formatWheelLabel(
                              student.full_name,
                              candidates.length
                            )}
                          </text>
                        </g>
                      );
                    })
                  )}
                  <circle
                    cx="160"
                    cy="160"
                    r="24"
                    fill="#18181b"
                    stroke="#f4f4f5"
                    strokeWidth="3"
                  />
                  <circle cx="160" cy="160" r="8" fill="#14b8a6" />
                </svg>
              )}
            </div>
          </div>

          {/* Điều khiển & Kết quả quay */}
          <div className="space-y-4">
            {winner ? (
              <div className="rounded-2xl border border-teal-400/50 bg-teal-500/15 p-5 text-center">
                <p className="text-xs font-bold uppercase tracking-widest text-teal-300">
                  Mời học sinh trả lời
                </p>
                <p className="mt-2 text-3xl font-extrabold tracking-tight text-white">
                  {winner.full_name}
                </p>
                {winner.team_name && (
                  <p className="mt-1 inline-flex rounded-full bg-zinc-900/70 px-3 py-0.5 text-xs font-semibold text-teal-300">
                    {winner.team_name}
                  </p>
                )}

                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={awarding}
                    onClick={() => void handleQuickAward(1)}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-teal-500 px-3.5 py-2 text-xs font-bold text-zinc-950 transition hover:bg-teal-400 disabled:opacity-50"
                  >
                    <Star className="h-4 w-4 fill-current" />
                    +1 sao (Trả lời đúng)
                  </button>
                  <button
                    type="button"
                    disabled={awarding}
                    onClick={() => void handleQuickAward(2)}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-bold text-zinc-950 transition hover:bg-amber-300 disabled:opacity-50"
                  >
                    <Star className="h-4 w-4 fill-current" />
                    +2 sao (Xuất sắc)
                  </button>
                </div>

                {awardedNote && (
                  <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-teal-200">
                    <CheckCircle2 className="h-4 w-4" />
                    {awardedNote}
                  </p>
                )}

                <p className="mt-2 text-[11px] text-zinc-400">
                  {canPersistStars
                    ? "Điểm thưởng tự động cộng vào Tổ và lưu sao thi đua của học sinh."
                    : "Điểm thưởng cộng trực tiếp vào bảng điểm đội của buổi ôn tập."}
                </p>
              </div>
            ) : (
              <div className="rounded-2xl border border-zinc-800 bg-zinc-950/60 p-5 text-center">
                <p className="text-sm font-semibold text-zinc-200">
                  {spinning
                    ? "Đang quay tìm học sinh may mắn..."
                    : "Bấm nút QUAY NGAY để chọn ngẫu nhiên 1 bạn trả lời!"}
                </p>
                <p className="mt-1 text-xs text-zinc-400">
                  Có thể đóng vòng quay bất cứ lúc nào để quay lại câu hỏi trên Tivi.
                </p>
              </div>
            )}

            <button
              type="button"
              disabled={spinning || candidates.length === 0}
              onClick={handleSpin}
              className="flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-teal-500 to-emerald-500 px-5 py-3 text-base font-extrabold text-zinc-950 shadow-lg transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Sparkles className="h-5 w-5" />
              {spinning ? "Đang quay..." : "QUAY NGAY"}
            </button>

            <div className="space-y-2.5 rounded-2xl border border-zinc-800 bg-zinc-950/50 p-4 text-xs">
              <label className="flex cursor-pointer items-center justify-between gap-2 text-zinc-200">
                <span>Không gọi trùng bạn đã quay</span>
                <input
                  type="checkbox"
                  checked={excludeCalled}
                  onChange={(e) => onToggleExcludeCalled(e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-600 bg-zinc-800 text-teal-500 focus:ring-teal-500"
                />
              </label>

              <div className="flex items-center justify-between border-t border-zinc-800 pt-2.5">
                <span className="text-zinc-400">
                  Đã gọi: <strong className="text-white">{calledIds.size}</strong> bạn
                </span>
                <button
                  type="button"
                  disabled={calledIds.size === 0 || spinning}
                  onClick={() => {
                    onResetCalled();
                    setWinner(null);
                    setAwardedNote(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 px-2.5 py-1 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-800 disabled:opacity-40"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Đặt lại danh sách
                </button>
              </div>
            </div>

            {winner && (
              <button
                type="button"
                onClick={onClose}
                className="flex min-h-10 w-full items-center justify-center rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-2 text-xs font-bold text-white transition hover:bg-zinc-700"
              >
                Quay lại câu hỏi trên Tivi
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

