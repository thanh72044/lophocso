import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadTypeScript } from "./load-typescript.mjs";

const billingLib = loadTypeScript("src/lib/billing/packages.ts");
const permLib = loadTypeScript("src/lib/auth/permissions.ts");
const { PricingWorkspace } = loadTypeScript(
  "src/components/billing/PricingWorkspace.tsx"
);

test("Danh mục gói cước khớp bảng giá Freemium và hàm sinh mã đơn / VietQR chuẩn", () => {
  const credits20 = billingLib.getBillingPackage("credits_20");
  const proMonth = billingLib.getBillingPackage("pro_month");
  const proSemester = billingLib.getBillingPackage("pro_semester");
  const proYear = billingLib.getBillingPackage("pro_year");

  assert.equal(credits20?.amountVnd, 59000);
  assert.equal(credits20?.aiCreditsBonus, 20);
  assert.equal(credits20?.grantsPro, false);

  assert.equal(proMonth?.amountVnd, 129000);
  assert.equal(proMonth?.durationDays, 30);
  assert.equal(proMonth?.grantsPro, true);

  assert.equal(proSemester?.amountVnd, 450000);
  assert.equal(proSemester?.durationDays, 150);
  assert.equal(proYear?.amountVnd, 790000);

  const code = billingLib.generateOrderCode(new Date("2026-12-28T03:00:00Z"));
  assert.match(code, /^LHS261228[0-9A-F]{6}$/);

  const memo = billingLib.buildTransferDescription(code);
  assert.equal(memo, `LOPHOCSO ${code}`);

  const qrUrl = billingLib.buildVietQrImageUrl({
    bankBin: "970422",
    accountNo: "0123456789",
    accountName: "NGUYEN VAN A",
    amountVnd: 129000,
    description: memo,
  });
  assert.ok(qrUrl.startsWith("https://img.vietqr.io/image/970422-0123456789-compact2.png?"));
  assert.ok(qrUrl.includes("amount=129000"));
  assert.ok(qrUrl.includes(encodeURIComponent(memo)));

  // Thiếu số tài khoản -> trả null an toàn thay vì tạo ảnh hỏng
  assert.equal(
    billingLib.buildVietQrImageUrl({
      bankBin: "970422",
      accountNo: "",
      accountName: "",
      amountVnd: 59000,
      description: memo,
    }),
    null
  );
});

test("extractOrderCodeFromTransferText & verifyWebhookSecret xử lý đúng SePay và Casso", () => {
  assert.equal(
    billingLib.extractOrderCodeFromTransferText("MBVCB.123 LOPHOCSO LHS261228A1B2C3 FT26"),
    "LHS261228A1B2C3"
  );
  // Trường hợp ngân hàng ghép dính không có dấu cách & chữ thường
  assert.equal(
    billingLib.extractOrderCodeFromTransferText("lophocsolhs261228a1b2c3"),
    "LHS261228A1B2C3"
  );
  assert.equal(
    billingLib.extractOrderCodeFromTransferText("Chuyen tien an trua"),
    null
  );

  // Xác thực secret constant-time hỗ trợ Apikey, Bearer và secure-token
  assert.equal(
    billingLib.verifyWebhookSecret({
      authorizationHeader: "Apikey my-super-secret-123",
      expectedSecret: "my-super-secret-123",
    }),
    true
  );
  assert.equal(
    billingLib.verifyWebhookSecret({
      authorizationHeader: "Bearer my-super-secret-123",
      expectedSecret: "my-super-secret-123",
    }),
    true
  );
  assert.equal(
    billingLib.verifyWebhookSecret({
      secureTokenHeader: "my-super-secret-123",
      expectedSecret: "my-super-secret-123",
    }),
    true
  );
  assert.equal(
    billingLib.verifyWebhookSecret({
      authorizationHeader: "Apikey wrong-secret",
      expectedSecret: "my-super-secret-123",
    }),
    false
  );
});

test("parseSepayOrCassoPayload chuẩn hóa đúng giao dịch tiền vào và bỏ qua tiền ra", () => {
  const sepayIn = billingLib.parseSepayOrCassoPayload({
    transferType: "in",
    transferAmount: 450000,
    content: "LOPHOCSO LHS261228AABBCC",
    referenceCode: "FT123",
  });
  assert.equal(sepayIn.length, 1);
  assert.equal(sepayIn[0].amountVnd, 450000);
  assert.ok(sepayIn[0].content.includes("LHS261228AABBCC"));

  const sepayOut = billingLib.parseSepayOrCassoPayload({
    transferType: "out",
    transferAmount: 450000,
    content: "LOPHOCSO LHS261228AABBCC",
  });
  assert.equal(sepayOut.length, 0);

  const cassoArr = billingLib.parseSepayOrCassoPayload({
    error: 0,
    data: [
      { amount: 59000, description: "LOPHOCSO LHS261228001122", tid: "T1" },
      { amount: -20000, description: "Chi tieu", tid: "T2" },
    ],
  });
  assert.equal(cassoArr.length, 1);
  assert.equal(cassoArr[0].amountVnd, 59000);
});

test("computeNextPlanState cộng dồn thời hạn Pro không mất ngày cũ và giữ nguyên gói khi nạp lượt", () => {
  const nowMs = Date.parse("2026-12-28T00:00:00.000Z");

  // 1. Tài khoản Free nạp Combo 20 lượt -> vẫn là Free, +20 AI credits
  const afterCredits = billingLib.computeNextPlanState({
    currentPlan: "free",
    currentExpiresAt: null,
    currentAiCredits: 3,
    pkg: billingLib.getBillingPackage("credits_20"),
    nowMs,
  });
  assert.equal(afterCredits.plan, "free");
  assert.equal(afterCredits.planExpiresAt, null);
  assert.equal(afterCredits.aiCredits, 23);

  // 2. Tài khoản Free nâng Pro Tháng -> plan = pro, +30 ngày, +60 AI
  const afterMonth = billingLib.computeNextPlanState({
    currentPlan: "free",
    currentExpiresAt: null,
    currentAiCredits: 5,
    pkg: billingLib.getBillingPackage("pro_month"),
    nowMs,
  });
  assert.equal(afterMonth.plan, "pro");
  assert.equal(afterMonth.aiCredits, 65);
  assert.equal(
    afterMonth.planExpiresAt,
    new Date(nowMs + 30 * 86400 * 1000).toISOString()
  );

  // 3. Đang còn 10 ngày Pro mua thêm Pro Học kỳ (150 ngày) -> cộng dồn thành 160 ngày!
  const tenDaysLaterIso = new Date(nowMs + 10 * 86400 * 1000).toISOString();
  const afterExtend = billingLib.computeNextPlanState({
    currentPlan: "pro",
    currentExpiresAt: tenDaysLaterIso,
    currentAiCredits: 12,
    pkg: billingLib.getBillingPackage("pro_semester"),
    nowMs,
  });
  assert.equal(afterExtend.plan, "pro");
  assert.equal(afterExtend.aiCredits, 312);
  assert.equal(
    afterExtend.planExpiresAt,
    new Date(nowMs + 160 * 86400 * 1000).toISOString()
  );
});

test("SSR render PricingWorkspace hiển thị đầy đủ 4 gói, so sánh quyền lợi và lịch sử đơn hàng", () => {
  const html = renderToStaticMarkup(
    React.createElement(PricingWorkspace, {
      initialPlan: "free",
      initialPlanExpiresAt: null,
      initialAiCredits: 5,
      isAdmin: false,
      initialOrders: [
        {
          id: "ord-1",
          user_id: "u-1",
          order_code: "LHS261228AABBCC",
          package_type: "pro_semester",
          amount_vnd: 450000,
          status: "pending",
          paid_at: null,
          created_at: "2026-12-28T02:00:00.000Z",
        },
      ],
      initialBankInfo: {
        bankBin: "970422",
        bankShortName: "MB Bank (Quân Đội)",
        accountNo: "0123456789",
        accountName: "TRAN THANH",
        configured: true,
      },
    })
  );

  assert.ok(html.includes("Combo Nạp Lượt AI"));
  assert.ok(html.includes("Gói Pro Tháng"));
  assert.ok(html.includes("Gói Pro Học Kỳ"));
  assert.ok(html.includes("Gói Pro Năm Học"));
  assert.ok(html.includes("LHS261228AABBCC"));
  assert.ok(html.includes("Mở mã QR"));
  assert.ok(html.includes("So sánh quyền lợi: Miễn phí (0đ) vs"));

  // Kiểm tra getPackageComparisonRows phân biệt đúng gói nạp lượt AI vs gói Pro
  const creditsRows = billingLib.getPackageComparisonRows(
    billingLib.getBillingPackage("credits_20")
  );
  assert.ok(
    creditsRows.some((r) => r.selectedValue.includes("+20 lượt AI"))
  );
  assert.ok(
    creditsRows.some((r) =>
      r.selectedValue.includes("Giữ nguyên theo gói tài khoản hiện tại")
    )
  );

  const yearRows = billingLib.getPackageComparisonRows(
    billingLib.getBillingPackage("pro_year")
  );
  assert.ok(yearRows.some((r) => r.selectedValue.includes("+600 lượt AI")));
  assert.ok(
    yearRows.some((r) => r.selectedValue.includes("Ưu tiên cao nhất"))
  );
});

test("Chế độ Beta Full Access mở toàn bộ quyền Pro cho tài khoản Free và bật/tắt gọn bằng 1 cờ", () => {
  const freeUser = { role: "teacher", plan: "free", ai_credits: 20 };

  // Khi bật Beta Full Access -> tài khoản thường được hưởng full Pro
  assert.equal(permLib.hasProAccess(freeUser, { betaFullAccess: true }), true);
  const betaLimits = permLib.getPlanLimits(freeUser, { betaFullAccess: true });
  assert.equal(betaLimits.maxClasses, null);
  assert.equal(betaLimits.maxStudentsPerClass, 60);
  assert.equal(betaLimits.maxExamVariants, 12);
  assert.equal(betaLimits.maxLivePlayers, 60);

  // Khi tắt Beta (mở bán chính thức) -> quay về giới hạn Freemium chuẩn
  assert.equal(permLib.hasProAccess(freeUser, { betaFullAccess: false }), false);
  const freeLimits = permLib.getPlanLimits(freeUser, { betaFullAccess: false });
  assert.equal(freeLimits.maxClasses, 1);
  assert.equal(freeLimits.maxStudentsPerClass, 20);
  assert.equal(freeLimits.maxExamVariants, 2);
  assert.equal(freeLimits.maxLivePlayers, 15);

  // SSR PricingWorkspace ở chế độ Beta hiển thị banner miễn phí và không hiện nút thu tiền
  const betaHtml = renderToStaticMarkup(
    React.createElement(PricingWorkspace, {
      initialPlan: "free",
      initialPlanExpiresAt: null,
      initialAiCredits: 20,
      isAdmin: false,
      betaFullAccess: true,
      initialOrders: [],
      initialBankInfo: {
        bankBin: "",
        bankShortName: "Ngân hàng",
        accountNo: "",
        accountName: "",
        configured: false,
      },
    })
  );
  assert.ok(betaHtml.includes("PHÁT HÀNH THỬ NGHIỆM (BETA)"));
  assert.ok(betaHtml.includes("Đang mở miễn phí (Bản Beta)"));
  assert.equal(betaHtml.includes("Thanh toán VietQR"), false);
});

