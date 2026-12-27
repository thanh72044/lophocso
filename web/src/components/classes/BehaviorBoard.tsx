"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Award,
  Check,
  CheckCircle2,
  CheckSquare,
  History,
  MoreHorizontal,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  TrendingDown,
  TrendingUp,
  Trophy,
  Users,
  X,
} from "lucide-react";
import {
  BEHAVIOR_PRESETS,
  QUICK_CARD_PRESETS,
  computeBehaviorSummary,
  formatStarPoints,
  type BehaviorLogRow,
  type BehaviorPreset,
  type BehaviorStudentRow,
} from "@/lib/classes/behavior";

export interface BehaviorClassInfo {
  id: string;
  name: string;
  grade: string | null;
  school_year: string | null;
}

interface ToastUndoState {
  message: string;
  /** Các log đang hiển thị (có thể là ID tạm opt-... hoặc UUID thật) */
  targetLogIds: string[];
}

function formatLogTime(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
  });
}

export function BehaviorBoard({
  classInfo,
  allClasses,
  initialStudents,
  initialLogs,
  initialNowMs,
}: {
  classInfo: BehaviorClassInfo;
  allClasses: readonly BehaviorClassInfo[];
  initialStudents: BehaviorStudentRow[];
  initialLogs: BehaviorLogRow[];
  initialNowMs: number;
}) {
  const [students, setStudents] =
    useState<BehaviorStudentRow[]>(initialStudents);
  const [logs, setLogs] = useState<BehaviorLogRow[]>(initialLogs);
  const [nowMs, setNowMs] = useState<number>(initialNowMs);

  const [searchQuery, setSearchQuery] = useState("");
  const [teamFilter, setTeamFilter] = useState<string>("ALL");
  const [sortBy, setSortBy] = useState<"order" | "stars_desc" | "stars_asc">(
    "order"
  );

  // Chế độ chọn nhiều học sinh để cộng/trừ đồng loạt
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Modal chấm theo mẫu khác / lý do tùy chỉnh
  const [customModalTarget, setCustomModalTarget] = useState<{
    studentIds: string[];
    title: string;
  } | null>(null);
  const [customPoints, setCustomPoints] = useState<number>(1);
  const [customReason, setCustomReason] = useState<string>("");

  const [pendingSyncCount, setPendingSyncCount] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastUndoState | null>(null);

  // Bộ đếm ID tạm + hàng đợi đồng bộ tuần tự ngầm (UI 0ms tức thì, DB không bao giờ bị race condition khi bấm liên tiếp)
  const optSeqRef = useRef<number>(0);
  const syncChainRef = useRef<Promise<void>>(Promise.resolve());
  const resolvedIdMapRef = useRef<Map<string, string>>(new Map());
  const canceledOptIdsRef = useRef<Set<string>>(new Set());

  const summary = useMemo(
    () => computeBehaviorSummary(students, logs, nowMs),
    [students, logs, nowMs]
  );

  const studentNameMap = useMemo(() => {
    const map = new Map<string, BehaviorStudentRow>();
    for (const s of students) map.set(s.id, s);
    return map;
  }, [students]);

  const teamNames = useMemo(
    () =>
      summary.teamStandings
        .map((t) => t.teamName)
        .sort((a, b) => a.localeCompare(b, "vi", { numeric: true })),
    [summary.teamStandings]
  );

  const positiveLogs = useMemo(
    () => logs.filter((l) => Number(l.points) > 0),
    [logs]
  );
  const negativeLogs = useMemo(
    () => logs.filter((l) => Number(l.points) < 0),
    [logs]
  );

  const positiveTotalPoints = useMemo(
    () => positiveLogs.reduce((sum, l) => sum + (Number(l.points) || 0), 0),
    [positiveLogs]
  );
  const negativeTotalPoints = useMemo(
    () =>
      negativeLogs.reduce((sum, l) => sum + Math.abs(Number(l.points) || 0), 0),
    [negativeLogs]
  );

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = students.filter((st) => {
      if (teamFilter !== "ALL" && (st.team_name ?? "").trim() !== teamFilter) {
        return false;
      }
      if (q && !st.full_name.toLowerCase().includes(q)) return false;
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "stars_desc") {
        return (
          (Number(b.total_stars) || 0) - (Number(a.total_stars) || 0) ||
          a.order_no - b.order_no
        );
      }
      if (sortBy === "stars_asc") {
        return (
          (Number(a.total_stars) || 0) - (Number(b.total_stars) || 0) ||
          a.order_no - b.order_no
        );
      }
      return (
        a.order_no - b.order_no || a.full_name.localeCompare(b.full_name, "vi")
      );
    });
  }, [students, searchQuery, teamFilter, sortBy]);

  /**
   * Chấm sao Optimistic (phản hồi 0ms ngay lập tức trên giao diện, đồng bộ DB ngầm).
   * Cho phép bấm liên tục không khóa nút, tự hoàn nguyên nếu lỗi mạng.
   */
  async function applyBehavior(params: {
    studentIds: string[];
    points: number;
    reason: string;
    labelForToast: string;
  }) {
    if (params.studentIds.length === 0) return;
    setErrorMsg(null);

    const nowDate = new Date();
    const nowIso = nowDate.toISOString();
    const nowTime = nowDate.getTime();
    const targetIdSet = new Set(params.studentIds);

    // 1. Tạo các dòng nhật ký tạm để hiển thị tức thì (0ms)
    const optimisticLogs: BehaviorLogRow[] = params.studentIds.map((stId) => {
      optSeqRef.current += 1;
      return {
        id: `opt-${nowTime}-${optSeqRef.current}`,
        student_id: stId,
        points: params.points,
        reason: params.reason,
        created_at: nowIso,
      };
    });

    const optIds = optimisticLogs.map((l) => l.id);

    // 2. Cập nhật giao diện NGAY LẬP TỨC (0ms)
    setStudents((prev) =>
      prev.map((st) =>
        targetIdSet.has(st.id)
          ? { ...st, total_stars: (Number(st.total_stars) || 0) + params.points }
          : st
      )
    );
    setLogs((prev) => [...optimisticLogs, ...prev].slice(0, 150));
    setNowMs(nowTime);
    setToast({
      message: `${formatStarPoints(params.points)} sao (${params.reason}) → ${params.labelForToast}`,
      targetLogIds: optIds,
    });
    setPendingSyncCount((c) => c + 1);

    // 3. Xếp vào hàng đợi đồng bộ tuần tự ngầm lên server (tránh race condition cộng dồn khi bấm liên tiếp cực nhanh)
    const runTask = async () => {
      // Nếu toàn bộ lượt tạm này đã bị người dùng bấm Hoàn tác trước khi kịp gửi lên server -> bỏ qua luôn, khỏi gọi mạng!
      const activeOptLogs = optimisticLogs.filter(
        (l) => !canceledOptIdsRef.current.has(l.id)
      );
      if (activeOptLogs.length === 0) {
        for (const optId of optIds) {
          canceledOptIdsRef.current.delete(optId);
        }
        setPendingSyncCount((c) => Math.max(0, c - 1));
        return;
      }

      const activeStudentIds = activeOptLogs.map((l) => l.student_id);
      const activeOptIdSet = new Set(activeOptLogs.map((l) => l.id));

      try {
        const res = await fetch(
          `/api/classes/${encodeURIComponent(classInfo.id)}/behavior`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              studentIds: activeStudentIds,
              points: params.points,
              reason: params.reason,
            }),
          }
        );

        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
          createdLogs?: BehaviorLogRow[];
        };

        if (!res.ok) {
          const uncanceledOptSet = new Set(
            activeOptLogs
              .map((l) => l.id)
              .filter((id) => !canceledOptIdsRef.current.has(id))
          );
          const revertStudentIds = new Set(
            activeOptLogs
              .filter((l) => uncanceledOptSet.has(l.id))
              .map((l) => l.student_id)
          );
          setStudents((prev) =>
            prev.map((st) =>
              revertStudentIds.has(st.id)
                ? {
                    ...st,
                    total_stars: (Number(st.total_stars) || 0) - params.points,
                  }
                : st
            )
          );
          setLogs((prev) => prev.filter((l) => !uncanceledOptSet.has(l.id)));
          setErrorMsg(
            data.error ?? "Không thể lưu lượt chấm sao. Đã hoàn nguyên."
          );
          for (const optId of optIds) {
            canceledOptIdsRef.current.delete(optId);
          }
          return;
        }

        // Ghép ID tạm -> bản ghi thật từ Supabase theo student_id
        const realLogsByStudent = new Map<string, BehaviorLogRow>();
        for (const realLog of data.createdLogs ?? []) {
          realLogsByStudent.set(realLog.student_id, realLog);
        }

        const replaceMap = new Map<string, BehaviorLogRow>();
        for (const optLog of activeOptLogs) {
          const real = realLogsByStudent.get(optLog.student_id) ?? null;
          if (real) {
            resolvedIdMapRef.current.set(optLog.id, real.id);
            if (!canceledOptIdsRef.current.has(optLog.id)) {
              replaceMap.set(optLog.id, real);
            }
          }
        }

        if (replaceMap.size > 0) {
          setLogs((prev) =>
            prev.map((item) => replaceMap.get(item.id) ?? item)
          );
          setToast((prev) => {
            if (!prev) return prev;
            const mapped = prev.targetLogIds.map(
              (id) => replaceMap.get(id)?.id ?? id
            );
            return { ...prev, targetLogIds: mapped };
          });
        }
        // Dọn cờ những optId không gửi
        for (const optId of optIds) {
          if (!activeOptIdSet.has(optId)) {
            canceledOptIdsRef.current.delete(optId);
          }
        }
      } catch {
        const uncanceledOptSet = new Set(
          activeOptLogs
            .map((l) => l.id)
            .filter((id) => !canceledOptIdsRef.current.has(id))
        );
        const revertStudentIds = new Set(
          activeOptLogs
            .filter((l) => uncanceledOptSet.has(l.id))
            .map((l) => l.student_id)
        );
        setStudents((prev) =>
          prev.map((st) =>
            revertStudentIds.has(st.id)
              ? {
                  ...st,
                  total_stars: (Number(st.total_stars) || 0) - params.points,
                }
              : st
          )
        );
        setLogs((prev) => prev.filter((l) => !uncanceledOptSet.has(l.id)));
        setErrorMsg("Mất kết nối mạng khi chấm sao. Thầy cô thử lại nhé!");
        for (const optId of optIds) {
          canceledOptIdsRef.current.delete(optId);
        }
      } finally {
        setPendingSyncCount((c) => Math.max(0, c - 1));
      }
    };

    syncChainRef.current = syncChainRef.current.then(runTask, runTask);
    return syncChainRef.current;
  }

  /**
   * Hoàn tác 1 hoặc nhiều lượt chấm NGAY LẬP TỨC (0ms trên UI, xếp tuần tự sau các POST trước đó và chỉ gọi 1 request DELETE duy nhất).
   */
  async function handleUndoLogs(logIdsToUndo: string[]) {
    if (logIdsToUndo.length === 0) return;
    setErrorMsg(null);

    const idSet = new Set(logIdsToUndo);
    const matchedLogs = logs.filter((l) => idSet.has(l.id));
    if (matchedLogs.length === 0) return;

    // 1. Gỡ ngay khỏi UI & trừ ngược điểm ngay lập tức (0ms)
    const revertDelta = new Map<string, number>();
    for (const log of matchedLogs) {
      revertDelta.set(
        log.student_id,
        (revertDelta.get(log.student_id) ?? 0) + (Number(log.points) || 0)
      );
      if (log.id.startsWith("opt-")) {
        canceledOptIdsRef.current.add(log.id);
      }
    }

    setLogs((prev) => prev.filter((l) => !idSet.has(l.id)));
    setStudents((prev) =>
      prev.map((st) => {
        const delta = revertDelta.get(st.id);
        return delta
          ? { ...st, total_stars: (Number(st.total_stars) || 0) - delta }
          : st;
      })
    );
    setToast((prev) =>
      prev && prev.targetLogIds.some((id) => idSet.has(id)) ? null : prev
    );
    setNowMs(new Date().getTime());
    setPendingSyncCount((c) => c + 1);

    // 2. Chạy tuần tự sau hàng đợi POST trước đó (nếu optId bị hủy trước khi POST chạy thì khỏi cần DELETE!)
    const runUndo = async () => {
      try {
        const resolvedRealIds: string[] = [];
        for (const rawId of logIdsToUndo) {
          if (!rawId.startsWith("opt-")) {
            resolvedRealIds.push(rawId);
            continue;
          }
          const mapped = resolvedIdMapRef.current.get(rawId);
          if (mapped) {
            resolvedRealIds.push(mapped);
          }
        }

        if (resolvedRealIds.length === 0) {
          return;
        }

        const queryParam =
          resolvedRealIds.length === 1
            ? `logId=${encodeURIComponent(resolvedRealIds[0])}`
            : `logIds=${encodeURIComponent(resolvedRealIds.join(","))}`;

        const res = await fetch(
          `/api/classes/${encodeURIComponent(classInfo.id)}/behavior?${queryParam}`,
          { method: "DELETE" }
        );

        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          setLogs((prev) => [...matchedLogs, ...prev].slice(0, 150));
          setStudents((prev) =>
            prev.map((st) => {
              const delta = revertDelta.get(st.id);
              return delta
                ? { ...st, total_stars: (Number(st.total_stars) || 0) + delta }
                : st;
            })
          );
          setErrorMsg(data.error ?? "Không thể hoàn tác lượt chấm sao này.");
        }
      } catch {
        setLogs((prev) => [...matchedLogs, ...prev].slice(0, 150));
        setStudents((prev) =>
          prev.map((st) => {
            const delta = revertDelta.get(st.id);
            return delta
              ? { ...st, total_stars: (Number(st.total_stars) || 0) + delta }
              : st;
          })
        );
        setErrorMsg("Lỗi kết nối khi hoàn tác lượt chấm sao.");
      } finally {
        for (const rawId of logIdsToUndo) {
          canceledOptIdsRef.current.delete(rawId);
        }
        setPendingSyncCount((c) => Math.max(0, c - 1));
      }
    };

    syncChainRef.current = syncChainRef.current.then(runUndo, runUndo);
    return syncChainRef.current;
  }

  function handleQuickCardTap(student: BehaviorStudentRow, preset: BehaviorPreset) {
    void applyBehavior({
      studentIds: [student.id],
      points: preset.points,
      reason: preset.label,
      labelForToast: student.full_name,
    });
  }

  function handleAwardWholeTeam(teamName: string, points: number, reason: string) {
    const memberIds = students
      .filter((s) => (s.team_name ?? "").trim() === teamName)
      .map((s) => s.id);
    if (memberIds.length === 0) return;
    void applyBehavior({
      studentIds: memberIds,
      points,
      reason,
      labelForToast: `Cả ${teamName} (${memberIds.length} HS)`,
    });
  }

  function toggleStudentSelected(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function openCustomModal(studentIds: string[], title: string) {
    setCustomPoints(1);
    setCustomReason("");
    setCustomModalTarget({ studentIds, title });
  }

  function handleCustomSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!customModalTarget) return;
    const cleanedReason = customReason.trim();
    if (!cleanedReason) {
      setErrorMsg("Thầy cô hãy chọn 1 mẫu hoặc nhập lý do cộng/trừ sao.");
      return;
    }
    const target = customModalTarget;
    setCustomModalTarget(null);
    void applyBehavior({
      studentIds: target.studentIds,
      points: customPoints,
      reason: cleanedReason,
      labelForToast: target.title,
    });
    if (multiSelectMode) {
      setSelectedIds([]);
      setMultiSelectMode(false);
    }
  }

  const leader = summary.topStudents[0] ?? null;

  return (
    <div className="space-y-5 pb-20">
      {/* Header Lớp & Chuyển nhanh */}
      <section className="bento-card flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-800">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
              Bảng sao Thi đua 1 chạm
            </span>
            <span className="text-xs text-zinc-500">
              {[classInfo.grade, classInfo.school_year]
                .filter(Boolean)
                .join(" · ") || "Theo dõi thi đua hàng ngày"}
            </span>
            {pendingSyncCount > 0 && (
              <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-700">
                Đang đồng bộ...
              </span>
            )}
          </div>
          <h1 className="mt-1.5 text-xl font-bold tracking-tight text-zinc-900 sm:text-2xl">
            Lớp {classInfo.name} ({students.length} học sinh)
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500">
            Chạm 1 lần trên điện thoại hoặc máy tính để cộng/trừ sao tức thì
            trong giờ học. Dữ liệu tự động đồng bộ sang Phiếu nhận xét Phụ
            huynh.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {allClasses.length > 1 && (
            <nav
              aria-label="Chuyển nhanh lớp học"
              className="flex flex-wrap items-center gap-1 rounded-xl border border-zinc-200 bg-[#f7f8fa] p-1"
            >
              {allClasses.map((cls) => {
                const active = cls.id === classInfo.id;
                return (
                  <Link
                    key={cls.id}
                    href={`/classes/${encodeURIComponent(cls.id)}/behavior`}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                      active
                        ? "bg-zinc-900 text-white shadow-2xs"
                        : "text-zinc-600 hover:bg-white hover:text-zinc-900"
                    }`}
                  >
                    {cls.name}
                  </Link>
                );
              })}
            </nav>
          )}

          <button
            type="button"
            onClick={() => {
              setMultiSelectMode((prev) => !prev);
              setSelectedIds([]);
            }}
            className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition ${
              multiSelectMode
                ? "bg-teal-600 text-white shadow-sm hover:bg-teal-700"
                : "border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
            }`}
          >
            <CheckSquare className="h-4 w-4" />
            {multiSelectMode ? "Thoát chọn nhiều" : "Chấm nhiều HS"}
          </button>

          <Link
            href={`/reports?classId=${encodeURIComponent(classInfo.id)}`}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3.5 text-xs font-bold text-teal-800 transition hover:bg-teal-100"
          >
            <Award className="h-4 w-4 text-teal-700" />
            Phiếu Zalo PH
          </Link>

          <Link
            href={`/classes?classId=${encodeURIComponent(classInfo.id)}`}
            className="desk-button text-xs"
          >
            <ArrowLeft className="h-4 w-4" />
            Danh sách lớp
          </Link>
        </div>
      </section>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 3 KPI tổng quan */}
      <section
        aria-label="Tổng quan sao thi đua"
        className="grid gap-3 sm:grid-cols-3"
      >
        <div className="bento-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-zinc-500">
            <span>Tổng sao tích lũy cả lớp</span>
            <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold text-zinc-900">
            {summary.totalClassStars} sao
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-500">
            Trên tổng số {summary.totalStudents} học sinh
          </p>
        </div>

        <div className="bento-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-zinc-500">
            <span>Lượt chấm hôm nay</span>
            <Sparkles className="h-4 w-4 text-teal-600" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold text-teal-700">
            {summary.todayLogsCount} lượt
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-500">
            <span className="font-semibold text-emerald-700">
              +{summary.todayPositivePoints} cộng
            </span>{" "}
            ·{" "}
            <span className="font-semibold text-rose-600">
              -{summary.todayNegativePoints} trừ
            </span>
          </p>
        </div>

        <div className="bento-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-zinc-500">
            <span>Dẫn đầu thi đua</span>
            <Trophy className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-1.5 truncate text-lg font-extrabold text-zinc-900">
            {leader ? leader.full_name : "Chưa có dữ liệu"}
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-500">
            {leader
              ? `${leader.total_stars} sao${leader.team_name ? ` · ${leader.team_name}` : ""}`
              : "Hãy bắt đầu chấm sao cho lớp"}
          </p>
        </div>
      </section>

      {/* Bảng xếp hạng Tổ & Chấm cả Tổ 1 chạm (chỉ hiện nếu lớp có chia Tổ) */}
      {summary.teamStandings.length > 0 && (
        <section
          aria-label="Thi đua theo Tổ"
          className="bento-card p-4 sm:p-5"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-bold text-zinc-900">
              <Award className="h-4 w-4 text-amber-500" />
              Bảng sao theo Tổ — Cộng nhanh cả Tổ 1 chạm
            </h2>
            <span className="text-[11px] text-zinc-500">
              Tự động cộng cho toàn bộ thành viên trong Tổ
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {summary.teamStandings.map((team, idx) => (
              <div
                key={team.teamName}
                className="flex flex-col justify-between gap-3 rounded-xl border border-zinc-200 bg-[#f7f8fa]/70 p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`inline-flex h-5 w-5 items-center justify-center rounded-md text-[11px] font-extrabold ${
                          idx === 0
                            ? "bg-amber-400 text-amber-950"
                            : "bg-zinc-200 text-zinc-700"
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <span className="text-sm font-bold text-zinc-900">
                        {team.teamName}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-zinc-500">
                      {team.studentCount} HS · TB {team.averageStars} sao
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1 text-sm font-extrabold text-amber-800 ring-1 ring-amber-200">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                    {team.totalStars}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      handleAwardWholeTeam(
                        team.teamName,
                        1,
                        "Cả Tổ tích cực phát biểu / học tập tốt"
                      )
                    }
                    className="flex-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-emerald-700 active:scale-95"
                  >
                    +1 cả Tổ
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleAwardWholeTeam(
                        team.teamName,
                        2,
                        "Cả Tổ trực nhật & thi đua xuất sắc"
                      )
                    }
                    className="flex-1 rounded-lg bg-teal-600 px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-teal-700 active:scale-95"
                  >
                    +2 cả Tổ
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Thanh hành động khi đang ở chế độ chọn nhiều học sinh */}
      {multiSelectMode && (
        <section className="sticky top-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-300 bg-teal-50/95 px-4 py-3 shadow-md backdrop-blur">
          <div className="flex items-center gap-2 text-xs font-bold text-teal-950">
            <span>Đã chọn {selectedIds.length} học sinh</span>
            <button
              type="button"
              onClick={() =>
                setSelectedIds(filteredStudents.map((st) => st.id))
              }
              className="rounded-md bg-white px-2 py-1 text-[11px] font-semibold text-teal-800 ring-1 ring-teal-200 hover:bg-teal-100"
            >
              Chọn tất cả ({filteredStudents.length})
            </button>
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="rounded-md px-2 py-1 text-[11px] font-semibold text-zinc-600 hover:bg-white"
              >
                Bỏ chọn
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_CARD_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                disabled={selectedIds.length === 0}
                onClick={() => {
                  const ids = [...selectedIds];
                  setSelectedIds([]);
                  setMultiSelectMode(false);
                  void applyBehavior({
                    studentIds: ids,
                    points: preset.points,
                    reason: preset.label,
                    labelForToast: `${ids.length} học sinh`,
                  });
                }}
                className={`min-h-9 rounded-xl px-3 text-xs font-bold shadow-xs transition active:scale-95 disabled:opacity-45 ${
                  preset.category === "positive"
                    ? "bg-emerald-600 text-white hover:bg-emerald-700"
                    : "bg-rose-600 text-white hover:bg-rose-700"
                }`}
              >
                {formatStarPoints(preset.points)} {preset.shortLabel}
              </button>
            ))}
            <button
              type="button"
              disabled={selectedIds.length === 0}
              onClick={() =>
                openCustomModal(
                  [...selectedIds],
                  `${selectedIds.length} học sinh đã chọn`
                )
              }
              className="min-h-9 rounded-xl border border-zinc-300 bg-white px-3 text-xs font-bold text-zinc-800 hover:bg-zinc-50 disabled:opacity-45"
            >
              Lý do khác...
            </button>
          </div>
        </section>
      )}

      {/* Lưới học sinh 1 chạm (toàn chiều rộng để nhìn rõ & bấm nhanh) */}
      <section className="space-y-4">
        <div className="bento-card flex flex-wrap items-center justify-between gap-2.5 p-3.5">
          <div className="relative min-w-44 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              aria-label="Tìm tên học sinh"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm nhanh tên học sinh..."
              className="min-h-10 w-full rounded-xl border border-zinc-200 bg-[#f7f8fa] py-2 pr-3 pl-9 text-xs text-zinc-900 outline-none focus:border-teal-500 focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {teamNames.length > 0 && (
              <select
                aria-label="Lọc theo Tổ"
                value={teamFilter}
                onChange={(e) => setTeamFilter(e.target.value)}
                className="min-h-10 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 outline-none focus:border-teal-500"
              >
                <option value="ALL">Tất cả Tổ</option>
                {teamNames.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            )}

            <select
              aria-label="Sắp xếp học sinh"
              value={sortBy}
              onChange={(e) =>
                setSortBy(
                  e.target.value as "order" | "stars_desc" | "stars_asc"
                )
              }
              className="min-h-10 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 outline-none focus:border-teal-500"
            >
              <option value="order">Theo STT</option>
              <option value="stars_desc">Sao cao nhất</option>
              <option value="stars_asc">Sao thấp nhất</option>
            </select>
          </div>
        </div>

        {students.length === 0 ? (
          <div className="bento-card border-dashed px-6 py-14 text-center">
            <Users className="mx-auto h-10 w-10 text-zinc-300" />
            <h2 className="mt-3 text-base font-bold text-zinc-900">
              Lớp {classInfo.name} chưa có học sinh nào
            </h2>
            <p className="mt-1 text-xs text-zinc-500">
              Hãy quay lại trang Lớp học để thêm hoặc dán nhanh danh sách từ
              Excel rồi bắt đầu chấm sao thi đua nhé.
            </p>
            <Link
              href={`/classes?classId=${encodeURIComponent(classInfo.id)}`}
              className="desk-button desk-button-primary mt-4 text-xs"
            >
              Thêm học sinh ngay
            </Link>
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="bento-card px-6 py-10 text-center text-sm text-zinc-500">
            Không tìm thấy học sinh nào phù hợp với bộ lọc hiện tại.
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filteredStudents.map((student) => {
              const todayDelta = summary.todayDeltaByStudent[student.id] ?? 0;
              const isSelected = selectedIds.includes(student.id);
              const starTone =
                student.total_stars > 0
                  ? "bg-amber-50 text-amber-900 ring-amber-200"
                  : student.total_stars < 0
                    ? "bg-rose-50 text-rose-700 ring-rose-200"
                    : "bg-zinc-100 text-zinc-700 ring-zinc-200";

              return (
                <article
                  key={student.id}
                  onClick={
                    multiSelectMode
                      ? () => toggleStudentSelected(student.id)
                      : undefined
                  }
                  className={`bento-card flex flex-col justify-between gap-3 p-4 transition ${
                    multiSelectMode ? "cursor-pointer" : ""
                  } ${
                    isSelected
                      ? "border-teal-500 bg-teal-50/40 ring-2 ring-teal-500/20"
                      : ""
                  }`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex min-w-0 items-start gap-2.5">
                      {multiSelectMode ? (
                        <span
                          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border text-xs font-bold ${
                            isSelected
                              ? "border-teal-600 bg-teal-600 text-white"
                              : "border-zinc-300 bg-white text-transparent"
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </span>
                      ) : (
                        <span className="mt-0.5 flex h-6 min-w-6 shrink-0 items-center justify-center rounded-md bg-zinc-100 px-1.5 text-[11px] font-bold text-zinc-600">
                          {student.order_no}
                        </span>
                      )}
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-bold text-zinc-900">
                          {student.full_name}
                        </h3>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                          {student.team_name && (
                            <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-semibold text-zinc-600">
                              {student.team_name}
                            </span>
                          )}
                          {todayDelta !== 0 && (
                            <span
                              className={`font-bold ${
                                todayDelta > 0
                                  ? "text-emerald-700"
                                  : "text-rose-600"
                              }`}
                            >
                              Hôm nay {formatStarPoints(todayDelta)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1 text-sm font-extrabold ring-1 ${starTone}`}
                    >
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                      {student.total_stars}
                    </span>
                  </div>

                  {/* 3 nút chạm 1 chạm siêu nhanh + nút Khác (KHÔNG khóa khi đang đồng bộ ngầm) */}
                  {!multiSelectMode && (
                    <div className="grid grid-cols-4 gap-1.5">
                      {QUICK_CARD_PRESETS.map((preset) => {
                        const isPositive = preset.category === "positive";
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => handleQuickCardTap(student, preset)}
                            title={preset.label}
                            className={`flex min-h-10 flex-col items-center justify-center rounded-xl px-1.5 py-1 text-[11px] font-bold transition active:scale-95 ${
                              isPositive
                                ? preset.points >= 2
                                  ? "bg-teal-50 text-teal-800 ring-1 ring-teal-200 hover:bg-teal-100"
                                  : "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-100"
                                : "bg-rose-50 text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100"
                            }`}
                          >
                            <span className="text-xs font-extrabold leading-none">
                              {formatStarPoints(preset.points)}
                            </span>
                            <span className="mt-0.5 max-w-full truncate text-[10px] font-semibold">
                              {preset.shortLabel}
                            </span>
                          </button>
                        );
                      })}

                      <button
                        type="button"
                        onClick={() =>
                          openCustomModal([student.id], student.full_name)
                        }
                        title="Chọn mẫu khác hoặc nhập lý do riêng"
                        className="flex min-h-10 flex-col items-center justify-center rounded-xl border border-zinc-200 bg-white px-1.5 py-1 text-[10px] font-semibold text-zinc-600 transition hover:bg-zinc-50 active:scale-95"
                      >
                        <MoreHorizontal className="h-4 w-4 text-zinc-500" />
                        <span>Khác</span>
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Nhật ký thi đua tách rõ 2 cột: Cộng điểm (Trái) & Trừ điểm (Phải) */}
      <section aria-label="Nhật ký thi đua" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <h2 className="flex items-center gap-2 text-base font-bold text-zinc-900">
            <History className="h-4 w-4 text-teal-600" />
            Nhật ký thi đua ({logs.length})
          </h2>
          <span className="text-xs text-zinc-500">
            Tách riêng Cộng điểm &amp; Trừ điểm · Bấm mũi tên xoay để hoàn tác
            ngay
          </span>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          {/* Cột Trái: Học sinh được cộng điểm */}
          <div className="bento-card overflow-hidden border-emerald-200/80">
            <div className="flex items-center justify-between border-b border-emerald-100 bg-emerald-50/70 px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-white">
                  <TrendingUp className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-emerald-950">
                    Học sinh được cộng điểm ({positiveLogs.length})
                  </h3>
                  <p className="text-[11px] font-semibold text-emerald-700">
                    Tổng +{positiveTotalPoints} sao khen thưởng
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-medium text-emerald-700">
                Mới nhất ở trên
              </span>
            </div>

            {positiveLogs.length === 0 ? (
              <div className="px-4 py-10 text-center text-xs text-zinc-500">
                Chưa có lượt cộng điểm nào. Bấm <strong>+1 Phát biểu</strong>{" "}
                hoặc <strong>+2 Trực nhật</strong> để khen thưởng học sinh!
              </div>
            ) : (
              <ul className="max-h-[420px] divide-y divide-zinc-100 overflow-y-auto">
                {positiveLogs.map((log) => {
                  const st = studentNameMap.get(log.student_id);
                  return (
                    <li
                      key={log.id}
                      className="flex items-start justify-between gap-2.5 px-4 py-3 hover:bg-emerald-50/30"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-block rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-extrabold text-emerald-800">
                            {formatStarPoints(log.points)}
                          </span>
                          <span className="truncate text-sm font-bold text-zinc-900">
                            {st?.full_name ?? "Học sinh"}
                          </span>
                          {st?.team_name && (
                            <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-600">
                              {st.team_name}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-zinc-600">
                          {log.reason}
                        </p>
                        <p className="mt-0.5 text-[10px] text-zinc-400">
                          {formatLogTime(log.created_at)}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleUndoLogs([log.id])}
                        title="Hoàn tác lượt cộng điểm này"
                        aria-label={`Hoàn tác lượt cộng điểm của ${st?.full_name ?? "học sinh"}`}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-rose-50 hover:text-rose-600 active:scale-95"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Cột Phải: Học sinh bị trừ điểm */}
          <div className="bento-card overflow-hidden border-rose-200/80">
            <div className="flex items-center justify-between border-b border-rose-100 bg-rose-50/70 px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-600 text-white">
                  <TrendingDown className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-rose-950">
                    Học sinh bị trừ điểm ({negativeLogs.length})
                  </h3>
                  <p className="text-[11px] font-semibold text-rose-700">
                    Tổng -{negativeTotalPoints} sao nhắc nhở
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-medium text-rose-700">
                Mới nhất ở trên
              </span>
            </div>

            {negativeLogs.length === 0 ? (
              <div className="px-4 py-10 text-center text-xs text-zinc-500">
                Chưa có lượt trừ điểm nào. Cả lớp đang giữ nề nếp rất tốt!
              </div>
            ) : (
              <ul className="max-h-[420px] divide-y divide-zinc-100 overflow-y-auto">
                {negativeLogs.map((log) => {
                  const st = studentNameMap.get(log.student_id);
                  return (
                    <li
                      key={log.id}
                      className="flex items-start justify-between gap-2.5 px-4 py-3 hover:bg-rose-50/30"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-block rounded-md bg-rose-100 px-2 py-0.5 text-xs font-extrabold text-rose-800">
                            {formatStarPoints(log.points)}
                          </span>
                          <span className="truncate text-sm font-bold text-zinc-900">
                            {st?.full_name ?? "Học sinh"}
                          </span>
                          {st?.team_name && (
                            <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-600">
                              {st.team_name}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-zinc-600">
                          {log.reason}
                        </p>
                        <p className="mt-0.5 text-[10px] text-zinc-400">
                          {formatLogTime(log.created_at)}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleUndoLogs([log.id])}
                        title="Hoàn tác lượt trừ điểm này"
                        aria-label={`Hoàn tác lượt trừ điểm của ${st?.full_name ?? "học sinh"}`}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-rose-50 hover:text-rose-600 active:scale-95"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* Toast Hoàn tác ngay lập tức sau 1 chạm */}
      {toast && (
        <div
          role="status"
          className="fixed right-4 bottom-4 left-4 z-40 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl bg-zinc-900 px-4 py-3 text-xs font-medium text-white shadow-xl sm:left-auto"
        >
          <div className="flex min-w-0 items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-400" />
            <span className="truncate">{toast.message}</span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {toast.targetLogIds.length > 0 && (
              <button
                type="button"
                onClick={() => void handleUndoLogs(toast.targetLogIds)}
                className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1.5 text-[11px] font-bold text-amber-300 hover:bg-white/25"
              >
                <RotateCcw className="h-3 w-3" />
                Hoàn tác
              </button>
            )}
            <button
              type="button"
              aria-label="Đóng thông báo"
              onClick={() => setToast(null)}
              className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Modal chọn mẫu chấm khác / nhập lý do riêng */}
      {customModalTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/50 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={handleCustomSubmit}
            className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-5 shadow-xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-teal-700">
                  Chấm sao tùy chỉnh
                </p>
                <h2 className="mt-0.5 text-lg font-bold text-zinc-900">
                  {customModalTarget.title}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Đóng hộp thoại"
                onClick={() => setCustomModalTarget(null)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4">
              <p className="mb-2 text-xs font-bold text-zinc-600">
                Chọn nhanh mẫu có sẵn:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {BEHAVIOR_PRESETS.map((preset) => {
                  const active =
                    customPoints === preset.points &&
                    customReason === preset.label;
                  const isPos = preset.category === "positive";
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setCustomPoints(preset.points);
                        setCustomReason(preset.label);
                      }}
                      className={`rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                        active
                          ? isPos
                            ? "bg-emerald-600 text-white"
                            : "bg-rose-600 text-white"
                          : isPos
                            ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-100"
                            : "bg-rose-50 text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100"
                      }`}
                    >
                      {formatStarPoints(preset.points)} · {preset.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="custom-star-points"
                  className="block text-xs font-bold text-zinc-700"
                >
                  Số sao (-10 đến +10)
                </label>
                <input
                  id="custom-star-points"
                  type="number"
                  min={-10}
                  max={10}
                  required
                  value={customPoints}
                  onChange={(e) => {
                    const val = Math.trunc(Number(e.target.value) || 0);
                    setCustomPoints(
                      val === 0 ? 1 : Math.max(-10, Math.min(10, val))
                    );
                  }}
                  className="mt-1.5 min-h-10 w-full rounded-xl border border-zinc-200 px-3 text-sm font-bold text-zinc-900 outline-none focus:border-teal-500"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="custom-star-reason"
                  className="block text-xs font-bold text-zinc-700"
                >
                  Lý do cộng / trừ sao *
                </label>
                <input
                  id="custom-star-reason"
                  type="text"
                  required
                  maxLength={120}
                  value={customReason}
                  onChange={(e) => setCustomReason(e.target.value)}
                  placeholder="VD: Chữa bài mẫu trên bảng rất rõ ràng..."
                  className="mt-1.5 min-h-10 w-full rounded-xl border border-zinc-200 px-3 text-sm text-zinc-900 outline-none focus:border-teal-500"
                />
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setCustomModalTarget(null)}
                className="min-h-10 rounded-xl border border-zinc-200 bg-white px-4 text-xs font-bold text-zinc-700 hover:bg-zinc-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="min-h-10 rounded-xl bg-teal-600 px-5 text-xs font-bold text-white shadow-sm hover:bg-teal-700"
              >
                Xác nhận chấm sao
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
