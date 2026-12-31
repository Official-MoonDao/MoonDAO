import { NanceEditor, type NanceEditorProps } from '@nance/nance-editor'
import { useEffect, useRef, useState } from 'react'

/** Narrow screens fold tools into a "more" button, which the package leaves without a name. */
function useNamedMoreButton(shown: boolean) {
  const wrapper = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const toolbar = wrapper.current?.querySelector('.toastui-editor-defaultUI-toolbar')
    if (!shown || !toolbar) return
    const name = () =>
      toolbar.querySelector('button.more')?.setAttribute('aria-label', 'More tools')
    name()
    const observer = new MutationObserver(name)
    observer.observe(toolbar, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [shown])
  return wrapper
}

/**
 * The editor takes focus as it loads, which scrolls the page past everything
 * above it. Hidden elements can't take focus, so it's shown once it has loaded.
 */
export default function QuietEditor(props: NanceEditorProps) {
  const [ready, setReady] = useState(false)
  const wrapper = useNamedMoreButton(ready)
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), 100)
    return () => clearTimeout(timer)
  }, [])

  return (
    <div ref={wrapper} style={ready ? undefined : { visibility: 'hidden' }}>
      <NanceEditor {...props} />
    </div>
  )
}
