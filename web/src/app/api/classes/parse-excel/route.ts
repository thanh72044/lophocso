import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { parseCsvText, parseXlsxBuffer } from "@/lib/classes/excelStudents";
import { parsePastedStudents } from "@/lib/classes/parseStudents";

const MAX_FILE_BYTES = 2 * 1024 * 1024; // 2MB

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Bạn cần đăng nhập để sử dụng tính năng này." },
      { status: 401 }
    );
  }

  const formData = await request.formData();
  const file = formData.get("file");

  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Không tìm thấy file tải lên." },
      { status: 400 }
    );
  }

  if (file.size === 0) {
    return NextResponse.json({ error: "File rỗng." }, { status: 400 });
  }

  if (file.size > MAX_FILE_BYTES) {
    return NextResponse.json(
      { error: "File quá lớn (giới hạn tối đa 2MB)." },
      { status: 400 }
    );
  }

  const fileName = file.name.toLowerCase();

  try {
    if (fileName.endsWith(".xls")) {
      return NextResponse.json(
        {
          error:
            "Định dạng .xls cũ chưa hỗ trợ trực tiếp. Hãy mở bằng Excel và chọn Save As -> .xlsx (hoặc copy cột tên dán vào ô bên dưới).",
        },
        { status: 400 }
      );
    }

    if (fileName.endsWith(".xlsx")) {
      const buffer = await file.arrayBuffer();
      const rows = await parseXlsxBuffer(buffer);
      return NextResponse.json({ rows });
    }

    if (fileName.endsWith(".csv")) {
      const text = await file.text();
      const rows = parseCsvText(text);
      return NextResponse.json({ rows });
    }

    if (fileName.endsWith(".txt")) {
      const text = await file.text();
      const rows = parsePastedStudents(text);
      return NextResponse.json({ rows });
    }

    return NextResponse.json(
      {
        error:
          "Chỉ hỗ trợ file Excel (.xlsx), CSV (.csv) hoặc văn bản (.txt).",
      },
      { status: 400 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Lỗi đọc file";
    return NextResponse.json(
      { error: `Không đọc được nội dung file: ${message}` },
      { status: 400 }
    );
  }
}

