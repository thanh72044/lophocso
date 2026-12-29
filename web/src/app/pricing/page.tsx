import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/AppShell";
import {
  isAdminUser,
  isBetaFullAccessEnabled,
  resolveUserRole,
} from "@/lib/auth/permissions";
import { ensureBetaAiCreditsIfEligible } from "@/lib/ai/credits";
import type { PaymentOrderRow } from "@/lib/billing/packages";
import { getServerBankConfig } from "@/lib/billing/vietqrServer";
import { PricingWorkspace } from "@/components/billing/PricingWorkspace";

interface ProfileRow {
  id: string;
  full_name: string | null;
  email: string | null;
  role?: "teacher" | "admin";
  plan: "free" | "pro";
  plan_expires_at?: string | null;
  ai_credits: number;
}

async function PricingContent() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [{ data: profileData }, { data: ordersData }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase
      .from("payment_orders")
      .select(
        "id, user_id, order_code, package_type, amount_vnd, status, paid_at, created_at"
      )
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  const rawProfile: ProfileRow = (profileData as ProfileRow | null) ?? {
    id: user.id,
    full_name:
      (user.user_metadata?.full_name as string | undefined) ??
      (user.user_metadata?.name as string | undefined) ??
      "",
    email: user.email ?? "",
    role: "teacher",
    plan: "free",
    plan_expires_at: null,
    ai_credits: 5,
  };
  const role = resolveUserRole(rawProfile.role, user.app_metadata);
  const adminFlag = isAdminUser({ role });
  const effectiveCredits = adminFlag
    ? rawProfile.ai_credits
    : await ensureBetaAiCreditsIfEligible(user.id, rawProfile.ai_credits);

  const profile: ProfileRow = {
    ...rawProfile,
    role,
    ai_credits: effectiveCredits,
  };

  return (
    <AppShell
      fullName={profile.full_name ?? ""}
      email={profile.email ?? user.email ?? ""}
      role={profile.role ?? "teacher"}
      plan={profile.plan}
      aiCredits={profile.ai_credits}
      activePath="/pricing"
      pageTitle="Nâng cấp Gói Pro & VietQR"
    >
      <main
        id="main-content"
        className="mx-auto w-full min-w-0 max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8"
      >
        <PricingWorkspace
          key={user.id}
          initialPlan={profile.plan}
          initialPlanExpiresAt={profile.plan_expires_at ?? null}
          initialAiCredits={profile.ai_credits}
          isAdmin={adminFlag}
          betaFullAccess={isBetaFullAccessEnabled()}
          initialOrders={(ordersData as PaymentOrderRow[] | null) ?? []}
          initialBankInfo={getServerBankConfig()}
        />
      </main>
    </AppShell>
  );
}

export default function PricingPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#f7f8fa] text-sm text-zinc-500">
          Đang tải bảng giá &amp; gói cước...
        </div>
      }
    >
      <PricingContent />
    </Suspense>
  );
}

