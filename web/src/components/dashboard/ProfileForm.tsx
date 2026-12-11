"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ALL_STANDARD_GRADES, GRADE_GROUPS } from "@/lib/constants/grades";
import {
  getSubjectOptionsForGrade,
  type TeacherClassOption,
  type TeacherTeachingDefaults,
} from "@/lib/profile/teachingDefaults";
import { CheckCircle2, KeyRound, Loader2, Save } from "lucide-react";

const CUSTOM_CLASS_VALUE = "__custom__";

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
  const [defaultGrade, setDefaultGrade] = useState(initialDefaults.defaultGrade);

  const initialMatchedClass = classes.find(
    (cls) =>
      (initialDefaults.defaultClassId &&
        cls.id === initialDefaults.defaultClassId) ||
      (initialDefaults.defaultClassName &&
        cls.name.trim().toLowerCase() ===
          initialDefaults.defaultClassName.trim().toLowerCase())
  );

  const [selectedClassOption, setSelectedClassOption] = useState<string>(() => {
    if (classes.length === 0) return CUSTOM_CLASS_VALUE;
    if (initialMatchedClass) return initialMatchedClass.id;
    if (initialDefaults.defaultClassName) return CUSTOM_CLASS_VALUE;
    return "";
  });
  const [defaultClassName, setDefaultClassName] = useState(
    initialMatchedClass?.name ?? initialDefaults.defaultClassName
  );
  const [defaultSubject, setDefaultSubject] = useState(
    initialDefaults.defaultSubject
  );

  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const subjectOptions = getSubjectOptionsForGrade(defaultGrade);
  const inputClass =
    "w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-sm text-zinc-900 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15";

  function handleGradeChange(nextGrade: string) {
    setDefaultGrade(nextGrade);
    setSaved(false);
    // Nếu môn đang chọn không còn nằm trong danh sách môn của khối mới thì bỏ chọn để tránh lệch cấp học
    if (defaultSubject && nextGrade) {
      const nextSubjects = getSubjectOptionsForGrade(nextGrade);
      if (!nextSubjects.includes(defaultSubject)) {
        setDefaultSubject("");
      }
    }
  }

  function handleClassSelectChange(value: string) {
    setSelectedClassOption(value);
    setSaved(false);
    if (!value) {
      setDefaultClassName("");
      return;
    }
    if (value === CUSTOM_CLASS_VALUE) {
      return;
    }
    const picked = classes.find((cls) => cls.id === value);
    if (picked) {
      setDefaultClassName(picked.name);
      if (picked.grade?.trim()) {
        handleGradeChange(picked.grade.trim());
      }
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
      const trimmedGrade = defaultGrade.trim();
      const trimmedClassName = defaultClassName.trim();
      const trimmedSubject = defaultSubject.trim();
      const resolvedClassId =
        selectedClassOption &&
        selectedClassOption !== CUSTOM_CLASS_VALUE &&
        classes.some((cls) => cls.id === selectedClassOption)
          ? selectedClassOption
          : "";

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
            default_grade: trimmedGrade,
            default_class_id: resolvedClassId,
            default_class_name: trimmedClassName,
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
            value={fullName}
            onChange={(e) => {
              setFullName(e.target.value);
              setSaved(false);
            }}
            placeholder="VD: Thầy Nguyễn Văn A"
            className={inputClass}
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
            value={schoolName}
            onChange={(e) => {
              setSchoolName(e.target.value);
              setSaved(false);
            }}
            placeholder="VD: Trường THCS Lê Quý Đôn"
            className={inputClass}
          />
        </div>

        <div className="space-y-3 border-t border-zinc-100 pt-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
              Liên kết mặc định với nháp Ma trận
            </p>
            {classes.length === 0 && (
              <Link
                href="/classes"
                className="text-[11px] font-semibold text-zinc-500 hover:text-teal-700 hover:underline"
              >
                + Tạo lớp
              </Link>
            )}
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
                value={defaultGrade}
                onChange={(e) => handleGradeChange(e.target.value)}
                className={inputClass}
              >
                <option value="">Chưa chọn</option>
                {defaultGrade && !ALL_STANDARD_GRADES.includes(defaultGrade) && (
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
              </select>
            </div>

            <div>
              <label
                htmlFor="profile-class"
                className="mb-1 block text-xs font-semibold text-zinc-700"
              >
                Lớp phụ trách
              </label>
              {classes.length > 0 ? (
                <select
                  id="profile-class"
                  value={selectedClassOption}
                  onChange={(e) => handleClassSelectChange(e.target.value)}
                  className={inputClass}
                >
                  <option value="">Chưa chọn</option>
                  {classes.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.grade ? `${cls.name} (${cls.grade})` : cls.name}
                    </option>
                  ))}
                  <option value={CUSTOM_CLASS_VALUE}>Nhập tên lớp khác...</option>
                </select>
              ) : (
                <input
                  id="profile-class"
                  type="text"
                  value={defaultClassName}
                  onChange={(e) => {
                    setDefaultClassName(e.target.value);
                    setSaved(false);
                  }}
                  placeholder="VD: 8A1, 10A2..."
                  className={inputClass}
                />
              )}
            </div>
          </div>

          {classes.length > 0 && selectedClassOption === CUSTOM_CLASS_VALUE && (
            <div>
              <label
                htmlFor="profile-class-custom"
                className="mb-1 block text-xs font-semibold text-zinc-700"
              >
                Tên lớp mặc định
              </label>
              <input
                id="profile-class-custom"
                type="text"
                value={defaultClassName}
                onChange={(e) => {
                  setDefaultClassName(e.target.value);
                  setSaved(false);
                }}
                placeholder="VD: 8A1, 10A2..."
                className={inputClass}
              />
            </div>
          )}

          <div>
            <label
              htmlFor="profile-subject"
              className="mb-1 block text-xs font-semibold text-zinc-700"
            >
              Môn học mặc định
            </label>
            <select
              id="profile-subject"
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
            Tự động điền sẵn Khối, Lớp &amp; Môn học mỗi khi thầy cô mở bản nháp
            Ma trận mới.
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

      <div className="flex items-center justify-between gap-2">
        <div className="min-h-5">
          {saved && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700">
              <CheckCircle2 className="h-4 w-4" />
              Đã lưu hồ sơ
            </span>
          )}
          {errorMsg && <span className="text-xs text-red-600">{errorMsg}</span>}
        </div>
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
    </form>
  );
}
