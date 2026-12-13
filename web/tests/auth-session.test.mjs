import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import routerContext from "next/dist/shared/lib/app-router-context.shared-runtime.js";
import { loadTypeScript } from "./load-typescript.mjs";

const permissions = loadTypeScript("src/lib/auth/permissions.ts");
const { SignOutButton } = loadTypeScript(
  "src/components/auth/SignOutButton.tsx"
);
const { AppShell } = loadTypeScript("src/components/layout/AppShell.tsx");

test("resolveUserRole nhận diện quyền admin từ profiles.role và app_metadata", () => {
  assert.equal(permissions.resolveUserRole("admin", {}), "admin");
  assert.equal(
    permissions.resolveUserRole(undefined, { role: "admin" }),
    "admin"
  );
  assert.equal(
    permissions.resolveUserRole("teacher", { role: "admin" }),
    "admin"
  );
  assert.equal(
    permissions.resolveUserRole(undefined, { role: "teacher" }),
    "teacher"
  );
  assert.equal(permissions.resolveUserRole(null, null), "teacher");
});

test("SignOutButton hiển thị form POST /auth/signout và nhãn Đăng xuất rõ ràng", () => {
  const router = {
    back() {},
    forward() {},
    refresh() {},
    push() {},
    replace() {},
    prefetch() {},
  };
  for (const variant of ["topbar", "sidebar"]) {
    const html = renderToStaticMarkup(
      React.createElement(
        routerContext.AppRouterContext.Provider,
        { value: router },
        React.createElement(SignOutButton, { variant })
      )
    );
    assert.match(html, /<form[^>]*action="\/auth\/signout"[^>]*method="post"/);
    assert.ok(html.includes('aria-label="Đăng xuất"'));
    assert.ok(html.includes("Đăng xuất"));
  }
});

test("AppShell hiển thị nút Đăng xuất ở đáy Sidebar và không lặp lại trên Topbar", () => {
  const router = {
    back() {},
    forward() {},
    refresh() {},
    push() {},
    replace() {},
    prefetch() {},
  };
  const htmlNormal = renderToStaticMarkup(
    React.createElement(
      routerContext.AppRouterContext.Provider,
      { value: router },
      React.createElement(
        AppShell,
        {
          fullName: "Quản trị viên",
          email: "admin@lophocso.vn",
          role: "admin",
          plan: "pro",
          aiCredits: 9999,
          activePath: "/dashboard",
          pageTitle: "Tổng quan",
          focusMode: false,
        },
        React.createElement("div", null, "Nội dung")
      )
    )
  );
  // Chỉ có duy nhất 1 form Đăng xuất (nằm ở đáy Sidebar, không lặp trên Topbar)
  assert.equal((htmlNormal.match(/action="\/auth\/signout"/g) ?? []).length, 1);
  assert.ok(htmlNormal.includes("Đăng xuất"));
  assert.ok(htmlNormal.includes("Quản trị viên"));
  assert.ok(htmlNormal.includes("AI không giới hạn"));
});

test("Proxy và Signout route bảo vệ session, dọn cookie sb-* và gắn Cache-Control no-store", () => {
  const proxySrc = fs.readFileSync(
    new URL("../src/lib/supabase/proxy.ts", import.meta.url),
    "utf8"
  );
  assert.ok(proxySrc.includes("Cache-Control"));
  assert.ok(proxySrc.includes("no-store"));
  assert.ok(proxySrc.includes("session_expired"));
  assert.ok(proxySrc.includes("copyCookies("));

  const signoutSrc = fs.readFileSync(
    new URL("../src/app/auth/signout/route.ts", import.meta.url),
    "utf8"
  );
  assert.ok(signoutSrc.includes("sb-"));
  assert.ok(signoutSrc.includes("signed_out"));
  assert.ok(signoutSrc.includes("no-store"));
});

test("Mọi trang dữ liệu đều lọc theo user_id và tải lại trang hoàn toàn khi đăng nhập/đăng xuất để không dính cache tài khoản cũ", () => {
  for (const relPath of [
    "../src/app/dashboard/page.tsx",
    "../src/app/classes/page.tsx",
    "../src/app/exams/page.tsx",
    "../src/app/exams/matrix/page.tsx",
  ]) {
    const src = fs.readFileSync(new URL(relPath, import.meta.url), "utf8");
    assert.ok(
      src.includes('.eq("user_id", user.id)'),
      `${relPath} thiếu lọc .eq("user_id", user.id)`
    );
  }

  const signOutBtnSrc = fs.readFileSync(
    new URL("../src/components/auth/SignOutButton.tsx", import.meta.url),
    "utf8"
  );
  assert.ok(signOutBtnSrc.includes("formRef.current?.submit()"));

  const loginFormSrc = fs.readFileSync(
    new URL("../src/components/auth/LoginForm.tsx", import.meta.url),
    "utf8"
  );
  assert.ok(loginFormSrc.includes("window.location.href = nextPath"));
});

