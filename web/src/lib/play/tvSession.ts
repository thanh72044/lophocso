export interface TvClassRecord {
  id: string;
  name: string;
  grade: string | null;
}

export interface TvStudentRecord {
  id: string;
  class_id: string;
  order_no: number;
  full_name: string;
  team_name: string | null;
  total_stars: number;
}

export interface TvTeamStanding {
  name: string;
  score: number;
  memberCount: number;
  rank: number;
  colorIndex: number;
}

export const DEFAULT_TEAM_NAMES = [
  "Tổ 1",
  "Tổ 2",
  "Tổ 3",
  "Tổ 4",
] as const;

export const WHEEL_SLICE_COLORS = [
  "#0d9488", // teal-600
  "#2563eb", // blue-600
  "#ea580c", // orange-600
  "#7c3aed", // violet-600
  "#db2777", // pink-600
  "#059669", // emerald-600
  "#d97706", // amber-600
  "#0284c7", // sky-600
] as const;

export const TEAM_COLOR_CLASSES = [
  {
    bg: "bg-teal-500/20",
    border: "border-teal-400/50",
    accent: "text-teal-300",
    bar: "bg-teal-400",
  },
  {
    bg: "bg-blue-500/20",
    border: "border-blue-400/50",
    accent: "text-blue-300",
    bar: "bg-blue-400",
  },
  {
    bg: "bg-orange-500/20",
    border: "border-orange-400/50",
    accent: "text-orange-300",
    bar: "bg-orange-400",
  },
  {
    bg: "bg-violet-500/20",
    border: "border-violet-400/50",
    accent: "text-violet-300",
    bar: "bg-violet-400",
  },
  {
    bg: "bg-pink-500/20",
    border: "border-pink-400/50",
    accent: "text-pink-300",
    bar: "bg-pink-400",
  },
  {
    bg: "bg-amber-500/20",
    border: "border-amber-400/50",
    accent: "text-amber-300",
    bar: "bg-amber-400",
  },
] as const;

/**
 * Rút danh sách tên Tổ / Đội từ học sinh trong lớp.
 * Nếu lớp không chia Tổ (hoặc chưa có học sinh), tự tạo sẵn 4 đội mặc định (Tổ 1..Tổ 4).
 */
export function extractTeamsFromStudents(
  students: readonly TvStudentRecord[],
  fallbackCount = 4
): { name: string; memberCount: number }[] {
  const counts = new Map<string, number>();
  for (const student of students) {
    const cleanTeam = student.team_name?.trim() ?? "";
    if (!cleanTeam) continue;
    counts.set(cleanTeam, (counts.get(cleanTeam) ?? 0) + 1);
  }

  if (counts.size > 0) {
    return Array.from(counts.entries())
      .sort(([a], [b]) => a.localeCompare(b, "vi", { numeric: true }))
      .map(([name, memberCount]) => ({ name, memberCount }));
  }

  const safeCount = Math.max(2, Math.min(6, Math.floor(fallbackCount) || 4));
  return Array.from({ length: safeCount }, (_, idx) => ({
    name: `Đội ${idx + 1}`,
    memberCount: 0,
  }));
}

/** Tạo danh sách số thứ tự dự phòng (Số 1 .. Số N) khi giáo viên chưa nhập danh sách lớp. */
export function buildFallbackNumberedStudents(count: number): TvStudentRecord[] {
  const safeCount = Math.max(2, Math.min(60, Math.floor(count) || 30));
  return Array.from({ length: safeCount }, (_, idx) => ({
    id: `fallback-${idx + 1}`,
    class_id: "fallback",
    order_no: idx + 1,
    full_name: `Số ${idx + 1}`,
    team_name: `Đội ${(idx % 4) + 1}`,
    total_stars: 0,
  }));
}

export interface WheelSpinResult {
  winner: TvStudentRecord;
  winnerIndex: number;
  /** Góc xoay tích lũy (độ) sao cho lát của người trúng nằm đúng kim chỉ 12 giờ */
  targetRotationDeg: number;
}

/**
 * Chọn 1 học sinh ngẫu nhiên từ danh sách chưa gọi (nếu không lặp) và tính góc quay SVG chính xác
 * để lát cắt của người trúng dừng ngay dưới mũi tên 12 giờ.
 */
export function computeWheelSpin(
  candidates: readonly TvStudentRecord[],
  currentRotationDeg: number,
  randomValue = Math.random(),
  extraFullTurns = 5
): WheelSpinResult | null {
  if (candidates.length === 0) return null;

  const clampedRand = Math.min(0.999999, Math.max(0, randomValue));
  const winnerIndex = Math.floor(clampedRand * candidates.length);
  const winner = candidates[winnerIndex];

  const sliceAngle = 360 / candidates.length;
  // Tâm lát cắt winnerIndex nằm ở góc (winnerIndex + 0.5) * sliceAngle tính theo chiều kim đồng hồ từ 12 giờ.
  // Để đưa tâm lát cắt đó về vị trí 0 độ (12 giờ), ta xoay bánh xe tới góc (360 - centerAngle) mod 360.
  const centerAngle = (winnerIndex + 0.5) * sliceAngle;
  const desiredMod = ((360 - centerAngle) % 360 + 360) % 360;
  const currentMod = ((currentRotationDeg % 360) + 360) % 360;
  const deltaToTarget = ((desiredMod - currentMod) % 360 + 360) % 360;

  const safeTurns = Math.max(3, Math.floor(extraFullTurns) || 5);
  const targetRotationDeg =
    currentRotationDeg + safeTurns * 360 + deltaToTarget;

  return {
    winner,
    winnerIndex,
    targetRotationDeg,
  };
}

/** Cập nhật điểm của 1 đội (không để điểm âm dưới 0). */
export function applyTeamScoreDelta(
  scores: Record<string, number>,
  teamName: string,
  delta: number
): Record<string, number> {
  const current = scores[teamName] ?? 0;
  const next = Math.max(0, current + delta);
  return {
    ...scores,
    [teamName]: next,
  };
}

/** Xếp hạng các đội theo điểm giảm dần (xử lý đồng hạng chuẩn). */
export function rankTeamStandings(
  teams: readonly { name: string; memberCount: number }[],
  scores: Record<string, number>
): TvTeamStanding[] {
  const withScores = teams.map((team, idx) => ({
    name: team.name,
    memberCount: team.memberCount,
    score: scores[team.name] ?? 0,
    colorIndex: idx % TEAM_COLOR_CLASSES.length,
  }));

  const sorted = [...withScores].sort(
    (a, b) =>
      b.score - a.score ||
      a.name.localeCompare(b.name, "vi", { numeric: true })
  );

  let currentRank = 1;
  return sorted.map((item, idx) => {
    if (idx > 0 && item.score < sorted[idx - 1].score) {
      currentRank = idx + 1;
    }
    return {
      ...item,
      rank: currentRank,
    };
  });
}

/** Rút gọn tên hiển thị trên lát cắt vòng quay (giữ Tên + chữ cái đầu Họ đệm nếu đông HS). */
export function formatWheelLabel(fullName: string, totalSlices: number): string {
  const clean = fullName.trim();
  if (!clean) return "HS";
  if (totalSlices <= 12 && clean.length <= 16) return clean;
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return clean.slice(0, 12);
  const lastName = parts[parts.length - 1];
  const prevInitial = parts[parts.length - 2]?.[0] ?? "";
  return totalSlices > 24
    ? `${prevInitial}.${lastName}`.slice(0, 11)
    : `${parts[0][0]}.${prevInitial ? `${prevInitial}.` : ""}${lastName}`.slice(0, 14);
}

