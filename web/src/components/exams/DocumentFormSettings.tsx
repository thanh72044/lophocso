import { createDocumentProfile, type DocumentProfile } from "@/lib/exams/documentProfile";
import type { StandardType } from "@/lib/exams/matrix";

const labelNames: Record<keyof DocumentProfile["labels"], string> = {
  documentTitle: "Tiêu đề hồ sơ",
  matrixTitle: "Tiêu đề Ma trận",
  specificationTitle: "Tiêu đề Bản đặc tả",
  topic: "Cột Chủ đề/Chương",
  content: "Cột Nội dung/đơn vị kiến thức",
  requirement: "Cột Yêu cầu cần đạt",
  allocation: "Nhóm cột Số câu hỏi (Đặc tả)",
};
const sectionNames: Record<keyof DocumentProfile["sections"], string> = {
  specification: "Bản đặc tả", questionDetails: "Bảng chi tiết câu / điểm thành phần",
  guidance: "Căn cứ áp dụng", signatures: "Khung ký duyệt", competency: "Năng lực / mã năng lực",
};

export function DocumentFormSettings({ profile, standard, onChange, onSaveDefault, onLoadDefault }: {
  profile: DocumentProfile;
  standard: StandardType;
  onChange: (profile: DocumentProfile) => void;
  onSaveDefault: () => void;
  onLoadDefault: () => void;
}) {
  const fieldClass = "desk-field";
  return (
    <section aria-labelledby="document-form-settings-title" className="bento-card grid min-w-0 gap-6 p-5 lg:grid-cols-[230px_minmax(0,1fr)] lg:p-6">
      <div><p className="desk-kicker mb-2">Tùy biến biểu mẫu</p><h2 id="document-form-settings-title" className="text-xl font-bold tracking-tight text-zinc-900">Sửa biểu mẫu — chỉ khi cần</h2><p className="mt-2.5 text-sm leading-6 text-zinc-500">Đổi khung và tiêu đề, không đổi số câu/điểm. Ẩn mục chỉ thay bản in, không xóa nội dung hoặc bỏ điều kiện kiểm tra chuyên môn.</p></div>
      <div className="min-w-0 space-y-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-medium text-slate-700">Tên mẫu của tôi<input maxLength={200} value={profile.name} onChange={(e) => onChange({ ...profile, name: e.target.value })} className={fieldClass} /></label>
        <label className="text-xs font-medium text-slate-700">Khổ giấy A4<select value={profile.orientation} onChange={(e) => onChange({ ...profile, orientation: e.target.value as DocumentProfile["orientation"] })} className={fieldClass}><option value="portrait">Dọc</option><option value="landscape">Ngang</option></select></label>
        {Object.entries(labelNames).map(([key, label]) => <label key={key} className="text-xs font-medium text-slate-700">{label}<input aria-label={label} maxLength={200} value={profile.labels[key as keyof DocumentProfile["labels"]]} onChange={(e) => onChange({ ...profile, labels: { ...profile.labels, [key]: e.target.value } })} className={fieldClass} /></label>)}
      </div>
      <fieldset className="flex flex-wrap gap-x-5 gap-y-3"><legend className="mb-2 text-xs font-semibold text-slate-700">Các mục hiển thị trên hồ sơ / Word</legend>{Object.entries(sectionNames).map(([key, label]) => <label key={key} className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={profile.sections[key as keyof DocumentProfile["sections"]]} onChange={(e) => onChange({ ...profile, sections: { ...profile.sections, [key]: e.target.checked } })} />{label}</label>)}</fieldset>
      {profile.sections.signatures && <div className="grid gap-3 sm:grid-cols-3">{profile.signatureLabels.map((label, index) => <label key={index} className="text-xs font-medium text-slate-700">Chức danh ký {index + 1}<input maxLength={200} value={label} onChange={(e) => onChange({ ...profile, signatureLabels: profile.signatureLabels.map((item, i) => i === index ? e.target.value : item) as DocumentProfile["signatureLabels"] })} className={fieldClass} /></label>)}</div>}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onSaveDefault} className="desk-button desk-button-primary text-xs">Lưu làm mẫu mặc định</button>
        <button type="button" onClick={onLoadDefault} className="desk-button text-xs">Áp dụng mẫu đã lưu</button>
        <button type="button" onClick={() => onChange(createDocumentProfile(standard))} className="min-h-11 px-3 py-2 text-xs text-slate-600 hover:underline">Khôi phục khung ban đầu</button>
      </div>
      <p className="text-xs leading-5 text-slate-600">Biểu mẫu đi cùng hồ sơ khi lưu trên Supabase. Mẫu mặc định chỉ lưu cho tài khoản này trên trình duyệt hiện tại, tách riêng Tiểu học và THCS/THPT; không lưu nội dung đề. Bố cục là lựa chọn trình bày, không chứng nhận theo mẫu bắt buộc của mọi đơn vị.</p>
      </div>
    </section>
  );
}