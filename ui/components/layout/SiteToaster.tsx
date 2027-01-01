import { Toaster } from 'react-hot-toast'
import toastStyle from '@/lib/marketplace/marketplace-utils/toastConfig'

/** Short messages, drawn above every page and pop-up. The page layout has the only one. */
export default function SiteToaster() {
  return (
    <Toaster
      containerStyle={{ zIndex: 100000 }}
      toastOptions={{
        style: toastStyle,
        success: { iconTheme: { primary: 'var(--good)', secondary: 'var(--panel)' } },
        error: { iconTheme: { primary: 'var(--bad)', secondary: 'var(--panel)' } },
      }}
    />
  )
}
