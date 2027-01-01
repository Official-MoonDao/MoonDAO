import type { ButtonHTMLAttributes } from 'react'
import form from '@/components/layout/Form.module.css'
import tools from './AdminTools.module.css'

type ActionButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'main' | 'danger' }

/** `main` is the step to take next. `danger` can't be taken back. */
export default function ActionButton({ tone, ...props }: ActionButtonProps) {
  return <button type="button" className={`${form.small} ${tone ? tools[tone] : ''}`} {...props} />
}
