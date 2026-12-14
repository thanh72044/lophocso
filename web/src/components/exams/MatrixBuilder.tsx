"use client";

import { useEffect, useMemo, useState, type SetStateAction } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  COGNITIVE_LEVELS,
  QUESTION_TYPES,
  QUESTION_TYPE_LABELS,
  calculateMatrixSummary,
  createPresetMatrix,
  createTopicRow,
  formatScoreVi,
  getActiveQuestionTypes,
  getCognitiveLabels,
  getCognitiveDescriptions,
  getCognitiveSelectLabels,
  getMatrixColumnLabel,
  getObjectiveQuestionTypes,
  getQuestionItemLabel,
  getTopicLevelSummary,
  getTopicTypeLevelStats,
  type CognitiveLevel,
  type ExamMatrixConfig,
  type QuestionType,
  type StandardType,
} from "@/lib/exams/matrix";
import { validateMatrix, type MatrixValidationIssue } from "@/lib/exams/matrixValidation";
import { focusMatrixField, matrixFields } from "@/lib/exams/matrixFields";
import { MatrixSettings } from "./MatrixSettings";
import { MatrixStart } from "./MatrixStart";
import { MatrixQuickEditor } from "./MatrixQuickEditor";
import { MatrixDeskOutline } from "./MatrixDeskOutline";
import { DocumentFormSettings } from "./DocumentFormSettings";
import { createDocumentProfile, loadDefaultDocumentProfile, normalizeDocumentProfile, saveDefaultDocumentProfile, type DocumentProfile } from "@/lib/exams/documentProfile";
import type { MatrixDraft } from "@/lib/exams/matrixTemplates";
import { MatrixQuestionDetails } from "./MatrixQuestionDetails";
import { MatrixSpecification } from "./MatrixSpecification";
import { MatrixValidationSummary } from "./MatrixValidationSummary";
import { MatrixFieldError, matrixFieldClassName, matrixFieldProps } from "./MatrixFieldFeedback";
import { buildMatrixDocxBlob } from "@/lib/exams/exportMatrixDocx";
import {
  ALL_STANDARD_GRADES,
  GRADE_GROUPS,
} from "@/lib/constants/grades";
import {
  applyGradeOrClassSelectionToDraft,
  applyTeachingDefaultsToDraft,
  getClassEffectiveGrade,
  getGradeOptionsForMatrix,
  getRecommendedStandard,
  getSubjectOptionsForMatrix,
  hasTeachingDefaults,
  isGradeCompatibleWithStandard,
  type TeacherClassOption,
  type TeacherTeachingDefaults,
} from "@/lib/profile/teachingDefaults";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  FileDown,
  FileSpreadsheet,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
  TableProperties,
  Trash2,
  UserRoundPen,
} from "lucide-react";

export interface InitialExamPayload {
  id: string | null;
  title: string;
  subject: string;
  grade: string;
  standard_type: StandardType;
  duration_minutes: number;
  matrix: ExamMatrixConfig;
}

interface MatrixBuilderProps {
  userId: string;
  schoolName: string;
  teacherName: string;
  isPro: boolean;
  initialExam: InitialExamPayload | null;
  initialView?: "start" | "quick" | "advanced";
  copiedFromTitle?: string;
  teachingDefaults?: TeacherTeachingDefaults;
  classes?: readonly TeacherClassOption[];
}

export function MatrixBuilder({
  userId,
  schoolName,
  teacherName,
  isPro,
  initialExam,
  initialView,
  copiedFromTitle,
  teachingDefaults,
  classes = [],
}: MatrixBuilderProps) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [localSchoolName, setLocalSchoolName] = useState(schoolName);
  const [localTeacherName, setLocalTeacherName] = useState(teacherName);
  const [editingTeacherInfo, setEditingTeacherInfo] = useState(false);
  const [draftSchoolInput, setDraftSchoolInput] = useState(schoolName);
  const [draftTeacherInput, setDraftTeacherInput] = useState(teacherName);
  const [syncTeacherInfoToProfile, setSyncTeacherInfoToProfile] = useState(true);
  const [savingTeacherInfo, setSavingTeacherInfo] = useState(false);

  const defaultBlankDraft = useMemo(() => {
    if (initialExam || !hasTeachingDefaults(teachingDefaults)) return null;
    const standard = getRecommendedStandard(teachingDefaults);
    return applyTeachingDefaultsToDraft(
      {
        title: "",
        subject: "",
        grade: "",
        durationMinutes: standard === "tt27" ? 40 : 45,
        matrix: createPresetMatrix(standard),
      },
      teachingDefaults
    );
  }, [initialExam, teachingDefaults]);

  const [examId, setExamId] = useState<string | null>(initialExam?.id ?? null);
  const [title, setTitle] = useState(
    initialExam?.title ?? defaultBlankDraft?.title ?? ""
  );
  const [subject, setSubject] = useState(
    initialExam?.subject ?? defaultBlankDraft?.subject ?? ""
  );
  const [grade, setGrade] = useState(
    initialExam?.grade ?? defaultBlankDraft?.grade ?? ""
  );
  const [durationMinutes, setDurationMinutes] = useState<number>(
    initialExam?.duration_minutes ?? defaultBlankDraft?.durationMinutes ?? 45
  );
  const [matrix, setMatrixState] = useState<ExamMatrixConfig>(
    () =>
      initialExam?.matrix ??
      defaultBlankDraft?.matrix ??
      createPresetMatrix("cv7991")
  );
  const [view, setView] = useState<"start" | "quick" | "advanced">(initialView ?? (initialExam ? "quick" : "start"));
  const [editingForm, setEditingForm] = useState(false);

  function setMatrix(update: SetStateAction<ExamMatrixConfig>) {
    setMatrixState((prev) => {
      const next = typeof update === "function" ? update(prev) : update;
      return { ...next, reviewStatus: "draft", ...(next.starterTemplate ? { starterTemplate: { ...next.starterTemplate, contentReviewed: false } } : {}) };
    });
    setSuccessMsg(null);
  }

  function markMetadataChanged() {
    setMatrixState((prev) => ({ ...prev, reviewStatus: "draft", ...(prev.starterTemplate ? { starterTemplate: { ...prev.starterTemplate, contentReviewed: false } } : {}) }));
    setSuccessMsg(null);
  }

  const [activeTab, setActiveTab] = useState<"matrix" | "spec">("matrix");
  const [saving, setSaving] = useState(false);
  const [openingQuestions, setOpeningQuestions] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [showExportPrompt, setShowExportPrompt] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [navigationTarget, setNavigationTarget] = useState<MatrixValidationIssue["target"] | null>(null);

  // Effect chạy sau khi tab đích đã mount; không dùng timeout đoán thời gian render.
  useEffect(() => {
    if (navigationTarget) focusMatrixField(navigationTarget.fieldId);
  }, [navigationTarget]);

  function handleNavigateIssue(issue: MatrixValidationIssue) {
    const field = issue.target.fieldId;
    const quickFields: string[] = [matrixFields.title, matrixFields.subject, matrixFields.grade, matrixFields.duration, matrixFields.period, matrixFields.trueFalseScoring, matrixFields.templateReview];
    const profile = normalizeDocumentProfile(matrix.documentProfile, matrix.standard);
    const hiddenInQuick = field.includes("-requirement-") && !profile.sections.specification;
    const existsInQuick = !hiddenInQuick && (quickFields.includes(field) || /^matrix-row-\d+-(?:topic|content|requirement-\w+)$/.test(field) || field === matrixFields.table || field === matrixFields.addTopic || /-count$/.test(field));
    if (field === matrixFields.templateReview || (view === "quick" && existsInQuick)) setView("quick");
    else setView("advanced");
    if (issue.target.tab) setActiveTab(issue.target.tab);
    setNavigationTarget({ ...issue.target });
  }

  const summary = useMemo(() => calculateMatrixSummary(matrix), [matrix]);
  const activeTypes = useMemo(() => getActiveQuestionTypes(matrix), [matrix]);
  const levelLabels = useMemo(
    () => getCognitiveLabels(matrix.standard),
    [matrix.standard]
  );
  const levelDescriptions = getCognitiveDescriptions(matrix.standard);
  const validation = validateMatrix(matrix, { title, subject, grade, durationMinutes });

  function handleToggleQuestionType(qType: QuestionType, enabled: boolean) {
    setErrorMsg(null);
    const current = getActiveQuestionTypes(matrix);
    if (!enabled && current.length <= 1) {
      setErrorMsg("Đề thi cần giữ lại ít nhất 1 dạng câu hỏi.");
      return;
    }

    const nextSet = new Set(current);
    if (enabled) {
      nextSet.add(qType);
    } else {
      nextSet.delete(qType);
    }

    setMatrix((prev) => ({
      ...prev,
      enabledTypes: QUESTION_TYPES.filter((item) => nextSet.has(item)),
    }));
  }

  function handleSwitchStandard(nextStandard: StandardType) {
    if (nextStandard === matrix.standard) return;
    const ok = window.confirm(
      `Chuyển chế độ và thay dữ liệu hiện tại bằng mẫu tham khảo ${nextStandard === "tt27" ? "Tiểu học" : "THCS/THPT"}? Mẫu không phải cấu trúc bắt buộc cho mọi môn/lớp.`
    );
    if (!ok) return;
    setMatrix(createPresetMatrix(nextStandard));
    setSuccessMsg("Đã nạp mẫu tham khảo. Kiểm tra lại môn, khối, thời lượng và yêu cầu cần đạt.");
    setErrorMsg(null);
  }

  function handleApplyPreset() {
    if (!window.confirm("Thay toàn bộ ma trận hiện tại bằng mẫu tham khảo?")) return;
    setMatrix({ ...createPresetMatrix(matrix.standard), documentProfile: matrix.documentProfile });
    setSuccessMsg(
      "Đã nạp mẫu tham khảo 10 điểm. Đây không phải tỷ lệ bắt buộc cho mọi môn/lớp."
    );
    setErrorMsg(null);
  }

  function handlePointPerQuestionChange(qType: QuestionType, raw: string) {
    const val = Number(raw);
    setMatrix((prev) => ({
      ...prev,
      pointsPerQuestion: {
        ...prev.pointsPerQuestion,
        [qType]: Number.isFinite(val) && val >= 0 ? val : 0,
      },
    }));
  }

  function handleCountChange(
    topicId: string,
    qType: QuestionType,
    level: CognitiveLevel,
    raw: string
  ) {
    if (qType === "true_false_4" || qType === "essay") return;
    const num = Math.max(0, Math.floor(Number(raw) || 0));
    setMatrix((prev) => ({
      ...prev,
      topics: prev.topics.map((row) =>
        row.id === topicId
          ? {
              ...row,
              counts: {
                ...row.counts,
                [qType]: {
                  ...row.counts[qType],
                  [level]: num,
                },
              },
            }
          : row
      ),
    }));
  }

  function handleTopicFieldChange(
    topicId: string,
    field: "topic" | "requirement" | "content",
    value: string
  ) {
    setMatrix((prev) => ({
      ...prev,
      topics: prev.topics.map((row) =>
        row.id === topicId ? { ...row, [field]: value } : row
      ),
    }));
  }

  function handleAddTopic() {
    let nextIndex = matrix.topics.length + 1;
    while (matrix.topics.some((row) => row.id === `topic-${nextIndex}`)) nextIndex++;
    const newId = `topic-${nextIndex}`;
    setMatrix((prev) => ({
      ...prev,
      topics: [
        ...prev.topics,
        createTopicRow(newId, `Chủ đề ${nextIndex}: `, ""),
      ],
    }));
  }

  function handleRemoveTopic(topicId: string) {
    if (matrix.topics.length <= 1) {
      setErrorMsg("Ma trận cần có ít nhất 1 chủ đề.");
      return;
    }
    setMatrix((prev) => ({
      ...prev,
      topics: prev.topics.filter((row) => row.id !== topicId),
    }));
  }

  async function persistExam(
    status: "draft" | "reviewed" = "draft"
  ): Promise<string | null> {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setErrorMsg("Vui lòng nhập tên đề kiểm tra.");
      return null;
    }
    if (status === "reviewed" && !validation.canFinalize) {
      setErrorMsg("Chưa thể hoàn thiện: " + validation.errors.join(" "));
      return null;
    }

    const payload = {
      user_id: userId,
      title: trimmedTitle,
      subject: subject.trim() || null,
      grade: grade.trim() || null,
      standard_type: matrix.standard,
      duration_minutes: Number.isFinite(durationMinutes)
        ? Math.max(5, Math.floor(durationMinutes))
        : 45,
      total_points: summary.totalPoints,
      matrix_json: { ...matrix, reviewStatus: status },
      updated_at: new Date().toISOString(),
    };

    if (examId) {
      const { error } = await supabase
        .from("exams")
        .update(payload)
        .eq("id", examId)
        .eq("user_id", userId);

      if (error) {
        setErrorMsg("Không lưu được ma trận: " + error.message);
        return null;
      }
      setMatrixState((prev) => ({ ...prev, reviewStatus: status }));
      return examId;
    }

    const { data, error } = await supabase
      .from("exams")
      .insert(payload)
      .select("id")
      .single();

    if (error) {
      setErrorMsg("Không tạo được đề thi mới: " + error.message);
      return null;
    }

    const createdId = (data as { id: string }).id;
    setExamId(createdId);
    setMatrixState((prev) => ({ ...prev, reviewStatus: status }));
    return createdId;
  }

  async function handleSaveExam(status: "draft" | "reviewed" = "draft") {
    setErrorMsg(null);
    setSuccessMsg(null);
    setSaving(true);
    try {
      const wasExisting = Boolean(examId);
      const savedId = await persistExam(status);
      if (!savedId) return;
      setSuccessMsg(
        status === "reviewed"
          ? "Đã lưu ma trận đã kiểm tra cấu hình. Vẫn cần duyệt chuyên môn."
          : wasExisting
            ? "Đã cập nhật bản nháp ma trận."
            : "Đã lưu bản nháp ma trận mới."
      );
      if (!wasExisting) {
        router.replace(`/exams/matrix?examId=${savedId}`);
      }
      router.refresh();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Không lưu được ma trận."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleOpenQuestionBank() {
    setErrorMsg(null);
    setSuccessMsg(null);
    setOpeningQuestions(true);
    try {
      const savedId = await persistExam("draft");
      if (!savedId) return;
      router.push(`/exams/${savedId}`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Không mở được Ngân hàng câu hỏi."
      );
    } finally {
      setOpeningQuestions(false);
    }
  }

  async function handleExportDocx(draft = false) {
    setErrorMsg(null);
    setExportingDocx(true);
    try {
      const blob = await buildMatrixDocxBlob(matrix, {
        title: title.trim(),
        subject: subject.trim(),
        grade: grade.trim(),
        schoolName: localSchoolName,
        teacherName: localTeacherName,
        durationMinutes,
        isPro,
        draft,
      });

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const safeName = (title.trim() || "Ma_tran_de_thi")
        .replace(/[\\/:*?"<>|]+/g, "_")
        .slice(0, 60);
      a.download = `Ma_tran_Dac_ta_${safeName}.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setSuccessMsg(
        draft
          ? "Đã tải file Word chuẩn mẫu Bộ GD&ĐT (các ô chưa điền được để trống sạch để thầy cô gõ tiếp)."
          : "Đã tải file Word chuẩn mẫu Bộ GD&ĐT sau kiểm tra cấu hình."
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Lỗi tạo file Word";
      setErrorMsg("Không xuất được file Word: " + msg);
    } finally {
      setExportingDocx(false);
    }
  }

  function handleRequestExportWord() {
    if (validation.canFinalize) {
      void handleExportDocx(false);
      return;
    }
    setShowExportPrompt(true);
  }

  function applyDraft(draft: MatrixDraft) {
    const standardSwitched = draft.matrix.standard !== matrix.standard;
    setTitle(draft.title);
    setSubject(draft.subject);
    setGrade(draft.grade);
    setDurationMinutes(draft.durationMinutes);
    setMatrixState(draft.matrix);
    setErrorMsg(null);
    setSuccessMsg(
      standardSwitched
        ? draft.matrix.standard === "tt27"
          ? `Đã tự động chuyển sang khung Tiểu học (Thông tư 27) khớp với ${draft.grade || "khối đã chọn"}.`
          : `Đã tự động chuyển sang khung THCS / THPT (Công văn 7991) khớp với ${draft.grade || "khối đã chọn"}.`
        : null
    );
  }

  function changeDocumentProfile(profile: DocumentProfile) {
    // Chỉ chỉnh bố cục: không hủy xác nhận nội dung chuyên môn hay sửa phân bổ.
    setMatrixState((previous) => ({ ...previous, documentProfile: profile }));
    setSuccessMsg(null);
    setErrorMsg(null);
  }

  function saveDefaultForm() {
    try {
      saveDefaultDocumentProfile(window.localStorage, userId, matrix.standard, normalizeDocumentProfile(matrix.documentProfile, matrix.standard));
      setSuccessMsg("Đã lưu biểu mẫu mặc định cho tài khoản này trên trình duyệt hiện tại. Lưu hồ sơ để giữ biểu mẫu cùng nội dung trên Supabase.");
      setErrorMsg(null);
    } catch { setErrorMsg("Trình duyệt không cho lưu mẫu mặc định. Biểu mẫu vẫn có thể lưu cùng hồ sơ bằng nút Lưu bản nháp."); }
  }

  function loadDefaultForm() {
    let profile: DocumentProfile | null = null;
    try { profile = loadDefaultDocumentProfile(window.localStorage, userId, matrix.standard); } catch { /* Trình duyệt có thể chặn localStorage. */ }
    if (!profile) { setErrorMsg("Chưa có mẫu mặc định cho cấp học này trên trình duyệt hiện tại."); return; }
    changeDocumentProfile(profile);
    setSuccessMsg("Đã áp dụng biểu mẫu đã lưu; nội dung và phân bổ không thay đổi.");
  }

  async function handleSaveTeacherInfo(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    const nextSchool = draftSchoolInput.trim();
    const nextTeacher = draftTeacherInput.trim();
    setLocalSchoolName(nextSchool);
    setLocalTeacherName(nextTeacher);

    if (!syncTeacherInfoToProfile) {
      setEditingTeacherInfo(false);
      setSuccessMsg("Đã cập nhật Trường và Người ra đề cho bản nháp hiện tại.");
      return;
    }

    setSavingTeacherInfo(true);
    try {
      const [{ error: profileErr }, { error: authErr }] = await Promise.all([
        supabase
          .from("profiles")
          .update({
            full_name: nextTeacher,
            school_name: nextSchool,
            updated_at: new Date().toISOString(),
          })
          .eq("id", userId),
        supabase.auth.updateUser({
          data: { full_name: nextTeacher },
        }),
      ]);

      if (profileErr || authErr) {
        setErrorMsg(
          "Đã áp dụng cho bản nháp nhưng chưa lưu được vào hồ sơ: " +
            (profileErr?.message ?? authErr?.message ?? "")
        );
        return;
      }

      setEditingTeacherInfo(false);
      setSuccessMsg("Đã cập nhật Trường & Người ra đề và đồng bộ về Hồ sơ mặc định.");
      router.refresh();
    } finally {
      setSavingTeacherInfo(false);
    }
  }

  function handleToggleTeacherInfo() {
    if (!editingTeacherInfo) {
      setDraftSchoolInput(localSchoolName);
      setDraftTeacherInput(localTeacherName);
    }
    setEditingTeacherInfo((prev) => !prev);
  }

  if (view === "start") return <MatrixStart teachingDefaults={teachingDefaults} classes={classes} onAdvanced={() => setView("advanced")} onStart={(draft) => {
    let profile: DocumentProfile | null = null;
    try { profile = loadDefaultDocumentProfile(window.localStorage, userId, draft.matrix.standard); } catch { /* Dùng khung gốc khi bộ nhớ trình duyệt bị chặn. */ }
    applyDraft(profile ? { ...draft, matrix: { ...draft.matrix, documentProfile: profile } } : draft);
    setEditingForm(false);
    setView("quick");
  }} />;

  const availableClasses = classes;
  const { grades: matrixGrades, restrictedToClasses } = getGradeOptionsForMatrix(
    matrix.standard,
    classes,
    grade
  );
  const matrixSubjects = getSubjectOptionsForMatrix(
    matrix.standard,
    grade,
    subject
  );
  const showAdvancedClassSelector =
    availableClasses.length > 0 || Boolean(matrix.linkedClass?.name);
  const selectedAdvancedClassValue = (() => {
    if (!matrix.linkedClass?.name) return "";
    const matched = availableClasses.find(
      (cls) =>
        (matrix.linkedClass?.id && cls.id === matrix.linkedClass.id) ||
        cls.name.trim().toLowerCase() ===
          matrix.linkedClass!.name.trim().toLowerCase()
    );
    return matched ? matched.id : `legacy:${matrix.linkedClass.name}`;
  })();

  function handleAdvancedClassChange(nextVal: string) {
    const currentDraft: MatrixDraft = {
      title,
      subject,
      grade,
      durationMinutes,
      matrix,
    };
    if (!nextVal) {
      applyDraft(
        applyGradeOrClassSelectionToDraft(
          currentDraft,
          { clearClass: true },
          availableClasses
        )
      );
      return;
    }
    const picked = availableClasses.find((cls) => cls.id === nextVal);
    if (!picked) return;
    applyDraft(
      applyGradeOrClassSelectionToDraft(
        currentDraft,
        { selectedClass: picked },
        availableClasses
      )
    );
  }

  function handleAdvancedGradeChange(nextGrade: string) {
    const currentDraft: MatrixDraft = {
      title,
      subject,
      grade,
      durationMinutes,
      matrix,
    };
    applyDraft(
      applyGradeOrClassSelectionToDraft(
        currentDraft,
        { grade: nextGrade },
        availableClasses
      )
    );
  }

  const linkedClassBadge =
    matrix.linkedClass?.name ||
    (teachingDefaults?.defaultClassName &&
    (!teachingDefaults.defaultGrade ||
      (grade
        ? grade === teachingDefaults.defaultGrade
        : isGradeCompatibleWithStandard(
            teachingDefaults.defaultGrade,
            matrix.standard
          )))
      ? teachingDefaults.defaultClassName
      : "");

  return (
    <div className="min-w-0 space-y-5">
      {/* Header hành động */}
      <div className="bento-card flex flex-wrap items-center justify-between gap-4 p-5 sm:px-6">
        <div className="min-w-0">
          <p className="desk-kicker mb-1">
            Hồ sơ kiểm tra · {matrix.standard === "tt27" ? "Tiểu học (TT 27)" : "THCS – THPT (CV 7991)"}
          </p>
          <h1 className="text-xl font-bold leading-tight tracking-tight text-zinc-900 sm:text-2xl">
            {view === "quick" ? "Điền Ma trận & Bản đặc tả" : "Dựng Ma trận & Bản Đặc tả Đề thi"}
          </h1>
          <p className="mt-1 text-xs text-zinc-500">
            {view === "quick" ? "Nhập ngay trên tài liệu. Khung và phần trình bày đã sẵn sàng." : "Điều chỉnh cấu trúc chuyên môn; nội dung đã nhập vẫn được giữ."}
            {linkedClassBadge && (
              <>
                {" · "}
                <Link
                  href="/dashboard#profile-settings"
                  className="font-semibold text-teal-700 hover:underline"
                >
                  Lớp liên kết: {linkedClassBadge}
                </Link>
              </>
            )}
          </p>
        </div>

        <div aria-label="Lưu và xuất hồ sơ" className="flex flex-wrap items-center gap-2">
          <Link
            href="/exams"
            className="desk-button text-xs"
          >
            <ArrowLeft className="h-4 w-4" />
            Danh sách đề thi
          </Link>

          <button
            type="button"
            disabled={saving || openingQuestions}
            onClick={handleOpenQuestionBank}
            title="Lưu bản nháp Ma trận và mở ngay trang Ngân hàng Câu hỏi & Trợ lý AI"
            className="desk-button desk-button-teal text-xs"
          >
            {openingQuestions ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            Soạn câu hỏi &amp; AI
          </button>

          <button
            type="button"
            disabled={exportingDocx}
            onClick={handleRequestExportWord}
            className="desk-button desk-button-export text-xs"
          >
            {exportingDocx ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileDown className="h-4 w-4" />
            )}
            Tải Word (.docx)
          </button>

          {view === "advanced" && <button type="button" disabled={exportingDocx || !validation.canFinalize} onClick={() => handleExportDocx(false)} title={validation.canFinalize ? "Xuất sau kiểm tra cấu hình; vẫn cần duyệt chuyên môn" : "Bổ sung các mục cần sửa bên dưới trước khi xuất"} className="desk-button text-xs">Xuất Word đã kiểm tra</button>}

          <button
            type="button"
            disabled={saving}
            onClick={() => handleSaveExam("draft")}
            className="desk-button desk-button-primary text-xs"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            {examId ? "Cập nhật bản nháp" : "Lưu bản nháp"}
          </button>
          {view === "advanced" && <button type="button" disabled={saving || !validation.canFinalize} onClick={() => handleSaveExam("reviewed")} className="desk-button text-xs">Lưu đã kiểm tra</button>}
        </div>
      </div>

      {copiedFromTitle && !examId && <p role="status" className="rounded-xl border border-teal-200 bg-teal-50 p-3.5 text-sm text-teal-900">Đang tạo bản sao từ “{copiedFromTitle}”. Chỉ lưu thành bản mới khi thầy cô bấm Lưu; bản gốc không thay đổi. Hiện sao chép hồ sơ ma trận, không sao chép câu hỏi/đáp án.</p>}
      <nav aria-label="Chế độ chỉnh sửa" className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-zinc-200/80 bg-white p-1.5 shadow-2xs">
        <button type="button" aria-pressed={view === "quick"} onClick={() => setView("quick")} className="desk-mode text-xs">Điền nội dung</button>
        <button type="button" aria-expanded={editingForm} aria-controls="document-form-settings" onClick={() => setEditingForm(!editingForm)} className="desk-mode text-xs"><SlidersHorizontal aria-hidden="true" className="h-4 w-4" />Sửa biểu mẫu</button>
        <button type="button" aria-expanded={editingTeacherInfo} aria-controls="teacher-info-quick-edit" onClick={handleToggleTeacherInfo} className="desk-mode text-xs"><UserRoundPen aria-hidden="true" className="h-4 w-4" />Trường &amp; GV</button>
        <button type="button" aria-pressed={view === "advanced"} onClick={() => setView("advanced")} className="desk-mode text-xs">Chỉnh nâng cao</button>
        <button type="button" onClick={() => { if (!window.confirm("Mở màn chọn mẫu mới? Thay đổi chưa lưu sẽ không được giữ.")) return; setExamId(null); setView("start"); router.replace("/exams/matrix?mode=start"); }} className="ml-auto min-h-9 rounded-xl px-3 text-xs font-semibold text-teal-700 transition hover:bg-teal-50">Chọn mẫu khác</button>
      </nav>
      <div id="teacher-info-quick-edit" hidden={!editingTeacherInfo}>
        {editingTeacherInfo && (
          <form
            onSubmit={handleSaveTeacherInfo}
            className="bento-card grid gap-3 border-teal-200/80 bg-teal-50/30 p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto]"
          >
            <label className="text-xs font-semibold text-zinc-700">
              Trường học (in trên tiêu đề Word)
              <input
                type="text"
                value={draftSchoolInput}
                onChange={(e) => setDraftSchoolInput(e.target.value)}
                placeholder="VD: Trường THCS Nguyễn Du"
                className="desk-field mt-1"
              />
            </label>
            <label className="text-xs font-semibold text-zinc-700">
              Họ và tên người ra đề (in ở khung ký)
              <input
                type="text"
                value={draftTeacherInput}
                onChange={(e) => setDraftTeacherInput(e.target.value)}
                placeholder="VD: Thầy Lê Trung Nhân"
                className="desk-field mt-1"
              />
            </label>
            <div className="flex flex-col justify-end gap-2 sm:col-span-2 lg:col-span-1">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-700">
                <input
                  type="checkbox"
                  checked={syncTeacherInfoToProfile}
                  onChange={(e) => setSyncTeacherInfoToProfile(e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-300 text-teal-600 focus:ring-teal-500"
                />
                <span>Lưu luôn vào hồ sơ mặc định</span>
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={savingTeacherInfo}
                  className="desk-button desk-button-primary min-h-9 text-xs"
                >
                  {savingTeacherInfo ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  Áp dụng
                </button>
                <button
                  type="button"
                  onClick={() => setEditingTeacherInfo(false)}
                  className="desk-button min-h-9 text-xs"
                >
                  Đóng
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
      <div id="document-form-settings" hidden={!editingForm}>{editingForm && <DocumentFormSettings profile={matrix.documentProfile ?? createDocumentProfile(matrix.standard)} standard={matrix.standard} onChange={changeDocumentProfile} onSaveDefault={saveDefaultForm} onLoadDefault={loadDefaultForm} />}</div>

      {errorMsg && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900">
          <span className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{successMsg}</span>
          </span>
          {examId && (
            <Link
              href={`/exams/${examId}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-700"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Mở Ngân hàng Câu hỏi &amp; AI →
            </Link>
          )}
        </div>
      )}

      {view === "quick" ? <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[208px_minmax(0,1fr)]">
        <MatrixDeskOutline config={matrix} />
        <div className="min-w-0 space-y-4">
        <MatrixQuickEditor draft={{ title, subject, grade, durationMinutes, matrix }} schoolName={localSchoolName} teacherName={localTeacherName} classes={classes} onEditTeacherInfo={handleToggleTeacherInfo} issues={validation.issues} onChange={applyDraft} onAdvanced={() => setView("advanced")} />
        <MatrixValidationSummary validation={validation} onNavigate={handleNavigateIssue} />
        <details className="desk-fold"><summary>Hoàn thiện & lưu/xuất đã kiểm tra</summary><p className="mt-3 text-xs text-slate-600">Chỉ bật khi các mục kiểm tra cấu hình đã đủ; vẫn cần duyệt chuyên môn và hướng dẫn của đơn vị.</p><div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={saving || !validation.canFinalize} onClick={() => handleSaveExam("reviewed")} className="desk-button desk-button-primary">Lưu đã kiểm tra</button><button type="button" disabled={exportingDocx || !validation.canFinalize} onClick={() => handleExportDocx(false)} className="desk-button desk-button-export">Xuất Word đã kiểm tra</button></div></details>
        </div>
      </div> : <>
      {/* Thông tin đề thi & chọn chuẩn */}
      <section className="bento-card p-5">
        <div
          className={`grid gap-4 md:grid-cols-2 ${
            showAdvancedClassSelector ? "lg:grid-cols-6" : "lg:grid-cols-5"
          }`}
        >
          <div className="lg:col-span-2">
            <label
              htmlFor="exam-title"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Tên kỳ kiểm tra / Đề thi *
            </label>
            <input
              {...matrixFieldProps(validation.issues, matrixFields.title)}
              type="text"
              value={title}
              onChange={(e) => { setTitle(e.target.value); markMetadataChanged(); }}
              placeholder="VD: Kiểm tra Giữa kỳ I - Toán 8"
              className={`desk-field ${matrixFieldClassName}`}
            />
            <MatrixFieldError issues={validation.issues} fieldId={matrixFields.title} />
          </div>

          <div>
            <label
              htmlFor="exam-subject"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Môn học
            </label>
            <select
              {...matrixFieldProps(validation.issues, matrixFields.subject)}
              value={subject}
              data-empty={!subject}
              onChange={(e) => { setSubject(e.target.value); markMetadataChanged(); }}
              className={`desk-field ${matrixFieldClassName}`}
            >
              <option value="">Chọn môn học</option>
              {matrixSubjects.map((subj) => (
                <option key={subj} value={subj}>
                  {subj}
                </option>
              ))}
            </select>
            <MatrixFieldError issues={validation.issues} fieldId={matrixFields.subject} />
          </div>

          <div>
            <label
              htmlFor="exam-grade"
              className="mb-1 flex items-center justify-between gap-1 text-xs font-medium text-slate-700"
            >
              <span>Khối lớp</span>
              {restrictedToClasses && (
                <Link
                  href="/classes"
                  className="text-[11px] font-semibold text-teal-700 hover:underline"
                >
                  + Thêm lớp
                </Link>
              )}
            </label>
            <select
              {...matrixFieldProps(validation.issues, matrixFields.grade)}
              value={grade}
              data-empty={!grade}
              onChange={(e) => handleAdvancedGradeChange(e.target.value)}
              className={`desk-field ${matrixFieldClassName}`}
            >
              <option value="">Chọn khối lớp</option>
              {restrictedToClasses ? (
                matrixGrades.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))
              ) : (
                <>
                  {grade && !ALL_STANDARD_GRADES.includes(grade) && (
                    <option value={grade}>{grade}</option>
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
            <MatrixFieldError issues={validation.issues} fieldId={matrixFields.grade} />
          </div>

          {showAdvancedClassSelector && (
            <div>
              <label
                htmlFor="exam-linked-class"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Lớp áp dụng
              </label>
              <select
                id="exam-linked-class"
                value={selectedAdvancedClassValue}
                onChange={(e) => handleAdvancedClassChange(e.target.value)}
                className="desk-field"
              >
                <option value="">Dùng chung cả khối</option>
                {selectedAdvancedClassValue.startsWith("legacy:") &&
                  matrix.linkedClass?.name && (
                    <option value={selectedAdvancedClassValue}>
                      {matrix.linkedClass.name}
                    </option>
                  )}
                {availableClasses.map((cls) => {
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
            </div>
          )}

          <div>
            <label
              htmlFor="exam-duration"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Thời gian (phút)
            </label>
            <input
              {...matrixFieldProps(validation.issues, matrixFields.duration)}
              type="number"
              min={5}
              max={180}
              value={durationMinutes}
              onChange={(e) => { setDurationMinutes(Number(e.target.value)); markMetadataChanged(); }}
              className={`desk-field ${matrixFieldClassName}`}
            />
            <MatrixFieldError issues={validation.issues} fieldId={matrixFields.duration} />
          </div>
        </div>

        {/* Chọn chuẩn CV 7991 / TT 27 + Cấu hình điểm mỗi câu */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-600">
              Chế độ:
            </span>
            <button
              type="button"
              onClick={() => handleSwitchStandard("cv7991")}
              className={`rounded-md px-3 py-2 text-xs font-semibold transition ${
                matrix.standard === "cv7991"
                  ? "bg-chalk-800 text-white"
                  : "bg-paper-200 text-slate-700 hover:bg-chalk-50"
              }`}
            >
              THCS / THPT (Công văn 7991)
            </button>
            <button
              type="button"
              onClick={() => handleSwitchStandard("tt27")}
              className={`rounded-md px-3 py-2 text-xs font-semibold transition ${
                matrix.standard === "tt27"
                  ? "bg-chalk-800 text-white"
                  : "bg-paper-200 text-slate-700 hover:bg-chalk-50"
              }`}
            >
              Tiểu học (Thông tư 27)
            </button>
            <button
              type="button"
              onClick={handleApplyPreset}
              className="desk-button min-h-9 px-2.5 py-1.5 text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Nạp mẫu tham khảo 10 điểm
            </button>
          </div>

          <div {...matrixFieldProps(validation.issues, matrixFields.questionTypes)} tabIndex={-1} className={`flex flex-wrap items-center gap-2 rounded-md border border-transparent p-1 text-xs focus:outline-2 focus:outline-chalk-600 ${matrixFieldClassName}`}>
            <span className="font-semibold text-slate-600">
              Dạng câu &amp; điểm mặc định (câu mới):
            </span>
            {QUESTION_TYPES.map((qType) => {
              const isChecked = activeTypes.includes(qType);
              return (
                <div
                  key={qType}
                  className={`inline-flex items-center gap-2 rounded-md border px-2.5 py-1.5 transition ${
                    isChecked
                      ? "border-chalk-200 bg-chalk-50"
                      : "border-paper-300 bg-paper-100 opacity-65"
                  }`}
                >
                  <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-800">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={(e) =>
                        handleToggleQuestionType(qType, e.target.checked)
                      }
                      className="h-3.5 w-3.5 rounded border-slate-300 text-chalk-700 focus:ring-chalk-500"
                    />
                    <span>{QUESTION_TYPE_LABELS[qType].short}</span>
                  </label>

                  {isChecked && (
                    <span className="inline-flex max-w-64 flex-col">
                      <input
                        {...matrixFieldProps(validation.issues, matrixFields.unitPoints(qType))}
                        type="number"
                        step="0.01"
                        min="0"
                        max="10"
                        aria-label={`Điểm mỗi câu ${QUESTION_TYPE_LABELS[qType].short}`}
                        value={matrix.pointsPerQuestion[qType]}
                        onChange={(e) =>
                          handlePointPerQuestionChange(qType, e.target.value)
                        }
                        className={`w-14 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-center text-xs font-semibold text-slate-900 ${matrixFieldClassName}`}
                      />
                      <MatrixFieldError issues={validation.issues} fieldId={matrixFields.unitPoints(qType)} />
                    </span>
                  )}
                </div>
              );
            })}
            <MatrixFieldError issues={validation.issues} fieldId={matrixFields.questionTypes} />
          </div>
        </div>
      </section>

      <MatrixSettings config={matrix} onChange={setMatrix} issues={validation.issues} />

      <MatrixValidationSummary validation={validation} onNavigate={handleNavigateIssue} />

      {/* Thanh tổng kết điểm tròn 10,00 + tỷ lệ % */}
      <section className="rounded-md border border-paper-300 bg-paper-50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            {summary.isExactTen ? (
              <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" />
            ) : (
              <FileSpreadsheet className="h-6 w-6 shrink-0 text-slate-400" />
            )}
            <div>
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-sm font-bold text-slate-900">
                  Tổng điểm toàn đề:{" "}
                  <span
                    className={
                      summary.isExactTen
                        ? "text-lg text-emerald-700"
                        : "text-lg text-slate-700"
                    }
                  >
                    {formatScoreVi(summary.totalPoints)} / 10,00 điểm
                  </span>
                </span>
                {!summary.isExactTen && (
                  <span className="rounded-sm bg-paper-200 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                    {summary.deltaFromTen > 0
                      ? `Đang thừa +${formatScoreVi(summary.deltaFromTen)} điểm`
                      : `Đang thiếu ${formatScoreVi(Math.abs(summary.deltaFromTen))} điểm`}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600">
                Tổng cộng <strong>{summary.totalQuestions} câu / {summary.totalItems} đơn vị đánh giá</strong> •{" "}
                {COGNITIVE_LEVELS.map(
                  (lvl) =>
                    `${levelLabels[lvl].full}: ${summary.byLevel[lvl].percent}% (${formatScoreVi(summary.byLevel[lvl].points)} điểm)`
                ).join(" • ")}
              </p>
              <p className="mt-1 text-xs text-slate-600">Đơn vị đánh giá là câu không chia nhỏ, nhận định Đúng/Sai hoặc phần trả lời tự luận.</p>
            </div>
          </div>

          {/* Tab chuyển đổi Ma trận / Đặc tả */}
          <div className="flex border-b border-paper-300 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setActiveTab("matrix")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                activeTab === "matrix"
                  ? "bg-chalk-800 text-white"
                  : "text-slate-600 hover:text-chalk-900"
              }`}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              1. Bảng Ma trận
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("spec")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                activeTab === "spec"
                  ? "bg-chalk-800 text-white"
                  : "text-slate-600 hover:text-chalk-900"
              }`}
            >
              <TableProperties className="h-3.5 w-3.5" />
              2. Bản Đặc tả tự động
            </button>
          </div>
        </div>
      </section>

      {/* TAB 1: BẢNG MA TRẬN */}
      {activeTab === "matrix" ? (
        <section {...matrixFieldProps(validation.issues, matrixFields.table)} tabIndex={-1} className={`rounded-md border border-paper-300 bg-paper-50 p-5 focus:outline-2 focus:outline-chalk-600 ${matrixFieldClassName}`}>
          <MatrixFieldError issues={validation.issues} fieldId={matrixFields.table} />
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Nhập số câu hỏi theo từng Chủ đề &amp; Mức độ nhận thức
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                Nhập <strong>SỐ CÂU HỎI</strong> (1, 2, 3...) vào từng ô bên
                dưới cho nhiều lựa chọn và trả lời ngắn. Với Đúng/Sai, tự luận: thêm/sửa ở phần Chi tiết bên dưới; ô mức độ đếm nhận định hoặc phần trả lời, không phải số câu độc lập.
              </p>
            </div>
            <button
              id={matrixFields.addTopic}
              type="button"
              onClick={handleAddTopic}
              className="desk-button desk-button-primary min-h-9 px-3 py-1.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm Chủ đề / Bài học
            </button>
          </div>

            <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 rounded-md border border-paper-300 bg-paper-100 px-3.5 py-2 text-[11px] text-slate-600">
            <span>
              <strong className="text-slate-800">
                {levelLabels.nhan_biet.short}:
              </strong>{" "}
              {levelDescriptions.nhan_biet}
            </span>
            <span>
              <strong className="text-slate-800">
                {levelLabels.thong_hieu.short}:
              </strong>{" "}
              {levelDescriptions.thong_hieu}
            </span>
            <span>
              <strong className="text-slate-800">
                {levelLabels.van_dung.short}:
              </strong>{" "}
              {levelDescriptions.van_dung}
            </span>
          </div>

          <div className="overflow-x-auto">
            {(() => {
              const objectiveTypes = getObjectiveQuestionTypes(activeTypes);
              const hasObjective = objectiveTypes.length > 0;
              const hasEssay = activeTypes.includes("essay");
              const headerRows =
                activeTypes.length === 0 ? 2 : hasObjective ? 4 : 3;
              const activeProfile = normalizeDocumentProfile(
                matrix.documentProfile,
                matrix.standard
              );
              return (
                <table
                  className={`w-full border-collapse text-xs ${
                    activeTypes.length >= 4
                      ? "min-w-[1320px]"
                      : activeTypes.length === 3
                        ? "min-w-[1080px]"
                        : "min-w-[820px]"
                  }`}
                >
                  <thead>
                    <tr className="bg-paper-100 text-slate-700">
                      <th
                        rowSpan={headerRows}
                        className="w-8 border border-slate-300 px-2 py-2 text-center"
                      >
                        TT
                      </th>
                      <th
                        rowSpan={headerRows}
                        className="min-w-[170px] border border-slate-300 px-2.5 py-2 text-left"
                      >
                        {activeProfile.labels.topic}
                      </th>
                      <th
                        rowSpan={headerRows}
                        className="min-w-[190px] border border-slate-300 px-2.5 py-2 text-left"
                      >
                        {activeProfile.labels.content}
                      </th>
                      {activeTypes.length > 0 && (
                        <th
                          colSpan={activeTypes.length * 3}
                          className="border border-slate-300 px-2 py-1.5 text-center"
                        >
                          Mức độ đánh giá
                        </th>
                      )}
                      <th
                        colSpan={3}
                        rowSpan={headerRows - 1}
                        className="border border-slate-300 px-2 py-1.5 text-center"
                      >
                        Tổng
                      </th>
                      <th
                        rowSpan={headerRows}
                        className="w-20 border border-slate-300 px-2 py-2 text-center"
                      >
                        Tỉ lệ % điểm
                      </th>
                      <th
                        rowSpan={headerRows}
                        className="w-10 border border-slate-300 px-1 py-2 text-center"
                      >
                        Xóa
                      </th>
                    </tr>

                    {activeTypes.length > 0 && (
                      <tr className="bg-paper-100 text-slate-700">
                        {hasObjective && (
                          <th
                            colSpan={objectiveTypes.length * 3}
                            className="border border-slate-300 px-2 py-1.5 text-center"
                          >
                            TNKQ
                          </th>
                        )}
                        {hasEssay && (
                          <th
                            colSpan={3}
                            rowSpan={hasObjective ? 2 : 1}
                            className="border border-slate-300 px-2 py-1.5 text-center"
                          >
                            <div>{getMatrixColumnLabel("essay", matrix.standard)}</div>
                            <div className="text-[10px] font-normal text-slate-500">
                              Số {getQuestionItemLabel("essay")} — điểm riêng từng câu
                            </div>
                          </th>
                        )}
                      </tr>
                    )}

                    {hasObjective && (
                      <tr className="bg-paper-100 text-slate-700">
                        {objectiveTypes.map((qType) => (
                          <th
                            key={qType}
                            colSpan={3}
                            className="border border-slate-300 px-2 py-1.5 text-center"
                          >
                            <div>{getMatrixColumnLabel(qType, matrix.standard)}</div>
                            <div className="text-[10px] font-normal text-slate-500">
                              {qType === "true_false_4"
                                ? `Số ${getQuestionItemLabel(qType)} — điểm riêng từng câu`
                                : `${formatScoreVi(matrix.pointsPerQuestion[qType])} điểm/câu`}
                            </div>
                          </th>
                        ))}
                      </tr>
                    )}

                    <tr className="bg-slate-50 text-[11px] text-slate-600">
                      {activeTypes.flatMap((qType) =>
                        COGNITIVE_LEVELS.map((level) => (
                          <th
                            key={`${qType}-${level}`}
                            title={`${getCognitiveSelectLabels(matrix.standard)[level]}: ${levelDescriptions[level]}`}
                            className="w-14 border border-slate-300 px-1 py-1.5 text-center leading-tight font-semibold"
                          >
                            {levelLabels[level].short}
                          </th>
                        ))
                      )}
                      {COGNITIVE_LEVELS.map((level) => (
                        <th
                          key={`sum-head-${level}`}
                          className="w-14 border border-slate-300 bg-paper-100 px-1 py-1.5 text-center leading-tight font-semibold"
                        >
                          {levelLabels[level].short}
                        </th>
                      ))}
                    </tr>
                  </thead>

                  <tbody>
                    {matrix.topics.map((row, idx) => {
                      const rowSummary = getTopicLevelSummary(
                        row,
                        matrix,
                        summary.totalPoints
                      );
                      return (
                        <tr key={row.id} className="hover:bg-chalk-50">
                          <td className="border border-paper-300 px-2 py-2 text-center font-medium text-slate-500">
                            {idx + 1}
                          </td>
                          <td className="border border-paper-300 p-1.5">
                            <input
                              {...matrixFieldProps(validation.issues, matrixFields.topicName(idx))}
                              aria-label={`Tên chủ đề dòng ${idx + 1}`}
                              type="text"
                              value={row.topic}
                              onChange={(e) =>
                                handleTopicFieldChange(
                                  row.id,
                                  "topic",
                                  e.target.value
                                )
                              }
                              placeholder={`Nhập chủ đề / chương ${idx + 1}...`}
                              className={`desk-field ${matrixFieldClassName}`}
                            />
                            <MatrixFieldError issues={validation.issues} fieldId={matrixFields.topicName(idx)} />
                          </td>
                          <td className="border border-paper-300 p-1.5">
                            <input
                              {...matrixFieldProps(validation.issues, matrixFields.content(idx))}
                              aria-label={`Nội dung / đơn vị kiến thức dòng ${idx + 1}`}
                              type="text"
                              value={row.content}
                              onChange={(e) =>
                                handleTopicFieldChange(
                                  row.id,
                                  "content",
                                  e.target.value
                                )
                              }
                              placeholder="Đơn vị kiến thức..."
                              className={`desk-field ${matrixFieldClassName}`}
                            />
                            <MatrixFieldError issues={validation.issues} fieldId={matrixFields.content(idx)} />
                          </td>
                          {activeTypes.flatMap((qType) =>
                            COGNITIVE_LEVELS.map((level) => {
                              const detailed = qType === "true_false_4" || qType === "essay";
                              const val = getTopicTypeLevelStats(row, qType, matrix).levels[level].count;
                              return (
                                <td
                                  key={`${row.id}-${qType}-${level}`}
                                  className="border border-paper-300 p-1 text-center"
                                >
                                  <input
                                    {...matrixFieldProps(validation.issues, matrixFields.count(idx, qType, level))}
                                    type="number"
                                    min={0}
                                    max={50}
                                    readOnly={detailed}
                                    aria-label={`${row.topic} ${QUESTION_TYPE_LABELS[qType].short} ${levelLabels[level].short}`}
                                    title={matrixFieldProps(validation.issues, matrixFields.count(idx, qType, level)).title ?? (detailed ? "Sửa tại Chi tiết câu Đúng/Sai và Tự luận bên dưới" : "Nhập số câu")}
                                    value={val === 0 ? "" : val}
                                    placeholder="0"
                                    onChange={(e) =>
                                      handleCountChange(
                                        row.id,
                                        qType,
                                        level,
                                        e.target.value
                                      )
                                    }
                                    className={`w-11 rounded border px-1 py-1 text-center text-xs outline-none focus:border-chalk-500 ${matrixFieldClassName} ${
                                      val > 0
                                        ? "border-chalk-200 bg-chalk-50"
                                        : "border-paper-300 bg-paper-100 opacity-65"
                                    }`}
                                  />
                                  <MatrixFieldError issues={validation.issues} fieldId={matrixFields.count(idx, qType, level)} />
                                </td>
                              );
                            })
                          )}
                          {COGNITIVE_LEVELS.map((level) => (
                            <td
                              key={`${row.id}-sum-${level}`}
                              className="border border-paper-300 bg-paper-50/70 px-1.5 py-2 text-center font-semibold text-slate-800"
                            >
                              {rowSummary.levels[level].count}
                            </td>
                          ))}
                          <td className="border border-paper-300 px-2 py-2 text-center font-bold text-chalk-700">
                            <div>{rowSummary.percent}%</div>
                            <div className="text-[10px] font-normal text-slate-500">
                              {formatScoreVi(rowSummary.totalPoints)}đ
                            </div>
                          </td>
                          <td className="border border-paper-300 px-1 py-2 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveTopic(row.id)}
                              title="Xóa chủ đề"
                              className="min-h-9 min-w-9 rounded-sm p-1 text-slate-500 transition hover:bg-red-50 hover:text-red-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>

                  <tfoot>
                    <tr className="bg-paper-100 font-semibold text-slate-700">
                      <td
                        colSpan={3}
                        className="border border-slate-300 px-3 py-2 text-right"
                      >
                        Tổng số câu
                      </td>
                      {activeTypes.flatMap((qType) =>
                        COGNITIVE_LEVELS.map((level) => {
                          const colSum = summary.byTypeAndLevel[qType][level].count;
                          return (
                            <td
                              key={`sum-${qType}-${level}`}
                              className="border border-slate-300 px-1 py-2 text-center"
                            >
                              {colSum}
                            </td>
                          );
                        })
                      )}
                      {COGNITIVE_LEVELS.map((level) => (
                        <td
                          key={`sum-lvl-${level}`}
                          className="border border-slate-300 bg-chalk-50 px-1 py-2 text-center font-bold text-chalk-900"
                        >
                          {summary.byLevel[level].count}
                        </td>
                      ))}
                      <td className="border border-slate-300 bg-chalk-100 px-2 py-2 text-center font-bold text-chalk-900">
                        {summary.totalQuestions} câu
                      </td>
                      <td className="border border-slate-300" />
                    </tr>

                    <tr className="bg-paper-50 font-semibold text-slate-800">
                      <td
                        colSpan={3}
                        className="border border-slate-300 px-3 py-2 text-right"
                      >
                        Tổng số điểm
                      </td>
                      {activeTypes.map((qType) => (
                        <td
                          key={`pts-${qType}`}
                          colSpan={3}
                          className="border border-slate-300 px-2 py-2 text-center text-chalk-700"
                        >
                          {formatScoreVi(summary.byType[qType].points)}
                        </td>
                      ))}
                      {COGNITIVE_LEVELS.map((level) => (
                        <td
                          key={`pts-lvl-${level}`}
                          className="border border-slate-300 bg-paper-100 px-1 py-2 text-center font-bold text-slate-800"
                        >
                          {formatScoreVi(summary.byLevel[level].points)}
                        </td>
                      ))}
                      <td
                        className={`border border-slate-300 px-2 py-2 text-center font-bold ${
                          summary.isExactTen
                            ? "bg-chalk-100 text-chalk-800"
                            : "bg-paper-200 text-slate-700"
                        }`}
                      >
                        {formatScoreVi(summary.totalPoints)}
                      </td>
                      <td className="border border-slate-300" />
                    </tr>

                    <tr className="bg-paper-50 font-semibold text-slate-800">
                      <td
                        colSpan={3}
                        className="border border-slate-300 px-3 py-2 text-right"
                      >
                        Tỉ lệ %
                      </td>
                      {activeTypes.map((qType) => (
                        <td
                          key={`pct-${qType}`}
                          colSpan={3}
                          className="border border-slate-300 px-2 py-2 text-center text-slate-700"
                        >
                          {summary.byType[qType].percent}%
                        </td>
                      ))}
                      {COGNITIVE_LEVELS.map((level) => (
                        <td
                          key={`pct-lvl-${level}`}
                          className="border border-slate-300 bg-paper-100 px-1 py-2 text-center font-bold text-slate-800"
                        >
                          {summary.byLevel[level].percent}%
                        </td>
                      ))}
                      <td className="border border-slate-300 bg-chalk-50 px-2 py-2 text-center font-bold text-chalk-900">
                        {summary.totalPoints > 0 ? "100%" : "0%"}
                      </td>
                      <td className="border border-slate-300" />
                    </tr>
                  </tfoot>
                </table>
              );
            })()}
          </div>
        </section>
      ) : (
        <MatrixSpecification config={matrix} onChange={setMatrix} issues={validation.issues} />
      )}
      <MatrixQuestionDetails config={matrix} onChange={setMatrix} issues={validation.issues} />
      </>}

      {showExportPrompt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="export-missing-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4 backdrop-blur-[1px]"
        >
          <div className="bento-card w-full max-w-lg space-y-4 p-6 shadow-xl">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                <AlertCircle className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h2
                  id="export-missing-title"
                  className="text-base font-bold text-zinc-900"
                >
                  Hồ sơ còn {validation.issues.length} mục chưa điền đầy đủ
                </h2>
                <p className="mt-1 text-xs leading-5 text-zinc-600">
                  File Word tải về sẽ giữ <strong>sạch 100% đúng mẫu Bộ GD&amp;ĐT</strong> (không in dòng cảnh báo hay chữ cam vào tài liệu). Các ô chưa điền sẽ để trống để thầy cô gõ tiếp trực tiếp trên Word, hoặc bổ sung ngay trên web trước khi xuất.
                </p>
              </div>
            </div>

            <ul className="max-h-52 space-y-1.5 overflow-y-auto rounded-xl border border-zinc-200/80 bg-[#f7f8fa] p-3 text-xs text-zinc-700">
              {validation.issues.slice(0, 6).map((issue) => (
                <li key={issue.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setShowExportPrompt(false);
                      handleNavigateIssue(issue);
                    }}
                    className="w-full rounded-lg px-2 py-1.5 text-left transition hover:bg-white hover:text-teal-800"
                  >
                    <span className="font-semibold text-zinc-900">• {issue.message}</span>
                    <span className="mt-0.5 block text-[11px] text-zinc-500">
                      {issue.location} → Bấm để điền ngay
                    </span>
                  </button>
                </li>
              ))}
              {validation.issues.length > 6 && (
                <li className="px-2 pt-1 text-[11px] font-medium text-zinc-500">
                  … và còn {validation.issues.length - 6} mục khác trong danh sách rà soát bên dưới.
                </li>
              )}
            </ul>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowExportPrompt(false)}
                className="desk-button text-xs"
              >
                Đóng
              </button>
              {validation.issues[0] && (
                <button
                  type="button"
                  onClick={() => {
                    const firstIssue = validation.issues[0];
                    setShowExportPrompt(false);
                    if (firstIssue) handleNavigateIssue(firstIssue);
                  }}
                  className="desk-button desk-button-primary text-xs"
                >
                  Bổ sung ngay trên web
                </button>
              )}
              <button
                type="button"
                disabled={exportingDocx}
                onClick={() => {
                  setShowExportPrompt(false);
                  void handleExportDocx(true);
                }}
                className="desk-button desk-button-export text-xs"
              >
                <FileDown className="h-4 w-4" />
                Vẫn tải Word sạch (để trống ô thiếu)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

