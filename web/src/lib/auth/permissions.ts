export type UserRole = "teacher" | "admin";
export type UserPlan = "free" | "pro";

export interface ProfileAccess {
  role?: UserRole | null;
  plan?: UserPlan | null;
  ai_credits?: number | null;
}

export interface PlanLimits {
  maxClasses: number | null; // null = không giới hạn
  maxStudentsPerClass: number | null;
  maxExamVariants: number;
  maxLivePlayers: number;
}

/**
 * Xác định quyền người dùng từ cả cột `profiles.role` lẫn `user.app_metadata.role`
 * (chỉ Service Role trên server mới ghi được `app_metadata`, người dùng không tự sửa được).
 */
export function resolveUserRole(
  profileRole: string | null | undefined,
  appMetadata: unknown
): UserRole {
  if (profileRole === "admin") return "admin";
  if (
    appMetadata &&
    typeof appMetadata === "object" &&
    (appMetadata as Record<string, unknown>).role === "admin"
  ) {
    return "admin";
  }
  return "teacher";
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

export function getPlanLimits(
  profile: ProfileAccess | null | undefined
): PlanLimits {
  if (isAdminUser(profile)) {
    return {
      maxClasses: null,
      maxStudentsPerClass: null,
      maxExamVariants: 12,
      maxLivePlayers: 60,
    };
  }

  if (profile?.plan === "pro") {
    return {
      maxClasses: null,
      maxStudentsPerClass: 60,
      maxExamVariants: 12,
      maxLivePlayers: 60,
    };
  }

  return {
    maxClasses: 1,
    maxStudentsPerClass: 20,
    maxExamVariants: 2,
    maxLivePlayers: 15,
  };
}
