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

export interface TvTeamRoster {
  name: string;
  memberCount: number;
  members: TvStudentRecord[];
}

export interface TvTeamStanding {
  name: string;
  score: number;
  memberCount: number;
  members: TvStudentRecord[];
  rank: number;
  colorIndex: number;
}

export type TeamAssignmentMap = Record<string, string>;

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
    pill: "bg-teal-400 text-zinc-950",
  },
  {
    bg: "bg-blue-500/20",
    border: "border-blue-400/50",
    accent: "text-blue-300",
    bar: "bg-blue-400",
    pill: "bg-blue-400 text-zinc-950",
  },
  {
    bg: "bg-orange-500/20",
    border: "border-orange-400/50",
    accent: "text-orange-300",
    bar: "bg-orange-400",
    pill: "bg-orange-400 text-zinc-950",
  },
  {
    bg: "bg-violet-500/20",
    border: "border-violet-400/50",
    accent: "text-violet-300",
    bar: "bg-violet-400",
    pill: "bg-violet-400 text-zinc-950",
  },
  {
    bg: "bg-pink-500/20",
    border: "border-pink-400/50",
    accent: "text-pink-300",
    bar: "bg-pink-400",
    pill: "bg-pink-400 text-zinc-950",
  },
  {
    bg: "bg-amber-500/20",
    border: "border-amber-400/50",
    accent: "text-amber-300",
    bar: "bg-amber-400",
    pill: "bg-amber-400 text-zinc-950",
  },
] as const;

/** Kiểm tra lớp hiện tại có ít nhất 1 học sinh đã được chia Tổ sẵn từ /classes hay không. */
export function hasClassPreassignedTeams(
  students: readonly TvStudentRecord[]
): boolean {
  return students.some((student) => Boolean(student.team_name?.trim()));
}

/** Tạo danh sách tên đội mặc định (Đội 1..Đội N). */
export function buildDefaultTeamNames(count = 4): string[] {
  const safeCount = Math.max(2, Math.min(6, Math.floor(count) || 4));
  return Array.from({ length: safeCount }, (_, idx) => `Đội ${idx + 1}`);
}

/**
 * Tự động ánh xạ học sinh từ cột `team_name` của lớp vào bản đồ `studentId -> teamName`.
 * Dùng cho lớp có chia Tổ để giáo viên không cần tự tay thêm từng học sinh.
 */
export function buildInitialTeamAssignments(
  students: readonly TvStudentRecord[]
): TeamAssignmentMap {
  const map: TeamAssignmentMap = {};
  for (const student of students) {
    const cleanTeam = student.team_name?.trim() ?? "";
    if (cleanTeam) {
      map[student.id] = cleanTeam;
    }
  }
  return map;
}

/**
 * Rút danh sách tên Tổ gốc của lớp (sắp xếp tự nhiên Tổ 1, Tổ 2, ...).
 * Nếu lớp không chia Tổ, trả về `Đội 1 .. Đội N`.
 */
export function extractInitialTeamNames(
  students: readonly TvStudentRecord[],
  fallbackCount = 4
): string[] {
  const unique = new Set<string>();
  for (const student of students) {
    const cleanTeam = student.team_name?.trim() ?? "";
    if (cleanTeam) unique.add(cleanTeam);
  }
  if (unique.size > 0) {
    return Array.from(unique).sort((a, b) =>
      a.localeCompare(b, "vi", { numeric: true })
    );
  }
  return buildDefaultTeamNames(fallbackCount);
}

/** Áp dụng bản đồ gán đội lên danh sách học sinh để đồng bộ Vòng quay, Banner & Bảng điểm. */
export function applyTeamAssignmentsToStudents(
  students: readonly TvStudentRecord[],
  assignments: TeamAssignmentMap
): TvStudentRecord[] {
  return students.map((student) => ({
    ...student,
    team_name: assignments[student.id]?.trim() || null,
  }));
}

/**
 * Gom danh sách thành viên vào từng Tổ / Đội dựa trên danh sách tên đội và bản đồ gán đội.
 * Trả về cả danh sách đội (đã map đầy đủ members) và danh sách học sinh chưa có đội.
 */
export function buildTeamRosters(
  students: readonly TvStudentRecord[],
  teamNames: readonly string[],
  assignments: TeamAssignmentMap
): {
  rosters: TvTeamRoster[];
  unassigned: TvStudentRecord[];
} {
  const cleanNames = Array.from(
    new Set(teamNames.map((n) => n.trim()).filter(Boolean))
  );
  const effectiveNames =
    cleanNames.length > 0 ? cleanNames : buildDefaultTeamNames(4);
  const nameSet = new Set(effectiveNames);

  const memberMap = new Map<string, TvStudentRecord[]>(
    effectiveNames.map((name) => [name, []])
  );
  const unassigned: TvStudentRecord[] = [];

  for (const student of students) {
    const assigned = assignments[student.id]?.trim() ?? "";
    if (assigned && nameSet.has(assigned)) {
      memberMap.get(assigned)?.push({ ...student, team_name: assigned });
    } else {
      unassigned.push({ ...student, team_name: null });
    }
  }

  const rosters: TvTeamRoster[] = effectiveNames.map((name) => {
    const members = memberMap.get(name) ?? [];
    return {
      name,
      memberCount: members.length,
      members,
    };
  });

  return { rosters, unassigned };
}

/**
 * Chia đều học sinh vào các đội (cân bằng sĩ số từng đội).
 * - mode = "unassigned": giữ nguyên các bạn đã có đội, chỉ chia thêm các bạn chưa có đội.
 * - mode = "all": chia lại đều toàn bộ học sinh của lớp.
 */
export function autoDistributeStudentsToTeams(
  students: readonly TvStudentRecord[],
  teamNames: readonly string[],
  existingAssignments: TeamAssignmentMap,
  mode: "unassigned" | "all" = "unassigned",
  randomFn: () => number = Math.random
): TeamAssignmentMap {
  const cleanNames = Array.from(
    new Set(teamNames.map((n) => n.trim()).filter(Boolean))
  );
  if (cleanNames.length === 0 || students.length === 0) {
    return { ...existingAssignments };
  }
  const nameSet = new Set(cleanNames);
  const next: TeamAssignmentMap = {};
  const counts = new Map<string, number>(cleanNames.map((n) => [n, 0]));

  if (mode === "unassigned") {
    for (const student of students) {
      const assigned = existingAssignments[student.id]?.trim() ?? "";
      if (assigned && nameSet.has(assigned)) {
        next[student.id] = assigned;
        counts.set(assigned, (counts.get(assigned) ?? 0) + 1);
      }
    }
  }

  const toAssign = students.filter((student) => !next[student.id]);
  // Xáo trộn nhẹ để chia ngẫu nhiên công bằng
  const shuffled = [...toAssign];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(randomFn() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  for (const student of shuffled) {
    // Luôn ưu tiên đội đang ít thành viên nhất để sĩ số các đội cân bằng tuyệt đối
    let bestTeam = cleanNames[0];
    let minCount = counts.get(bestTeam) ?? 0;
    for (const teamName of cleanNames) {
      const c = counts.get(teamName) ?? 0;
      if (c < minCount) {
        minCount = c;
        bestTeam = teamName;
      }
    }
    next[student.id] = bestTeam;
    counts.set(bestTeam, minCount + 1);
  }

  return next;
}

/**
 * Rút danh sách tên Tổ / Đội từ học sinh trong lớp (giữ tương thích gọn cho bộ kiểm thử).
 * Nếu lớp không chia Tổ (hoặc chưa có học sinh), tự tạo sẵn 4 đội mặc định (Đội 1..Đội 4).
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

/**
 * Đổi tên một Tổ / Đội an toàn: tự động chuyển toàn bộ học sinh đã gán
 * và điểm thi đua hiện tại sang tên mới (từ chối nếu rỗng hoặc trùng tên đội khác).
 */
export function renameTeamInState(params: {
  teamNames: readonly string[];
  assignments: TeamAssignmentMap;
  scores: Record<string, number>;
  oldName: string;
  newName: string;
}): {
  ok: boolean;
  error?: string;
  teamNames: string[];
  assignments: TeamAssignmentMap;
  scores: Record<string, number>;
} {
  const trimmedNew = params.newName.trim().slice(0, 32);
  if (!trimmedNew) {
    return {
      ok: false,
      error: "Tên đội không được để trống.",
      teamNames: [...params.teamNames],
      assignments: { ...params.assignments },
      scores: { ...params.scores },
    };
  }

  if (trimmedNew === params.oldName) {
    return {
      ok: true,
      teamNames: [...params.teamNames],
      assignments: { ...params.assignments },
      scores: { ...params.scores },
    };
  }

  const normalizedNew = trimmedNew.toLowerCase();
  const isDuplicate = params.teamNames.some(
    (name) => name !== params.oldName && name.trim().toLowerCase() === normalizedNew
  );
  if (isDuplicate) {
    return {
      ok: false,
      error: `Tên "${trimmedNew}" đã tồn tại ở đội khác.`,
      teamNames: [...params.teamNames],
      assignments: { ...params.assignments },
      scores: { ...params.scores },
    };
  }

  const nextTeamNames = params.teamNames.map((name) =>
    name === params.oldName ? trimmedNew : name
  );

  const nextAssignments: TeamAssignmentMap = {};
  for (const [studentId, teamName] of Object.entries(params.assignments)) {
    nextAssignments[studentId] =
      teamName === params.oldName ? trimmedNew : teamName;
  }

  const nextScores: Record<string, number> = { ...params.scores };
  if (params.oldName in nextScores) {
    nextScores[trimmedNew] = nextScores[params.oldName];
    delete nextScores[params.oldName];
  }

  return {
    ok: true,
    teamNames: nextTeamNames,
    assignments: nextAssignments,
    scores: nextScores,
  };
}

/** Xếp hạng các đội theo điểm giảm dần (xử lý đồng hạng chuẩn). */
export function rankTeamStandings(
  teams: readonly {
    name: string;
    memberCount: number;
    members?: TvStudentRecord[];
  }[],
  scores: Record<string, number>
): TvTeamStanding[] {
  const withScores = teams.map((team, idx) => ({
    name: team.name,
    memberCount: team.memberCount,
    members: team.members ?? [],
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
