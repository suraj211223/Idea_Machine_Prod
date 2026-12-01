/** Purely decorative Memphis geometric accents hidden from assistive technology. */
export function HeroMemphisDecor() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none hidden sm:block"
    >
      {/* Top-right solid circle with dark outline */}
      <div
        className="absolute -right-4 -top-4 h-10 w-10 rounded-full border-[3px] border-[#111111]"
        style={{ backgroundColor: 'var(--memphis-aqua)' }}
      />
      {/* Bottom-left Memphis squiggle */}
      <svg
        width="76"
        height="20"
        viewBox="0 0 76 20"
        fill="none"
        focusable="false"
        aria-hidden="true"
        className="absolute -bottom-3 left-6"
      >
        <path
          d="M3 10C8 2 14 2 19 10C24 18 30 18 35 10C40 2 46 2 51 10C56 18 62 18 67 10C70 5 72 5 73 10"
          stroke="#111111"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
      </svg>
      {/* Top-left triangle accent */}
      <div className="memphis-triangle absolute -left-5 -top-5 -rotate-12 opacity-90" />
    </div>
  );
}
