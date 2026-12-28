import { NanceEditor, type NanceEditorProps } from '@nance/nance-editor'
import { useEffect, useState } from 'react'

/**
 * The editor takes focus as it loads, which scrolls the page past everything
 * above it. Hidden elements can't take focus, so it's shown once it has loaded.
 */
export default function QuietEditor(props: NanceEditorProps) {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), 100)
    return () => clearTimeout(timer)
  }, [])

  return (
    <div style={ready ? undefined : { visibility: 'hidden' }}>
      <NanceEditor {...props} />
    </div>
  )
}
