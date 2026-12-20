import { Suspense } from "react";
import { StudentJoinGame } from "@/components/play/StudentJoinGame";

async function JoinPageContent({
  searchParams,
}: {
  searchParams: Promise<{ pin?: string }>;
}) {
  const sp = await searchParams;
  return <StudentJoinGame initialPin={sp.pin ?? ""} />;
}

export default function JoinGamePage({
  searchParams,
}: {
  searchParams: Promise<{ pin?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#1b1236] text-sm text-indigo-200">
          Đang mở phòng tham gia Game...
        </div>
      }
    >
      <JoinPageContent searchParams={searchParams} />
    </Suspense>
  );
}

