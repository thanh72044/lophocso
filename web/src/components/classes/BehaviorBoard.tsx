"use client";

import { useMemo, useState } from "react";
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
  createdLogIds: string[];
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

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [undoBusyId, setUndoBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastUndoState | null>(null);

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

  async function applyBehavior(params: {
    studentIds: string[];
    points: number;
    reason: string;
    labelForToast: string;
    busyToken: string;
  }) {
    if (params.studentIds.length === 0 || busyKey) return;
    setBusyKey(params.busyToken);
    setErrorMsg(null);

    try {
      const res = await fetch(
        `/api/classes/${encodeURIComponent(classInfo.id)}/behavior`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            studentIds: params.studentIds,
            points: params.points,
            reason: params.reason,
          }),
        }
      );

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        createdLogs?: BehaviorLogRow[];
        updatedStudents?: Array<{ id: string; total_stars: number }>;
      };

      if (!res.ok) {
        setErrorMsg(data.error ?? "Không thể chấm sao lúc này.");
        return;
      }

      const updatedMap = new Map(
        (data.updatedStudents ?? []).map((u) => [u.id, u.total_stars])
      );
      setStudents((prev) =>
        prev.map((st) =>
          updatedMap.has(st.id)
            ? { ...st, total_stars: updatedMap.get(st.id) ?? st.total_stars }
            : st
        )
      );

      const newLogs = data.createdLogs ?? [];
      if (newLogs.length > 0) {
        setLogs((prev) => [...newLogs, ...prev].slice(0, 150));
      }
      setNowMs(new Date().getTime());

      setToast({
        message: `${formatStarPoints(params.points)} sao (${params.reason}) → ${params.labelForToast}`,
        createdLogIds: newLogs.map((l) => l.id),
      });
    } catch {
      setErrorMsg("Mất kết nối mạng khi chấm sao. Thầy cô thử lại nhé!");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleUndoLog(logId: string) {
    if (undoBusyId) return;
    setUndoBusyId(logId);
    setErrorMsg(null);

    try {
      const res = await fetch(
        `/api/classes/${encodeURIComponent(classInfo.id)}/behavior?logId=${encodeURIComponent(logId)}`,
        { method: "DELETE" }
      );
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        deletedLogId?: string;
        studentId?: string;
        newTotalStars?: number;
      };
      if (!res.ok) {
        setErrorMsg(data.error ?? "Không thể hoàn tác lượt chấm sao này.");
        return;
      }

      setLogs((prev) => prev.filter((item) => item.id !== logId));
      if (data.studentId && typeof data.newTotalStars === "number") {
        setStudents((prev) =>
          prev.map((st) =>
            st.id === data.studentId
              ? { ...st, total_stars: data.newTotalStars as number }
              : st
          )
        );
      }
      setNowMs(new Date().getTime());
      setToast((prev) =>
        prev && prev.createdLogIds.includes(logId) ? null : prev
      );
    } catch {
      setErrorMsg("Lỗi kết nối khi hoàn tác lượt chấm sao.");
    } finally {
      setUndoBusyId(null);
    }
  }

  async function handleUndoToastBatch() {
    if (!toast || toast.createdLogIds.length === 0) return;
    const ids = [...toast.createdLogIds];
    setToast(null);
    for (const id of ids) {
      await handleUndoLog(id);
    }
  }

  function handleQuickCardTap(student: BehaviorStudentRow, preset: BehaviorPreset) {
    void applyBehavior({
      studentIds: [student.id],
      points: preset.points,
      reason: preset.label,
      labelForToast: student.full_name,
      busyToken: `${student.id}:${preset.id}`,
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
      busyToken: `team:${teamName}:${points}`,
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
      busyToken: "custom-modal",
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
          </div>
          <h1 className="mt-1.5 text-xl font-bold tracking-tight text-zinc-900 sm:text-2xl">
            Lớp {classInfo.name} ({students.length} học sinh)
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500">
            Chạm 1 lần trên điện thoại hoặc máy tính để cộng/trừ sao ngay trong
            giờ học. Dữ liệu tự động đồng bộ sang Phiếu nhận xét Phụ huynh.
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
                    disabled={Boolean(busyKey)}
                    onClick={() =>
                      handleAwardWholeTeam(
                        team.teamName,
                        1,
                        "Cả Tổ tích cực phát biểu / học tập tốt"
                      )
                    }
                    className="flex-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                  >
                    +1 cả Tổ
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busyKey)}
                    onClick={() =>
                      handleAwardWholeTeam(
                        team.teamName,
                        2,
                        "Cả Tổ trực nhật & thi đua xuất sắc"
                      )
                    }
                    className="flex-1 rounded-lg bg-teal-600 px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-teal-700 disabled:opacity-50"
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
                disabled={selectedIds.length === 0 || Boolean(busyKey)}
                onClick={() => {
                  const ids = [...selectedIds];
                  setSelectedIds([]);
                  setMultiSelectMode(false);
                  void applyBehavior({
                    studentIds: ids,
                    points: preset.points,
                    reason: preset.label,
                    labelForToast: `${ids.length} học sinh`,
                    busyToken: `batch:${preset.id}`,
                  });
                }}
                className={`min-h-9 rounded-xl px-3 text-xs font-bold shadow-xs transition disabled:opacity-45 ${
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
              disabled={selectedIds.length === 0 || Boolean(busyKey)}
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

      {/* Bố cục 2 cột: Trái = Lưới học sinh 1 chạm (8 cột), Phải = Nhật ký chấm gần đây (4 cột) */}
      <div className="grid gap-5 lg:grid-cols-12">
        <section className="space-y-4 lg:col-span-8">
          {/* Bộ lọc học sinh */}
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
            <div className="grid gap-3 sm:grid-cols-2">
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

                    {/* 3 nút chạm 1 chạm siêu nhanh + nút Khác */}
                    {!multiSelectMode && (
                      <div className="grid grid-cols-4 gap-1.5">
                        {QUICK_CARD_PRESETS.map((preset) => {
                          const isPositive = preset.category === "positive";
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              disabled={Boolean(busyKey)}
                              onClick={() => handleQuickCardTap(student, preset)}
                              title={preset.label}
                              className={`flex min-h-10 flex-col items-center justify-center rounded-xl px-1.5 py-1 text-[11px] font-bold transition active:scale-95 disabled:opacity-50 ${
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
                          disabled={Boolean(busyKey)}
                          onClick={() =>
                            openCustomModal([student.id], student.full_name)
                          }
                          title="Chọn mẫu khác hoặc nhập lý do riêng"
                          className="flex min-h-10 flex-col items-center justify-center rounded-xl border border-zinc-200 bg-white px-1.5 py-1 text-[10px] font-semibold text-zinc-600 transition hover:bg-zinc-50 disabled:opacity-50"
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

        {/* Cột phải: Nhật ký chấm sao gần đây (có nút Hoàn tác từng dòng) */}
        <aside className="lg:col-span-4">
          <div className="bento-card sticky top-4 overflow-hidden">
            <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3.5">
              <h2 className="flex items-center gap-2 text-sm font-bold text-zinc-900">
                <History className="h-4 w-4 text-teal-600" />
                Nhật ký thi đua ({logs.length})
              </h2>
              <span className="text-[11px] text-zinc-400">Mới nhất ở trên</span>
            </div>

            {logs.length === 0 ? (
              <div className="px-4 py-10 text-center text-xs text-zinc-500">
                Chưa có lượt chấm sao nào. Bấm các nút <strong>+1</strong>,{" "}
                <strong>+2</strong>, <strong>-1</strong> ở thẻ học sinh để ghi
                nhận ngay!
              </div>
            ) : (
              <ul className="max-h-[640px] divide-y divide-zinc-100 overflow-y-auto">
                {logs.map((log) => {
                  const st = studentNameMap.get(log.student_id);
                  const isPos = log.points > 0;
                  return (
                    <li
                      key={log.id}
                      className="flex items-start justify-between gap-2.5 px-4 py-3 hover:bg-[#f7f8fa]/70"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-block rounded-md px-1.5 py-0.5 text-[11px] font-extrabold ${
                              isPos
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-rose-50 text-rose-700"
                            }`}
                          >
                            {formatStarPoints(log.points)}
                          </span>
                          <span className="truncate text-xs font-bold text-zinc-900">
                            {st?.full_name ?? "Học sinh"}
                          </span>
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
                        disabled={undoBusyId === log.id}
                        onClick={() => void handleUndoLog(log.id)}
                        title="Hoàn tác lượt chấm sao này"
                        aria-label={`Hoàn tác lượt chấm của ${st?.full_name ?? "học sinh"}`}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>
      </div>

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
            {toast.createdLogIds.length > 0 && (
              <button
                type="button"
                onClick={() => void handleUndoToastBatch()}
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
                    setCustomPoints(val === 0 ? 1 : Math.max(-10, Math.min(10, val)));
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
                disabled={Boolean(busyKey)}
                className="min-h-10 rounded-xl bg-teal-600 px-5 text-xs font-bold text-white shadow-sm hover:bg-teal-700 disabled:opacity-50"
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
