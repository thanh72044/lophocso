import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });

  const cookieStore = await cookies();
  const isFetch = request.headers.get("x-signout-fetch") === "1";
  const { origin } = new URL(request.url);

  const response = isFetch
    ? NextResponse.json({ ok: true }, { status: 200 })
    : NextResponse.redirect(`${origin}/login?reason=signed_out`, {
        status: 303,
      });

  // Dọn sạch mọi cookie phiên Supabase còn sót lại trên trình duyệt
  for (const cookie of cookieStore.getAll()) {
    if (cookie.name.startsWith("sb-")) {
      response.cookies.set(cookie.name, "", {
        path: "/",
        maxAge: 0,
      });
    }
  }

  response.headers.set("Cache-Control", "no-store");
  return response;
}
