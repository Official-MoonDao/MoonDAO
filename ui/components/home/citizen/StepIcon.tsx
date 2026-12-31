/** Line drawings for the five steps to a Moon base, one weight, drawn like the blueprints above them. */
const DRAWINGS = {
  // A lander on its legs.
  Land: (
    <>
      <path d="M8.5 5h7l2 7.5h-11z" />
      <path d="M10.5 12.5 9.8 15h4.4l-.7-2.5" />
      <path d="M7.2 12.5 4.5 19m12.3-6.5 2.7 6.5" />
      <path d="M3 19h3m12 0h3" />
      <path d="M10.5 8.5h3" />
    </>
  ),
  // A rover, its mast up.
  Drive: (
    <>
      <path d="M4 14v-3.5h13L19.5 14z" />
      <path d="M14 10.5V5.5h3.5v2H14" />
      <circle cx="6.5" cy="17" r="2.2" />
      <circle cx="12" cy="17" r="2.2" />
      <circle cx="17.5" cy="17" r="2.2" />
    </>
  ),
  // A drop with the light on it.
  Water: (
    <>
      <path d="M12 3.5c3.6 4.3 5.7 7.4 5.7 10.4a5.7 5.7 0 0 1-11.4 0c0-3 2.1-6.1 5.7-10.4z" />
      <path d="M9.3 14.2a2.8 2.8 0 0 0 2.6 2.7" />
    </>
  ),
  // The long night.
  Night: (
    <>
      <path d="M18.8 14.6A7.6 7.6 0 1 1 10 4.7a6.2 6.2 0 0 0 8.8 9.9z" />
      <path d="M17.2 4.2v3.6M15.4 6H19" />
    </>
  ),
  // A dome with a door.
  Stay: (
    <>
      <path d="M4 18.5v-2a8 8 0 0 1 16 0v2z" />
      <path d="M10 18.5V15a2 2 0 0 1 4 0v3.5" />
      <path d="M12 8.5V4.2l3 1.2-3 1.2" />
      <path d="M2.5 18.5h19" />
    </>
  ),
}

export type StepName = keyof typeof DRAWINGS

export default function StepIcon({ name }: { name: StepName }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {DRAWINGS[name]}
    </svg>
  )
}
