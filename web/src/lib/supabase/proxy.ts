import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/classes",
  "/exams",
  "/play",
  "/reports",
  "/pricing",
  "/reset-password",
];

const PROTECTED_API_PREFIXES = [
  "/api/classes/parse-excel",
  "/api/ai",
  "/api/exams",
  "/api/game/sessions",
  "/api/reports",
  "/api/payments",
];

function copyCookies(source: NextResponse, target: NextResponse) {
  for (const cookie of source.cookies.getAll()) {
    target.cookies.set(cookie);
  }
  return target;
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return supabaseResponse;
  }

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  // Quan trọng: luôn gọi getUser() để xác thực & tự gia hạn session phía server
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const isProtectedApi = PROTECTED_API_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if (!user && isProtectedApi) {
    const unauthorized = NextResponse.json(
      { error: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
    return copyCookies(supabaseResponse, unauthorized);
  }

  const isProtectedRoute = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if (!user && isProtectedRoute) {
    const hadSessionCookie = request.cookies
      .getAll()
      .some((cookie) => cookie.name.startsWith("sb-"));
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    if (hadSessionCookie) {
      loginUrl.searchParams.set("reason", "session_expired");
    }
    loginUrl.searchParams.set("next", pathname);
    const redirectRes = NextResponse.redirect(loginUrl);
    redirectRes.headers.set("Cache-Control", "no-store");
    return copyCookies(supabaseResponse, redirectRes);
  }

  if (user && pathname === "/login") {
    const dashboardUrl = request.nextUrl.clone();
    dashboardUrl.pathname = "/dashboard";
    dashboardUrl.search = "";
    const redirectRes = NextResponse.redirect(dashboardUrl);
    return copyCookies(supabaseResponse, redirectRes);
  }

  if (isProtectedRoute) {
    supabaseResponse.headers.set(
      "Cache-Control",
      "private, no-store, max-age=0"
    );
    supabaseResponse.headers.set("Vary", "Cookie");
  }

  return supabaseResponse;
}
