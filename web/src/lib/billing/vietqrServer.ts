import {
  VIETQR_BANK_NAMES,
  type BankTransferConfig,
} from "@/lib/billing/packages";

/**
 * Đọc cấu hình ngân hàng nhận chuyển khoản VietQR từ biến môi trường Server.
 * Tuyệt đối không chứa hay trả về SEPAY_WEBHOOK_SECRET.
 */
export function getServerBankConfig(): BankTransferConfig {
  const bankBin = (process.env.VIETQR_BANK_BIN ?? "").trim();
  const accountNo = (process.env.VIETQR_ACCOUNT_NO ?? "").trim();
  const accountName = (process.env.VIETQR_ACCOUNT_NAME ?? "").trim();

  const isPlaceholder =
    !accountNo ||
    accountNo.toLowerCase().includes("your-bank-account") ||
    accountName.toUpperCase() === "TEN CHU TAI KHOAN";

  return {
    bankBin,
    bankShortName: VIETQR_BANK_NAMES[bankBin] ?? (bankBin || "Ngân hàng"),
    accountNo: isPlaceholder ? "" : accountNo,
    accountName: isPlaceholder ? "" : accountName,
    configured: Boolean(bankBin && !isPlaceholder),
  };
}

