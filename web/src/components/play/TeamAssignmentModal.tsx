"use client";

import { useMemo, useState } from "react";
import {
  TEAM_COLOR_CLASSES,
  autoDistributeStudentsToTeams,
  buildDefaultTeamNames,
  buildTeamRosters,
  type TeamAssignmentMap,
  type TvStudentRecord,
} from "@/lib/play/tvSession";
import {
  Check,
  CheckCircle2,
  Pencil,
  RotateCcw,
  Search,
  Shuffle,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";

const TEAM_COUNT_OPTIONS = [2, 3, 4, 5, 6] as const;

interface TeamAssignmentModalProps {
  classLabel: string;
  students: readonly TvStudentRecord[];
  hasPreassignedTeams: boolean;
  teamNames: readonly string[];
  assignments: TeamAssignmentMap;
  initialFocusTeam?: string | null;
  onChangeTeamNames: (nextNames: string[]) => void;
  onChangeAssignments: (next: TeamAssignmentMap) => void;
  onRenameTeam: (oldName: string, newName: string) => string | null;
  onRestoreClassTeams: () => void;
  onClose: () => void;
}

export function TeamAssignmentModal({
  classLabel,
  students,
  hasPreassignedTeams,
  teamNames,
  assignments,
  initialFocusTeam = null,
  onChangeTeamNames,
  onChangeAssignments,
  onRenameTeam,
  onRestoreClassTeams,
  onClose,
}: TeamAssignmentModalProps) {
  const [filterMode, setFilterMode] = useState<"all" | "unassigned">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [focusTeam, setFocusTeam] = useState<string | null>(initialFocusTeam);
  const [editingTeam, setEditingTeam] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState("");
  const [renameError, setRenameError] = useState<string | null>(null);

  const { rosters, unassigned } = useMemo(
    () => buildTeamRosters(students, teamNames, assignments),
    [students, teamNames, assignments]
  );

  const visibleStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((st) => {
      if (filterMode === "unassigned" && assignments[st.id]) {
        return false;
      }
      if (q && !st.full_name.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [students, filterMode, assignments, searchQuery]);

  function handleSetTeamCount(count: number) {
    const nextNames = buildDefaultTeamNames(count);
    // Giữ lại tên cũ nếu người dùng đã dùng Tổ 1..N và tăng/giảm số đội
    const preserved = nextNames.map((fallback, idx) => teamNames[idx] || fallback);
    const validSet = new Set(preserved);
    const cleanedAssignments: TeamAssignmentMap = {};
    for (const [sid, tName] of Object.entries(assignments)) {
      if (validSet.has(tName)) {
        cleanedAssignments[sid] = tName;
      }
    }
    onChangeTeamNames(preserved);
    onChangeAssignments(cleanedAssignments);
    if (focusTeam && !validSet.has(focusTeam)) {
      setFocusTeam(null);
    }
  }

  function handleAssignStudent(studentId: string, teamName: string | null) {
    const next = { ...assignments };
    if (!teamName || next[studentId] === teamName) {
      delete next[studentId];
    } else {
      next[studentId] = teamName;
    }
    onChangeAssignments(next);
  }

  function handleStartRename(name: string) {
    setEditingTeam(name);
    setEditingDraft(name);
    setRenameError(null);
  }

  function handleCommitRename() {
    if (!editingTeam) return;
    const err = onRenameTeam(editingTeam, editingDraft);
    if (err) {
      setRenameError(err);
      return;
    }
    if (focusTeam === editingTeam) {
      setFocusTeam(editingDraft.trim());
    }
    setEditingTeam(null);
    setEditingDraft("");
    setRenameError(null);
  }

  function handleAutoDistribute(mode: "unassigned" | "all") {
    const next = autoDistributeStudentsToTeams(
      students,
      teamNames,
      assignments,
      mode
    );
    onChangeAssignments(next);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="team-assignment-title"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#120b26]/85 p-4 backdrop-blur-sm"
    >
      <div className="my-auto flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#1b1236] text-white shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-6 py-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-teal-300">
              <Users className="h-3.5 w-3.5" />
              Phân chia Tổ / Đội thi đua — {classLabel}
            </p>
            <h2
              id="team-assignment-title"
              className="mt-0.5 text-lg font-extrabold text-white sm:text-xl"
            >
              {hasPreassignedTeams
                ? "Danh sách học sinh đã tự động ghép theo Tổ của lớp"
                : "Bổ sung học sinh vào từng Đội thi đua"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại chia đội"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-indigo-100 transition hover:bg-white/20 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Nội dung cuộn */}
        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {/* Thanh trạng thái & hành động nhanh */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/12 bg-black/25 px-4 py-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-bold text-indigo-100">Số đội:</span>
              {TEAM_COUNT_OPTIONS.map((count) => {
                const active = teamNames.length === count;
                return (
                  <button
                    key={count}
                    type="button"
                    onClick={() => handleSetTeamCount(count)}
                    className={`h-8 min-w-9 rounded-lg px-2.5 text-xs font-black transition ${
                      active
                        ? "bg-teal-400 text-zinc-950"
                        : "bg-white/10 text-indigo-100 hover:bg-white/20"
                    }`}
                  >
                    {count}
                  </button>
                );
              })}
              <span className="ml-2 text-indigo-200/80">
                Đã vào đội:{" "}
                <strong className="text-white">
                  {students.length - unassigned.length}
                </strong>{" "}
                / {students.length} HS
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {unassigned.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleAutoDistribute("unassigned")}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-teal-400 px-3 text-xs font-black text-zinc-950 transition hover:bg-teal-300"
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  Chia đều {unassigned.length} bạn chưa có đội
                </button>
              )}
              <button
                type="button"
                onClick={() => handleAutoDistribute("all")}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 text-xs font-bold text-white transition hover:bg-white/20"
              >
                <Shuffle className="h-3.5 w-3.5" />
                Chia ngẫu nhiên lại cả lớp
              </button>
              {hasPreassignedTeams && (
                <button
                  type="button"
                  onClick={onRestoreClassTeams}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-teal-400/40 bg-teal-500/15 px-3 text-xs font-bold text-teal-200 transition hover:bg-teal-500/25"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Khôi phục theo Tổ lớp
                </button>
              )}
              {Object.keys(assignments).length > 0 && (
                <button
                  type="button"
                  onClick={() => onChangeAssignments({})}
                  className="inline-flex h-9 items-center gap-1 rounded-xl border border-rose-400/30 bg-rose-500/10 px-2.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Xóa gán
                </button>
              )}
            </div>
          </div>

          {/* Lỗi đổi tên đội (nếu rỗng / trùng) */}
          {renameError && (
            <div
              role="alert"
              className="rounded-xl border border-orange-400/50 bg-orange-500/15 px-4 py-2.5 text-xs font-semibold text-orange-100"
            >
              {renameError}
            </div>
          )}

          {/* Tổng quan thành viên trong từng Đội */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {rosters.map((team, idx) => {
              const palette = TEAM_COLOR_CLASSES[idx % TEAM_COLOR_CLASSES.length];
              const isFocused = focusTeam === team.name;
              const isRenaming = editingTeam === team.name;
              return (
                <div
                  key={team.name}
                  className={`rounded-2xl border p-3.5 transition ${palette.bg} ${
                    isFocused
                      ? "border-white ring-2 ring-white/40"
                      : palette.border
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    {isRenaming ? (
                      <div className="flex min-w-0 flex-1 items-center gap-1.5">
                        <input
                          type="text"
                          autoFocus
                          maxLength={32}
                          aria-label={`Đổi tên ${team.name}`}
                          value={editingDraft}
                          onChange={(e) => setEditingDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleCommitRename();
                            } else if (e.key === "Escape") {
                              setEditingTeam(null);
                              setRenameError(null);
                            }
                          }}
                          className="h-7 min-w-0 flex-1 rounded-lg border border-white/40 bg-black/45 px-2 text-xs font-bold text-white outline-none focus:border-teal-300"
                        />
                        <button
                          type="button"
                          onClick={handleCommitRename}
                          aria-label="Lưu tên đội"
                          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-teal-400 text-zinc-950 hover:bg-teal-300"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTeam(null);
                            setRenameError(null);
                          }}
                          aria-label="Hủy đổi tên đội"
                          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/15 text-white hover:bg-white/25"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setFocusTeam((prev) =>
                              prev === team.name ? null : team.name
                            )
                          }
                          className="flex min-w-0 items-center gap-1.5 text-left"
                        >
                          <span className="truncate text-sm font-black text-white">
                            {team.name}
                          </span>
                          <span className="rounded-full bg-black/30 px-2 py-0.5 text-[11px] font-bold text-white/90">
                            {team.memberCount} HS
                          </span>
                        </button>
                        <div className="flex shrink-0 items-center gap-1">
                          {isFocused && (
                            <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-black text-zinc-950">
                              Đang chọn
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleStartRename(team.name)}
                            aria-label={`Sửa tên ${team.name}`}
                            title="Sửa tên đội"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-black/25 text-white/80 transition hover:bg-black/45 hover:text-white"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>

                  {team.members.length === 0 ? (
                    <p className="mt-2.5 text-xs italic text-white/65">
                      Chưa có học sinh. Bấm chọn học sinh ở danh sách bên dưới.
                    </p>
                  ) : (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {team.members.map((member) => (
                        <span
                          key={member.id}
                          className="inline-flex items-center gap-1 rounded-full bg-black/35 py-1 pr-1.5 pl-2.5 text-xs font-semibold text-white"
                        >
                          <span className="max-w-36 truncate">
                            {member.full_name}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleAssignStudent(member.id, null)}
                            aria-label={`Bỏ ${member.full_name} khỏi ${team.name}`}
                            className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-white/15 text-white/80 hover:bg-rose-500 hover:text-white"
                          >
                            <X className="h-2.5 w-2.5" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Danh sách học sinh để bấm gán 1 chạm vào từng Đội */}
          <div className="rounded-2xl border border-white/12 bg-black/25 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3">
              <div className="flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-teal-300" />
                <h3 className="text-sm font-extrabold text-white">
                  Chọn nhanh đội cho từng học sinh
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-indigo-200/70" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm tên học sinh..."
                    className="h-8 rounded-lg border border-white/15 bg-white/10 pr-2.5 pl-8 text-xs text-white placeholder:text-indigo-200/60 outline-none focus:border-teal-400"
                  />
                </div>
                <div className="flex overflow-hidden rounded-lg border border-white/15 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setFilterMode("all")}
                    className={`px-2.5 py-1 ${
                      filterMode === "all"
                        ? "bg-white text-zinc-950"
                        : "bg-transparent text-indigo-100 hover:bg-white/10"
                    }`}
                  >
                    Tất cả ({students.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterMode("unassigned")}
                    className={`px-2.5 py-1 ${
                      filterMode === "unassigned"
                        ? "bg-amber-400 text-zinc-950"
                        : "bg-transparent text-indigo-100 hover:bg-white/10"
                    }`}
                  >
                    Chưa vào đội ({unassigned.length})
                  </button>
                </div>
              </div>
            </div>

            {visibleStudents.length === 0 ? (
              <p className="py-6 text-center text-xs text-indigo-200/75">
                {filterMode === "unassigned"
                  ? "Tuyệt vời! Toàn bộ học sinh trong lớp đã được ghép vào đội."
                  : "Không tìm thấy học sinh khớp từ khóa."}
              </p>
            ) : (
              <ul className="max-h-64 divide-y divide-white/10 overflow-y-auto pr-1">
                {visibleStudents.map((st, idx) => {
                  const currentTeam = assignments[st.id] ?? "";
                  return (
                    <li
                      key={st.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/10 text-[11px] font-bold text-indigo-200">
                          {st.order_no || idx + 1}
                        </span>
                        <span className="truncate text-sm font-semibold text-white">
                          {st.full_name}
                        </span>
                        {st.team_name && (
                          <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-200">
                            Gốc: {st.team_name}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {teamNames.map((tName, tIdx) => {
                          const selected = currentTeam === tName;
                          const palette =
                            TEAM_COLOR_CLASSES[tIdx % TEAM_COLOR_CLASSES.length];
                          return (
                            <button
                              key={tName}
                              type="button"
                              onClick={() => handleAssignStudent(st.id, tName)}
                              className={`h-7 rounded-lg px-2.5 text-[11px] font-extrabold transition ${
                                selected
                                  ? `${palette.pill} shadow-xs`
                                  : "border border-white/15 bg-white/5 text-indigo-100 hover:bg-white/20"
                              }`}
                            >
                              {selected ? `✓ ${tName}` : tName}
                            </button>
                          );
                        })}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-6 py-3.5">
          <p className="text-xs text-indigo-200/80">
            Khi quay Vòng quay trúng bạn nào và bấm +1/+2 sao, điểm sẽ tự cộng
            vào đúng đội của bạn đó.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border-b-2 border-teal-700 bg-teal-400 px-5 text-xs font-black text-zinc-950 transition hover:bg-teal-300"
          >
            <CheckCircle2 className="h-4 w-4" />
            Hoàn tất &amp; Quay lại chiếu Tivi
          </button>
        </div>
      </div>
    </div>
  );
}

