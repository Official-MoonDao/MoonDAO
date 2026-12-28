type SignedInAsProps = {
  label: string
  onSignOut: () => void
}

/** Lets someone notice, and undo, signing in with the wrong account before they pay. */
export default function SignedInAs({ label, onSignOut }: SignedInAsProps) {
  return (
    <div className="flex min-w-0 items-center text-[13px] text-slate-400">
      <span className="max-w-[46vw] truncate sm:max-w-[240px]">{label}</span>
      <button
        type="button"
        onClick={onSignOut}
        className="min-h-[44px] shrink-0 rounded-lg px-2 text-slate-300 underline-offset-4 hover:text-white hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
      >
        Not you?
      </button>
    </div>
  )
}
