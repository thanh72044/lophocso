import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { type StandardType } from "@/lib/exams/matrix";
import { normalizeQuestionRow } from "@/lib/exams/questions";
import { extractLinkedClassFromMatrixJson } from "@/lib/profile/teachingDefaults";
import {
  type TvClassRecord,
  type TvStudentRecord,
} from "@/lib/play/tvSession";
import { TvPresentationHost } from "@/components/play/TvPresentationHost";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface RawExamRow {
  id: string;
  title: string;
  subject: string | null;
  grade: string | null;
  standard_type: string;
  matrix_json: unknown;
}

async function TvHostContent({
  params,
}: {
  params: Promise<{ examId: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { examId } = await params;
  if (!UUID_RE.test(examId)) {
    notFound();
  }

  const [
    { data: examData },
    { data: questionRows },
    { data: classesData },
    { data: studentsData },
  ] = await Promise.all([
    supabase
      .from("exams")
      .select("id, title, subject, grade, standard_type, matrix_json")
      .eq("id", examId)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("exam_questions")
      .select("*")
      .eq("exam_id", examId)
      .eq("user_id", user.id)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("classes")
      .select("id, name, grade")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("students")
      .select("id, class_id, order_no, full_name, team_name, total_stars")
      .eq("user_id", user.id)
      .order("order_no", { ascending: true })
      .order("full_name", { ascending: true }),
  ]);

  if (!examData) {
    notFound();
  }

  const typedExam = examData as RawExamRow;
  const standard: StandardType =
    typedExam.standard_type === "tt27" ? "tt27" : "cv7991";
  const linked = extractLinkedClassFromMatrixJson(typedExam.matrix_json);
  const questions = (
    (questionRows as Record<string, unknown>[] | null) ?? []
  ).map(normalizeQuestionRow);
  const classes = (classesData as TvClassRecord[] | null) ?? [];
  const allStudents = (studentsData as TvStudentRecord[] | null) ?? [];

  const studentsByClass: Record<string, TvStudentRecord[]> = {};
  for (const st of allStudents) {
    if (!studentsByClass[st.class_id]) {
      studentsByClass[st.class_id] = [];
    }
    studentsByClass[st.class_id].push(st);
  }

  return (
    <TvPresentationHost
      key={`${user.id}-${typedExam.id}`}
      userId={user.id}
      exam={{
        id: typedExam.id,
        title: typedExam.title,
        subject: typedExam.subject ?? "",
        grade: typedExam.grade ?? "",
        standard,
        linkedClassId: linked?.id ?? null,
        linkedClassName: linked?.name ?? "",
      }}
      questions={questions}
      classes={classes}
      studentsByClass={studentsByClass}
    />
  );
}

export default function PlayHostPage({
  params,
}: {
  params: Promise<{ examId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-zinc-950 text-sm text-zinc-400">
          Đang chuẩn bị màn hình trình chiếu Tivi...
        </div>
      }
    >
      <TvHostContent params={params} />
    </Suspense>
  );
}

