import { STANDARD_SUBJECTS } from "@/lib/constants/subjects";
import {
  getGradeNumber,
  getPrimaryPeriodicSubjects,
  getStandardForGrade,
} from "@/lib/exams/assessmentRules";
import { createDocumentProfile } from "@/lib/exams/documentProfile";
import {
  COGNITIVE_LEVELS,
  QUESTION_TYPES,
  type StandardType,
} from "@/lib/exams/matrix";
import {
  createFormDraft,
  getDefaultGuidance,
  type MatrixDraft,
} from "@/lib/exams/matrixTemplates";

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

/** Suy luận khối lớp 1–12 từ tên lớp (VD: "8A1" -> "Lớp 8", "Lớp 10C2" -> "Lớp 10"). */
export function inferGradeFromClassName(className: string): string {
  const cleaned = className.trim().replace(/^lớp\s+/i, "");
  const match = /^(1[0-2]|[1-9])(?![0-9])/.exec(cleaned);
  return match ? `Lớp ${match[1]}` : "";
}

export function getClassEffectiveGrade(cls: TeacherClassOption): string {
  const explicit = cls.grade?.trim() ?? "";
  return explicit || inferGradeFromClassName(cls.name);
}

export function sortGradesOrder(grades: readonly string[]): string[] {
  const unique = Array.from(new Set(grades.map((g) => g.trim()).filter(Boolean)));
  return unique.sort((a, b) => {
    const na = getGradeNumber(a);
    const nb = getGradeNumber(b);
    if (na > 0 && nb > 0) return na - nb;
    if (na > 0) return -1;
    if (nb > 0) return 1;
    return a.localeCompare(b, "vi");
  });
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
  if (classes.length === 0) return defaults;

  const byId = defaults.defaultClassId
    ? classes.find((cls) => cls.id === defaults.defaultClassId)
    : undefined;
  const byName =
    !byId && defaults.defaultClassName
      ? classes.find(
          (cls) =>
            cls.name.trim().toLowerCase() ===
            defaults.defaultClassName.trim().toLowerCase()
        )
      : undefined;
  const matched = byId ?? byName;

  if (matched) {
    const effectiveGrade = getClassEffectiveGrade(matched);
    return {
      ...defaults,
      defaultClassId: matched.id,
      defaultClassName: matched.name.trim(),
      defaultGrade: effectiveGrade || defaults.defaultGrade,
    };
  }

  // Nếu lớp mặc định cũ đã bị xóa khỏi /classes thì gỡ liên kết cũ, không giữ tên lớp ảo
  if (defaults.defaultClassId || defaults.defaultClassName) {
    const validGrades = getAvailableGradesFromClasses(classes);
    return {
      ...defaults,
      defaultClassId: "",
      defaultClassName: "",
      defaultGrade:
        validGrades.length > 0 && !validGrades.includes(defaults.defaultGrade)
          ? ""
          : defaults.defaultGrade,
    };
  }

  return defaults;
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

export function getClassesForStandard(
  classes: readonly TeacherClassOption[],
  standard: StandardType
): TeacherClassOption[] {
  return classes.filter((cls) => {
    const grade = getClassEffectiveGrade(cls);
    if (!grade) return true;
    const num = getGradeNumber(grade);
    if (num < 1 || num > 12) return standard === "cv7991";
    return isGradeCompatibleWithStandard(grade, standard);
  });
}

export function getAvailableGradesFromClasses(
  classes: readonly TeacherClassOption[],
  standard?: StandardType
): string[] {
  const scoped = standard ? getClassesForStandard(classes, standard) : classes;
  const grades = scoped
    .map((cls) => getClassEffectiveGrade(cls))
    .filter((grade) => {
      if (!grade) return false;
      if (!standard) return true;
      return isGradeCompatibleWithStandard(grade, standard);
    });
  return sortGradesOrder(grades);
}

export function getGradeOptionsForMatrix(
  standard: StandardType,
  classes: readonly TeacherClassOption[],
  currentGrade = ""
): { grades: string[]; restrictedToClasses: boolean } {
  // Lấy toàn bộ khối thuộc các lớp giáo viên đã tạo (cả Tiểu học lẫn THCS/THPT)
  // để đổi sang khối cấp khác ngay trên Ma trận sẽ tự chuyển chuẩn TT 27 <-> CV 7991
  const allClassGrades = getAvailableGradesFromClasses(classes);
  if (allClassGrades.length > 0) {
    const combined =
      currentGrade.trim() && !allClassGrades.includes(currentGrade.trim())
        ? [currentGrade.trim(), ...allClassGrades]
        : allClassGrades;
    return { grades: sortGradesOrder(combined), restrictedToClasses: true };
  }

  const fallback = Array.from(
    { length: standard === "tt27" ? 5 : 7 },
    (_, i) => `Lớp ${i + (standard === "tt27" ? 1 : 6)}`
  );
  const combined =
    currentGrade.trim() && !fallback.includes(currentGrade.trim())
      ? [currentGrade.trim(), ...fallback]
      : fallback;
  return { grades: combined, restrictedToClasses: false };
}

/**
 * Tự động đồng bộ Khối, Lớp áp dụng VÀ chuyển chuẩn Ma trận (TT 27 <-> CV 7991)
 * khi giáo viên đổi sang Khối/Lớp thuộc cấp học khác ngay trên tờ Ma trận.
 */
export function applyGradeOrClassSelectionToDraft(
  draft: MatrixDraft,
  selection: {
    grade?: string;
    selectedClass?: TeacherClassOption | null;
    clearClass?: boolean;
  },
  allClasses: readonly TeacherClassOption[]
): MatrixDraft {
  const nextGrade = selection.selectedClass
    ? getClassEffectiveGrade(selection.selectedClass) || draft.grade
    : selection.grade !== undefined
      ? selection.grade
      : draft.grade;

  let nextLinkedClass = draft.matrix.linkedClass;
  if (selection.clearClass) {
    nextLinkedClass = undefined;
  } else if (selection.selectedClass) {
    nextLinkedClass = {
      id: selection.selectedClass.id,
      name: selection.selectedClass.name.trim(),
    };
  } else if (selection.grade !== undefined && allClasses.length > 0) {
    const matching = nextGrade
      ? allClasses.filter((cls) => {
          const g = getClassEffectiveGrade(cls);
          return !g || g === nextGrade;
        })
      : [];
    const currentStillMatches =
      nextLinkedClass?.id &&
      matching.some((cls) => cls.id === nextLinkedClass?.id);
    if (!currentStillMatches) {
      if (matching.length === 1) {
        nextLinkedClass = {
          id: matching[0].id,
          name: matching[0].name.trim(),
        };
      } else {
        nextLinkedClass = undefined;
      }
    }
  }

  const gradeNum = getGradeNumber(nextGrade);
  const targetStandard: StandardType =
    gradeNum >= 1 && gradeNum <= 12
      ? getStandardForGrade(nextGrade)
      : draft.matrix.standard;

  const standardChanged = targetStandard !== draft.matrix.standard;

  let nextMatrix = draft.matrix;
  let nextDuration = draft.durationMinutes;
  let nextSubject = draft.subject;

  if (standardChanged) {
    const isBlankTopics = draft.matrix.topics.every(
      (row) =>
        !row.topic.trim() &&
        !row.content.trim() &&
        !row.requirement.trim() &&
        COGNITIVE_LEVELS.every((lvl) => !row.requirements[lvl]?.trim())
    );

    if (isBlankTopics) {
      const fresh = createFormDraft(targetStandard);
      nextMatrix = fresh.matrix;
      nextDuration = targetStandard === "tt27" ? 40 : 45;
    } else {
      const hasTrueFalseUsed = draft.matrix.topics.some((row) =>
        COGNITIVE_LEVELS.some(
          (lvl) => (row.counts.true_false_4?.[lvl] ?? 0) > 0
        )
      );
      const nextEnabledTypes =
        targetStandard === "tt27"
          ? (draft.matrix.enabledTypes ?? [...QUESTION_TYPES]).filter(
              (type) => type !== "true_false_4" || hasTrueFalseUsed
            )
          : draft.matrix.enabledTypes ?? [...QUESTION_TYPES];
      nextMatrix = {
        ...draft.matrix,
        standard: targetStandard,
        enabledTypes: nextEnabledTypes,
        guidanceReference: getDefaultGuidance(nextGrade),
        documentProfile: createDocumentProfile(targetStandard),
      };
    }

    if (
      nextSubject &&
      !isSubjectCompatibleWithDraft(nextSubject, targetStandard, nextGrade)
    ) {
      nextSubject = "";
    }
  }

  const finalMatrix = { ...nextMatrix };
  if (nextLinkedClass) {
    finalMatrix.linkedClass = nextLinkedClass;
  } else {
    delete finalMatrix.linkedClass;
  }

  // Nếu tiêu đề vẫn là tiêu đề tự sinh mặc định thì cập nhật nhẹ theo lớp/khối mới
  const isAutoTitle =
    !draft.title.trim() ||
    draft.title.trim() === "Đề kiểm tra" ||
    draft.title.trim().startsWith("Đề kiểm tra ");
  const nextTitle =
    isAutoTitle && (nextSubject || nextGrade || nextLinkedClass?.name)
      ? buildLinkedDraftTitle({
          subject: nextSubject,
          grade: nextGrade,
          className: nextLinkedClass?.name ?? "",
        })
      : draft.title;

  return {
    ...draft,
    title: nextTitle,
    subject: nextSubject,
    grade: nextGrade,
    durationMinutes: nextDuration,
    matrix: finalMatrix,
  };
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

export function getSubjectOptionsForMatrix(
  standard: StandardType,
  grade: string,
  currentSubject = ""
): string[] {
  const base =
    standard === "tt27"
      ? getSubjectOptionsForGrade(
          isGradeCompatibleWithStandard(grade, "tt27") ? grade : "Lớp 4"
        )
      : STANDARD_SUBJECTS.filter((subj) => !subj.includes("Tiểu học"));

  const list = [...base];
  const trimmed = currentSubject.trim();
  if (trimmed && !list.includes(trimmed)) {
    list.unshift(trimmed);
  }
  return list;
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
 * Tự động điền Khối, Lớp liên kết, Môn học và tiêu đề gợi ý cho bản nháp mới từ hồ sơ giáo viên.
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
  const nextSubject =
    draft.subject || (subjectCompatible ? defaults.defaultSubject : "");

  // Chỉ gắn lớp khi hồ sơ khớp cấp học hiện tại
  const classMatchesStandard =
    Boolean(defaults.defaultClassName) &&
    (!defaults.defaultGrade || gradeCompatible);
  const linkedClassName = classMatchesStandard ? defaults.defaultClassName : "";
  const nextLinkedClass =
    draft.matrix.linkedClass ??
    (linkedClassName
      ? defaults.defaultClassId
        ? { id: defaults.defaultClassId, name: linkedClassName }
        : { name: linkedClassName }
      : undefined);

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

  const nextMatrix =
    nextLinkedClass && !draft.matrix.linkedClass
      ? { ...draft.matrix, linkedClass: nextLinkedClass }
      : draft.matrix;

  if (
    nextGrade === draft.grade &&
    nextSubject === draft.subject &&
    nextTitle === draft.title &&
    nextMatrix === draft.matrix
  ) {
    return draft;
  }

  return {
    ...draft,
    title: nextTitle,
    subject: nextSubject,
    grade: nextGrade,
    matrix: nextMatrix,
  };
}

/** Tạo bản nháp Ma trận gắn trực tiếp với 1 lớp cụ thể (từ nút "Soạn Ma trận" tại Lớp học). */
export function createDraftForClass(
  cls: TeacherClassOption,
  defaults?: TeacherTeachingDefaults | null
): MatrixDraft {
  const effectiveGrade = getClassEffectiveGrade(cls);
  const standard: StandardType =
    effectiveGrade && getGradeNumber(effectiveGrade) >= 1 && getGradeNumber(effectiveGrade) <= 12
      ? getStandardForGrade(effectiveGrade)
      : getRecommendedStandard(defaults);
  const base = createFormDraft(standard);
  base.durationMinutes = standard === "tt27" ? 40 : 45;
  return applyTeachingDefaultsToDraft(base, {
    defaultGrade: effectiveGrade,
    defaultClassId: cls.id,
    defaultClassName: cls.name.trim(),
    defaultSubject: defaults?.defaultSubject ?? "",
  });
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

export function extractLinkedClassFromMatrixJson(
  raw: unknown
): { id?: string; name: string } | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const linked = (raw as Record<string, unknown>).linkedClass;
  if (!linked || typeof linked !== "object" || Array.isArray(linked)) return null;
  const rec = linked as Record<string, unknown>;
  const name = typeof rec.name === "string" ? rec.name.trim() : "";
  if (!name) return null;
  const id = typeof rec.id === "string" ? rec.id.trim() : "";
  return id ? { id, name } : { name };
}
