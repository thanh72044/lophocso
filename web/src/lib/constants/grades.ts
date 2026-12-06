export interface GradeGroup {
  label: string;
  options: readonly string[];
}

export const GRADE_GROUPS: readonly GradeGroup[] = [
  {
    label: "Tiểu học (Thông tư 27)",
    options: ["Lớp 1", "Lớp 2", "Lớp 3", "Lớp 4", "Lớp 5"],
  },
  {
    label: "THCS (Công văn 7991)",
    options: ["Lớp 6", "Lớp 7", "Lớp 8", "Lớp 9"],
  },
  {
    label: "THPT (Công văn 7991)",
    options: ["Lớp 10", "Lớp 11", "Lớp 12"],
  },
  {
    label: "Khác",
    options: ["Ôn thi Tuyển sinh 10", "Ôn thi Tốt nghiệp THPT", "Lớp khác"],
  },
] as const;

export const ALL_STANDARD_GRADES: readonly string[] = GRADE_GROUPS.flatMap(
  (group) => group.options
);

