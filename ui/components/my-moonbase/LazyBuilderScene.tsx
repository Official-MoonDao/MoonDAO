import dynamic from 'next/dynamic'

export function SceneFallback() {
  return (
    <div className="flex h-full w-full items-center justify-center bg-black">
      <p className="text-sm text-white/60">Loading the plot</p>
    </div>
  )
}

// three.js cannot server-render, and the scene module carries every atlas model.
const LazyBuilderScene = dynamic(() => import('./BuilderScene'), {
  ssr: false,
  loading: () => <SceneFallback />,
})

export default LazyBuilderScene
