export function TitleEmblem() {
  return (
    <div className="flex flex-col items-start gap-2 select-none">
      <svg
        viewBox="0 0 430 140"
        className="w-[300px] sm:w-[390px] md:w-[440px] h-auto overflow-visible"
        role="img"
        aria-label="CRUST CONTROL: The Last Delivery"
      >
        <defs>
          <linearGradient id="ccFlame" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fff3b0" />
            <stop offset="52%" stopColor="#ff9f1c" />
            <stop offset="100%" stopColor="#ff4d29" />
          </linearGradient>
        </defs>

        {/* Decorative angled pizza slice flame badge */}
        <g transform="translate(8, 12) rotate(-8)">
          <path
            d="M28 0 L58 64 Q30 74 0 64 Z"
            fill="url(#ccFlame)"
            stroke="#18072b"
            strokeWidth="4.5"
            strokeLinejoin="round"
          />
          {/* Crust rim */}
          <path
            d="M2 58 Q30 68 56 58 L58 65 Q30 75 0 65 Z"
            fill="#c96b2b"
            stroke="#18072b"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          {/* Pepperoni dots */}
          <circle cx="29" cy="27" r="5.5" fill="#e63946" stroke="#18072b" strokeWidth="2.2" />
          <circle cx="19" cy="46" r="5" fill="#e63946" stroke="#18072b" strokeWidth="2.2" />
          <circle cx="38" cy="47" r="4.8" fill="#e63946" stroke="#18072b" strokeWidth="2.2" />
        </g>

        {/* Hard arcade drop shadow layer */}
        <g opacity="0.92" aria-hidden="true">
          <text
            x="78"
            y="68"
            fontFamily="'Bricolage Grotesque', system-ui, sans-serif"
            fontWeight="800"
            fontSize="58"
            letterSpacing="-1.5"
            fill="#18072b"
            stroke="#18072b"
            strokeWidth="9"
            paintOrder="stroke fill"
          >
            CRUST
          </text>
          <text
            x="78"
            y="118"
            fontFamily="'Bricolage Grotesque', system-ui, sans-serif"
            fontWeight="800"
            fontSize="50"
            letterSpacing="-1"
            fill="#18072b"
            stroke="#18072b"
            strokeWidth="9"
            paintOrder="stroke fill"
          >
            CONTROL
          </text>
        </g>

        {/* Main display wordmark */}
        <g>
          <text
            x="78"
            y="62"
            fontFamily="'Bricolage Grotesque', system-ui, sans-serif"
            fontWeight="800"
            fontSize="58"
            letterSpacing="-1.5"
            fill="#fff6ec"
            stroke="#18072b"
            strokeWidth="9"
            paintOrder="stroke fill"
          >
            CRUST
          </text>
          <text
            x="78"
            y="112"
            fontFamily="'Bricolage Grotesque', system-ui, sans-serif"
            fontWeight="800"
            fontSize="50"
            letterSpacing="-1"
            fill="#ff8438"
            stroke="#18072b"
            strokeWidth="9"
            paintOrder="stroke fill"
          >
            CONTROL
          </text>
        </g>
      </svg>

      <div className="pl-2 flex items-center gap-3 text-sm sm:text-base font-semibold tracking-wide text-[#ffe8cc] hud-text-shadow">
        <span>The Last Delivery</span>
      </div>
    </div>
  );
}
