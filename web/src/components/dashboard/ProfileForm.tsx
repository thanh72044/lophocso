"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { CheckCircle2, KeyRound, Loader2, Save } from "lucide-react";

interface ProfileFormProps {
  userId: string;
  initialFullName: string;
  initialSchoolName: string;
  email: string;
}

export function ProfileForm({
  userId,
  initialFullName,
  initialSchoolName,
  email,
}: ProfileFormProps) {
  const router = useRouter();
  const [fullName, setFullName] = useState(initialFullName);
  const [schoolName, setSchoolName] = useState(initialSchoolName);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setErrorMsg(null);

    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("profiles")
        .update({
          full_name: fullName.trim(),
          school_name: schoolName.trim(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", userId);

      if (error) {
        setErrorMsg("Không lưu được hồ sơ: " + error.message);
        return;
      }

      setSaved(true);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="profile-fullname"
            className="mb-1.5 block text-sm font-medium text-slate-700"
          >
            Họ và tên giáo viên
          </label>
          <input
            id="profile-fullname"
            type="text"
            value={fullName}
            onChange={(e) => {
              setFullName(e.target.value);
              setSaved(false);
            }}
            placeholder="VD: Thầy Nguyễn Văn A"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />
        </div>

        <div>
          <label
            htmlFor="profile-school"
            className="mb-1.5 block text-sm font-medium text-slate-700"
          >
            Trường học (in trên tiêu đề đề thi)
          </label>
          <input
            id="profile-school"
            type="text"
            value={schoolName}
            onChange={(e) => {
              setSchoolName(e.target.value);
              setSaved(false);
            }}
            placeholder="VD: Trường THCS Lê Quý Đôn"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
          <span>Email tài khoản: {email}</span>
          <Link
            href="/reset-password"
            className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:text-indigo-700 hover:underline"
          >
            <KeyRound className="h-3.5 w-3.5" />
            Đổi mật khẩu
          </Link>
        </div>

        <div className="flex items-center gap-3">
          {saved && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600">
              <CheckCircle2 className="h-4 w-4" />
              Đã lưu hồ sơ
            </span>
          )}
          {errorMsg && <span className="text-xs text-red-600">{errorMsg}</span>}
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            Lưu thông tin
          </button>
        </div>
      </div>
    </form>
  );
}

