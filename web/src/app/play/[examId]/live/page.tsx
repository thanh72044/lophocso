import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  getPlanLimits,
  hasProAccess,
  resolveUserRole,
} from "@/lib/auth/permissions";
import { type StandardType } from "@/lib/exams/matrix";
import { normalizeQuestionRow } from "@/lib/exams/questions";
import {
  computeQuestionResponseStats,
  filterAutoGradableQuestions,
  rankLiveLeaderboard,
  splitSubmissionsByAdmission,
} from "@/lib/game/liveGame";
import { LiveGameHost } from "@/components/play/LiveGameHost";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getRecentActiveSessionCutoffIso(hours = 4): string {
  return new Date(new Date().getTime() - hours * 60 * 60 * 1000).toISOString();
}

async function LiveGameHostContent({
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

  const fourHoursAgoIso = getRecentActiveSessionCutoffIso(4);

  const [
    { data: profileData },
    { data: examData },
    { data: questionRows },
    { data: activeSessionData },
  ] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase
      .from("exams")
      .select("id, title, subject, grade, standard_type")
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
      .from("game_sessions")
      .select("id, pin_code, status, current_question_index")
      .eq("exam_id", examId)
      .eq("user_id", user.id)
      .eq("mode", "live_qr")
      .in("status", ["waiting", "playing"])
      .gte("created_at", fourHoursAgoIso)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (!examData) {
    notFound();
  }

  const profileRow = profileData as {
    role?: "teacher" | "admin";
    plan?: "free" | "pro";
  } | null;
  const access = {
    role: resolveUserRole(profileRow?.role, user.app_metadata),
    plan: profileRow?.plan ?? "free",
  };
  const limits = getPlanLimits(access);

  const allQuestions = (
    (questionRows as Record<string, unknown>[] | null) ?? []
  ).map(normalizeQuestionRow);
  const gradable = filterAutoGradableQuestions(allQuestions);
  const skippedEssayQuestions = allQuestions.filter(
    (q) => q.question_type === "essay"
  );

  const standard: StandardType =
    examData.standard_type === "tt27" ? "tt27" : "cv7991";

  const initialSession = activeSessionData
    ? {
        id: String(activeSessionData.id),
        pin_code: String(activeSessionData.pin_code),
        status: (activeSessionData.status === "playing"
          ? "playing"
          : "waiting") as "waiting" | "playing",
        current_question_index:
          Number(activeSessionData.current_question_index) || 0,
      }
    : null;

  // Nạp sẵn danh sách học sinh & trạng thái của phòng đang mở ngay trên Server để F5 hiện đủ ngay lập tức (0ms nháy 0 HS)
  let initialSnapshot:
    | {
        playerCount: number;
        completedAllCount: number;
        pendingPlayers: ReturnType<typeof splitSubmissionsByAdmission>["pending"];
        leaderboard: ReturnType<typeof rankLiveLeaderboard>;
        questionStats: {
          questionId: string;
          index: number;
          content: string;
          answeredCount: number;
          correctCount: number;
        }[];
      }
    | undefined = undefined;

  if (initialSession) {
    const { data: initialSubs } = await supabase
      .from("student_submissions")
      .select("id, student_name, class_name, score, answers_json, submitted_at")
      .eq("session_id", initialSession.id)
      .order("submitted_at", { ascending: true });

    const rawSubs = (initialSubs ?? []) as {
      id: string;
      student_name: string;
      class_name: string | null;
      score: number;
      answers_json: unknown;
      submitted_at?: string;
    }[];

    const { approved, pending } = splitSubmissionsByAdmission(rawSubs);
    const leaderboard = rankLiveLeaderboard(approved);
    const completedAllCount = leaderboard.filter(
      (entry) => gradable.length > 0 && entry.answeredCount >= gradable.length
    ).length;
    const questionStats = gradable.map((q, idx) => {
      const st = computeQuestionResponseStats(approved, q.id);
      return {
        questionId: q.id,
        index: idx,
        content: q.content,
        answeredCount: st.answeredCount,
        correctCount: st.correctCount,
      };
    });

    initialSnapshot = {
      playerCount: approved.length,
      completedAllCount,
      pendingPlayers: pending,
      leaderboard,
      questionStats,
    };
  }

  return (
    <LiveGameHost
      key={`${user.id}-${examData.id}`}
      exam={{
        id: examData.id,
        title: examData.title,
        subject: examData.subject ?? "",
        grade: examData.grade ?? "",
        standard,
      }}
      gradableQuestions={gradable}
      skippedEssayCount={skippedEssayQuestions.length}
      skippedEssayQuestions={skippedEssayQuestions}
      initialSession={initialSession}
      initialSnapshot={initialSnapshot}
      maxPlayers={limits.maxLivePlayers}
      isPro={hasProAccess(access)}
    />
  );
}

export default function LiveGameHostPage({
  params,
}: {
  params: Promise<{ examId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#1b1236] text-sm text-indigo-200">
          Đang khởi tạo phòng Game Live QR...
        </div>
      }
    >
      <LiveGameHostContent params={params} />
    </Suspense>
  );
}

