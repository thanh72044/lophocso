"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import {
  BILLING_PACKAGES,
  formatVnd,
  getBillingPackage,
  getPackageComparisonRows,
  type BankTransferConfig,
  type BillingPackageType,
  type PaymentOrderRow,
} from "@/lib/billing/packages";

interface ActiveCheckout {
  order: PaymentOrderRow;
  transferContent: string;
  qrUrl: string | null;
  bankInfo: BankTransferConfig;
}

function formatDateVi(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function PricingWorkspace({
  initialPlan,
  initialPlanExpiresAt,
  initialAiCredits,
  isAdmin,
  betaFullAccess = false,
  initialOrders,
  initialBankInfo,
}: {
  initialPlan: "free" | "pro";
  initialPlanExpiresAt: string | null;
  initialAiCredits: number;
  isAdmin: boolean;
  betaFullAccess?: boolean;
  initialOrders: PaymentOrderRow[];
  initialBankInfo: BankTransferConfig;
}) {
  const [plan, setPlan] = useState<"free" | "pro">(initialPlan);
  const [planExpiresAt, setPlanExpiresAt] = useState<string | null>(
    initialPlanExpiresAt
  );
  const [aiCredits, setAiCredits] = useState<number>(initialAiCredits);
  const [orders, setOrders] = useState<PaymentOrderRow[]>(initialOrders);
  const [bankInfo, setBankInfo] = useState<BankTransferConfig>(initialBankInfo);

  const [creatingPkg, setCreatingPkg] = useState<BillingPackageType | null>(
    null
  );
  const [previewPkgId, setPreviewPkgId] =
    useState<BillingPackageType>("pro_semester");
  const [checkout, setCheckout] = useState<ActiveCheckout | null>(null);
  const [checkingOrder, setCheckingOrder] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [paidBanner, setPaidBanner] = useState<string | null>(null);

  // Tự động kiểm tra trạng thái đơn hàng mỗi 4 giây khi đang mở mã QR chờ chuyển khoản
  useEffect(() => {
    if (!checkout || checkout.order.status !== "pending") return;
    let active = true;
    const orderCode = checkout.order.order_code;

    const timer = window.setInterval(async () => {
      try {
        const res = await fetch(
          `/api/payments/orders/${encodeURIComponent(orderCode)}`,
          { cache: "no-store" }
        );
        if (!res.ok || !active) return;
        const data = (await res.json().catch(() => ({}))) as {
          order?: PaymentOrderRow;
          account?: {
            plan: "free" | "pro";
            planExpiresAt: string | null;
            aiCredits: number;
          };
        };
        if (!active || !data.order) return;

        if (data.order.status === "paid") {
          const updatedOrder = data.order;
          setCheckout((prev) =>
            prev ? { ...prev, order: updatedOrder } : prev
          );
          setOrders((prev) =>
            prev.map((o) => (o.id === updatedOrder.id ? updatedOrder : o))
          );
          if (data.account) {
            setPlan(data.account.plan);
            setPlanExpiresAt(data.account.planExpiresAt);
            setAiCredits(data.account.aiCredits);
          }
          const pkg = getBillingPackage(updatedOrder.package_type);
          setPaidBanner(
            `Thanh toán thành công đơn ${updatedOrder.order_code} (${pkg?.name ?? ""})! Quyền lợi đã được kích hoạt tự động.`
          );
        }
      } catch {
        // Bỏ qua lỗi mạng tạm thời trong lúc polling
      }
    }, 4000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [checkout]);

  async function handleSelectPackage(packageType: BillingPackageType) {
    if (creatingPkg) return;
    setCreatingPkg(packageType);
    setErrorMsg(null);
    setPaidBanner(null);

    try {
      const res = await fetch("/api/payments/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packageType }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        order?: PaymentOrderRow;
        transferContent?: string;
        qrUrl?: string | null;
        bankInfo?: BankTransferConfig;
      };
      if (!res.ok || !data.order) {
        setErrorMsg(data.error ?? "Không thể tạo mã thanh toán VietQR.");
        return;
      }

      const nextOrder = data.order;
      const nextBank = data.bankInfo ?? bankInfo;
      setBankInfo(nextBank);
      setOrders((prev) => {
        const exists = prev.some((o) => o.id === nextOrder.id);
        return exists
          ? prev.map((o) => (o.id === nextOrder.id ? nextOrder : o))
          : [nextOrder, ...prev];
      });

      setCheckout({
        order: nextOrder,
        transferContent: data.transferContent ?? `LOPHOCSO ${nextOrder.order_code}`,
        qrUrl: data.qrUrl ?? null,
        bankInfo: nextBank,
      });
    } catch {
      setErrorMsg("Mất kết nối mạng khi tạo đơn thanh toán.");
    } finally {
      setCreatingPkg(null);
    }
  }

  async function handleOpenExistingOrder(orderCode: string) {
    setCheckingOrder(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/payments/orders/${encodeURIComponent(orderCode)}`,
        { cache: "no-store" }
      );
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        order?: PaymentOrderRow;
        transferContent?: string;
        qrUrl?: string | null;
        bankInfo?: BankTransferConfig;
        account?: {
          plan: "free" | "pro";
          planExpiresAt: string | null;
          aiCredits: number;
        };
      };
      if (!res.ok || !data.order) {
        setErrorMsg(data.error ?? "Không thể tải thông tin đơn hàng.");
        return;
      }

      setOrders((prev) =>
        prev.map((o) => (o.id === data.order!.id ? data.order! : o))
      );
      if (data.account) {
        setPlan(data.account.plan);
        setPlanExpiresAt(data.account.planExpiresAt);
        setAiCredits(data.account.aiCredits);
      }

      if (data.order.status === "paid") {
        const pkg = getBillingPackage(data.order.package_type);
        setPaidBanner(
          `Đơn ${data.order.order_code} (${pkg?.name ?? ""}) đã được xác nhận thanh toán thành công!`
        );
      }

      setCheckout({
        order: data.order,
        transferContent:
          data.transferContent ?? `LOPHOCSO ${data.order.order_code}`,
        qrUrl: data.qrUrl ?? null,
        bankInfo: data.bankInfo ?? bankInfo,
      });
    } catch {
      setErrorMsg("Lỗi kết nối khi kiểm tra trạng thái đơn hàng.");
    } finally {
      setCheckingOrder(false);
    }
  }

  async function handleCopy(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setErrorMsg("Không sao chép tự động được, thầy cô hãy chọn tay nội dung.");
    }
  }

  return (
    <div className="space-y-6 pb-16">
      {/* Banner thông báo Trải nghiệm Beta Full Access */}
      {betaFullAccess && (
        <section className="rounded-2xl border border-teal-300 bg-gradient-to-r from-teal-50 via-emerald-50/70 to-white p-5 shadow-2xs">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-600 px-3 py-0.5 text-[11px] font-bold text-white">
                <Sparkles className="h-3.5 w-3.5" />
                PHÁT HÀNH THỬ NGHIỆM (BETA) · MỞ FULL ACCESS MIỄN PHÍ
              </span>
              <h2 className="mt-2 text-lg font-extrabold tracking-tight text-teal-950">
                Toàn bộ tính năng Gói Pro đang được mở miễn phí cho mọi giáo
                viên trải nghiệm!
              </h2>
              <p className="mt-1 text-xs leading-5 text-teal-900/85">
                Trong giai đoạn Beta, thầy cô được dùng trọn vẹn toàn bộ tính
                năng Pro (không giới hạn lớp, 60 HS/lớp, trộn 4–12 mã đề sạch
                không watermark, Game Live 60 HS, Xuất Excel bảng điểm &amp;
                Link phiếu Zalo Phụ huynh) kèm <strong>20 lượt AI</strong>{" "}
                miễn phí trên mỗi tài khoản — <strong>chưa cần thanh toán</strong>
                . Bảng giá bên dưới là mức giá tham khảo dự kiến sau khi kết
                thúc giai đoạn thử nghiệm.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Banner trạng thái gói hiện tại */}
      <section className="bento-card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-0.5 text-xs font-bold text-teal-800">
              <Crown className="h-3.5 w-3.5 text-orange-500" />
              {isAdmin
                ? "Tài khoản Quản trị viên (Toàn quyền)"
                : plan === "pro"
                  ? "Đang sử dụng Gói Pro"
                  : betaFullAccess
                    ? "Đang mở Beta Full Access (Miễn phí)"
                    : "Đang sử dụng Gói Miễn phí"}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2.5 py-0.5 text-xs font-bold text-orange-700">
              <Sparkles className="h-3.5 w-3.5" />
              {isAdmin ? "AI Vô hạn" : `Còn ${aiCredits} lượt AI`}
            </span>
            {plan === "pro" && planExpiresAt && !isAdmin && (
              <span className="text-xs text-zinc-500">
                Hạn dùng đến: <strong>{formatDateVi(planExpiresAt)}</strong>
              </span>
            )}
          </div>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-zinc-900">
            {betaFullAccess
              ? "Bảng giá dự kiến & Quyền lợi Gói Pro"
              : "Nâng cấp Gói Pro & Nạp Lượt AI qua VietQR"}
          </h1>
          <p className="mt-1 text-xs leading-5 text-zinc-500 sm:text-sm">
            {betaFullAccess
              ? "Tài khoản của thầy cô đã tự động được mở khóa toàn bộ quyền lợi Pro trong giai đoạn thử nghiệm. Chức năng thanh toán VietQR sẽ kích hoạt khi mở bán chính thức."
              : "Chuyển khoản trực tiếp bằng ứng dụng ngân hàng Việt Nam (quét mã VietQR) — hệ thống đối soát tự động qua SePay/Casso và kích hoạt ngay sau 5–30 giây."}
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs font-semibold text-emerald-900">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>
            {betaFullAccess
              ? "Trải nghiệm toàn bộ tính năng · Không cần thẻ hay chuyển khoản"
              : "Không tự động gia hạn · Thanh toán 1 lần minh bạch"}
          </span>
        </div>
      </section>

      {paidBanner && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3.5 text-sm font-semibold text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
          <span>{paidBanner}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Bảng 4 gói trả phí */}
      <section
        aria-label="Các gói nâng cấp LớpHọcSố"
        className="grid gap-4 md:grid-cols-2 xl:grid-cols-4"
      >
        {BILLING_PACKAGES.map((pkg) => {
          const isBusy = creatingPkg === pkg.id;
          const isPreviewed = previewPkgId === pkg.id;
          return (
            <article
              key={pkg.id}
              onMouseEnter={() => setPreviewPkgId(pkg.id)}
              onFocus={() => setPreviewPkgId(pkg.id)}
              className={`pricing-card group flex flex-col justify-between p-5 ${
                pkg.popular ? "pricing-card-popular" : ""
              } ${isPreviewed && !pkg.popular ? "border-teal-400/90" : ""}`}
            >
              {/* Thanh nhấn màu chạy ngang trên đỉnh thẻ khi di chuột vào */}
              <span aria-hidden="true" className="pricing-card-bar" />

              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-extrabold text-zinc-900 transition-colors duration-200 group-hover:text-teal-800">
                    {pkg.name}
                  </h2>
                  {pkg.badge && (
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold transition-transform duration-200 group-hover:scale-105 ${
                        pkg.popular
                          ? "bg-teal-600 text-white"
                          : "bg-orange-50 text-orange-700"
                      }`}
                    >
                      {pkg.badge}
                    </span>
                  )}
                </div>

                <p className="mt-1.5 text-xs leading-5 text-zinc-500">
                  {pkg.tagline}
                </p>

                <div className="mt-4 flex items-baseline gap-1.5 border-b border-zinc-100 pb-4 transition-colors duration-200 group-hover:border-teal-200/80">
                  <span className="pricing-card-price text-3xl font-extrabold tracking-tight text-zinc-900 transition-colors duration-200">
                    {formatVnd(pkg.amountVnd)}
                  </span>
                  <span className="text-xs font-medium text-zinc-500">
                    {pkg.durationDays
                      ? `/ ${pkg.durationDays} ngày`
                      : "/ 20 lượt"}
                  </span>
                </div>

                <ul className="mt-4 space-y-2.5 text-xs leading-5 text-zinc-700">
                  {pkg.highlights.map((line) => (
                    <li key={line} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600 transition-transform duration-200 group-hover:scale-110" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {betaFullAccess ? (
                <div className="mt-6 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-4 text-xs font-bold text-teal-800">
                  <CheckCircle2 className="h-4 w-4 text-teal-600" />
                  Đang mở miễn phí (Bản Beta)
                </div>
              ) : (
                <button
                  type="button"
                  disabled={Boolean(creatingPkg)}
                  onClick={() => void handleSelectPackage(pkg.id)}
                  className={`pricing-card-cta mt-6 flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold shadow-xs transition-all duration-200 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${
                    pkg.popular
                      ? "bg-teal-600 text-white hover:bg-teal-700"
                      : "bg-zinc-900 text-white hover:bg-teal-700"
                  }`}
                >
                  {isBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <QrCode className="h-4 w-4 transition-transform duration-200 group-hover:scale-110" />
                  )}
                  {isBusy ? "Đang tạo mã VietQR..." : "Thanh toán VietQR"}
                </button>
              )}
            </article>
          );
        })}
      </section>

      {/* So sánh linh hoạt: tự đổi nội dung theo gói đang trỏ chuột / chọn */}
      {(() => {
        const previewPkg =
          getBillingPackage(previewPkgId) ?? BILLING_PACKAGES[2];
        const rows = getPackageComparisonRows(previewPkg);
        return (
          <section
            aria-label="So sánh quyền lợi theo gói đang chọn"
            className="bento-card p-5 transition-colors duration-200"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-zinc-900">
                  So sánh quyền lợi: Miễn phí (0đ) vs{" "}
                  <span className="text-teal-700">
                    {previewPkg.name} ({formatVnd(previewPkg.amountVnd)})
                  </span>
                </h2>
                <p className="mt-0.5 text-[11px] text-zinc-500">
                  Rê chuột vào từng thẻ gói phía trên hoặc bấm chọn nhanh bên
                  cạnh để xem chi tiết so sánh của gói đó.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1 rounded-xl border border-zinc-200 bg-[#f7f8fa] p-1">
                {BILLING_PACKAGES.map((pkg) => {
                  const active = pkg.id === previewPkg.id;
                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      onMouseEnter={() => setPreviewPkgId(pkg.id)}
                      onClick={() => setPreviewPkgId(pkg.id)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                        active
                          ? "bg-teal-600 text-white shadow-2xs"
                          : "text-zinc-600 hover:bg-white hover:text-zinc-900"
                      }`}
                    >
                      {pkg.name.replace("Gói ", "")}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-3.5 overflow-x-auto">
              <table className="w-full min-w-[540px] text-left text-xs">
                <thead className="border-b border-zinc-100 text-zinc-500">
                  <tr>
                    <th className="py-2.5 pr-4 font-semibold">Tính năng</th>
                    <th className="px-4 py-2.5 font-semibold">
                      Miễn phí (0đ)
                    </th>
                    <th className="px-4 py-2.5 font-bold text-teal-800">
                      {previewPkg.name}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 text-zinc-700">
                  {rows.map((row) => (
                    <tr key={row.feature} className="hover:bg-[#f7f8fa]/70">
                      <td className="py-2.5 pr-4 font-medium text-zinc-800">
                        {row.feature}
                      </td>
                      <td className="px-4 py-2.5 text-zinc-500">
                        {row.freeValue}
                      </td>
                      <td
                        className={`px-4 py-2.5 ${
                          row.highlighted
                            ? "font-bold text-teal-800"
                            : "font-medium text-zinc-500"
                        }`}
                      >
                        {row.selectedValue}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })()}

      {/* Lịch sử đơn hàng thanh toán (chỉ hiện khi mở bán hoặc tài khoản đã có đơn cũ) */}
      {(!betaFullAccess || orders.length > 0) && (
      <section className="bento-card overflow-hidden">
        <div className="border-b border-zinc-100 px-5 py-4">
          <h2 className="text-base font-bold text-zinc-900">
            Lịch sử thanh toán ({orders.length})
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            Đơn chuyển khoản chưa thanh toán có thể bấm mở lại mã VietQR để hoàn
            tất bất cứ lúc nào.
          </p>
        </div>

        {orders.length === 0 ? (
          <div className="px-5 py-10 text-center text-xs text-zinc-500">
            Chưa có đơn thanh toán nào. Chọn một gói ở phía trên để tạo mã
            VietQR tự động.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-xs">
              <thead className="border-b border-zinc-100 bg-[#f7f8fa] font-semibold text-zinc-500">
                <tr>
                  <th className="px-4 py-3">Mã đơn</th>
                  <th className="px-4 py-3">Gói cước</th>
                  <th className="px-4 py-3">Số tiền</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3">Thời gian</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {orders.map((order) => {
                  const pkg = getBillingPackage(order.package_type);
                  const badgeTone =
                    order.status === "paid"
                      ? "bg-emerald-50 text-emerald-700"
                      : order.status === "expired"
                        ? "bg-zinc-100 text-zinc-500"
                        : "bg-amber-50 text-amber-800";
                  const statusLabel =
                    order.status === "paid"
                      ? "Đã thanh toán"
                      : order.status === "expired"
                        ? "Hết hạn"
                        : "Chờ chuyển khoản";
                  return (
                    <tr key={order.id} className="hover:bg-[#f7f8fa]/70">
                      <td className="px-4 py-3 font-mono font-bold text-zinc-900">
                        {order.order_code}
                      </td>
                      <td className="px-4 py-3 font-semibold text-zinc-800">
                        {pkg?.name ?? order.package_type}
                      </td>
                      <td className="px-4 py-3 font-bold text-zinc-900">
                        {formatVnd(order.amount_vnd)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badgeTone}`}
                        >
                          {statusLabel}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-zinc-500">
                        {formatDateVi(order.paid_at ?? order.created_at)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {order.status === "pending" && (
                          <button
                            type="button"
                            disabled={checkingOrder}
                            onClick={() =>
                              void handleOpenExistingOrder(order.order_code)
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-bold text-teal-800 hover:bg-teal-100"
                          >
                            <QrCode className="h-3.5 w-3.5" />
                            Mở mã QR
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      )}

      {/* Modal Thanh toán VietQR */}
      {checkout && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/55 p-4 backdrop-blur-xs"
        >
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-teal-700">
                  Thanh toán chuyển khoản VietQR
                </p>
                <h2 className="mt-0.5 text-lg font-extrabold text-zinc-900">
                  {getBillingPackage(checkout.order.package_type)?.name ??
                    checkout.order.package_type}{" "}
                  — {formatVnd(checkout.order.amount_vnd)}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Đóng cửa sổ thanh toán"
                onClick={() => setCheckout(null)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {checkout.order.status === "paid" ? (
              <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
                <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
                <h3 className="mt-3 text-lg font-extrabold text-emerald-950">
                  Thanh toán thành công!
                </h3>
                <p className="mt-1 text-xs leading-5 text-emerald-800">
                  Đơn <strong>{checkout.order.order_code}</strong> đã được xác
                  nhận. Gói cước &amp; lượt AI của thầy cô đã được cộng tự động!
                </p>
                <button
                  type="button"
                  onClick={() => setCheckout(null)}
                  className="mt-4 min-h-10 rounded-xl bg-emerald-600 px-6 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  Đóng &amp; Sử dụng ngay
                </button>
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                {checkout.qrUrl && checkout.bankInfo.configured ? (
                  <div className="grid gap-4 sm:grid-cols-12">
                    <div className="flex flex-col items-center justify-center rounded-2xl border border-zinc-200 bg-[#f7f8fa] p-3 sm:col-span-5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={checkout.qrUrl}
                        alt={`Mã VietQR thanh toán đơn ${checkout.order.order_code}`}
                        className="w-full max-w-[220px] rounded-xl bg-white p-1.5 shadow-2xs"
                      />
                      <p className="mt-2 text-center text-[11px] font-medium text-zinc-500">
                        Quét bằng bất kỳ app ngân hàng hoặc MoMo / ZaloPay
                      </p>
                    </div>

                    <div className="space-y-2.5 text-xs sm:col-span-7">
                      <div className="rounded-xl border border-zinc-200 bg-[#f7f8fa] p-3">
                        <p className="text-[11px] text-zinc-500">Ngân hàng</p>
                        <p className="mt-0.5 font-bold text-zinc-900">
                          {checkout.bankInfo.bankShortName}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-[#f7f8fa] p-3">
                        <div className="min-w-0">
                          <p className="text-[11px] text-zinc-500">
                            Số tài khoản · {checkout.bankInfo.accountName}
                          </p>
                          <p className="mt-0.5 font-mono text-sm font-extrabold text-zinc-900">
                            {checkout.bankInfo.accountNo}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopy("acc", checkout.bankInfo.accountNo)
                          }
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-bold text-zinc-700 ring-1 ring-zinc-200 hover:bg-zinc-100"
                        >
                          {copiedKey === "acc" ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          {copiedKey === "acc" ? "Đã chép" : "Chép"}
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-[#f7f8fa] p-3">
                        <div>
                          <p className="text-[11px] text-zinc-500">
                            Số tiền chính xác
                          </p>
                          <p className="mt-0.5 text-sm font-extrabold text-teal-800">
                            {formatVnd(checkout.order.amount_vnd)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopy(
                              "amt",
                              String(checkout.order.amount_vnd)
                            )
                          }
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-bold text-zinc-700 ring-1 ring-zinc-200 hover:bg-zinc-100"
                        >
                          {copiedKey === "amt" ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          {copiedKey === "amt" ? "Đã chép" : "Chép"}
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3">
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold text-amber-800">
                            Nội dung chuyển khoản (BẮT BUỘC)
                          </p>
                          <p className="mt-0.5 font-mono text-sm font-extrabold text-amber-950">
                            {checkout.transferContent}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopy("memo", checkout.transferContent)
                          }
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-amber-700"
                        >
                          {copiedKey === "memo" ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          {copiedKey === "memo" ? "Đã chép" : "Chép"}
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-6 text-amber-900">
                    <p className="font-bold">
                      Đơn hàng {checkout.order.order_code} đã được tạo thành
                      công trên Supabase!
                    </p>
                    <p className="mt-1">
                      Để hiển thị mã VietQR ngân hàng thật, chủ dự án cần khai
                      báo các biến môi trường{" "}
                      <code className="rounded bg-white px-1 py-0.5 font-mono">
                        VIETQR_BANK_BIN
                      </code>
                      ,{" "}
                      <code className="rounded bg-white px-1 py-0.5 font-mono">
                        VIETQR_ACCOUNT_NO
                      </code>
                      ,{" "}
                      <code className="rounded bg-white px-1 py-0.5 font-mono">
                        VIETQR_ACCOUNT_NAME
                      </code>{" "}
                      và{" "}
                      <code className="rounded bg-white px-1 py-0.5 font-mono">
                        SEPAY_WEBHOOK_SECRET
                      </code>{" "}
                      trong Vercel Environment Variables.
                    </p>
                    <p className="mt-1.5">
                      Mã nội dung chuyển khoản của đơn này:{" "}
                      <strong className="font-mono">
                        {checkout.transferContent}
                      </strong>
                    </p>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-zinc-100 pt-4">
                  <span className="inline-flex items-center gap-1.5 text-xs text-zinc-500">
                    <Clock className="h-3.5 w-3.5 animate-pulse text-teal-600" />
                    Đang tự động chờ báo có từ ngân hàng...
                  </span>
                  <button
                    type="button"
                    disabled={checkingOrder}
                    onClick={() =>
                      void handleOpenExistingOrder(checkout.order.order_code)
                    }
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-teal-600 px-4 text-xs font-bold text-white hover:bg-teal-700 disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${checkingOrder ? "animate-spin" : ""}`}
                    />
                    Tôi đã chuyển khoản — Kiểm tra ngay
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

