import { STANDARD_SUBJECTS } from "@/lib/constants/subjects";
import {
  getGradeNumber,
  getPrimaryPeriodicSubjects,
  getStandardForGrade,
} from "@/lib/exams/assessmentRules";
import type { StandardType } from "@/lib/exams/matrix";
import type { MatrixDraft } from "@/lib/exams/matrixTemplates";

export interface TeacherTeachingDefaults {
  defaultGrade: string;
  defaultClassId: string;
  defaultClassName: string;
  defaultSubject: string;
}

export interface TeacherClassOption {
  id: string;
  name: string;
  grade: string | null;
}

export const EMPTY_TEACHING_DEFAULTS: TeacherTeachingDefaults = {
  defaultGrade: "",
  defaultClassId: "",
  defaultClassName: "",
  defaultSubject: "",
};

const ALL_PRIMARY_SUBJECTS = new Set<string>([
  "Toán",
  "Tiếng Việt (Tiểu học)",
  "Tiếng Anh",
  "Ngoại ngữ 1",
  "Tin học",
  "Công nghệ",
  "Tin học và Công nghệ (Tiểu học)",
  "Khoa học (Tiểu học)",
  "Lịch sử và Địa lí",
  "Tự nhiên và Xã hội (Tiểu học)",
  "Đạo đức (Tiểu học)",
]);

function readTrimmedString(
  record: Record<string, unknown>,
  key: string
): string {
  const value = record[key];
  return typeof value === "string" ? value.trim() : "";
}

export function extractTeachingDefaults(
  metadata: unknown
): TeacherTeachingDefaults {
  if (!metadata || typeof metadata !== "object") {
    return { ...EMPTY_TEACHING_DEFAULTS };
  }
  const record = metadata as Record<string, unknown>;
  return {
    defaultGrade: readTrimmedString(record, "default_grade"),
    defaultClassId: readTrimmedString(record, "default_class_id"),
    defaultClassName: readTrimmedString(record, "default_class_name"),
    defaultSubject: readTrimmedString(record, "default_subject"),
  };
}

export function resolveTeachingDefaultsWithClasses(
  defaults: TeacherTeachingDefaults,
  classes: readonly TeacherClassOption[]
): TeacherTeachingDefaults {
  if (!defaults.defaultClassId) return defaults;
  const matched = classes.find((cls) => cls.id === defaults.defaultClassId);
  if (!matched) return defaults;
  return {
    ...defaults,
    defaultClassName: matched.name.trim() || defaults.defaultClassName,
    defaultGrade: matched.grade?.trim() || defaults.defaultGrade,
  };
}

export function hasTeachingDefaults(
  defaults?: TeacherTeachingDefaults | null
): defaults is TeacherTeachingDefaults {
  if (!defaults) return false;
  return Boolean(
    defaults.defaultGrade.trim() ||
      defaults.defaultClassName.trim() ||
      defaults.defaultSubject.trim()
  );
}

export function isGradeCompatibleWithStandard(
  grade: string,
  standard: StandardType
): boolean {
  const num = getGradeNumber(grade);
  if (standard === "tt27") return num >= 1 && num <= 5;
  return num >= 6 && num <= 12;
}

export function getRecommendedStandard(
  defaults?: TeacherTeachingDefaults | null
): StandardType {
  if (!defaults) return "cv7991";
  if (defaults.defaultGrade) {
    const num = getGradeNumber(defaults.defaultGrade);
    if (num >= 1 && num <= 12) {
      return getStandardForGrade(defaults.defaultGrade);
    }
  }
  if (defaults.defaultSubject.includes("Tiểu học")) {
    return "tt27";
  }
  return "cv7991";
}

export function getSubjectOptionsForGrade(grade: string): readonly string[] {
  const num = getGradeNumber(grade);
  if (num >= 1 && num <= 5) {
    const periodic = getPrimaryPeriodicSubjects(grade);
    const extras = STANDARD_SUBJECTS.filter(
      (subj) => ALL_PRIMARY_SUBJECTS.has(subj) && !periodic.includes(subj)
    );
    return [...periodic, ...extras];
  }
  if (num >= 6 && num <= 12) {
    return STANDARD_SUBJECTS.filter((subj) => !subj.includes("Tiểu học"));
  }
  return STANDARD_SUBJECTS;
}

export function isSubjectCompatibleWithDraft(
  subject: string,
  standard: StandardType,
  grade: string
): boolean {
  const trimmed = subject.trim();
  if (!trimmed) return false;
  if (standard === "tt27") {
    const num = getGradeNumber(grade);
    if (num >= 1 && num <= 5) {
      return getPrimaryPeriodicSubjects(grade).includes(trimmed);
    }
    return ALL_PRIMARY_SUBJECTS.has(trimmed);
  }
  return !trimmed.includes("Tiểu học");
}

export function buildLinkedDraftTitle(params: {
  subject: string;
  grade: string;
  className: string;
}): string {
  const subject = params.subject.trim();
  const className = params.className.trim();
  const grade = params.grade.trim();
  const target = className
    ? className.toLocaleLowerCase("vi-VN").startsWith("lớp ")
      ? className
      : `Lớp ${className}`
    : grade;

  if (subject && target) return `Đề kiểm tra ${subject} — ${target}`;
  if (subject) return `Đề kiểm tra ${subject}`;
  if (target) return `Đề kiểm tra — ${target}`;
  return "Đề kiểm tra";
}

/**
 * Tự động điền Khối, Môn học và tiêu đề gợi ý cho bản nháp mới từ hồ sơ giáo viên.
 * Không ghi đè dữ liệu đã có trên đề đã lưu, bản sao hay mẫu tham khảo;
 * và không áp khối/môn lệch cấp học (VD: hồ sơ Lớp 8 mở khung Tiểu học TT 27).
 */
export function applyTeachingDefaultsToDraft(
  draft: MatrixDraft,
  defaults?: TeacherTeachingDefaults | null
): MatrixDraft {
  if (!hasTeachingDefaults(defaults)) return draft;

  const standard = draft.matrix.standard;
  const gradeCompatible =
    Boolean(defaults.defaultGrade) &&
    isGradeCompatibleWithStandard(defaults.defaultGrade, standard);

  const nextGrade = draft.grade || (gradeCompatible ? defaults.defaultGrade : "");
  const subjectCompatible =
    Boolean(defaults.defaultSubject) &&
    isSubjectCompatibleWithDraft(defaults.defaultSubject, standard, nextGrade);
  const nextSubject = draft.subject || (subjectCompatible ? defaults.defaultSubject : "");

  // Chỉ gắn tên lớp vào tiêu đề khi hồ sơ khớp cấp học hiện tại
  const classMatchesStandard =
    Boolean(defaults.defaultClassName) &&
    (!defaults.defaultGrade || gradeCompatible);
  const linkedClassName = classMatchesStandard ? defaults.defaultClassName : "";

  const isDefaultBlankTitle =
    draft.title.trim() === "" || draft.title.trim() === "Đề kiểm tra";
  const nextTitle =
    isDefaultBlankTitle && (nextSubject || nextGrade || linkedClassName)
      ? buildLinkedDraftTitle({
          subject: nextSubject,
          grade: nextGrade,
          className: linkedClassName,
        })
      : draft.title;

  if (
    nextGrade === draft.grade &&
    nextSubject === draft.subject &&
    nextTitle === draft.title
  ) {
    return draft;
  }

  return {
    ...draft,
    title: nextTitle,
    subject: nextSubject,
    grade: nextGrade,
  };
}

export function formatTeachingDefaultsSummary(
  defaults?: TeacherTeachingDefaults | null
): string {
  if (!hasTeachingDefaults(defaults)) return "";
  const parts: string[] = [];
  if (defaults.defaultClassName) {
    const label = defaults.defaultClassName
      .toLocaleLowerCase("vi-VN")
      .startsWith("lớp ")
      ? defaults.defaultClassName
      : `Lớp ${defaults.defaultClassName}`;
    parts.push(
      defaults.defaultGrade ? `${label} (${defaults.defaultGrade})` : label
    );
  } else if (defaults.defaultGrade) {
    parts.push(defaults.defaultGrade);
  }
  if (defaults.defaultSubject) {
    parts.push(`Môn ${defaults.defaultSubject}`);
  }
  return parts.join(" · ");
}

