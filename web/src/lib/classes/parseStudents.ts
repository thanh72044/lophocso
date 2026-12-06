export const TEAM_OPTIONS = ["Tổ 1", "Tổ 2", "Tổ 3", "Tổ 4"] as const;
export type TeamName = (typeof TEAM_OPTIONS)[number];

export interface ParsedStudentRow {
  fullName: string;
  teamName?: TeamName;
}

export function normalizeTeamName(raw?: string): TeamName | undefined {
  if (!raw) return undefined;
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === "1" || cleaned === "tổ 1" || cleaned === "to 1") return "Tổ 1";
  if (cleaned === "2" || cleaned === "tổ 2" || cleaned === "to 2") return "Tổ 2";
  if (cleaned === "3" || cleaned === "tổ 3" || cleaned === "to 3") return "Tổ 3";
  if (cleaned === "4" || cleaned === "tổ 4" || cleaned === "to 4") return "Tổ 4";
  return undefined;
}

/**
 * Tách nhanh danh sách học sinh dán từ Excel / Google Sheets / Word.
 * Hỗ trợ:
 * - Mỗi dòng 1 họ tên ("Nguyễn Văn An")
 * - Có số thứ tự đầu dòng ("1. Nguyễn Văn An", "1) Nguyễn Văn An", "1\tNguyễn Văn An")
 * - Có thêm cột Tổ phía sau ("Nguyễn Văn An\tTổ 2" hoặc "1\tNguyễn Văn An\t2")
 */
export function parsePastedStudents(rawText: string): ParsedStudentRow[] {
  const lines = rawText.split(/\r?\n/);
  const result: ParsedStudentRow[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    const cols = trimmed
      .split("\t")
      .map((c) => c.trim())
      .filter(Boolean);

    let namePart = trimmed;
    let teamName: TeamName | undefined;

    if (cols.length >= 2) {
      // Nếu cột đầu chỉ là STT số nguyên (VD: "1", "01", "1.") -> bỏ cột STT
      const firstIsOrder = /^\d+[.)]?$/.test(cols[0]);
      if (firstIsOrder) {
        namePart = cols[1] ?? "";
        teamName = normalizeTeamName(cols[2]);
      } else {
        namePart = cols[0];
        teamName = normalizeTeamName(cols[1]);
      }
    }

    // Xóa STT đầu dòng dạng "1. Nguyễn Văn A" hoặc "1) Nguyễn Văn A" hoặc "1 - Nguyễn Văn A"
    namePart = namePart.replace(/^\d+\s*[.)\-:]\s*/, "").trim();

    // Bỏ qua dòng tiêu đề thường gặp khi copy cả header Excel
    const lower = namePart.toLowerCase();
    if (
      !namePart ||
      lower === "họ và tên" ||
      lower === "họ tên" ||
      lower === "tên học sinh" ||
      lower === "full name"
    ) {
      continue;
    }

    result.push({ fullName: namePart, teamName });
  }

  return result;
}

export function resolveTeamForIndex(
  index: number,
  mode: "auto_balance" | TeamName,
  explicitTeam?: TeamName
): TeamName {
  if (explicitTeam) return explicitTeam;
  if (mode === "auto_balance") {
    return TEAM_OPTIONS[index % TEAM_OPTIONS.length];
  }
  return mode;
}

