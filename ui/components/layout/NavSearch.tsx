import { MagnifyingGlassIcon } from '@heroicons/react/24/outline'
import dynamic from 'next/dynamic'
import { useEffect, useRef, useState } from 'react'

// Only the open menu needs the search mappings and documentation index.
const GlobalSearch = dynamic(() => import('./GlobalSearch'), { ssr: false })

export default function NavSearch() {
  const [open, setOpen] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const dismiss = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [open])

  const close = () => {
    setOpen(false)
    trigger.current?.focus()
  }

  return (
    <div
      ref={container}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget))
          setOpen(false)
      }}
      onKeyDown={(event) => {
        if (open && event.key === 'Escape') close()
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-label="Search MoonDAO"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="grid h-11 w-11 place-items-center rounded-full text-white/80 hover:bg-white/10 hover:text-white"
      >
        <MagnifyingGlassIcon className="h-5 w-5" aria-hidden />
      </button>
      {open && <GlobalSearch onClose={close} />}
    </div>
  )
}
