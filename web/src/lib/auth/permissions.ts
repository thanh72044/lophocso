export type UserRole = "teacher" | "admin";
export type UserPlan = "free" | "pro";

export interface ProfileAccess {
  role?: UserRole | null;
  plan?: UserPlan | null;
  ai_credits?: number | null;
}

/**
 * Tài khoản admin hoặc gói Pro đang hoạt động có toàn quyền tính năng
 * (không bị giới hạn 1 lớp, 20 HS, 15 HS vào game, 2 mã đề có watermark).
 */
export function isAdminUser(profile: ProfileAccess | null | undefined): boolean {
  return profile?.role === "admin";
}

export function hasProAccess(profile: ProfileAccess | null | undefined): boolean {
  return isAdminUser(profile) || profile?.plan === "pro";
}

