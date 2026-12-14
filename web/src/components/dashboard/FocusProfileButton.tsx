"use client";

export const FOCUS_PROFILE_EVENT = "lophocso:focus-profile";

interface FocusProfileButtonProps {
  fieldId: "profile-school" | "profile-fullname";
  label: string;
}

export function FocusProfileButton({
  fieldId,
  label,
}: FocusProfileButtonProps) {
  function handleClick() {
    window.dispatchEvent(
      new CustomEvent(FOCUS_PROFILE_EVENT, { detail: { fieldId } })
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className="shrink-0 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-zinc-800"
    >
      {label}
    </button>
  );
}

