import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createSampleStudentsWorkbook } from "@/lib/classes/excelStudents";

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const buffer = await createSampleStudentsWorkbook();

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition":
        'attachment; filename="Mau_Danh_Sach_Hoc_Sinh.xlsx"',
    },
  });
}

