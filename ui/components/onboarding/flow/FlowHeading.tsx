import { ReactNode } from 'react'

export default function FlowHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="pb-6 text-center">
      <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-[28px]">{title}</h1>
      {children && <p className="mt-2 text-[15px] leading-relaxed text-slate-400">{children}</p>}
    </div>
  )
}
