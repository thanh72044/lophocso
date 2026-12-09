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
  getQuestionItemLabel,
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
import { STANDARD_SUBJECTS } from "@/lib/constants/subjects";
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
  TableProperties,
  Trash2,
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
}

export function MatrixBuilder({
  userId,
  schoolName,
  teacherName,
  isPro,
  initialExam,
  initialView,
  copiedFromTitle,
}: MatrixBuilderProps) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [examId, setExamId] = useState<string | null>(initialExam?.id ?? null);
  const [title, setTitle] = useState(initialExam?.title ?? "");
  const [subject, setSubject] = useState(initialExam?.subject ?? "");
  const [grade, setGrade] = useState(initialExam?.grade ?? "");
  const [durationMinutes, setDurationMinutes] = useState<number>(
    initialExam?.duration_minutes ?? 45
  );
  const [matrix, setMatrixState] = useState<ExamMatrixConfig>(
    () => initialExam?.matrix ?? createPresetMatrix("cv7991")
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
  const [exportingDocx, setExportingDocx] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [navigationTarget, setNavigationTarget] = useState<MatrixValidationIssue["target"] | null>(null);

  // Effect chạy sau khi tab đích đã mount; không dùng timeout đoán thời gian render.
  useEffect(() => {
    if (navigationTarget) focusMatrixField(navigationTarget.fieldId);
  }, [navigationTarget]);

  function handleNavigateIssue(issue: MatrixValidationIssue) {
    const field = issue.target.fieldId;
    const quickFields: string[] = [matrixFields.title, matrixFields.subject, matrixFields.grade, matrixFields.duration, matrixFields.period, matrixFields.guidance, matrixFields.trueFalseScoring, matrixFields.templateReview];
    const profile = normalizeDocumentProfile(matrix.documentProfile, matrix.standard);
    const hiddenInQuick = (field === matrixFields.guidance && !profile.sections.guidance) || (field.includes("-requirement-") && !profile.sections.specification);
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

  async function handleSaveExam(status: "draft" | "reviewed" = "draft") {
    setErrorMsg(null);
    setSuccessMsg(null);

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setErrorMsg("Vui lòng nhập tên đề kiểm tra.");
      return;
    }
    if (status === "reviewed" && !validation.canFinalize) {
      setErrorMsg("Chưa thể hoàn thiện: " + validation.errors.join(" "));
      return;
    }

    setSaving(true);
    try {
      const payload = {
        user_id: userId,
        title: trimmedTitle,
        subject: subject.trim() || null,
        grade: grade.trim() || null,
        standard_type: matrix.standard,
        duration_minutes: Number.isFinite(durationMinutes) ? Math.max(5, Math.floor(durationMinutes)) : 45,
        total_points: summary.totalPoints,
        matrix_json: { ...matrix, reviewStatus: status },
        updated_at: new Date().toISOString(),
      };

      if (examId) {
        const { error } = await supabase
          .from("exams")
          .update(payload)
          .eq("id", examId);

        if (error) {
          setErrorMsg("Không lưu được ma trận: " + error.message);
          return;
        }
        setMatrixState((prev) => ({ ...prev, reviewStatus: status }));
        setSuccessMsg(status === "reviewed" ? "Đã lưu ma trận đã kiểm tra cấu hình. Vẫn cần duyệt chuyên môn." : "Đã lưu bản nháp ma trận.");
        router.refresh();
      } else {
        const { data, error } = await supabase
          .from("exams")
          .insert(payload)
          .select("id")
          .single();

        if (error) {
          setErrorMsg("Không tạo được đề thi mới: " + error.message);
          return;
        }

        const createdId = (data as { id: string }).id;
        setExamId(createdId);
        setMatrixState((prev) => ({ ...prev, reviewStatus: status }));
        setSuccessMsg(status === "reviewed" ? "Đã lưu ma trận đã kiểm tra cấu hình." : "Đã lưu bản nháp ma trận mới.");
        router.replace(`/exams/matrix?examId=${createdId}`);
        router.refresh();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Không lưu được ma trận.");
    } finally {
      setSaving(false);
    }
  }

  async function handleExportDocx(draft = false) {
    setErrorMsg(null);
    setExportingDocx(true);
    try {
      const blob = await buildMatrixDocxBlob(matrix, {
        title: title.trim() || "Đề kiểm tra",
        subject: subject.trim(),
        grade: grade.trim(),
        schoolName,
        teacherName,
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
      a.download = `${draft ? "Ban_nhap_" : ""}Ma_tran_Dac_ta_${safeName}.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setSuccessMsg(draft ? "Đã xuất bản nháp Word, có đánh dấu nội dung chưa hoàn thiện." : "Đã xuất Word sau kiểm tra cấu hình. Giáo viên cần duyệt chuyên môn.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Lỗi tạo file Word";
      setErrorMsg("Không xuất được file Word: " + msg);
    } finally {
      setExportingDocx(false);
    }
  }

  function applyDraft(draft: MatrixDraft) {
    setTitle(draft.title);
    setSubject(draft.subject);
    setGrade(draft.grade);
    setDurationMinutes(draft.durationMinutes);
    setMatrixState(draft.matrix);
    setSuccessMsg(null);
    setErrorMsg(null);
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

  if (view === "start") return <MatrixStart onAdvanced={() => setView("advanced")} onStart={(draft) => {
    let profile: DocumentProfile | null = null;
    try { profile = loadDefaultDocumentProfile(window.localStorage, userId, draft.matrix.standard); } catch { /* Dùng khung gốc khi bộ nhớ trình duyệt bị chặn. */ }
    applyDraft(profile ? { ...draft, matrix: { ...draft.matrix, documentProfile: profile } } : draft);
    setEditingForm(false);
    setView("quick");
  }} />;

  return (
    <div className="space-y-5">
      {/* Header hành động */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {view === "quick" ? "Điền Ma trận & Bản đặc tả" : "Dựng Ma trận & Bản Đặc tả Đề thi"}
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Lập ma trận, kiểm tra cấu hình và xuất Word bằng code thuần, không tốn lượt AI.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/exams"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            <ArrowLeft className="h-4 w-4" />
            Danh sách đề thi
          </Link>

          <button
            type="button"
            disabled={exportingDocx}
            onClick={() => handleExportDocx(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
          >
            {exportingDocx ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileDown className="h-4 w-4" />
            )}
            Word bản nháp
          </button>

          {view === "advanced" && <button type="button" disabled={exportingDocx || !validation.canFinalize} onClick={() => handleExportDocx(false)} title={validation.canFinalize ? "Xuất sau kiểm tra cấu hình; vẫn cần duyệt chuyên môn" : "Bổ sung các mục cần sửa bên dưới trước khi xuất"} className="rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 disabled:opacity-50">Xuất Word đã kiểm tra</button>}

          <button
            type="button"
            disabled={saving}
            onClick={() => handleSaveExam("draft")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            {examId ? "Cập nhật bản nháp" : "Lưu bản nháp"}
          </button>
          {view === "advanced" && <button type="button" disabled={saving || !validation.canFinalize} onClick={() => handleSaveExam("reviewed")} className="rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50">Lưu đã kiểm tra</button>}
        </div>
      </div>

      {copiedFromTitle && !examId && <p role="status" className="rounded-xl border border-indigo-100 bg-indigo-50 p-3 text-sm text-indigo-800">Đang tạo bản sao từ “{copiedFromTitle}”. Chỉ lưu thành bản mới khi thầy cô bấm Lưu; bản gốc không thay đổi. Hiện sao chép hồ sơ ma trận, không sao chép câu hỏi/đáp án.</p>}
      <nav aria-label="Chế độ chỉnh sửa" className="flex flex-wrap items-center gap-2">
        <button type="button" aria-pressed={view === "quick"} onClick={() => setView("quick")} className={`rounded-xl px-4 py-2 text-sm font-semibold ${view === "quick" ? "bg-slate-900 text-white" : "border border-slate-200 bg-white text-slate-600"}`}>Điền nội dung</button>
        <button type="button" aria-expanded={editingForm} aria-controls="document-form-settings" onClick={() => setEditingForm(!editingForm)} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-indigo-700">Sửa biểu mẫu</button>
        <button type="button" aria-pressed={view === "advanced"} onClick={() => setView("advanced")} className={`rounded-xl px-4 py-2 text-sm font-semibold ${view === "advanced" ? "bg-slate-900 text-white" : "border border-slate-200 bg-white text-slate-600"}`}>Chỉnh nâng cao</button>
        <button type="button" onClick={() => { if (!window.confirm("Mở màn chọn mẫu mới? Thay đổi chưa lưu sẽ không được giữ.")) return; setExamId(null); setView("start"); router.replace("/exams/matrix"); }} className="ml-auto text-xs font-semibold text-indigo-700">Chọn mẫu khác</button>
      </nav>
      {editingForm && <div id="document-form-settings"><DocumentFormSettings profile={matrix.documentProfile ?? createDocumentProfile(matrix.standard)} standard={matrix.standard} onChange={changeDocumentProfile} onSaveDefault={saveDefaultForm} onLoadDefault={loadDefaultForm} /></div>}

      {errorMsg && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {view === "quick" ? <>
        <MatrixQuickEditor draft={{ title, subject, grade, durationMinutes, matrix }} schoolName={schoolName} teacherName={teacherName} issues={validation.issues} onChange={applyDraft} onAdvanced={() => setView("advanced")} />
        <MatrixValidationSummary validation={validation} onNavigate={handleNavigateIssue} />
        <details className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-700"><summary className="cursor-pointer font-semibold">Hoàn thiện & lưu/xuất đã kiểm tra</summary><p className="mt-3 text-xs text-slate-500">Chỉ bật khi các mục kiểm tra cấu hình đã đủ; vẫn cần duyệt chuyên môn và hướng dẫn của đơn vị.</p><div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={saving || !validation.canFinalize} onClick={() => handleSaveExam("reviewed")} className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">Lưu đã kiểm tra</button><button type="button" disabled={exportingDocx || !validation.canFinalize} onClick={() => handleExportDocx(false)} className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">Xuất Word đã kiểm tra</button></div></details>
      </> : <>
      {/* Thông tin đề thi & chọn chuẩn */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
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
              className={`w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 ${matrixFieldClassName}`}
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
              className={`w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 ${matrixFieldClassName}`}
            >
              <option value="">Chọn môn học</option>
              {subject && !STANDARD_SUBJECTS.includes(subject) && (
                <option value={subject}>{subject}</option>
              )}
              {STANDARD_SUBJECTS.map((subj) => (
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
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Khối lớp
            </label>
            <select
              {...matrixFieldProps(validation.issues, matrixFields.grade)}
              value={grade}
              data-empty={!grade}
              onChange={(e) => { setGrade(e.target.value); markMetadataChanged(); }}
              className={`w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 ${matrixFieldClassName}`}
            >
              <option value="">Chọn khối lớp</option>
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
            </select>
            <MatrixFieldError issues={validation.issues} fieldId={matrixFields.grade} />
          </div>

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
              className={`w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 ${matrixFieldClassName}`}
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
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                matrix.standard === "cv7991"
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              THCS / THPT (Công văn 7991)
            </button>
            <button
              type="button"
              onClick={() => handleSwitchStandard("tt27")}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                matrix.standard === "tt27"
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              Tiểu học (Thông tư 27)
            </button>
            <button
              type="button"
              onClick={handleApplyPreset}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Nạp mẫu tham khảo 10 điểm
            </button>
          </div>

          <div {...matrixFieldProps(validation.issues, matrixFields.questionTypes)} tabIndex={-1} className={`flex flex-wrap items-center gap-2 rounded-xl border border-transparent p-1 text-xs focus:outline-2 focus:outline-indigo-500 ${matrixFieldClassName}`}>
            <span className="font-semibold text-slate-600">
              Dạng câu &amp; điểm mặc định (câu mới):
            </span>
            {QUESTION_TYPES.map((qType) => {
              const isChecked = activeTypes.includes(qType);
              return (
                <div
                  key={qType}
                  className={`inline-flex items-center gap-2 rounded-xl border px-2.5 py-1.5 transition ${
                    isChecked
                      ? "border-indigo-200 bg-indigo-50/60"
                      : "border-slate-200 bg-slate-50 opacity-65"
                  }`}
                >
                  <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-800">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={(e) =>
                        handleToggleQuestionType(qType, e.target.checked)
                      }
                      className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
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
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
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
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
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
          <div className="flex rounded-xl bg-white p-1 text-xs font-semibold shadow-2xs">
            <button
              type="button"
              onClick={() => setActiveTab("matrix")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                activeTab === "matrix"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 hover:text-slate-900"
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
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 hover:text-slate-900"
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
        <section {...matrixFieldProps(validation.issues, matrixFields.table)} tabIndex={-1} className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-xs focus:outline-2 focus:outline-indigo-500 ${matrixFieldClassName}`}>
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
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm Chủ đề / Bài học
            </button>
          </div>

          <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-[11px] text-slate-600">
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
            <table
              className={`w-full border-collapse text-xs ${
                activeTypes.length >= 4
                  ? "min-w-[1140px]"
                  : activeTypes.length === 3
                    ? "min-w-[920px]"
                    : "min-w-[680px]"
              }`}
            >
              <thead>
                <tr className="bg-slate-100 text-slate-700">
                  <th
                    rowSpan={2}
                    className="w-8 border border-slate-300 px-2 py-2 text-center"
                  >
                    TT
                  </th>
                  <th
                    rowSpan={2}
                    className="min-w-[210px] border border-slate-300 px-3 py-2 text-left"
                  >
                    Chủ đề / Nội dung kiến thức
                  </th>
                  {activeTypes.map((qType) => (
                    <th
                      key={qType}
                      colSpan={3}
                      className="border border-slate-300 px-2 py-1.5 text-center"
                    >
                      <div>{QUESTION_TYPE_LABELS[qType].short}</div>
                      <div className="text-[10px] font-normal text-slate-500">
                        {qType === "essay" || qType === "true_false_4" ? `Số ${getQuestionItemLabel(qType)} — điểm riêng từng câu` : `${formatScoreVi(matrix.pointsPerQuestion[qType])} điểm/câu`}
                      </div>
                    </th>
                  ))}
                  <th
                    rowSpan={2}
                    className="w-16 border border-slate-300 px-2 py-2 text-center"
                  >
                    Tổng câu
                  </th>
                  <th
                    rowSpan={2}
                    className="w-20 border border-slate-300 px-2 py-2 text-center"
                  >
                    Tổng điểm
                  </th>
                  <th
                    rowSpan={2}
                    className="w-10 border border-slate-300 px-1 py-2 text-center"
                  >
                    Xóa
                  </th>
                </tr>
                <tr className="bg-slate-50 text-[11px] text-slate-600">
                  {activeTypes.flatMap((qType) =>
                    COGNITIVE_LEVELS.map((level) => (
                      <th
                        key={`${qType}-${level}`}
                        title={`${getCognitiveSelectLabels(matrix.standard)[level]}: ${levelDescriptions[level]}`}
                        className="w-16 border border-slate-300 px-1 py-1.5 text-center leading-tight font-semibold"
                      >
                        {levelLabels[level].short}
                      </th>
                    ))
                  )}
                </tr>
              </thead>

              <tbody>
                {matrix.topics.map((row, idx) => {
                  const rowTotal = summary.topicTotals[row.id] ?? {
                    count: 0,
                    points: 0,
                  };
                  return (
                    <tr key={row.id} className="hover:bg-slate-50/70">
                      <td className="border border-slate-200 px-2 py-2 text-center font-medium text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="border border-slate-200 p-1.5">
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
                          placeholder={`Nhập tên chủ đề ${idx + 1}...`}
                          className={`w-full rounded-lg border border-transparent px-2 py-1 text-xs font-medium text-slate-900 outline-none focus:border-indigo-300 focus:bg-white ${matrixFieldClassName}`}
                        />
                        <MatrixFieldError issues={validation.issues} fieldId={matrixFields.topicName(idx)} />
                      </td>
                      {activeTypes.flatMap((qType) =>
                        COGNITIVE_LEVELS.map((level) => {
                          const detailed = qType === "true_false_4" || qType === "essay";
                          const val = getTopicTypeLevelStats(row, qType, matrix).levels[level].count;
                          return (
                            <td
                              key={`${row.id}-${qType}-${level}`}
                              className="border border-slate-200 p-1 text-center"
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
                                className={`w-11 rounded border px-1 py-1 text-center text-xs outline-none focus:border-indigo-500 ${matrixFieldClassName} ${
                                  val > 0
                                    ? "border-indigo-200 bg-indigo-50/60 font-bold text-indigo-800"
                                    : "border-slate-200 bg-white text-slate-500"
                                }`}
                              />
                              <MatrixFieldError issues={validation.issues} fieldId={matrixFields.count(idx, qType, level)} />
                            </td>
                          );
                        })
                      )}
                      <td className="border border-slate-200 px-2 py-2 text-center font-bold text-slate-800">
                        {rowTotal.count}
                      </td>
                      <td className="border border-slate-200 px-2 py-2 text-center font-bold text-indigo-700">
                        {formatScoreVi(rowTotal.points)}
                      </td>
                      <td className="border border-slate-200 px-1 py-2 text-center">
                        <button
                          type="button"
                          onClick={() => handleRemoveTopic(row.id)}
                          title="Xóa chủ đề"
                          className="rounded p-1 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>

              <tfoot>
                <tr className="bg-slate-100 font-bold text-slate-800">
                  <td
                    colSpan={2}
                    className="border border-slate-300 px-3 py-2 text-right"
                  >
                    Tổng đơn vị đánh giá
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
                  <td className="border border-slate-300 bg-indigo-100 px-2 py-2 text-center text-indigo-900">
                    {summary.totalQuestions}
                  </td>
                  <td colSpan={2} className="border border-slate-300" />
                </tr>

                <tr className="bg-slate-50 font-semibold text-slate-800">
                  <td
                    colSpan={2}
                    className="border border-slate-300 px-3 py-2 text-right"
                  >
                    Tổng điểm &amp; Tỷ lệ từng phần
                  </td>
                  {activeTypes.map((qType) => (
                    <td
                      key={`pts-${qType}`}
                      colSpan={3}
                      className="border border-slate-300 px-2 py-2 text-center text-indigo-700"
                    >
                      {formatScoreVi(summary.byType[qType].points)} điểm (
                      {summary.byType[qType].percent}%)
                    </td>
                  ))}
                  <td className="border border-slate-300 px-2 py-2 text-center">
                    {summary.totalPoints > 0 ? "100%" : "0%"}
                  </td>
                  <td
                    className={`border border-slate-300 px-2 py-2 text-center font-bold ${
                      summary.isExactTen
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {formatScoreVi(summary.totalPoints)}
                  </td>
                  <td className="border border-slate-300" />
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      ) : (
        <MatrixSpecification config={matrix} onChange={setMatrix} issues={validation.issues} />
      )}
      <MatrixQuestionDetails config={matrix} onChange={setMatrix} issues={validation.issues} />
      </>}
    </div>
  );
}

