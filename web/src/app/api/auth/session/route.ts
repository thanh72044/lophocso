import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { resolveUserRole } from "@/lib/auth/permissions";

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { authenticated: false, user: null },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  const typedProfile = profile as {
    full_name?: string | null;
    plan?: string | null;
    role?: string | null;
  } | null;
  const role = resolveUserRole(typedProfile?.role, user.app_metadata);

  return NextResponse.json(
    {
      authenticated: true,
      user: {
        id: user.id,
        email: user.email ?? "",
        fullName:
          typedProfile?.full_name ??
          (user.user_metadata?.full_name as string | undefined) ??
          "",
        plan: typedProfile?.plan ?? "free",
        role,
      },
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
