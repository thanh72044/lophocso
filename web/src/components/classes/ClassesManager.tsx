"use client";

import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import {
  TEAM_OPTIONS,
  parsePastedStudents,
  resolveTeamForIndex,
  type TeamName,
} from "@/lib/classes/parseStudents";
import {
  ALL_STANDARD_GRADES,
  GRADE_GROUPS,
} from "@/lib/constants/grades";
import type { PlanLimits } from "@/lib/auth/permissions";
import { inferGradeFromClassName } from "@/lib/profile/teachingDefaults";
import {
  Users,
  Plus,
  Trash2,
  Pencil,
  Check,
  X,
  ClipboardPaste,
  Search,
  Shuffle,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Star,
  Upload,
  Download,
  FileSpreadsheet,
} from "lucide-react";

export interface ClassRecord {
  id: string;
  name: string;
  grade: string | null;
  school_year: string | null;
  created_at: string;
  student_count: number;
}

export interface StudentRecord {
  id: string;
  class_id: string;
  order_no: number;
  full_name: string;
  team_name: string | null;
  parent_share_code: string | null;
  total_stars: number;
}

interface ClassesManagerProps {
  userId: string;
  initialClasses: ClassRecord[];
  initialSelectedClassId: string | null;
  initialStudents: StudentRecord[];
  limits: PlanLimits;
  isAdmin: boolean;
}

const TEAM_PREF_EVENT = "lophocso-team-pref-change";

function subscribeTeamPref(callback: () => void) {
  window.addEventListener(TEAM_PREF_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(TEAM_PREF_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function getStoredUseTeams(classId: string | null): boolean | null {
  if (!classId) return null;
  try {
    const raw = window.localStorage.getItem(`lophocso_use_teams_${classId}`);
    if (raw === "true") return true;
    if (raw === "false") return false;
    return null;
  } catch {
    return null;
  }
}

function saveStoredUseTeams(classId: string, enabled: boolean) {
  try {
    window.localStorage.setItem(
      `lophocso_use_teams_${classId}`,
      String(enabled)
    );
    window.dispatchEvent(new Event(TEAM_PREF_EVENT));
  } catch {
    // Bỏ qua nếu trình duyệt chặn localStorage
  }
}

export function ClassesManager({
  userId,
  initialClasses,
  initialSelectedClassId,
  initialStudents,
  limits,
  isAdmin,
}: ClassesManagerProps) {
  const supabase = useMemo(() => createClient(), []);

  const [classes, setClasses] = useState<ClassRecord[]>(initialClasses);
  const [selectedClassId, setSelectedClassId] = useState<string | null>(
    initialSelectedClassId
  );
  const [students, setStudents] = useState<StudentRecord[]>(initialStudents);
  const [loadingStudents, setLoadingStudents] = useState(false);

  // Form tạo lớp mới
  const [newClassName, setNewClassName] = useState("");
  const [newClassGrade, setNewClassGrade] = useState("");
  const [newSchoolYear, setNewSchoolYear] = useState("2025-2026");
  const [newClassUseTeams, setNewClassUseTeams] = useState(true);
  const [creatingClass, setCreatingClass] = useState(false);

  // Tùy chọn lớp đang chọn có dùng chia Tổ hay không (đồng bộ qua localStorage + suy luận từ DB)
  const storedUseTeams = useSyncExternalStore(
    subscribeTeamPref,
    () => getStoredUseTeams(selectedClassId),
    () => null
  );
  const useTeams =
    storedUseTeams !== null
      ? storedUseTeams
      : students.length > 0
        ? students.some((st) => Boolean(st.team_name))
        : true;

  // Sửa thông tin lớp
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [editClassName, setEditClassName] = useState("");
  const [editClassGrade, setEditClassGrade] = useState("");
  const [editSchoolYear, setEditSchoolYear] = useState("");
  const [savingClass, setSavingClass] = useState(false);

  // Import nhanh từ Excel
  const [showImportBox, setShowImportBox] = useState(true);
  const [pasteText, setPasteText] = useState("");
  const [importTeamMode, setImportTeamMode] = useState<
    "auto_balance" | TeamName
  >("auto_balance");
  const [importingStudents, setImportingStudents] = useState(false);
  const [parsingFile, setParsingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Thêm lẻ 1 học sinh
  const [singleName, setSingleName] = useState("");
  const [singleTeam, setSingleTeam] = useState<TeamName>("Tổ 1");
  const [addingSingle, setAddingSingle] = useState(false);

  // Sửa tên học sinh inline
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [editStudentName, setEditStudentName] = useState("");

  // Lọc & tìm kiếm
  const [searchQuery, setSearchQuery] = useState("");
  const [teamFilter, setTeamFilter] = useState<"ALL" | TeamName>("ALL");
  const [rebalancingTeams, setRebalancingTeams] = useState(false);

  // Thông báo
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const selectedClass =
    classes.find((cls) => cls.id === selectedClassId) ?? null;

  const canCreateClass =
    limits.maxClasses === null || classes.length < limits.maxClasses;

  const parsedPreview = useMemo(
    () => parsePastedStudents(pasteText),
    [pasteText]
  );

  const remainingStudentSlots =
    limits.maxStudentsPerClass === null
      ? Infinity
      : Math.max(0, limits.maxStudentsPerClass - students.length);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((st) => {
      const matchesTeam =
        !useTeams ||
        teamFilter === "ALL" ||
        (st.team_name ?? "") === teamFilter;
      const matchesQuery =
        !q || st.full_name.toLowerCase().includes(q);
      return matchesTeam && matchesQuery;
    });
  }, [students, searchQuery, teamFilter, useTeams]);

  function handleToggleUseTeams(enabled: boolean) {
    if (!selectedClassId) return;
    setTeamFilter("ALL");
    saveStoredUseTeams(selectedClassId, enabled);
  }

  function clearFlash() {
    setErrorMsg(null);
    setSuccessMsg(null);
  }

  async function selectClass(classId: string) {
    if (classId === selectedClassId) return;
    clearFlash();
    setSelectedClassId(classId);
    setLoadingStudents(true);
    setSearchQuery("");
    setTeamFilter("ALL");

    try {
      const { data, error } = await supabase
        .from("students")
        .select(
          "id, class_id, order_no, full_name, team_name, parent_share_code, total_stars"
        )
        .eq("class_id", classId)
        .order("order_no", { ascending: true })
        .order("created_at", { ascending: true });

      if (error) {
        setErrorMsg("Không tải được danh sách học sinh: " + error.message);
        return;
      }

      setStudents((data as StudentRecord[]) ?? []);
    } finally {
      setLoadingStudents(false);
    }
  }

  async function handleCreateClass(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    clearFlash();

    const trimmedName = newClassName.trim();
    if (!trimmedName) {
      setErrorMsg("Vui lòng nhập tên lớp (VD: 8A1).");
      return;
    }

    const resolvedGrade =
      newClassGrade.trim() || inferGradeFromClassName(trimmedName);
    if (!resolvedGrade) {
      setErrorMsg(
        "Vui lòng chọn Khối / Cấp để đồng bộ chính xác với Hồ sơ và Ma trận."
      );
      return;
    }

    if (!canCreateClass) {
      setErrorMsg(
        `Gói Miễn phí hỗ trợ tối đa ${limits.maxClasses} lớp. Vui lòng nâng cấp gói Pro để tạo thêm lớp.`
      );
      return;
    }

    setCreatingClass(true);
    try {
      const { data, error } = await supabase
        .from("classes")
        .insert({
          user_id: userId,
          name: trimmedName,
          grade: resolvedGrade,
          school_year: newSchoolYear.trim() || "2025-2026",
        })
        .select("id, name, grade, school_year, created_at")
        .single();

      if (error) {
        setErrorMsg("Không tạo được lớp: " + error.message);
        return;
      }

      const created: ClassRecord = {
        ...(data as Omit<ClassRecord, "student_count">),
        student_count: 0,
      };
      saveStoredUseTeams(created.id, newClassUseTeams);
      setClasses((prev) => [created, ...prev]);
      setSelectedClassId(created.id);
      setStudents([]);
      setNewClassName("");
      setNewClassGrade("");
      setShowImportBox(true);
      setSuccessMsg(`Đã tạo lớp "${created.name}". Bạn có thể dán danh sách học sinh ngay bên phải.`);
    } finally {
      setCreatingClass(false);
    }
  }

  function startEditClass(cls: ClassRecord) {
    clearFlash();
    setEditingClassId(cls.id);
    setEditClassName(cls.name);
    setEditClassGrade(cls.grade ?? "");
    setEditSchoolYear(cls.school_year ?? "2025-2026");
  }

  async function handleSaveClass(classId: string) {
    clearFlash();
    const trimmedName = editClassName.trim();
    if (!trimmedName) {
      setErrorMsg("Tên lớp không được để trống.");
      return;
    }
    const resolvedGrade =
      editClassGrade.trim() || inferGradeFromClassName(trimmedName);
    if (!resolvedGrade) {
      setErrorMsg(
        "Vui lòng chọn Khối / Cấp để giữ đồng bộ với Hồ sơ và Ma trận."
      );
      return;
    }

    setSavingClass(true);
    try {
      const { error } = await supabase
        .from("classes")
        .update({
          name: trimmedName,
          grade: resolvedGrade,
          school_year: editSchoolYear.trim() || "2025-2026",
        })
        .eq("id", classId)
        .eq("user_id", userId);

      if (error) {
        setErrorMsg("Không cập nhật được lớp: " + error.message);
        return;
      }

      setClasses((prev) =>
        prev.map((cls) =>
          cls.id === classId
            ? {
                ...cls,
                name: trimmedName,
                grade: resolvedGrade,
                school_year: editSchoolYear.trim() || "2025-2026",
              }
            : cls
        )
      );
      setEditingClassId(null);
      setSuccessMsg("Đã cập nhật thông tin lớp.");
    } finally {
      setSavingClass(false);
    }
  }

  async function handleDeleteClass(cls: ClassRecord) {
    clearFlash();
    const ok = window.confirm(
      `Xóa lớp "${cls.name}" sẽ xóa toàn bộ danh sách học sinh thuộc lớp này. Bạn chắc chắn chứ?`
    );
    if (!ok) return;

    const { error } = await supabase
      .from("classes")
      .delete()
      .eq("id", cls.id)
      .eq("user_id", userId);
    if (error) {
      setErrorMsg("Không xóa được lớp: " + error.message);
      return;
    }

    const remaining = classes.filter((item) => item.id !== cls.id);
    setClasses(remaining);
    setSuccessMsg(`Đã xóa lớp "${cls.name}".`);

    if (selectedClassId === cls.id) {
      const next = remaining[0] ?? null;
      setSelectedClassId(next ? next.id : null);
      if (next) {
        setLoadingStudents(true);
        const { data } = await supabase
          .from("students")
          .select(
            "id, class_id, order_no, full_name, team_name, parent_share_code, total_stars"
          )
          .eq("class_id", next.id)
          .order("order_no", { ascending: true })
          .order("created_at", { ascending: true });
        setStudents((data as StudentRecord[]) ?? []);
        setLoadingStudents(false);
      } else {
        setStudents([]);
      }
    }
  }

  function updateClassCount(classId: string, newCount: number) {
    setClasses((prev) =>
      prev.map((cls) =>
        cls.id === classId ? { ...cls, student_count: newCount } : cls
      )
    );
  }

  async function handleUploadExcelFile(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    clearFlash();
    setParsingFile(true);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/classes/parse-excel", {
        method: "POST",
        body: formData,
      });

      const payload = (await response.json()) as {
        rows?: { fullName: string; teamName?: TeamName }[];
        error?: string;
      };

      if (!response.ok || !payload.rows) {
        setErrorMsg(payload.error ?? "Không đọc được file Excel.");
        return;
      }

      if (payload.rows.length === 0) {
        setErrorMsg(
          `File "${file.name}" không có dòng tên học sinh hợp lệ nào.`
        );
        return;
      }

      const formattedText = payload.rows
        .map((row) =>
          row.teamName ? `${row.fullName}\t${row.teamName}` : row.fullName
        )
        .join("\n");

      setPasteText(formattedText);
      setSuccessMsg(
        `Đã đọc ${payload.rows.length} học sinh từ file "${file.name}". Kiểm tra lại danh sách bên dưới rồi bấm "Thêm ${payload.rows.length} học sinh vào lớp".`
      );
    } catch {
      setErrorMsg("Có lỗi kết nối khi đọc file Excel.");
    } finally {
      setParsingFile(false);
    }
  }

  async function handleImportStudents() {
    if (!selectedClass) return;
    clearFlash();

    if (parsedPreview.length === 0) {
      setErrorMsg("Chưa có tên học sinh hợp lệ để thêm.");
      return;
    }

    if (
      limits.maxStudentsPerClass !== null &&
      students.length + parsedPreview.length > limits.maxStudentsPerClass
    ) {
      setErrorMsg(
        `Vượt quá giới hạn ${limits.maxStudentsPerClass} học sinh/lớp của gói hiện tại (hiện còn thêm tối đa ${remainingStudentSlots} em).`
      );
      return;
    }

    setImportingStudents(true);
    try {
      const maxOrder = students.reduce(
        (max, st) => (st.order_no > max ? st.order_no : max),
        0
      );

      const rowsToInsert = parsedPreview.map((row, idx) => ({
        class_id: selectedClass.id,
        user_id: userId,
        order_no: maxOrder + idx + 1,
        full_name: row.fullName,
        team_name: useTeams
          ? resolveTeamForIndex(
              students.length + idx,
              importTeamMode,
              row.teamName
            )
          : null,
      }));

      const { data, error } = await supabase
        .from("students")
        .insert(rowsToInsert)
        .select(
          "id, class_id, order_no, full_name, team_name, parent_share_code, total_stars"
        );

      if (error) {
        setErrorMsg("Không thêm được danh sách học sinh: " + error.message);
        return;
      }

      const inserted = (data as StudentRecord[]) ?? [];
      const updated = [...students, ...inserted];
      setStudents(updated);
      updateClassCount(selectedClass.id, updated.length);
      setPasteText("");
      setSuccessMsg(`Đã thêm nhanh ${inserted.length} học sinh vào lớp ${selectedClass.name}.`);
    } finally {
      setImportingStudents(false);
    }
  }

  async function handleAddSingleStudent(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedClass) return;
    clearFlash();

    const trimmed = singleName.trim();
    if (!trimmed) {
      setErrorMsg("Vui lòng nhập họ tên học sinh.");
      return;
    }

    if (
      limits.maxStudentsPerClass !== null &&
      students.length >= limits.maxStudentsPerClass
    ) {
      setErrorMsg(
        `Lớp đã đạt giới hạn ${limits.maxStudentsPerClass} học sinh của gói hiện tại.`
      );
      return;
    }

    setAddingSingle(true);
    try {
      const maxOrder = students.reduce(
        (max, st) => (st.order_no > max ? st.order_no : max),
        0
      );

      const { data, error } = await supabase
        .from("students")
        .insert({
          class_id: selectedClass.id,
          user_id: userId,
          order_no: maxOrder + 1,
          full_name: trimmed,
          team_name: useTeams ? singleTeam : null,
        })
        .select(
          "id, class_id, order_no, full_name, team_name, parent_share_code, total_stars"
        )
        .single();

      if (error) {
        setErrorMsg("Không thêm được học sinh: " + error.message);
        return;
      }

      const updated = [...students, data as StudentRecord];
      setStudents(updated);
      updateClassCount(selectedClass.id, updated.length);
      setSingleName("");
      setSuccessMsg(`Đã thêm học sinh "${trimmed}".`);
    } finally {
      setAddingSingle(false);
    }
  }

  async function handleChangeTeam(studentId: string, newTeam: TeamName) {
    clearFlash();
    const prevStudents = students;
    setStudents((curr) =>
      curr.map((st) =>
        st.id === studentId ? { ...st, team_name: newTeam } : st
      )
    );

    const { error } = await supabase
      .from("students")
      .update({ team_name: newTeam })
      .eq("id", studentId);

    if (error) {
      setStudents(prevStudents);
      setErrorMsg("Không cập nhật được Tổ: " + error.message);
    }
  }

  async function handleSaveStudentName(studentId: string) {
    clearFlash();
    const trimmed = editStudentName.trim();
    if (!trimmed) {
      setErrorMsg("Tên học sinh không được để trống.");
      return;
    }

    const { error } = await supabase
      .from("students")
      .update({ full_name: trimmed })
      .eq("id", studentId);

    if (error) {
      setErrorMsg("Không sửa được tên học sinh: " + error.message);
      return;
    }

    setStudents((curr) =>
      curr.map((st) =>
        st.id === studentId ? { ...st, full_name: trimmed } : st
      )
    );
    setEditingStudentId(null);
  }

  async function handleDeleteStudent(st: StudentRecord) {
    if (!selectedClass) return;
    clearFlash();

    const { error } = await supabase.from("students").delete().eq("id", st.id);
    if (error) {
      setErrorMsg("Không xóa được học sinh: " + error.message);
      return;
    }

    const updated = students.filter((item) => item.id !== st.id);
    setStudents(updated);
    updateClassCount(selectedClass.id, updated.length);
  }

  async function handleRebalanceTeams() {
    if (!selectedClass || students.length === 0) return;
    clearFlash();
    setRebalancingTeams(true);

    try {
      const nextAssignments = students.map((st, idx) => ({
        id: st.id,
        team_name: TEAM_OPTIONS[idx % TEAM_OPTIONS.length],
      }));

      const results = await Promise.all(
        nextAssignments.map((item) =>
          supabase
            .from("students")
            .update({ team_name: item.team_name })
            .eq("id", item.id)
        )
      );

      const failed = results.find((res) => res.error);
      if (failed?.error) {
        setErrorMsg("Lỗi khi chia lại Tổ: " + failed.error.message);
        return;
      }

      const map = new Map(nextAssignments.map((item) => [item.id, item.team_name]));
      setStudents((curr) =>
        curr.map((st) => ({
          ...st,
          team_name: map.get(st.id) ?? st.team_name,
        }))
      );
      setSuccessMsg("Đã chia đều danh sách học sinh vào Tổ 1 – Tổ 4.");
    } finally {
      setRebalancingTeams(false);
    }
  }

  return (
    <div className="space-y-5">
      {errorMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* CỘT TRÁI (1/3): Tạo lớp & Danh sách lớp */}
        <div className="space-y-5 lg:col-span-1">
          {/* Form tạo lớp mới */}
          <section className="bento-card p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-bold text-zinc-900">
                <Plus className="h-4 w-4 text-teal-600" />
                Tạo lớp học mới
              </h2>
              <span className="text-xs font-medium text-zinc-500">
                {limits.maxClasses === null
                  ? `${classes.length} lớp`
                  : `${classes.length} / ${limits.maxClasses} lớp (Free)`}
              </span>
            </div>

            <form onSubmit={handleCreateClass} className="space-y-3">
              <div>
                <label
                  htmlFor="new-class-name"
                  className="mb-1 block text-xs font-semibold text-zinc-700"
                >
                  Tên lớp *
                </label>
                <input
                  id="new-class-name"
                  type="text"
                  required
                  disabled={!canCreateClass || creatingClass}
                  placeholder="VD: 8A1, Toán 9NC..."
                  value={newClassName}
                  onChange={(e) => {
                    const nextName = e.target.value;
                    const prevInferred = inferGradeFromClassName(newClassName);
                    const nextInferred = inferGradeFromClassName(nextName);
                    setNewClassName(nextName);
                    if (
                      nextInferred &&
                      (!newClassGrade || newClassGrade === prevInferred)
                    ) {
                      setNewClassGrade(nextInferred);
                    }
                  }}
                  className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15 disabled:bg-zinc-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="new-class-grade"
                    className="mb-1 block text-xs font-semibold text-zinc-700"
                  >
                    Khối / Cấp *
                  </label>
                  <select
                    id="new-class-grade"
                    required
                    disabled={!canCreateClass || creatingClass}
                    value={newClassGrade}
                    onChange={(e) => setNewClassGrade(e.target.value)}
                    className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15 disabled:bg-zinc-100"
                  >
                    <option value="">-- Chọn khối --</option>
                    {GRADE_GROUPS.map((group) => (
                      <optgroup key={group.label} label={group.label}>
                        {group.options.map((grade) => (
                          <option key={grade} value={grade}>
                            {grade}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="new-school-year"
                    className="mb-1 block text-xs font-semibold text-zinc-700"
                  >
                    Năm học
                  </label>
                  <input
                    id="new-school-year"
                    type="text"
                    disabled={!canCreateClass || creatingClass}
                    value={newSchoolYear}
                    onChange={(e) => setNewSchoolYear(e.target.value)}
                    className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15 disabled:bg-zinc-100"
                  />
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-200 bg-[#f7f8fa] px-3 py-2 text-xs text-zinc-700">
                <input
                  type="checkbox"
                  disabled={!canCreateClass || creatingClass}
                  checked={newClassUseTeams}
                  onChange={(e) => setNewClassUseTeams(e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-300 text-teal-600 focus:ring-teal-500"
                />
                <span>Áp dụng chia Tổ (Tổ 1 – Tổ 4) cho lớp này</span>
              </label>

              {!canCreateClass && (
                <p className="rounded-xl border border-orange-200 bg-orange-50 px-3 py-2 text-xs text-orange-800">
                  Gói Miễn phí tạo tối đa 1 lớp (20 học sinh). Hãy xóa lớp cũ
                  hoặc nâng cấp Pro để tạo không giới hạn lớp.
                </p>
              )}

              <button
                type="submit"
                disabled={!canCreateClass || creatingClass}
                className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {creatingClass ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                Tạo lớp học
              </button>
            </form>
          </section>

          {/* Danh sách lớp học */}
          <section className="bento-card p-5">
            <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-zinc-900">
              <Users className="h-4 w-4 text-teal-600" />
              Danh sách lớp ({classes.length})
            </h2>

            {classes.length === 0 ? (
              <div className="rounded-xl border border-dashed border-zinc-200 bg-[#f7f8fa] p-5 text-center text-xs text-zinc-500">
                Chưa có lớp học nào. Hãy tạo lớp đầu tiên ở khung phía trên.
              </div>
            ) : (
              <div className="space-y-2.5">
                {classes.map((cls) => {
                  const isSelected = cls.id === selectedClassId;
                  const isEditing = cls.id === editingClassId;

                  if (isEditing) {
                    return (
                      <div
                        key={cls.id}
                        className="space-y-2 rounded-xl border border-teal-300 bg-teal-50/40 p-3"
                      >
                        <input
                          type="text"
                          value={editClassName}
                          onChange={(e) => setEditClassName(e.target.value)}
                          placeholder="Tên lớp"
                          className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-sm"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <select
                            value={editClassGrade}
                            onChange={(e) => setEditClassGrade(e.target.value)}
                            className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900"
                          >
                            <option value="">-- Chọn khối --</option>
                            {editClassGrade &&
                              !ALL_STANDARD_GRADES.includes(editClassGrade) && (
                                <option value={editClassGrade}>
                                  {editClassGrade}
                                </option>
                              )}
                            {GRADE_GROUPS.map((group) => (
                              <optgroup key={group.label} label={group.label}>
                                {group.options.map((grade) => (
                                  <option key={grade} value={grade}>
                                    {grade}
                                  </option>
                                ))}
                              </optgroup>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={editSchoolYear}
                            onChange={(e) => setEditSchoolYear(e.target.value)}
                            placeholder="Năm học"
                            className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingClassId(null)}
                            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-600"
                          >
                            <X className="h-3.5 w-3.5" />
                            Hủy
                          </button>
                          <button
                            type="button"
                            disabled={savingClass}
                            onClick={() => handleSaveClass(cls.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-2.5 py-1 text-xs font-semibold text-white"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Lưu
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={cls.id}
                      className={`group flex items-center justify-between gap-2 rounded-xl border p-3 transition ${
                        isSelected
                          ? "border-teal-500 bg-teal-50/60"
                          : "border-zinc-200 bg-white hover:border-zinc-300"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => selectClass(cls.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-bold text-slate-900">
                            {cls.name}
                          </span>
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                            {cls.student_count} HS
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          {[cls.grade, cls.school_year]
                            .filter(Boolean)
                            .join(" • ") || "Chưa ghi khối lớp"}
                        </p>
                      </button>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEditClass(cls)}
                          title="Sửa lớp"
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteClass(cls)}
                          title="Xóa lớp"
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* CỘT PHẢI (2/3): Chi tiết lớp, Import Excel 5 giây & Bảng học sinh */}
        <div className="space-y-5 lg:col-span-2">
          {!selectedClass ? (
            <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <Users className="mx-auto h-10 w-10 text-slate-300" />
              <h2 className="mt-3 text-base font-bold text-slate-900">
                Chọn hoặc tạo một lớp học để quản lý học sinh
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Bạn có thể copy cột Họ và tên từ Excel dán vào một lần để tạo
                danh sách lớp chỉ trong 5 giây.
              </p>
            </section>
          ) : (
            <>
              {/* Header lớp đang chọn */}
              <section className="bento-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h2 className="text-xl font-bold tracking-tight text-zinc-900">
                        Lớp {selectedClass.name}
                      </h2>
                      <span className="rounded-full bg-teal-50 px-3 py-0.5 text-xs font-semibold text-teal-800">
                        {isAdmin
                          ? `${students.length} học sinh`
                          : limits.maxStudentsPerClass !== null
                            ? `${students.length} / ${limits.maxStudentsPerClass} học sinh`
                            : `${students.length} học sinh`}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-zinc-500">
                      {[selectedClass.grade, selectedClass.school_year]
                        .filter(Boolean)
                        .join(" • ") || "Danh sách học sinh & phân Tổ"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/classes/${encodeURIComponent(selectedClass.id)}/behavior`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 transition hover:bg-amber-100"
                    >
                      <Star className="h-4 w-4 fill-amber-400 text-amber-600" />
                      Bảng sao Thi đua
                    </Link>

                    <Link
                      href={`/exams/matrix?classId=${encodeURIComponent(selectedClass.id)}`}
                      prefetch={false}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-zinc-800"
                    >
                      <FileSpreadsheet className="h-4 w-4 text-teal-400" />
                      Soạn Ma trận
                    </Link>

                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-200 bg-[#f7f8fa] px-3 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100">
                      <input
                        type="checkbox"
                        checked={useTeams}
                        onChange={(e) => handleToggleUseTeams(e.target.checked)}
                        className="h-4 w-4 rounded border-zinc-300 text-teal-600 focus:ring-teal-500"
                      />
                      <span>Áp dụng chia Tổ</span>
                    </label>

                    <button
                      type="button"
                      onClick={() => setShowImportBox((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 transition hover:bg-teal-100"
                    >
                      <ClipboardPaste className="h-4 w-4" />
                      {showImportBox
                        ? "Thu gọn ô dán Excel"
                        : "Import nhanh từ Excel"}
                    </button>

                    {useTeams && students.length > 0 && (
                      <button
                        type="button"
                        disabled={rebalancingTeams}
                        onClick={handleRebalanceTeams}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-50"
                      >
                        {rebalancingTeams ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Shuffle className="h-3.5 w-3.5" />
                        )}
                        Tự chia đều 4 Tổ
                      </button>
                    )}
                  </div>
                </div>
              </section>

              {/* Import nhanh 5 giây từ Excel */}
              {showImportBox && (
                <section className="bento-card border-teal-200/80 p-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="flex items-center gap-2 text-sm font-bold text-zinc-900">
                        <ClipboardPaste className="h-4 w-4 text-teal-600" />
                        Import học sinh (Tải file Excel hoặc dán trực tiếp)
                      </h2>
                      <p className="mt-0.5 text-xs text-zinc-500">
                        Hỗ trợ file .xlsx / .csv (cả kiểu tách 2 cột Họ &amp; Tên)
                        hoặc copy cột tên dán vào ô dưới.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".xlsx,.csv,.txt"
                        onChange={handleUploadExcelFile}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={parsingFile}
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 transition hover:bg-teal-100 disabled:opacity-50"
                      >
                        {parsingFile ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Upload className="h-3.5 w-3.5" />
                        )}
                        Chọn file .xlsx / .csv
                      </button>

                      <a
                        href="/api/classes/sample-excel"
                        download="Mau_Danh_Sach_Hoc_Sinh.xlsx"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Tải file mẫu
                      </a>
                    </div>
                  </div>

                  <textarea
                    rows={5}
                    value={pasteText}
                    onChange={(e) => setPasteText(e.target.value)}
                    placeholder={`Ví dụ dán từ Excel:\n1. Nguyễn Văn An\n2. Trần Thị Bình\n3. Lê Hoàng Cường\nHoặc chỉ cần cột họ tên...`}
                    className="w-full rounded-xl border border-zinc-200 p-3 text-sm text-zinc-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15"
                  />

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      <span className="font-medium text-zinc-700">
                        Phát hiện:{" "}
                        <strong className="text-teal-700">
                          {parsedPreview.length} học sinh
                        </strong>
                      </span>

                      {limits.maxStudentsPerClass !== null &&
                        parsedPreview.length > remainingStudentSlots && (
                          <span className="font-medium text-red-600">
                            (Vượt giới hạn — chỉ còn thêm tối đa{" "}
                            {remainingStudentSlots} em)
                          </span>
                        )}

                      {useTeams && (
                        <select
                          value={importTeamMode}
                          onChange={(e) =>
                            setImportTeamMode(
                              e.target.value as "auto_balance" | TeamName
                            )
                          }
                          className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-700"
                        >
                          <option value="auto_balance">
                            Tự chia đều vào Tổ 1 – Tổ 4
                          </option>
                          {TEAM_OPTIONS.map((team) => (
                            <option key={team} value={team}>
                              Gán tất cả vào {team}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={
                        importingStudents || parsedPreview.length === 0
                      }
                      onClick={handleImportStudents}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {importingStudents ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Plus className="h-4 w-4" />
                      )}
                      Thêm {parsedPreview.length || ""} học sinh vào lớp
                    </button>
                  </div>
                </section>
              )}

              {/* Thêm lẻ 1 học sinh + Bộ lọc + Bảng danh sách */}
              <section className="bento-card p-5">
                {/* Thêm lẻ 1 HS */}
                <form
                  onSubmit={handleAddSingleStudent}
                  className="mb-4 flex flex-wrap items-center gap-2 border-b border-zinc-100 pb-4"
                >
                  <input
                    type="text"
                    placeholder="Thêm nhanh 1 học sinh (VD: Phạm Minh Đức)..."
                    value={singleName}
                    onChange={(e) => setSingleName(e.target.value)}
                    className="min-w-[220px] flex-1 rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15"
                  />
                  {useTeams && (
                    <select
                      value={singleTeam}
                      onChange={(e) => setSingleTeam(e.target.value as TeamName)}
                      className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-700"
                    >
                      {TEAM_OPTIONS.map((team) => (
                        <option key={team} value={team}>
                          {team}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="submit"
                    disabled={addingSingle}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-50"
                  >
                    {addingSingle ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Plus className="h-4 w-4" />
                    )}
                    Thêm
                  </button>
                </form>

                {/* Thanh tìm kiếm & lọc Tổ */}
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                    <input
                      type="text"
                      placeholder="Tìm tên học sinh..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full rounded-xl border border-zinc-200 py-1.5 pr-3 pl-9 text-sm text-zinc-800 outline-none focus:border-teal-500"
                    />
                  </div>

                  {useTeams && (
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      {(["ALL", ...TEAM_OPTIONS] as const).map((tab) => (
                        <button
                          key={tab}
                          type="button"
                          onClick={() => setTeamFilter(tab)}
                          className={`rounded-lg px-2.5 py-1.5 font-semibold transition ${
                            teamFilter === tab
                              ? "bg-zinc-900 text-white"
                              : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200"
                          }`}
                        >
                          {tab === "ALL" ? `Tất cả (${students.length})` : tab}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Bảng danh sách */}
                {loadingStudents ? (
                  <div className="flex items-center justify-center py-10 text-sm text-slate-500">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Đang tải danh sách học sinh...
                  </div>
                ) : filteredStudents.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                    {students.length === 0
                      ? "Lớp này chưa có học sinh nào. Hãy dán danh sách từ Excel vào khung bên trên."
                      : "Không tìm thấy học sinh nào khớp bộ lọc."}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                          <th className="py-2.5 pr-3">STT</th>
                          <th className="py-2.5 pr-3">Họ và tên</th>
                          {useTeams && <th className="py-2.5 pr-3">Tổ</th>}
                          <th className="py-2.5 pr-3">Sao thi đua</th>
                          <th className="py-2.5 text-right">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredStudents.map((st, idx) => {
                          const isEditing = editingStudentId === st.id;
                          return (
                            <tr key={st.id} className="hover:bg-slate-50/70">
                              <td className="py-2.5 pr-3 text-xs text-slate-500">
                                {idx + 1}
                              </td>
                              <td className="py-2.5 pr-3 font-medium text-slate-900">
                                {isEditing ? (
                                  <div className="flex items-center gap-1.5">
                                    <input
                                      type="text"
                                      value={editStudentName}
                                      onChange={(e) =>
                                        setEditStudentName(e.target.value)
                                      }
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter") {
                                          e.preventDefault();
                                          handleSaveStudentName(st.id);
                                        }
                                      }}
                                      className="rounded-lg border border-teal-400 px-2.5 py-1 text-sm outline-none"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleSaveStudentName(st.id)
                                      }
                                      className="rounded-lg bg-zinc-900 p-1 text-white"
                                      title="Lưu tên"
                                    >
                                      <Check className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingStudentId(null)}
                                      className="rounded-lg border border-slate-300 p-1 text-slate-500"
                                      title="Hủy"
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                ) : (
                                  <span>{st.full_name}</span>
                                )}
                              </td>
                              {useTeams && (
                                <td className="py-2.5 pr-3">
                                  <select
                                    value={st.team_name ?? ""}
                                    onChange={(e) =>
                                      handleChangeTeam(
                                        st.id,
                                        e.target.value as TeamName
                                      )
                                    }
                                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700"
                                  >
                                    {!st.team_name && (
                                      <option value="" disabled>
                                        Chưa chia
                                      </option>
                                    )}
                                    {TEAM_OPTIONS.map((team) => (
                                      <option key={team} value={team}>
                                        {team}
                                      </option>
                                    ))}
                                  </select>
                                </td>
                              )}
                              <td className="py-2.5 pr-3">
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700">
                                  <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                                  {st.total_stars}
                                </span>
                              </td>
                              <td className="py-2.5 text-right">
                                <div className="inline-flex items-center gap-1">
                                  {!isEditing && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingStudentId(st.id);
                                        setEditStudentName(st.full_name);
                                      }}
                                      title="Sửa tên học sinh"
                                      className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteStudent(st)}
                                    title="Xóa học sinh"
                                    className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

