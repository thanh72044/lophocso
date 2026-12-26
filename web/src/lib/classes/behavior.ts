export interface BehaviorPreset {
  id: string;
  label: string;
  shortLabel: string;
  points: number;
  category: "positive" | "negative";
}

export interface BehaviorStudentRow {
  id: string;
  class_id: string;
  order_no: number;
  full_name: string;
  team_name: string | null;
  total_stars: number;
}

export interface BehaviorLogRow {
  id: string;
  student_id: string;
  points: number;
  reason: string;
  created_at: string;
}

export interface TeamStarStanding {
  teamName: string;
  studentCount: number;
  totalStars: number;
  averageStars: number;
}

export interface BehaviorSummary {
  totalStudents: number;
  totalClassStars: number;
  todayLogsCount: number;
  todayPositivePoints: number;
  todayNegativePoints: number;
  topStudents: BehaviorStudentRow[];
  teamStandings: TeamStarStanding[];
  todayDeltaByStudent: Record<string, number>;
}

/**
 * Các mẫu chấm sao 1 chạm phổ biến nhất tại lớp học Việt Nam.
 */
export const BEHAVIOR_PRESETS: readonly BehaviorPreset[] = [
  {
    id: "phat-bieu",
    label: "Phát biểu xây dựng bài",
    shortLabel: "Phát biểu",
    points: 1,
    category: "positive",
  },
  {
    id: "truc-nhat",
    label: "Trực nhật / Giữ vệ sinh tốt",
    shortLabel: "Trực nhật",
    points: 2,
    category: "positive",
  },
  {
    id: "btvn-tot",
    label: "Hoàn thành tốt bài tập về nhà",
    shortLabel: "BTVN tốt",
    points: 1,
    category: "positive",
  },
  {
    id: "giup-ban",
    label: "Giúp đỡ bạn học tập / Việc tốt",
    shortLabel: "Giúp bạn",
    points: 2,
    category: "positive",
  },
  {
    id: "diem-cao",
    label: "Kiểm tra đạt điểm giỏi (9–10)",
    shortLabel: "Điểm giỏi",
    points: 3,
    category: "positive",
  },
  {
    id: "quen-bai",
    label: "Quên làm bài tập / Chưa chuẩn bị bài",
    shortLabel: "Quên bài",
    points: -1,
    category: "negative",
  },
  {
    id: "mat-trat-tu",
    label: "Nói chuyện riêng / Mất trật tự",
    shortLabel: "Mất trật tự",
    points: -1,
    category: "negative",
  },
  {
    id: "di-muon",
    label: "Đi học muộn / Thiếu dụng cụ học tập",
    shortLabel: "Đi muộn",
    points: -1,
    category: "negative",
  },
  {
    id: "noi-quy",
    label: "Vi phạm nội quy lớp học",
    shortLabel: "Nội quy",
    points: -2,
    category: "negative",
  },
];

/** 3 nút chạm nhanh hiển thị ngay trên từng thẻ học sinh (0 popup, siêu tiện trên điện thoại). */
export const QUICK_CARD_PRESETS: readonly BehaviorPreset[] = [
  BEHAVIOR_PRESETS[0], // +1 Phát biểu
  BEHAVIOR_PRESETS[1], // +2 Trực nhật
  BEHAVIOR_PRESETS[5], // -1 Quên bài
];

/** Chuẩn hóa điểm sao (-10..+10, khác 0). Trả về null nếu không hợp lệ. */
export function normalizeBehaviorPoints(raw: unknown): number | null {
  const num = Number(raw);
  if (!Number.isFinite(num)) return null;
  const rounded = Math.trunc(num);
  if (rounded === 0 || rounded < -10 || rounded > 10) return null;
  return rounded;
}

/** Chuẩn hóa lý do cộng/trừ sao (1..120 ký tự). Trả về null nếu rỗng. */
export function normalizeBehaviorReason(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().replace(/\s+/g, " ").slice(0, 120);
  return cleaned.length > 0 ? cleaned : null;
}

/**
 * Lấy mốc đầu ngày (00:00:00) theo múi giờ Việt Nam (UTC+7) để thống kê "hôm nay" đồng nhất giữa SSR & Client.
 */
export function getVietnamDayStartMs(nowMs: number): number {
  const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
  const shifted = new Date(nowMs + VN_OFFSET_MS);
  const startShiftedUtc = Date.UTC(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth(),
    shifted.getUTCDate()
  );
  return startShiftedUtc - VN_OFFSET_MS;
}

/**
 * Tính toàn bộ thống kê thi đua của lớp: tổng sao, biến động hôm nay, Top 3 học sinh & bảng xếp hạng Tổ.
 */
export function computeBehaviorSummary(
  students: readonly BehaviorStudentRow[],
  logs: readonly BehaviorLogRow[],
  nowMs: number
): BehaviorSummary {
  const todayStartMs = getVietnamDayStartMs(nowMs);
  let totalClassStars = 0;
  for (const st of students) {
    totalClassStars += Number(st.total_stars) || 0;
  }

  let todayLogsCount = 0;
  let todayPositivePoints = 0;
  let todayNegativePoints = 0;
  const todayDeltaByStudent: Record<string, number> = {};

  for (const log of logs) {
    const ts = Date.parse(log.created_at);
    if (!Number.isNaN(ts) && ts >= todayStartMs) {
      todayLogsCount += 1;
      const pts = Number(log.points) || 0;
      if (pts > 0) todayPositivePoints += pts;
      else if (pts < 0) todayNegativePoints += Math.abs(pts);
      todayDeltaByStudent[log.student_id] =
        (todayDeltaByStudent[log.student_id] ?? 0) + pts;
    }
  }

  const topStudents = [...students]
    .sort(
      (a, b) =>
        (Number(b.total_stars) || 0) - (Number(a.total_stars) || 0) ||
        a.order_no - b.order_no ||
        a.full_name.localeCompare(b.full_name, "vi")
    )
    .slice(0, 3);

  const teamMap = new Map<string, { count: number; stars: number }>();
  for (const st of students) {
    const team = (st.team_name ?? "").trim();
    if (!team) continue;
    const prev = teamMap.get(team) ?? { count: 0, stars: 0 };
    prev.count += 1;
    prev.stars += Number(st.total_stars) || 0;
    teamMap.set(team, prev);
  }

  const teamStandings: TeamStarStanding[] = Array.from(teamMap.entries())
    .map(([teamName, agg]) => ({
      teamName,
      studentCount: agg.count,
      totalStars: agg.stars,
      averageStars:
        agg.count > 0 ? Math.round((agg.stars / agg.count) * 10) / 10 : 0,
    }))
    .sort(
      (a, b) =>
        b.totalStars - a.totalStars ||
        a.teamName.localeCompare(b.teamName, "vi", { numeric: true })
    );

  return {
    totalStudents: students.length,
    totalClassStars,
    todayLogsCount,
    todayPositivePoints,
    todayNegativePoints,
    topStudents,
    teamStandings,
    todayDeltaByStudent,
  };
}

export function formatStarPoints(points: number): string {
  return points > 0 ? `+${points}` : String(points);
}

