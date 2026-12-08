import {
  COGNITIVE_LEVELS,
  calculateMatrixSummary,
  getActiveQuestionTypes,
  getCognitiveLabels,
  getQuestionPartLabel,
  getQuestionPlans,
  getTopicTypeLevelStats,
  round2,
  type ExamMatrixConfig,
} from "./matrix";
import { matrixFields } from "./matrixFields";
import { getPrimaryPeriodIssue, getAssessmentNotes } from "./assessmentRules";

export interface MatrixValidationMeta {
  title: string;
  subject: string;
  grade: string;
  durationMinutes: number;
}

export interface MatrixValidationIssue {
  id: string;
  message: string;
  location: string;
  hint: string;
  target: { fieldId: string; tab?: "matrix" | "spec" };
  relatedFieldIds?: string[];
}

/** Kiểm tra cấu hình, không chứng nhận nội dung chuyên môn hay sự tuân thủ văn bản. */
export function validateMatrix(config: ExamMatrixConfig, meta: MatrixValidationMeta) {
  const issues: MatrixValidationIssue[] = [];
  function add(code: string, message: string, location: string, hint: string, fieldId: string, tab?: "matrix" | "spec", relatedFieldIds?: string[]) {
    issues.push({ id: `${fieldId}-${code}`, message, location, hint, target: { fieldId, tab }, relatedFieldIds });
  }
  const warnings: string[] = [];
  const summary = calculateMatrixSummary(config);
  const types = getActiveQuestionTypes(config);
  const labels = getCognitiveLabels(config.standard);
  if (!meta.title.trim()) add("required", "Chưa nhập tên bài kiểm tra.", "Thông tin đề thi → Tên kỳ kiểm tra / Đề thi", "Nhập tên để nhận biết và lưu bản nháp.", matrixFields.title);
  if (!meta.subject.trim()) add("required", "Chưa chọn môn học.", "Thông tin đề thi → Môn học", "Chọn môn của bài kiểm tra.", matrixFields.subject);
  const grade = /^Lớp (\d{1,2})$/.exec(meta.grade.trim());
  const gradeNumber = grade ? Number(grade[1]) : 0;
  if (gradeNumber < 1 || gradeNumber > 12) add("invalid", "Chọn khối lớp 1–12 để kiểm tra cấp học; bài ôn tập khác chỉ xuất bản nháp.", "Thông tin đề thi → Khối lớp", "Chọn đúng lớp 1–5 cho Tiểu học hoặc 6–12 cho THCS/THPT.", matrixFields.grade);
  else if ((config.standard === "tt27") !== (gradeNumber <= 5)) add("standard", "Khối lớp không phù hợp với chế độ Tiểu học / THCS–THPT đang chọn.", "Thông tin đề thi → Khối lớp", config.standard === "tt27" ? "Đang ở chế độ Tiểu học: chọn Lớp 1–5." : "Đang ở chế độ THCS/THPT: chọn Lớp 6–12.", matrixFields.grade);
  if (!Number.isInteger(meta.durationMinutes) || meta.durationMinutes < 5 || meta.durationMinutes > 180) add("invalid", "Thời gian phải là số nguyên từ 5 đến 180 phút; giáo viên đối chiếu thời lượng theo môn.", "Thông tin đề thi → Thời gian (phút)", "Nhập số phút phù hợp với hướng dẫn đang áp dụng.", matrixFields.duration);
  if (!types.length) add("required", "Chưa bật dạng câu hỏi nào.", "Thông tin đề thi → Dạng câu & điểm mặc định", "Tích bật ít nhất một dạng câu hỏi.", matrixFields.questionTypes);
  if (!config.topics.length || summary.totalQuestions === 0) add("empty", "Ma trận cần có nội dung và ít nhất một câu hỏi.", "Bảng Ma trận → Chủ đề / Số câu", "Thêm nội dung, nhập số câu; với Đúng/Sai hoặc tự luận, thêm câu tại phần Chi tiết.", config.topics.length ? matrixFields.table : matrixFields.addTopic, "matrix");
  if (!summary.isExactTen) add("total", "Tổng điểm chưa bằng 10,00.", "Bảng Ma trận → Số câu và điểm phân bổ", `Hiện có ${summary.totalPoints.toFixed(2).replace(".", ",")} điểm. Điều chỉnh số câu hoặc điểm câu/điểm thành phần, không tự ép thay đổi nội dung.`, matrixFields.table, "matrix");
  if (!config.assessmentPeriod || config.assessmentPeriod === "other") add("required", "Chưa chọn thời điểm kiểm tra định kỳ; bài ôn tập có thể lưu/xuất nháp.", "Căn cứ và cấu hình → Thời điểm kiểm tra", "Chọn giữa kỳ/cuối kỳ tương ứng nếu đang lập bài kiểm tra định kỳ.", matrixFields.period);
  if (!config.guidanceReference.trim()) add("required", "Chưa ghi căn cứ/hướng dẫn áp dụng theo môn, khối và thời điểm kiểm tra.", "Căn cứ và cấu hình → Căn cứ / Hướng dẫn áp dụng", "Ghi số văn bản, ngày hoặc hướng dẫn áp dụng của đơn vị.", matrixFields.guidance);
  if (summary.byType.true_false_4.count > 0 && config.trueFalseScoring === "unconfirmed") add("required", "Chưa xác nhận cách chấm Đúng/Sai.", "Căn cứ và cấu hình → Cách chấm Đúng/Sai", "Chọn cộng điểm từng nhận định hoặc lũy tiến theo hướng dẫn đang áp dụng.", matrixFields.trueFalseScoring);
  if (config.standard === "tt27") {
    const issue = getPrimaryPeriodIssue(meta.grade, meta.subject, config.assessmentPeriod);
    if (issue) add("primary-scope", issue.message, "Thông tin đề thi → Môn học / Thời điểm", "Đối chiếu Điều 7 TT27 và chương trình khối lớp. Bài ôn tập có thể lưu/xuất nháp.", issue.field === "subject" ? matrixFields.subject : matrixFields.period);
  }
  if (config.starterTemplate && !config.starterTemplate.contentReviewed) add("review", "Chưa rà soát nội dung của mẫu tham khảo hoặc bản sao.", "Rà soát trước khi xuất → Xác nhận nội dung", "Đối chiếu phạm vi đã dạy, yêu cầu cần đạt, phân bổ và hướng dẫn của đơn vị rồi xác nhận; không coi nội dung minh họa là mẫu đã thẩm định.", matrixFields.templateReview);

  const rowIds = new Set<string>();
  const planIds = new Set<string>();
  for (const [index, row] of config.topics.entries()) {
    const name = `Nội dung ${index + 1}${row.topic.trim() ? ` — ${row.topic.trim()}` : " (chưa đặt tên)"}`;
    const specLocation = `Bản đặc tả → ${name}`;
    if (rowIds.has(row.id)) add("duplicate", `${name}: mã nội dung bị trùng.`, `Bảng Ma trận → ${name}`, "Sao chép nội dung cần giữ, xóa dòng bị trùng rồi thêm lại dòng mới.", matrixFields.topicName(index), "matrix");
    rowIds.add(row.id);
    if (!row.topic.trim()) add("required", `${name}: chưa nhập tên chủ đề.`, `Bảng Ma trận → Dòng ${index + 1} → Chủ đề`, "Nhập tên chủ đề để nhận biết dòng nội dung này.", matrixFields.topicName(index), "matrix");
    if (!row.content.trim()) add("required", `${name}: chưa nhập đơn vị kiến thức/nội dung đánh giá.`, `${specLocation} → Đơn vị kiến thức / Nội dung đánh giá`, "Nhập nội dung cụ thể, ví dụ phép nhân đa thức hoặc đọc hiểu văn bản.", matrixFields.content(index), "spec");
    for (const level of COGNITIVE_LEVELS) {
      const hasItems = types.some((type) => getTopicTypeLevelStats(row, type, config).levels[level].count > 0);
      if (hasItems && !row.requirements[level].trim()) add("required", `${name}: thiếu yêu cầu cần đạt ở ${labels[level].short}.`, `${specLocation} → Yêu cầu cần đạt → ${labels[level].full}`, "Mô tả kiến thức/kỹ năng học sinh phải thể hiện tại mức này; không chỉ nhập tên mức độ.", matrixFields.requirement(index, level), "spec");
    }
    for (const type of types) {
      if (type === "multiple_choice" || type === "short_answer") {
        const typeName = type === "multiple_choice" ? "Nhiều lựa chọn" : "Trả lời ngắn";
        for (const level of COGNITIVE_LEVELS) {
          if (!Number.isInteger(row.counts[type][level]) || row.counts[type][level] < 0) add("invalid", `${name}, ${typeName}, ${labels[level].short}: số câu phải là số nguyên không âm.`, `Bảng Ma trận → ${name} → ${typeName} → ${labels[level].short}`, "Nhập 0, 1, 2… câu.", matrixFields.count(index, type, level), "matrix");
        }
        if (COGNITIVE_LEVELS.some((level) => row.counts[type][level] > 0) && !validPoints(config.pointsPerQuestion[type])) add("invalid", `${name}, ${typeName}: điểm mỗi câu phải dương, tối đa 10 và có tối đa 2 chữ số thập phân.`, `Thông tin đề thi → Dạng câu & điểm mặc định → ${typeName}`, "Sửa điểm mỗi câu của dạng này; điểm mặc định áp dụng chung cho các dòng.", matrixFields.unitPoints(type));
        continue;
      }
      const partName = getQuestionPartLabel(type).toLocaleLowerCase("vi-VN");
      for (const [questionIndex, plan] of getQuestionPlans(row, type, config).entries()) {
        const questionName = `${name}, ${type === "essay" ? "tự luận" : "Đúng/Sai"} ${questionIndex + 1}`;
        const questionLocation = `Chi tiết câu → ${name} → ${type === "essay" ? "Tự luận" : "Đúng/Sai"} → Câu ${questionIndex + 1}`;
        if (planIds.has(plan.id)) add("duplicate", `${questionName}: mã câu bị trùng.`, questionLocation, "Ghi lại cấu hình, xóa câu trùng rồi thêm lại câu mới.", matrixFields.question(index, type, questionIndex));
        planIds.add(plan.id);
        if (!validPoints(plan.points)) add("invalid", `${questionName}: điểm câu không hợp lệ.`, `${questionLocation} → Điểm câu`, "Nhập điểm lớn hơn 0, tối đa 10 và tối đa 2 chữ số thập phân.", matrixFields.questionPoints(index, type, questionIndex));
        if (type === "true_false_4" && plan.parts.length !== 4) add("parts", `${questionName}: phải có đúng 4 nhận định.`, questionLocation, "Bản nháp có cấu trúc nhận định không hợp lệ: ghi lại cấu hình, xóa câu này và thêm lại câu Đúng/Sai mới.", matrixFields.question(index, type, questionIndex));
        const partIds = new Set<string>();
        const partLabels = new Set<string>();
        for (const [partIndex, part] of plan.parts.entries()) {
          const partLocation = `${questionLocation} → ${getQuestionPartLabel(type)} ${part.label.trim() || `thứ ${partIndex + 1}`}`;
          if (partIds.has(part.id) || !part.label.trim() || partLabels.has(part.label.trim())) add(`label-${partIndex}`, `${questionName}, ${partName} thứ ${partIndex + 1}: mã/ký hiệu bị trùng hoặc ký hiệu trống.`, partLocation, type === "essay" ? "Đặt ký hiệu riêng cho từng phần trả lời. Nếu mã dữ liệu bị trùng, xóa và thêm lại phần trả lời này." : "Ghi lại cấu hình rồi xóa/thêm lại câu Đúng/Sai nếu cấu trúc nhận định bị hỏng.", type === "essay" ? matrixFields.partLabel(index, type, questionIndex, partIndex) : matrixFields.question(index, type, questionIndex));
          partIds.add(part.id);
          partLabels.add(part.label.trim());
          if ((type === "essay" || config.trueFalseScoring === "per_statement") && !validPoints(part.points)) add("invalid", `${questionName}, ${partName} ${part.label.trim() || partIndex + 1}: điểm ${partName} không hợp lệ.`, `${partLocation} → Điểm ${partName}`, "Nhập điểm lớn hơn 0, tối đa 2 chữ số thập phân; kiểm tra tổng điểm thành phần khớp điểm câu.", matrixFields.partPoints(index, type, questionIndex, partIndex));
        }
        if (plan.parts.length > 0 && (type === "essay" || config.trueFalseScoring === "per_statement")) {
          const partTotal = plan.parts.reduce((sum, part) => sum + part.points, 0);
          if (Math.abs(partTotal - plan.points) > 0.000001) add("sum", `${questionName}: tổng điểm các ${partName} không bằng điểm câu.`, `${questionLocation} → Tổng điểm các ${partName}`, `Các ${partName} hiện cộng ${round2(partTotal)} điểm, câu có ${plan.points} điểm. Điều chỉnh điểm câu hoặc điểm thành phần cho khớp.`, matrixFields.partsTotal(index, type, questionIndex), undefined, [matrixFields.questionPoints(index, type, questionIndex), ...plan.parts.map((_, partIndex) => matrixFields.partPoints(index, type, questionIndex, partIndex))]);
        }
      }
    }
  }
  if (config.targetLevelPercents) {
    const targets = config.targetLevelPercents;
    if (COGNITIVE_LEVELS.some((level) => !Number.isFinite(targets[level]) || targets[level] < 0 || targets[level] > 100) || Math.abs(Object.values(targets).reduce((a, b) => a + b, 0) - 100) > 0.000001) {
      add("sum", "Tổng tỷ lệ mục tiêu ba mức phải bằng 100%.", "Căn cứ và cấu hình → Tỷ lệ điểm mục tiêu", "Sửa ba tỷ lệ sao cho tổng bằng 100%, hoặc tắt kiểm tra tỷ lệ nếu chưa có yêu cầu cụ thể.", matrixFields.targets, undefined, COGNITIVE_LEVELS.map((level) => matrixFields.targetPercent(level)));
    } else {
      for (const level of COGNITIVE_LEVELS) {
        const expectedPoints = 10 * targets[level] / 100;
        if (Math.abs(summary.byLevel[level].points - expectedPoints) > 0.005) add("mismatch", `${labels[level].short}: điểm phân bổ chưa khớp tỷ lệ mục tiêu đã chọn.`, `Căn cứ và cấu hình → Tỷ lệ mục tiêu → ${labels[level].full}`, `Ma trận đang có ${summary.byLevel[level].points} điểm, mục tiêu ${targets[level]}% tương ứng ${round2(expectedPoints)} điểm. Đối chiếu rồi sửa mục tiêu hoặc phân bổ câu/nhận định/phần trả lời.`, matrixFields.targetPercent(level));
      }
    }
  }
  if (summary.byType.true_false_4.count > 0 && config.trueFalseScoring !== "per_statement") warnings.push("Điểm theo mức của câu Đúng/Sai đang chia đều điểm tối đa cho 4 nhận định để lập ma trận; không phải điểm chấm độc lập khi dùng lũy tiến.");
  if (config.standard === "tt27") warnings.push("TT27: điểm bài kiểm tra theo thang 10, không dùng điểm thập phân; điểm thành phần có thể lẻ. Chưa áp dụng tự làm tròn điểm bài.");
  warnings.push(...getAssessmentNotes(config.standard, meta.grade, config.assessmentPeriod));
  warnings.push("Đây là kiểm tra cấu hình ma trận, chưa kiểm tra câu hỏi, đáp án hay thời lượng theo từng môn. Giáo viên cần rà soát chuyên môn trước khi sử dụng.");
  const uniqueIssues = [...new Map(issues.map((issue) => [issue.id, issue])).values()];
  return { issues: uniqueIssues, errors: uniqueIssues.map((issue) => issue.message), warnings, canFinalize: uniqueIssues.length === 0 };
}

function validPoints(points: number) {
  return Number.isFinite(points) && points > 0 && points <= 10 && Math.abs(points - round2(points)) < 0.000001;
}