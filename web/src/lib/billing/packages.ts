import crypto from "node:crypto";

export type BillingPackageType =
  | "credits_20"
  | "pro_month"
  | "pro_semester"
  | "pro_year";

export interface BillingPackageDef {
  id: BillingPackageType;
  name: string;
  badge?: string;
  tagline: string;
  amountVnd: number;
  durationDays: number | null; // null = gói nạp lượt không giới hạn ngày
  aiCreditsBonus: number;
  grantsPro: boolean;
  popular?: boolean;
  highlights: readonly string[];
}

export interface PaymentOrderRow {
  id: string;
  user_id: string;
  order_code: string;
  package_type: BillingPackageType;
  amount_vnd: number;
  status: "pending" | "paid" | "expired";
  paid_at: string | null;
  created_at: string;
}

export interface BankTransferConfig {
  bankBin: string;
  bankShortName: string;
  accountNo: string;
  accountName: string;
  configured: boolean;
}

export interface IncomingBankTransfer {
  amountVnd: number;
  content: string;
  referenceCode: string | null;
}

/** Danh mục ngân hàng Việt Nam phổ biến (tra cứu tên hiển thị từ mã BIN VietQR). */
export const VIETQR_BANK_NAMES: Record<string, string> = {
  "970422": "MB Bank (Quân Đội)",
  "970436": "Vietcombank",
  "970407": "Techcombank",
  "970418": "BIDV",
  "970415": "VietinBank",
  "970405": "Agribank",
  "970416": "ACB",
  "970432": "VPBank",
  "970423": "TPBank",
  "970403": "Sacombank",
  "970441": "VIB",
  "970437": "HDBank",
  "970448": "OCB",
  "970426": "MSB",
};

/**
 * Danh mục gói cước chuẩn theo mô hình kinh doanh Freemium của LớpHọcSố.
 */
export const BILLING_PACKAGES: readonly BillingPackageDef[] = [
  {
    id: "credits_20",
    name: "Combo Nạp Lượt AI",
    badge: "Dễ bắt đầu",
    tagline: "Phù hợp thầy cô chỉ cần sinh thêm câu hỏi & nhận xét AI",
    amountVnd: 59000,
    durationDays: null,
    aiCreditsBonus: 20,
    grantsPro: false,
    highlights: [
      "Cộng ngay +20 lượt gọi AI (sinh câu hỏi, đổi số, nhận xét)",
      "Lượt AI không bị hết hạn theo tháng",
      "Kích hoạt tự động sau 5–30 giây khi chuyển khoản",
    ],
  },
  {
    id: "pro_month",
    name: "Gói Pro Tháng",
    tagline: "Mở toàn bộ tính năng lớp học, trộn đề sạch & báo cáo phụ huynh",
    amountVnd: 129000,
    durationDays: 30,
    aiCreditsBonus: 60,
    grantsPro: true,
    highlights: [
      "Không giới hạn số lớp (tối đa 60 HS/lớp)",
      "Trộn 4–12 mã đề Word sạch, không watermark",
      "Phòng Game Live QR tối đa 60 học sinh",
      "Mở khóa Xuất Excel bảng điểm & Link phiếu Zalo Phụ huynh",
      "Tặng kèm +60 lượt AI sử dụng trong tháng",
    ],
  },
  {
    id: "pro_semester",
    name: "Gói Pro Học Kỳ",
    badge: "Phổ biến nhất",
    tagline: "Trọn 1 học kỳ (5 tháng) — tiết kiệm ~30% so với gói tháng",
    amountVnd: 450000,
    durationDays: 150,
    aiCreditsBonus: 300,
    grantsPro: true,
    popular: true,
    highlights: [
      "Toàn bộ quyền lợi gói Pro trong 150 ngày (~5 tháng)",
      "Trộn 4–12 mã đề Word sạch & Xuất bảng điểm Excel",
      "Link phiếu điện tử gửi Zalo cho từng Phụ huynh",
      "Tặng kèm +300 lượt AI (tương đương 60 lượt/tháng)",
    ],
  },
  {
    id: "pro_year",
    name: "Gói Pro Năm Học",
    badge: "Tiết kiệm nhất",
    tagline: "Dùng trọn năm học 12 tháng không lo gián đoạn",
    amountVnd: 790000,
    durationDays: 365,
    aiCreditsBonus: 600,
    grantsPro: true,
    highlights: [
      "Toàn bộ quyền lợi gói Pro suốt 365 ngày",
      "Tặng kèm +600 lượt AI dùng xuyên suốt năm học",
      "Ưu tiên cập nhật mẫu đề mới theo Bộ GD&ĐT",
    ],
  },
];

export function getBillingPackage(
  packageType: string | null | undefined
): BillingPackageDef | null {
  return BILLING_PACKAGES.find((p) => p.id === packageType) ?? null;
}

export function formatVnd(amount: number): string {
  const safe = Math.max(0, Math.round(Number(amount) || 0));
  return `${safe.toLocaleString("vi-VN")}đ`;
}

export interface PackageComparisonRow {
  feature: string;
  freeValue: string;
  selectedValue: string;
  highlighted?: boolean;
}

/**
 * Tạo bảng so sánh động giữa Gói Miễn phí (0đ) và đúng gói người dùng đang trỏ / chọn.
 */
export function getPackageComparisonRows(
  pkg: BillingPackageDef
): PackageComparisonRow[] {
  const costSummary = !pkg.durationDays
    ? `${formatVnd(pkg.amountVnd)} · Lượt AI không hết hạn`
    : pkg.id === "pro_semester"
      ? `${formatVnd(pkg.amountVnd)} / ${pkg.durationDays} ngày (~${formatVnd(Math.round(pkg.amountVnd / 5))}/tháng)`
      : pkg.id === "pro_year"
        ? `${formatVnd(pkg.amountVnd)} / ${pkg.durationDays} ngày (~${formatVnd(Math.round(pkg.amountVnd / 12))}/tháng)`
        : `${formatVnd(pkg.amountVnd)} / ${pkg.durationDays} ngày`;

  if (!pkg.grantsPro) {
    return [
      {
        feature: "Chi phí & Thời hạn",
        freeValue: "0đ · Dùng thử",
        selectedValue: costSummary,
        highlighted: true,
      },
      {
        feature: "Lượt gọi AI (Sinh câu, Đổi số, Nhận xét)",
        freeValue: "5 lượt tặng lần đầu",
        selectedValue: `+${pkg.aiCreditsBonus} lượt AI (cộng dồn, không hết hạn)`,
        highlighted: true,
      },
      {
        feature: "Quản lý Lớp & Học sinh",
        freeValue: "Tối đa 1 lớp / 20 HS",
        selectedValue: "Giữ nguyên theo gói tài khoản hiện tại",
        highlighted: false,
      },
      {
        feature: "Trộn mã đề & Xuất Word",
        freeValue: "2 mã đề (có watermark nhỏ)",
        selectedValue: "Giữ nguyên theo gói tài khoản hiện tại",
        highlighted: false,
      },
      {
        feature: "Phòng Game Live QR",
        freeValue: "Tối đa 15 học sinh",
        selectedValue: "Giữ nguyên theo gói tài khoản hiện tại",
        highlighted: false,
      },
      {
        feature: "Xuất Excel bảng điểm & Link Zalo Phụ huynh",
        freeValue: "Đã khóa",
        selectedValue: "Mở khóa khi đăng ký Gói Pro",
        highlighted: false,
      },
    ];
  }

  return [
    {
      feature: "Chi phí & Thời hạn",
      freeValue: "0đ · Dùng thử",
      selectedValue: costSummary,
      highlighted: true,
    },
    {
      feature: "Lượt gọi AI (Sinh câu, Đổi số, Nhận xét)",
      freeValue: "5 lượt tặng lần đầu",
      selectedValue: `Tặng kèm +${pkg.aiCreditsBonus} lượt AI`,
      highlighted: true,
    },
    {
      feature: "Quản lý Lớp & Học sinh",
      freeValue: "Tối đa 1 lớp / 20 HS",
      selectedValue: "Không giới hạn lớp · 60 HS/lớp",
      highlighted: true,
    },
    {
      feature: "Trộn mã đề & Xuất Word",
      freeValue: "2 mã đề (có watermark nhỏ)",
      selectedValue: "4–12 mã đề sạch, không watermark",
      highlighted: true,
    },
    {
      feature: "Phòng Game Live QR",
      freeValue: "Tối đa 15 học sinh",
      selectedValue: "Tối đa 60 học sinh",
      highlighted: true,
    },
    {
      feature: "Xuất Excel bảng điểm & Link Zalo Phụ huynh",
      freeValue: "Đã khóa",
      selectedValue: "Mở khóa toàn bộ",
      highlighted: true,
    },
    {
      feature: "Hỗ trợ & Cập nhật mẫu Bộ GD&ĐT",
      freeValue: "Cơ bản",
      selectedValue:
        pkg.id === "pro_year"
          ? "Ưu tiên cao nhất suốt năm học"
          : "Ưu tiên hỗ trợ kỹ thuật",
      highlighted: true,
    },
  ];
}

/** Sinh mã đơn thanh toán ngắn gọn, không dấu/khoảng trắng để ngân hàng không cắt nội dung CK. */
export function generateOrderCode(nowDate: Date = new Date()): string {
  const yy = String(nowDate.getUTCFullYear()).slice(-2);
  const mm = String(nowDate.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(nowDate.getUTCDate()).padStart(2, "0");
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `LHS${yy}${mm}${dd}${rand}`;
}

export function buildTransferDescription(orderCode: string): string {
  return `LOPHOCSO ${orderCode.trim().toUpperCase()}`;
}

/**
 * Tạo đường link ảnh VietQR chuẩn (img.vietqr.io) kèm sẵn số tiền & nội dung chuyển khoản.
 * Trả về null nếu chưa cấu hình tài khoản ngân hàng trong biến môi trường.
 */
export function buildVietQrImageUrl(params: {
  bankBin: string;
  accountNo: string;
  accountName: string;
  amountVnd: number;
  description: string;
}): string | null {
  const bin = params.bankBin.trim();
  const acc = params.accountNo.trim();
  if (!bin || !acc) return null;

  const queryParts: string[] = [];
  if (params.amountVnd > 0) {
    queryParts.push(`amount=${Math.round(params.amountVnd)}`);
  }
  if (params.description.trim()) {
    queryParts.push(`addInfo=${encodeURIComponent(params.description.trim())}`);
  }
  if (params.accountName.trim()) {
    queryParts.push(
      `accountName=${encodeURIComponent(params.accountName.trim())}`
    );
  }

  return `https://img.vietqr.io/image/${encodeURIComponent(bin)}-${encodeURIComponent(acc)}-compact2.png?${queryParts.join("&")}`;
}

/**
 * Bóc tách mã đơn `LHS...` từ nội dung chuyển khoản ngân hàng (chịu được trường hợp ngân hàng bỏ khoảng trắng hoặc đổi chữ thường).
 */
export function extractOrderCodeFromTransferText(
  rawText: string | null | undefined
): string | null {
  if (!rawText || typeof rawText !== "string") return null;
  const upper = rawText.toUpperCase();
  const match = /LHS[0-9A-Z]{8,16}/.exec(upper);
  return match ? match[0] : null;
}

/**
 * Kiểm tra chữ ký / API Key webhook SePay hoặc Casso bằng so sánh constant-time (chống timing attack).
 * Hỗ trợ:
 * - SePay: `Authorization: Apikey <SECRET>` hoặc `Authorization: Bearer <SECRET>`
 * - Casso: `secure-token: <SECRET>` hoặc `x-api-key: <SECRET>`
 */
export function verifyWebhookSecret(params: {
  authorizationHeader?: string | null;
  secureTokenHeader?: string | null;
  apiKeyHeader?: string | null;
  expectedSecret: string;
}): boolean {
  const expected = params.expectedSecret.trim();
  if (!expected) return false;

  const candidates: string[] = [];
  const auth = (params.authorizationHeader ?? "").trim();
  if (auth) {
    const stripped = auth.replace(/^(?:Apikey|Bearer)\s+/i, "").trim();
    if (stripped) candidates.push(stripped);
  }
  if (params.secureTokenHeader?.trim()) {
    candidates.push(params.secureTokenHeader.trim());
  }
  if (params.apiKeyHeader?.trim()) {
    candidates.push(params.apiKeyHeader.trim());
  }

  const expectedBuf = Buffer.from(expected, "utf8");
  for (const cand of candidates) {
    const candBuf = Buffer.from(cand, "utf8");
    if (
      candBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(candBuf, expectedBuf)
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Chuẩn hóa payload webhook từ cả SePay (object đơn) và Casso (mảng data) sang danh sách giao dịch tiền vào.
 */
export function parseSepayOrCassoPayload(
  body: unknown
): IncomingBankTransfer[] {
  if (!body || typeof body !== "object") return [];
  const root = body as Record<string, unknown>;

  // Dạng Casso: { error: 0, data: [{ amount, description, tid, ... }] }
  if (Array.isArray(root.data)) {
    const list: IncomingBankTransfer[] = [];
    for (const item of root.data) {
      if (!item || typeof item !== "object") continue;
      const rec = item as Record<string, unknown>;
      const amount = Number(rec.amount ?? rec.transferAmount ?? 0);
      if (!Number.isFinite(amount) || amount <= 0) continue;
      const content = String(rec.description ?? rec.content ?? "").trim();
      list.push({
        amountVnd: Math.round(amount),
        content,
        referenceCode: rec.tid ? String(rec.tid) : null,
      });
    }
    return list;
  }

  // Dạng SePay: { transferType: "in" | "out", transferAmount, content, description, code, referenceCode }
  const transferType = String(root.transferType ?? "in").toLowerCase();
  if (transferType && transferType !== "in") {
    return [];
  }

  const amount = Number(root.transferAmount ?? root.amount ?? 0);
  if (!Number.isFinite(amount) || amount <= 0) return [];

  const combinedContent = [root.code, root.content, root.description]
    .filter((v) => typeof v === "string" && v.trim())
    .join(" ");

  return [
    {
      amountVnd: Math.round(amount),
      content: combinedContent,
      referenceCode: root.referenceCode ? String(root.referenceCode) : null,
    },
  ];
}

/**
 * Tính trạng thái gói cước & lượt AI mới sau khi đơn hàng được thanh toán thành công.
 * - Gói Pro cộng dồn thời hạn nếu tài khoản đang còn hạn Pro (không làm mất ngày cũ).
 * - Gói nạp lượt chỉ cộng thêm ai_credits, giữ nguyên gói hiện tại.
 */
export function computeNextPlanState(params: {
  currentPlan: "free" | "pro";
  currentExpiresAt: string | null;
  currentAiCredits: number;
  pkg: BillingPackageDef;
  nowMs: number;
}): {
  plan: "free" | "pro";
  planExpiresAt: string | null;
  aiCredits: number;
} {
  const safeCredits = Math.max(0, Math.round(Number(params.currentAiCredits) || 0));
  const nextCredits = safeCredits + params.pkg.aiCreditsBonus;

  if (!params.pkg.grantsPro || !params.pkg.durationDays) {
    return {
      plan: params.currentPlan,
      planExpiresAt: params.currentExpiresAt,
      aiCredits: nextCredits,
    };
  }

  const existingMs = params.currentExpiresAt
    ? Date.parse(params.currentExpiresAt)
    : NaN;
  const baseMs =
    params.currentPlan === "pro" &&
    !Number.isNaN(existingMs) &&
    existingMs > params.nowMs
      ? existingMs
      : params.nowMs;

  const nextExpiresIso = new Date(
    baseMs + params.pkg.durationDays * 24 * 60 * 60 * 1000
  ).toISOString();

  return {
    plan: "pro",
    planExpiresAt: nextExpiresIso,
    aiCredits: nextCredits,
  };
}
