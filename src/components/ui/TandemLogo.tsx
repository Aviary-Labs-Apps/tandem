import { getTandemLogoSrc } from '../../constants/logo';
import { useThemeContext } from '../../context/ThemeContext';

interface TandemLogoProps {
  className?: string;
  alt?: string;
}

export function TandemLogo({
  className = 'h-28 sm:h-32 w-auto object-contain',
  alt = 'Tandem',
}: TandemLogoProps) {
  const { theme } = useThemeContext();

  return (
    <img
      src={getTandemLogoSrc(theme)}
      alt={alt}
      width={444}
      height={512}
      draggable={false}
      className={`${className} select-none`}
    />
  );
}
