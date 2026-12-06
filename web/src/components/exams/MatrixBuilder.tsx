"use client";

import { useMemo, useState } from "react";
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
  type CognitiveLevel,
  type ExamMatrixConfig,
  type QuestionType,
  type StandardType,
} from "@/lib/exams/matrix";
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
  id: string;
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
}

export function MatrixBuilder({
  userId,
  schoolName,
  teacherName,
  isPro,
  initialExam,
}: MatrixBuilderProps) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [examId, setExamId] = useState<string | null>(initialExam?.id ?? null);
  const [title, setTitle] = useState(
    initialExam?.title ?? "Kiểm tra Giữa kỳ I"
  );
  const [subject, setSubject] = useState(initialExam?.subject ?? "Toán");
  const [grade, setGrade] = useState(initialExam?.grade ?? "Lớp 8");
  const [durationMinutes, setDurationMinutes] = useState<number>(
    initialExam?.duration_minutes ?? 45
  );
  const [matrix, setMatrix] = useState<ExamMatrixConfig>(
    () => initialExam?.matrix ?? createPresetMatrix("cv7991")
  );

  const [activeTab, setActiveTab] = useState<"matrix" | "spec">("matrix");
  const [saving, setSaving] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const summary = useMemo(() => calculateMatrixSummary(matrix), [matrix]);
  const activeTypes = useMemo(() => getActiveQuestionTypes(matrix), [matrix]);
  const levelLabels = useMemo(
    () => getCognitiveLabels(matrix.standard),
    [matrix.standard]
  );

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
      `Chuyển sang mẫu ${nextStandard === "tt27" ? "Tiểu học (Thông tư 27)" : "THCS/THPT (Công văn 7991)"} và nạp khung điểm chuẩn 10,00?`
    );
    if (!ok) {
      setMatrix((prev) => ({ ...prev, standard: nextStandard }));
      return;
    }
    setMatrix(createPresetMatrix(nextStandard));
    setDurationMinutes(nextStandard === "tt27" ? 40 : 45);
    setSuccessMsg("Đã áp dụng khung mẫu chuẩn 10,00 điểm.");
    setErrorMsg(null);
  }

  function handleApplyPreset() {
    setMatrix(createPresetMatrix(matrix.standard));
    setSuccessMsg(
      `Đã nạp lại khung mẫu ${matrix.standard === "tt27" ? "Thông tư 27" : "Công văn 7991"} tròn 10,00 điểm.`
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
    field: "topic" | "requirement",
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
    const nextIndex = matrix.topics.length + 1;
    const newId = `topic-${Date.now()}-${nextIndex}`;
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

  async function handleSaveExam() {
    setErrorMsg(null);
    setSuccessMsg(null);

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setErrorMsg("Vui lòng nhập tên đề kiểm tra.");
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
        duration_minutes: Math.max(5, Math.floor(Number(durationMinutes) || 45)),
        total_points: summary.totalPoints,
        matrix_json: matrix,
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
        setSuccessMsg("Đã cập nhật Ma trận & Bản Đặc tả lên hệ thống.");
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
        setSuccessMsg("Đã lưu Ma trận & Đề thi mới thành công!");
        router.replace(`/exams/matrix?examId=${createdId}`);
        router.refresh();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleExportDocx() {
    setErrorMsg(null);
    setExportingDocx(true);
    try {
      const blob = await buildMatrixDocxBlob(matrix, {
        title: title.trim() || "Đề kiểm tra",
        subject: subject.trim(),
        grade: grade.trim(),
        schoolName,
        teacherName,
        durationMinutes: Math.max(5, Math.floor(Number(durationMinutes) || 45)),
        isPro,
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
      setSuccessMsg("Đã xuất file Word Ma trận & Bản Đặc tả (.docx).");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Lỗi tạo file Word";
      setErrorMsg("Không xuất được file Word: " + msg);
    } finally {
      setExportingDocx(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header hành động */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Dựng Ma trận &amp; Bản Đặc tả Đề thi
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Tính toán tự động tròn 10,00 điểm theo Công văn 7991 / Thông tư 27
            (100% miễn phí, không tốn lượt AI).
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
            onClick={handleExportDocx}
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
          >
            {exportingDocx ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileDown className="h-4 w-4" />
            )}
            Tải Ma trận (.docx)
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={handleSaveExam}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            {examId ? "Cập nhật Ma trận" : "Lưu Ma trận mới"}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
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
              id="exam-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Kiểm tra Giữa kỳ I - Toán 8"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          <div>
            <label
              htmlFor="exam-subject"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Môn học
            </label>
            <select
              id="exam-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500"
            >
              <option value="">-- Chọn môn --</option>
              {subject && !STANDARD_SUBJECTS.includes(subject) && (
                <option value={subject}>{subject}</option>
              )}
              {STANDARD_SUBJECTS.map((subj) => (
                <option key={subj} value={subj}>
                  {subj}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="exam-grade"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Khối lớp
            </label>
            <select
              id="exam-grade"
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500"
            >
              <option value="">-- Chọn khối --</option>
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
          </div>

          <div>
            <label
              htmlFor="exam-duration"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Thời gian (phút)
            </label>
            <input
              id="exam-duration"
              type="number"
              min={5}
              max={180}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value) || 45)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        {/* Chọn chuẩn CV 7991 / TT 27 + Cấu hình điểm mỗi câu */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-600">
              Mẫu chuẩn:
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
              Nạp mẫu chuẩn 10 điểm
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-slate-600">
              Chọn dạng câu &amp; Điểm/câu:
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
                    <input
                      type="number"
                      step="0.05"
                      min="0"
                      max="10"
                      aria-label={`Điểm mỗi câu ${QUESTION_TYPE_LABELS[qType].short}`}
                      value={matrix.pointsPerQuestion[qType]}
                      onChange={(e) =>
                        handlePointPerQuestionChange(qType, e.target.value)
                      }
                      className="w-14 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-center text-xs font-semibold text-slate-900"
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Thanh tổng kết điểm tròn 10,00 + tỷ lệ % */}
      <section
        className={`rounded-2xl border p-4 shadow-xs ${
          summary.isExactTen
            ? "border-emerald-300 bg-emerald-50/70"
            : "border-red-300 bg-red-50/80"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            {summary.isExactTen ? (
              <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="h-6 w-6 shrink-0 text-red-600" />
            )}
            <div>
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-sm font-bold text-slate-900">
                  Tổng điểm toàn đề:{" "}
                  <span
                    className={
                      summary.isExactTen
                        ? "text-lg text-emerald-700"
                        : "text-lg text-red-700"
                    }
                  >
                    {formatScoreVi(summary.totalPoints)} / 10,00 điểm
                  </span>
                </span>
                {!summary.isExactTen && (
                  <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700">
                    {summary.deltaFromTen > 0
                      ? `Đang thừa +${formatScoreVi(summary.deltaFromTen)} điểm`
                      : `Đang thiếu ${formatScoreVi(Math.abs(summary.deltaFromTen))} điểm`}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600">
                Tổng cộng <strong>{summary.totalQuestions} câu hỏi</strong> •{" "}
                {COGNITIVE_LEVELS.map(
                  (lvl) =>
                    `${levelLabels[lvl].full}: ${summary.byLevel[lvl].percent}% (${formatScoreVi(summary.byLevel[lvl].points)} điểm)`
                ).join(" • ")}
              </p>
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
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Nhập số câu hỏi theo từng Chủ đề &amp; Mức độ nhận thức
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                Nhập <strong>SỐ CÂU HỎI</strong> (1, 2, 3...) vào từng ô bên
                dưới — hệ thống tự nhân với điểm/câu để cộng tròn 10,00 điểm.
              </p>
            </div>
            <button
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
              Câu hỏi dễ, nhớ kiến thức cơ bản
            </span>
            <span>
              <strong className="text-slate-800">
                {levelLabels.thong_hieu.short}:
              </strong>{" "}
              Mức trung bình, hiểu và giải thích được
            </span>
            <span>
              <strong className="text-slate-800">
                {levelLabels.van_dung.short}:
              </strong>{" "}
              Câu nâng cao, tổng hợp hoặc gắn thực tế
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
                        {formatScoreVi(matrix.pointsPerQuestion[qType])} điểm/câu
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
                        title={levelLabels[level].full}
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
                          className="w-full rounded-lg border border-transparent px-2 py-1 text-xs font-medium text-slate-900 outline-none focus:border-indigo-300 focus:bg-white"
                        />
                      </td>
                      {activeTypes.flatMap((qType) =>
                        COGNITIVE_LEVELS.map((level) => {
                          const val = row.counts[qType][level];
                          return (
                            <td
                              key={`${row.id}-${qType}-${level}`}
                              className="border border-slate-200 p-1 text-center"
                            >
                              <input
                                type="number"
                                min={0}
                                max={50}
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
                                className={`w-11 rounded border px-1 py-1 text-center text-xs outline-none focus:border-indigo-500 ${
                                  val > 0
                                    ? "border-indigo-200 bg-indigo-50/60 font-bold text-indigo-800"
                                    : "border-slate-200 bg-white text-slate-500"
                                }`}
                              />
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
                    Tổng số câu
                  </td>
                  {activeTypes.flatMap((qType) =>
                    COGNITIVE_LEVELS.map((level) => {
                      const colSum = matrix.topics.reduce(
                        (acc, row) => acc + (row.counts[qType][level] || 0),
                        0
                      );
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
                    100%
                  </td>
                  <td
                    className={`border border-slate-300 px-2 py-2 text-center font-bold ${
                      summary.isExactTen
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-red-100 text-red-700"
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
        /* TAB 2: BẢN ĐẶC TẢ TỰ ĐỘNG */
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Bản Đặc tả Đề kiểm tra (tự động tổng hợp từ Ma trận)
              </h2>
              <p className="text-xs text-slate-500">
                Điền thêm &ldquo;Yêu cầu cần đạt&rdquo; cho từng chủ đề nếu bạn
                muốn xuất kèm trong file Word nộp Tổ chuyên môn.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-700">
                  <th className="w-10 border border-slate-300 px-2 py-2 text-center">
                    TT
                  </th>
                  <th className="w-60 border border-slate-300 px-3 py-2 text-left">
                    Chủ đề / Nội dung
                  </th>
                  <th className="border border-slate-300 px-3 py-2 text-left">
                    Yêu cầu cần đạt / Mô tả kiến thức
                  </th>
                  <th className="w-72 border border-slate-300 px-3 py-2 text-left">
                    Số lượng câu hỏi theo mức độ
                  </th>
                </tr>
              </thead>
              <tbody>
                {matrix.topics.map((row, idx) => {
                  const breakdown = activeTypes.map((qType) => {
                    const lvlParts = COGNITIVE_LEVELS.map((lvl) => {
                      const c = row.counts[qType][lvl] || 0;
                      return c > 0 ? `${c} ${levelLabels[lvl].short}` : null;
                    }).filter(Boolean);
                    if (lvlParts.length === 0) return null;
                    return `${QUESTION_TYPE_LABELS[qType].short}: ${lvlParts.join(", ")}`;
                  }).filter(Boolean);

                  return (
                    <tr key={row.id} className="align-top">
                      <td className="border border-slate-200 px-2 py-2.5 text-center font-medium text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="border border-slate-200 px-3 py-2.5 font-semibold text-slate-900">
                        {row.topic || `Chủ đề ${idx + 1}`}
                      </td>
                      <td className="border border-slate-200 p-2">
                        <textarea
                          rows={2}
                          value={row.requirement}
                          onChange={(e) =>
                            handleTopicFieldChange(
                              row.id,
                              "requirement",
                              e.target.value
                            )
                          }
                          placeholder="Nhập yêu cầu cần đạt theo chương trình GDPT 2018..."
                          className="w-full rounded-lg border border-slate-200 p-2 text-xs text-slate-800 outline-none focus:border-indigo-400"
                        />
                      </td>
                      <td className="border border-slate-200 px-3 py-2.5 text-slate-700">
                        {breakdown.length > 0 ? (
                          <ul className="space-y-1">
                            {breakdown.map((line) => (
                              <li key={line}>• {line}</li>
                            ))}
                          </ul>
                        ) : (
                          <span className="text-slate-400">Chưa có câu hỏi</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

