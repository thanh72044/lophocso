import ExcelJS from "exceljs";
import {
  normalizeTeamName,
  parsePastedStudents,
  type ParsedStudentRow,
} from "@/lib/classes/parseStudents";

function cellToString(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value).trim();
  }
  if (value instanceof Date) return "";
  if (typeof value === "object") {
    if ("text" in value && typeof value.text === "string") {
      return value.text.trim();
    }
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText
        .map((part) => part.text ?? "")
        .join("")
        .trim();
    }
    if ("result" in value && value.result !== undefined) {
      return cellToString(value.result as ExcelJS.CellValue);
    }
  }
  return "";
}

function parseCsvLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function extractRowsFromMatrix(matrix: string[][]): ParsedStudentRow[] {
  let headerRowIdx = -1;
  let fullNameCol = -1;
  let lastNameCol = -1;
  let firstNameCol = -1;
  let teamCol = -1;

  const scanLimit = Math.min(matrix.length, 10);
  for (let r = 0; r < scanLimit; r++) {
    const row = matrix[r];
    let foundFull = -1;
    let foundLast = -1;
    let foundFirst = -1;
    let foundTeam = -1;

    row.forEach((cell, cIdx) => {
      const lower = cell.trim().toLowerCase();
      if (!lower) return;

      if (
        lower === "họ và tên" ||
        lower === "họ tên" ||
        lower === "tên học sinh" ||
        lower === "họ tên học sinh" ||
        lower === "full name"
      ) {
        foundFull = cIdx;
      } else if (
        lower === "họ" ||
        lower === "họ đệm" ||
        lower === "họ và tên đệm" ||
        lower === "họ lót"
      ) {
        foundLast = cIdx;
      } else if (lower === "tên" || lower === "tên gọi") {
        foundFirst = cIdx;
      } else if (lower === "tổ" || lower === "nhóm" || lower === "tổ/nhóm") {
        foundTeam = cIdx;
      }
    });

    if (foundFull !== -1 || (foundLast !== -1 && foundFirst !== -1)) {
      headerRowIdx = r;
      fullNameCol = foundFull;
      lastNameCol = foundLast;
      firstNameCol = foundFirst;
      teamCol = foundTeam;
      break;
    }
  }

  // Nếu tìm thấy dòng tiêu đề rõ ràng -> đọc đúng theo cột đã nhận diện
  if (headerRowIdx !== -1) {
    const parsed: ParsedStudentRow[] = [];
    for (let r = headerRowIdx + 1; r < matrix.length; r++) {
      const row = matrix[r];
      let fullName = "";

      if (fullNameCol !== -1) {
        fullName = (row[fullNameCol] ?? "").trim();
      } else if (lastNameCol !== -1 && firstNameCol !== -1) {
        const last = (row[lastNameCol] ?? "").trim();
        const first = (row[firstNameCol] ?? "").trim();
        fullName = [last, first].filter(Boolean).join(" ").trim();
      }

      if (!fullName) continue;
      const teamName =
        teamCol !== -1 ? normalizeTeamName(row[teamCol]) : undefined;
      parsed.push({ fullName, teamName });
    }
    return parsed;
  }

  // Fallback nếu file không có dòng tiêu đề: chuyển từng dòng sang tab-separated rồi dùng parsePastedStudents
  const rawLines = matrix
    .map((row) => row.filter(Boolean).join("\t"))
    .filter(Boolean)
    .join("\n");
  return parsePastedStudents(rawLines);
}

export async function parseXlsxBuffer(
  buffer: ArrayBuffer
): Promise<ParsedStudentRow[]> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  const worksheet = workbook.worksheets[0];
  if (!worksheet) return [];

  const matrix: string[][] = [];
  worksheet.eachRow({ includeEmpty: false }, (row) => {
    const rowCells: string[] = [];
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      rowCells[colNumber - 1] = cellToString(cell.value);
    });
    if (rowCells.some((val) => val && val.trim().length > 0)) {
      matrix.push(rowCells.map((val) => val ?? ""));
    }
  });

  return extractRowsFromMatrix(matrix);
}

export function parseCsvText(rawText: string): ParsedStudentRow[] {
  const cleaned = rawText.replace(/^\uFEFF/, "");
  const lines = cleaned.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length === 0) return [];

  const firstLine = lines[0];
  const delimiter = firstLine.includes("\t")
    ? "\t"
    : firstLine.includes(";") && !firstLine.includes(",")
      ? ";"
      : ",";

  const matrix = lines.map((line) => parseCsvLine(line, delimiter));
  return extractRowsFromMatrix(matrix);
}

export async function createSampleStudentsWorkbook(): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("DanhSachHocSinh");

  sheet.columns = [
    { header: "STT", key: "stt", width: 8 },
    { header: "Họ và tên", key: "full_name", width: 30 },
    { header: "Tổ", key: "team", width: 12 },
  ];

  sheet.getRow(1).font = { bold: true };

  const sampleRows = [
    { stt: 1, full_name: "Nguyễn Văn An", team: "Tổ 1" },
    { stt: 2, full_name: "Trần Thị Bình", team: "Tổ 2" },
    { stt: 3, full_name: "Lê Hoàng Cường", team: "Tổ 3" },
    { stt: 4, full_name: "Phạm Minh Dung", team: "Tổ 4" },
  ];
  sampleRows.forEach((row) => sheet.addRow(row));

  const output = await workbook.xlsx.writeBuffer();
  return Buffer.from(output);
}

