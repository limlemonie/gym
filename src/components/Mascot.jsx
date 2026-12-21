/** The kettlebell buddy. Colours come from CSS variables so it follows the theme. */
export default function Mascot({ size = 56, mood = 'happy', className = '' }) {
  return (
    <svg
      className={`mascot ${className}`}
      width={size}
      height={size}
      viewBox="0 0 100 100"
      aria-hidden="true"
    >
      <path d="M30 40 C30 8 70 8 70 40" className="mascot-handle" strokeWidth="10" fill="none" strokeLinecap="round" />
      <circle cx="50" cy="62" r="32" className="mascot-body" />
      {mood === 'sleepy' ? (
        <>
          <path d="M34 59 Q39 63 44 59" className="mascot-line" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M56 59 Q61 63 66 59" className="mascot-line" strokeWidth="3" fill="none" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="39" cy="58" r="4.5" className="mascot-eye" />
          <circle cx="61" cy="58" r="4.5" className="mascot-eye" />
          <circle cx="40.6" cy="56.4" r="1.5" fill="#fff" />
          <circle cx="62.6" cy="56.4" r="1.5" fill="#fff" />
        </>
      )}
      <ellipse cx="30" cy="68" rx="6" ry="3.5" className="mascot-blush" />
      <ellipse cx="70" cy="68" rx="6" ry="3.5" className="mascot-blush" />
      {mood === 'cheer' ? (
        <path d="M43 68 Q50 79 57 68 Z" className="mascot-eye" />
      ) : (
        <path d="M44 69 Q50 76 56 69" className="mascot-line" strokeWidth="3" fill="none" strokeLinecap="round" />
      )}
    </svg>
  );
}
