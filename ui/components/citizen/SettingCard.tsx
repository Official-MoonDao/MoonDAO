import { ReactNode } from 'react'

type SettingCardProps = {
  title: string
  /** What is set now, or what the setting does. */
  detail?: ReactNode
  /** Sits to the right of the title. */
  action?: ReactNode
  error?: string | null
  children?: ReactNode
  testId: string
}

export default function SettingCard({
  title,
  detail,
  action,
  error,
  children,
  testId,
}: SettingCardProps) {
  return (
    <section
      aria-label={title}
      data-testid={testId}
      className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-left"
    >
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-[15px] font-medium text-white">{title}</h2>
          {detail && (
            <div className="mt-0.5 break-words text-[13px] leading-relaxed text-slate-400">
              {detail}
            </div>
          )}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {children && <div className="pt-4">{children}</div>}
      {error && (
        <p role="alert" className="pt-3 text-[13px] leading-snug text-rose-300">
          {error}
        </p>
      )}
    </section>
  )
}
