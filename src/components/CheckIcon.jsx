// The tick used for confirmed states. Arrives out of a blur (.icon-in).
export default function CheckIcon({ size = 16 }) {
  return (
    <svg className="icon-in" width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3 8.5l3.25 3.25L13 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
