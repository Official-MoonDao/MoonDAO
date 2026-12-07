import { Disclosure } from '@headlessui/react'
import { MinusSmallIcon, PlusSmallIcon } from '@heroicons/react/24/outline'

const TransactionDisclaimer = () => {
  return (
    <div className="my-6 w-[336px] sm:w-[400px] xl:w-full xl:max-w-[500px] px-4">
      <Disclosure as="div" className="pt-6">
        {({ open }) => (
          <>
            <dt>
              <Disclosure.Button className="flex w-full items-center justify-between text-left text-white">
                <h6 className="text-lg lg:text-xl underline opacity-90 hover:opacity-100 font-semibold tracking-wide text-moon-orange transition-all duration-150 hover:scale-105">
                  Why are some transactions flagged?
                </h6>
                <span className="ml-3 flex h-7 items-center text-moon-orange">
                  {open ? (
                    <MinusSmallIcon
                      className="h-6 w-6 lg:h-7 lg:w-7"
                      aria-hidden="true"
                    />
                  ) : (
                    <PlusSmallIcon
                      className="h-6 w-6 lg:h-7 lg:w-7"
                      aria-hidden="true"
                    />
                  )}
                </span>
              </Disclosure.Button>
            </dt>
            <Disclosure.Panel as="dd" className="mt-4 lg:mt-6 text-slate-900 dark:text-slate-100 opacity-80 text-sm lg:text-base leading-7 tracking-wide">
              <p >
                We flag transactions that are suspicious. Your funds can be at
                risk if you interact with those tokens.
              </p>
              <br/>
              <p>
                Like many organizations with a public treasury, MoonDAO gets
                targeted by scammers. They use the tactic of sending tokens
                that can drain a wallet if its owner interacts with them.
              </p>
            </Disclosure.Panel>
          </>
        )}
      </Disclosure>
    </div>
  )
}

export default TransactionDisclaimer
