import {
  TANDEM_BALL_PATH_D,
  TANDEM_LOGO_VIEWBOX,
  TANDEM_WORDMARK_PATH_D,
} from '../../constants/logo';

interface TandemLogoProps {
  className?: string;
}

export function TandemLogo({ className = 'h-32 sm:h-36 w-auto' }: TandemLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={TANDEM_LOGO_VIEWBOX}
      role="img"
      aria-label="Tandem"
      className={`${className} select-none`}
    >
      <g transform="translate(41.32 16)">
        <circle
          cx="60"
          cy="60"
          r="46"
          fill="none"
          className="stroke-ink"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray="125 164.5"
          transform="rotate(-80 60 60)"
        />
        <circle
          cx="60"
          cy="60"
          r="46"
          fill="none"
          className="stroke-accent-icon"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray="125 164.5"
          transform="rotate(100 60 60)"
        />
        <path
          className="fill-accent-icon"
          fillRule="evenodd"
          d={TANDEM_BALL_PATH_D}
        />
      </g>
      <path className="fill-ink" d={TANDEM_WORDMARK_PATH_D} />
    </svg>
  );
}

