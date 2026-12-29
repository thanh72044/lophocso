import { Suspense } from "react";
import { connection } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadPublicClassLookupMeta } from "@/lib/reports/parentReportServer";
import { ParentClassLookup } from "@/components/reports/ParentClassLookup";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function ClassLookupLoader({
  params,
}: {
  params: Promise<{ classId: string }>;
}) {
  await connection();
  const { classId: rawId } = await params;
  const classId = (rawId ?? "").trim();

  if (!UUID_RE.test(classId)) {
    return (
      <ParentClassLookup
        status="not_found"
        schoolName=""
        teacherName=""
        hasPhoneNumbers={false}
      />
    );
  }

  const admin = createAdminClient();
  const meta = await loadPublicClassLookupMeta(admin, classId);

  if (meta.status === "not_found") {
    return (
      <ParentClassLookup
        status="not_found"
        schoolName=""
        teacherName=""
        hasPhoneNumbers={false}
      />
    );
  }

  if (meta.status === "locked") {
    return (
      <ParentClassLookup
        status="locked"
        schoolName={meta.schoolName}
        teacherName={meta.teacherName}
        hasPhoneNumbers={false}
      />
    );
  }

  return (
    <ParentClassLookup
      status="ok"
      classInfo={meta.classInfo}
      schoolName={meta.schoolName}
      teacherName={meta.teacherName}
      hasPhoneNumbers={meta.hasPhoneNumbers}
    />
  );
}

export default function PublicClassLookupPage({
  params,
}: {
  params: Promise<{ classId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#f7f8fa] text-sm text-zinc-500">
          Đang mở cổng tra cứu phụ huynh...
        </div>
      }
    >
      <ClassLookupLoader params={params} />
    </Suspense>
  );
}

