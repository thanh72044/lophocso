import {
  COGNITIVE_LEVELS,
  calculateMatrixSummary,
  getActiveQuestionTypes,
  getCognitiveLabels,
  getQuestionPlans,
  getTopicTypeLevelStats,
  round2,
  type ExamMatrixConfig,
} from "./matrix";

export interface MatrixValidationMeta {
  title: string;
  subject: string;
  grade: string;
  durationMinutes: number;
}

/** Kiểm tra cấu hình, không chứng nhận nội dung chuyên môn hay sự tuân thủ văn bản. */
export function validateMatrix(config: ExamMatrixConfig, meta: MatrixValidationMeta) {
  const errors: string[] = [];
  const warnings: string[] = [];
  const summary = calculateMatrixSummary(config);
  const types = getActiveQuestionTypes(config);
  const labels = getCognitiveLabels(config.standard);
  if (!meta.title.trim()) errors.push("Chưa nhập tên bài kiểm tra.");
  if (!meta.subject.trim()) errors.push("Chưa chọn môn học.");
  const grade = /^Lớp (\d{1,2})$/.exec(meta.grade.trim());
  const gradeNumber = grade ? Number(grade[1]) : 0;
  if (gradeNumber < 1 || gradeNumber > 12) errors.push("Chọn khối lớp 1–12 để kiểm tra cấp học; bài ôn tập khác chỉ xuất bản nháp.");
  else if ((config.standard === "tt27") !== (gradeNumber <= 5)) errors.push("Khối lớp không phù hợp với chế độ Tiểu học / THCS–THPT đang chọn.");
  if (!Number.isInteger(meta.durationMinutes) || meta.durationMinutes < 5 || meta.durationMinutes > 180) errors.push("Thời gian phải là số nguyên từ 5 đến 180 phút; giáo viên đối chiếu thời lượng theo môn.");
  if (!types.length) errors.push("Chưa bật dạng câu hỏi nào.");
  if (!config.topics.length || summary.totalQuestions === 0) errors.push("Ma trận cần có nội dung và ít nhất một câu hỏi.");
  if (!summary.isExactTen) errors.push("Tổng điểm chưa bằng 10,00.");
  if (config.assessmentPeriod === "other") errors.push("Chưa chọn thời điểm kiểm tra định kỳ; bài ôn tập có thể lưu/xuất nháp.");
  if (!config.guidanceReference.trim()) errors.push("Chưa ghi căn cứ/hướng dẫn áp dụng theo môn, khối và thời điểm kiểm tra.");
  if (summary.byType.true_false_4.count > 0 && config.trueFalseScoring === "unconfirmed") errors.push("Chưa xác nhận cách chấm Đúng/Sai.");

  const rowIds = new Set<string>();
  const planIds = new Set<string>();
  for (const [index, row] of config.topics.entries()) {
    const name = `Nội dung ${index + 1}`;
    if (rowIds.has(row.id)) errors.push(`${name}: mã nội dung bị trùng.`);
    rowIds.add(row.id);
    if (!row.topic.trim()) errors.push(`${name}: chưa nhập tên chủ đề.`);
    if (!row.content.trim()) errors.push(`${name}: chưa nhập đơn vị kiến thức/nội dung đánh giá.`);
    for (const level of COGNITIVE_LEVELS) {
      const hasItems = types.some((type) => getTopicTypeLevelStats(row, type, config).levels[level].count > 0);
      if (hasItems && !row.requirements[level].trim()) errors.push(`${name}: thiếu yêu cầu cần đạt ở ${labels[level].short}.`);
    }
    for (const type of types) {
      if (type === "multiple_choice" || type === "short_answer") {
        if (COGNITIVE_LEVELS.some((level) => !Number.isInteger(row.counts[type][level]) || row.counts[type][level] < 0)) errors.push(`${name}: số câu phải là số nguyên không âm.`);
        if (COGNITIVE_LEVELS.some((level) => row.counts[type][level] > 0) && !validPoints(config.pointsPerQuestion[type])) errors.push(`${name}: điểm mỗi câu phải dương, tối đa 10 và có tối đa 2 chữ số thập phân.`);
        continue;
      }
      for (const [questionIndex, plan] of getQuestionPlans(row, type, config).entries()) {
        const questionName = `${name}, ${type === "essay" ? "tự luận" : "Đúng/Sai"} ${questionIndex + 1}`;
        if (planIds.has(plan.id)) errors.push(`${questionName}: mã câu bị trùng.`);
        planIds.add(plan.id);
        if (!validPoints(plan.points)) errors.push(`${questionName}: điểm câu không hợp lệ.`);
        if (type === "true_false_4" && plan.parts.length !== 4) errors.push(`${questionName}: phải có đúng 4 ý.`);
        const partIds = new Set<string>();
        const partLabels = new Set<string>();
        for (const part of plan.parts) {
          if (partIds.has(part.id) || !part.label.trim() || partLabels.has(part.label.trim())) errors.push(`${questionName}: mã/nhãn ý bị trùng hoặc nhãn ý trống.`);
          partIds.add(part.id);
          partLabels.add(part.label.trim());
          if ((type === "essay" || config.trueFalseScoring === "per_statement") && !validPoints(part.points)) errors.push(`${questionName}: điểm từng ý không hợp lệ.`);
        }
        if (plan.parts.length > 0 && (type === "essay" || config.trueFalseScoring === "per_statement")) {
          const partTotal = plan.parts.reduce((sum, part) => sum + part.points, 0);
          if (Math.abs(partTotal - plan.points) > 0.000001) errors.push(`${questionName}: tổng điểm các ý không bằng điểm câu.`);
        }
      }
    }
  }
  if (config.targetLevelPercents) {
    const targets = config.targetLevelPercents;
    if (COGNITIVE_LEVELS.some((level) => !Number.isFinite(targets[level]) || targets[level] < 0 || targets[level] > 100) || Math.abs(Object.values(targets).reduce((a, b) => a + b, 0) - 100) > 0.000001) {
      errors.push("Tổng tỷ lệ mục tiêu ba mức phải bằng 100%.");
    } else {
      for (const level of COGNITIVE_LEVELS) {
        const expectedPoints = 10 * targets[level] / 100;
        if (Math.abs(summary.byLevel[level].points - expectedPoints) > 0.005) errors.push(`${labels[level].short}: điểm phân bổ chưa khớp tỷ lệ mục tiêu đã chọn.`);
      }
    }
  }
  if (summary.byType.true_false_4.count > 0 && config.trueFalseScoring !== "per_statement") warnings.push("Điểm theo mức của câu Đúng/Sai đang chia đều điểm tối đa cho 4 ý để lập ma trận; không phải điểm chấm độc lập khi dùng lũy tiến.");
  if (config.standard === "tt27") warnings.push("TT27: điểm bài kiểm tra theo thang 10, không dùng điểm thập phân; điểm thành phần có thể lẻ. Chưa áp dụng tự làm tròn điểm bài.");
  warnings.push("Đây là kiểm tra cấu hình ma trận, chưa kiểm tra câu hỏi, đáp án hay thời lượng theo từng môn. Giáo viên cần rà soát chuyên môn trước khi sử dụng.");
  return { errors: [...new Set(errors)], warnings, canFinalize: errors.length === 0 };
}

function validPoints(points: number) {
  return Number.isFinite(points) && points > 0 && points <= 10 && Math.abs(points - round2(points)) < 0.000001;
}