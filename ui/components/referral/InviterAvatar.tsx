import IPFSRenderer from '@/components/layout/IPFSRenderer'

/** Round picture of the citizen who sent an invite. */
export default function InviterAvatar({
  name,
  image,
  size,
  priority = false,
}: {
  name: string
  image: string
  size: number
  priority?: boolean
}) {
  return (
    <div
      className="shrink-0 overflow-hidden rounded-full bg-gradient-to-br from-[#425EEB] to-[#6C407D] p-[3px]"
      style={{ width: size, height: size }}
    >
      <IPFSRenderer
        src={image}
        alt={name}
        width={size}
        height={size}
        priority={priority}
        fallback="/assets/citizen-default.webp"
        className="h-full w-full rounded-full object-cover"
      />
    </div>
  )
}
