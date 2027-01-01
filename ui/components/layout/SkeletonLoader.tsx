/** Holds a section's place while its code loads, so the page below it doesn't jump. */
export function SectionSkeleton({ minHeight = 'min-h-[400px]' }: { minHeight?: string }) {
  return <div className={minHeight} aria-hidden />
}
