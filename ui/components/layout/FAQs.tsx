import { PlusIcon } from '@heroicons/react/20/solid'
import { ReactNode } from 'react'

type FAQsProps = {
  faqs: { question: ReactNode; answer: ReactNode }[]
}

/** Questions that open one at a time where the browser supports it. Works without JavaScript. */
export default function FAQs({ faqs }: FAQsProps) {
  return (
    <div className="border-t border-white/25">
      {faqs.map(({ question, answer }, i) => (
        // `name` closes the open answer when another one opens. React 18's types don't know it yet.
        <details
          key={i}
          {...{ name: 'faqs' }}
          className="group border-b border-white/25 text-base md:text-lg"
        >
          <summary className="flex cursor-pointer list-none items-center justify-between gap-6 rounded py-4 font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-moon-gold [&::-webkit-details-marker]:hidden">
            <h3 className="text-balance">{question}</h3>
            <PlusIcon
              aria-hidden
              className="h-6 w-6 shrink-0 transition-transform duration-200 group-open:rotate-45 motion-reduce:transition-none"
            />
          </summary>
          <div className="max-w-[65ch] pb-5 leading-relaxed text-white/80">{answer}</div>
        </details>
      ))}
    </div>
  )
}
