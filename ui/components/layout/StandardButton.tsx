import Link from 'next/link'
import home from '../home/citizen/CitizenHome.module.css'

type StandardButtonProps = {
  id?: string
  className?: string
  children?: React.ReactNode
  onClick?: any
  disabled?: boolean
  /** Setting this opts out of the site's button, for the few pages that still color their own. */
  backgroundColor?: string
  hoverColor?: string
  hoverEffect?: boolean
  borderRadius?: string
  link?: string
  target?: string
  paddingOnHover?: string
  textColor?: string
  styleOnly?: boolean
  type?: 'button' | 'submit' | 'reset'
}

/** The site's main button. For a plain link, use `CitizenButton`. */
export default function StandardButton({
  id,
  className = '',
  children = 'ReactNode',
  onClick = () => {},
  disabled = false,
  backgroundColor,
  hoverColor = '',
  borderRadius = 'rounded-lg',
  link = '#',
  target = '',
  textColor = 'text-white',
  styleOnly = false,
  type = 'button',
}: StandardButtonProps) {
  const look = backgroundColor
    ? `px-4 py-2 font-medium transition-colors duration-200 ${backgroundColor} ${hoverColor} ${borderRadius} ${textColor}`
    : home.button
  const buttonStyles = `${look} ${className} ${
    disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
  }`

  // Use span instead of button when wrapped in Link - nesting <button> inside <a> is invalid HTML
  // and can prevent navigation from working (clicks don't reach the link)
  if (!styleOnly && link && link !== '#') {
    return (
      <Link
        id={id}
        href={link}
        target={target || undefined}
        rel="noopener noreferrer"
        className={`inline-flex items-center justify-center ${buttonStyles}`}
        onClick={onClick}
      >
        {children}
      </Link>
    )
  }

  return (
    <button
      id={id}
      className={buttonStyles}
      onClick={onClick || undefined}
      type={type}
      disabled={disabled}
    >
      {children}
    </button>
  )
}
