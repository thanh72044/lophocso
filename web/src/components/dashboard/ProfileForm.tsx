"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ALL_STANDARD_GRADES, GRADE_GROUPS } from "@/lib/constants/grades";
import {
  getAvailableGradesFromClasses,
  getClassEffectiveGrade,
  getSubjectOptionsForGrade,
  type TeacherClassOption,
  type TeacherTeachingDefaults,
} from "@/lib/profile/teachingDefaults";
import { FOCUS_PROFILE_EVENT } from "@/components/dashboard/FocusProfileButton";
import { CheckCircle2, KeyRound, Loader2, Pencil, Plus, Save, X } from "lucide-react";

interface ProfileFormProps {
  userId: string;
  initialFullName: string;
  initialSchoolName: string;
  email: string;
  initialDefaults: TeacherTeachingDefaults;
  classes: TeacherClassOption[];
}

export function ProfileForm({
  userId,
  initialFullName,
  initialSchoolName,
  email,
  initialDefaults,
  classes,
}: ProfileFormProps) {
  const router = useRouter();
  const [fullName, setFullName] = useState(initialFullName);
  const [schoolName, setSchoolName] = useState(initialSchoolName);

  const initialMatchedClass = classes.find(
    (cls) =>
      (initialDefaults.defaultClassId &&
        cls.id === initialDefaults.defaultClassId) ||
      (initialDefaults.defaultClassName &&
        cls.name.trim().toLowerCase() ===
          initialDefaults.defaultClassName.trim().toLowerCase())
  );

  const initialGrade = initialMatchedClass
    ? getClassEffectiveGrade(initialMatchedClass) ||
      initialDefaults.defaultGrade
    : initialDefaults.defaultGrade;
  const initialClassId = initialMatchedClass?.id ?? "";
  // Chỉ tự khóa khi đã điền đủ tối thiểu Họ tên và Tên trường (tránh bấm "Thiếu tên trường" ở Bước 1 lại nhảy vào ô bị khóa)
  const initialHasSavedProfile = Boolean(
    initialFullName.trim() && initialSchoolName.trim()
  );

  const [selectedClassId, setSelectedClassId] = useState<string>(initialClassId);
  const [defaultGrade, setDefaultGrade] = useState<string>(initialGrade);
  const [defaultSubject, setDefaultSubject] = useState(
    initialDefaults.defaultSubject
  );
  const [isEditing, setIsEditing] = useState<boolean>(!initialHasSavedProfile);
  const [savedSnapshot, setSavedSnapshot] = useState({
    fullName: initialFullName,
    schoolName: initialSchoolName,
    selectedClassId: initialClassId,
    defaultGrade: initialGrade,
    defaultSubject: initialDefaults.defaultSubject,
  });

  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [highlightFieldId, setHighlightFieldId] = useState<string | null>(null);

  useEffect(() => {
    function handleFocusRequest(event: Event) {
      const detail = (event as CustomEvent<{ fieldId?: string }>).detail;
      const targetId = detail?.fieldId || "profile-school";
      setIsEditing(true);
      setSaved(false);
      setErrorMsg(null);
      setHighlightFieldId(targetId);

      // Chờ React gỡ thuộc tính disabled (nếu đang khóa) rồi mới cuộn & đặt con trỏ gõ vào ô
      window.requestAnimationFrame(() => {
        const el = document.getElementById(targetId) as HTMLInputElement | null;
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
          el.focus({ preventScroll: true });
        }
      });

      window.setTimeout(() => {
        setHighlightFieldId((curr) => (curr === targetId ? null : curr));
      }, 2200);
    }

    window.addEventListener(FOCUS_PROFILE_EVENT, handleFocusRequest);
    return () => {
      window.removeEventListener(FOCUS_PROFILE_EVENT, handleFocusRequest);
    };
  }, []);

  const hasCreatedClasses = classes.length > 0;
  const classGrades = getAvailableGradesFromClasses(classes);
  const restrictGradesToClasses = hasCreatedClasses && classGrades.length > 0;

  // Khi đã chọn Khối, chỉ lọc đúng các lớp thuộc Khối đó để không thể chọn lệch Khối – Lớp
  const filteredClasses = defaultGrade
    ? classes.filter((cls) => {
        const g = getClassEffectiveGrade(cls);
        return !g || g === defaultGrade;
      })
    : classes;

  const subjectOptions = getSubjectOptionsForGrade(defaultGrade);
  const fieldsDisabled = !isEditing || saving;
  const inputClass =
    "w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-sm text-zinc-900 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15 disabled:cursor-not-allowed disabled:border-zinc-200/80 disabled:bg-[#f7f8fa] disabled:text-zinc-600";

  function handleStartEditing() {
    setIsEditing(true);
    setSaved(false);
    setErrorMsg(null);
  }

  function handleCancelEditing() {
    setFullName(savedSnapshot.fullName);
    setSchoolName(savedSnapshot.schoolName);
    setSelectedClassId(savedSnapshot.selectedClassId);
    setDefaultGrade(savedSnapshot.defaultGrade);
    setDefaultSubject(savedSnapshot.defaultSubject);
    setIsEditing(false);
    setErrorMsg(null);
  }

  function syncSubjectWithGrade(nextGrade: string) {
    if (defaultSubject && nextGrade) {
      const nextSubjects = getSubjectOptionsForGrade(nextGrade);
      if (!nextSubjects.includes(defaultSubject)) {
        setDefaultSubject("");
      }
    }
  }

  function handleGradeChange(nextGrade: string) {
    setDefaultGrade(nextGrade);
    setSaved(false);
    syncSubjectWithGrade(nextGrade);

    if (!hasCreatedClasses) return;

    if (!nextGrade) {
      setSelectedClassId("");
      return;
    }

    const matching = classes.filter((cls) => {
      const g = getClassEffectiveGrade(cls);
      return !g || g === nextGrade;
    });

    // Giữ lớp hiện tại nếu vẫn khớp khối mới; nếu khối mới có đúng 1 lớp thì tự chọn luôn; ngược lại xóa chọn lệch
    if (matching.some((cls) => cls.id === selectedClassId)) {
      return;
    }
    if (matching.length === 1) {
      setSelectedClassId(matching[0].id);
    } else {
      setSelectedClassId("");
    }
  }

  function handleClassSelectChange(nextClassId: string) {
    setSelectedClassId(nextClassId);
    setSaved(false);
    if (!nextClassId) return;

    const picked = classes.find((cls) => cls.id === nextClassId);
    if (!picked) return;

    const effectiveGrade = getClassEffectiveGrade(picked);
    if (effectiveGrade && effectiveGrade !== defaultGrade) {
      setDefaultGrade(effectiveGrade);
      syncSubjectWithGrade(effectiveGrade);
    }
  }

  async function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setErrorMsg(null);

    try {
      const supabase = createClient();
      const trimmedFullName = fullName.trim();
      const trimmedSchoolName = schoolName.trim();
      const matchedClass = classes.find((cls) => cls.id === selectedClassId);
      const resolvedClassId = matchedClass?.id ?? "";
      const resolvedClassName = matchedClass?.name.trim() ?? "";
      const resolvedGrade =
        (matchedClass ? getClassEffectiveGrade(matchedClass) : "") ||
        defaultGrade.trim();
      const trimmedSubject = defaultSubject.trim();

      const [{ error: profileError }, { error: authError }] = await Promise.all([
        supabase
          .from("profiles")
          .update({
            full_name: trimmedFullName,
            school_name: trimmedSchoolName,
            updated_at: new Date().toISOString(),
          })
          .eq("id", userId),
        supabase.auth.updateUser({
          data: {
            full_name: trimmedFullName,
            default_grade: resolvedGrade,
            default_class_id: resolvedClassId,
            default_class_name: resolvedClassName,
            default_subject: trimmedSubject,
          },
        }),
      ]);

      if (profileError) {
        setErrorMsg("Không lưu được hồ sơ: " + profileError.message);
        return;
      }
      if (authError) {
        setErrorMsg("Không lưu được mặc định giảng dạy: " + authError.message);
        return;
      }

      if (resolvedGrade !== defaultGrade) {
        setDefaultGrade(resolvedGrade);
      }
      setSavedSnapshot({
        fullName: trimmedFullName,
        schoolName: trimmedSchoolName,
        selectedClassId: resolvedClassId,
        defaultGrade: resolvedGrade,
        defaultSubject: trimmedSubject,
      });
      setIsEditing(false);
      setSaved(true);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="space-y-3.5">
      <div className="space-y-3">
        <div>
          <label
            htmlFor="profile-fullname"
            className="mb-1 block text-xs font-semibold text-zinc-700"
          >
            Họ và tên giáo viên
          </label>
          <input
            id="profile-fullname"
            type="text"
            disabled={fieldsDisabled}
            value={fullName}
            onChange={(e) => {
              setFullName(e.target.value);
              setSaved(false);
            }}
            placeholder="VD: Thầy Nguyễn Văn A"
            className={`${inputClass} ${
              highlightFieldId === "profile-fullname"
                ? "border-teal-500 ring-4 ring-teal-500/25"
                : ""
            }`}
          />
        </div>

        <div>
          <label
            htmlFor="profile-school"
            className="mb-1 block text-xs font-semibold text-zinc-700"
          >
            Trường học (in trên tiêu đề đề thi)
          </label>
          <input
            id="profile-school"
            type="text"
            disabled={fieldsDisabled}
            value={schoolName}
            onChange={(e) => {
              setSchoolName(e.target.value);
              setSaved(false);
            }}
            placeholder="VD: Trường THCS Lê Quý Đôn"
            className={`${inputClass} ${
              highlightFieldId === "profile-school"
                ? "border-teal-500 ring-4 ring-teal-500/25"
                : ""
            }`}
          />
        </div>

        <div className="space-y-3 border-t border-zinc-100 pt-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
              Liên kết mặc định với Ma trận
            </p>
            <Link
              href="/classes"
              className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-zinc-500 hover:text-teal-700 hover:underline"
            >
              <Plus className="h-3 w-3" />
              {hasCreatedClasses ? "Quản lý lớp" : "Tạo lớp"}
            </Link>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="profile-grade"
                className="mb-1 block text-xs font-semibold text-zinc-700"
              >
                Khối giảng dạy
              </label>
              <select
                id="profile-grade"
                disabled={fieldsDisabled}
                value={defaultGrade}
                onChange={(e) => handleGradeChange(e.target.value)}
                className={inputClass}
              >
                <option value="">Chưa chọn</option>
                {restrictGradesToClasses ? (
                  <>
                    {defaultGrade && !classGrades.includes(defaultGrade) && (
                      <option value={defaultGrade}>{defaultGrade}</option>
                    )}
                    {classGrades.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </>
                ) : (
                  <>
                    {defaultGrade &&
                      !ALL_STANDARD_GRADES.includes(defaultGrade) && (
                        <option value={defaultGrade}>{defaultGrade}</option>
                      )}
                    {GRADE_GROUPS.map((group) => (
                      <optgroup key={group.label} label={group.label}>
                        {group.options.map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </>
                )}
              </select>
            </div>

            <div>
              <label
                htmlFor="profile-class"
                className="mb-1 block text-xs font-semibold text-zinc-700"
              >
                Lớp phụ trách
              </label>
              {hasCreatedClasses ? (
                <select
                  id="profile-class"
                  disabled={fieldsDisabled}
                  value={selectedClassId}
                  onChange={(e) => handleClassSelectChange(e.target.value)}
                  className={inputClass}
                >
                  <option value="">
                    {defaultGrade ? "Dùng chung cả khối" : "Chưa chọn"}
                  </option>
                  {filteredClasses.map((cls) => {
                    const effectiveGrade = getClassEffectiveGrade(cls);
                    return (
                      <option key={cls.id} value={cls.id}>
                        {effectiveGrade
                          ? `${cls.name} (${effectiveGrade})`
                          : cls.name}
                      </option>
                    );
                  })}
                </select>
              ) : (
                <Link
                  href="/classes"
                  className="flex min-h-[38px] items-center justify-between rounded-xl border border-dashed border-zinc-300 bg-[#f7f8fa] px-3 py-2 text-xs font-medium text-zinc-600 transition hover:border-teal-400 hover:bg-teal-50/40 hover:text-teal-800"
                >
                  <span>Chưa có lớp nào</span>
                  <span className="font-semibold text-teal-700">+ Tạo lớp</span>
                </Link>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="profile-subject"
              className="mb-1 block text-xs font-semibold text-zinc-700"
            >
              Môn học mặc định
            </label>
            <select
              id="profile-subject"
              disabled={fieldsDisabled}
              value={defaultSubject}
              onChange={(e) => {
                setDefaultSubject(e.target.value);
                setSaved(false);
              }}
              className={inputClass}
            >
              <option value="">Chưa chọn</option>
              {defaultSubject && !subjectOptions.includes(defaultSubject) && (
                <option value={defaultSubject}>{defaultSubject}</option>
              )}
              {subjectOptions.map((subj) => (
                <option key={subj} value={subj}>
                  {subj}
                </option>
              ))}
            </select>
          </div>

          <p className="text-[11px] leading-relaxed text-zinc-500">
            {restrictGradesToClasses
              ? "Khối và Lớp đang đồng bộ trực tiếp từ danh sách lớp đã tạo. Bấm Dựng Ma trận mới sẽ mở thẳng tờ soạn đã điền sẵn."
              : "Tự động điền sẵn Khối & Môn học và mở thẳng tờ soạn mỗi khi tạo bản nháp Ma trận mới."}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3 text-xs text-zinc-500">
        <span className="truncate">{email}</span>
        <Link
          href="/reset-password"
          className="inline-flex shrink-0 items-center gap-1 font-semibold text-teal-700 hover:text-teal-800 hover:underline"
        >
          <KeyRound className="h-3.5 w-3.5" />
          Đổi mật khẩu
        </Link>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-h-5">
          {saved && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700">
              <CheckCircle2 className="h-4 w-4" />
              Đã lưu hồ sơ
            </span>
          )}
          {errorMsg && <span className="text-xs text-red-600">{errorMsg}</span>}
        </div>
        {isEditing ? (
          <div className="flex items-center gap-2">
            {(savedSnapshot.schoolName.trim() ||
              savedSnapshot.defaultGrade.trim() ||
              savedSnapshot.selectedClassId ||
              savedSnapshot.defaultSubject.trim()) && (
              <button
                type="button"
                disabled={saving}
                onClick={handleCancelEditing}
                className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-60"
              >
                <X className="h-3.5 w-3.5" />
                Hủy
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Lưu thông tin
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleStartEditing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-800 transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800"
          >
            <Pencil className="h-3.5 w-3.5" />
            Cập nhật thông tin
          </button>
        )}
      </div>
    </form>
  );
}
