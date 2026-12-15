import React from 'react';

interface EtraLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  darkBg?: boolean;
}

/**
 * Iconic eBay-inspired geometric lowercase 4-color wordmark for "etra":
 * e (#e53238), t (#0064d2), r (#f5af02), a (#86b817)
 */
export const EtraLogo: React.FC<EtraLogoProps> = ({
  size = 'md',
  showTagline = false,
  darkBg = false,
}) => {
  const sizeClass =
    size === 'sm'
      ? 'text-2xl'
      : size === 'lg'
        ? 'text-4xl'
        : 'text-[28px]';

  return (
    <div className="inline-flex flex-col leading-none select-none">
      <span
        className={`${sizeClass} font-black tracking-[-0.075em] leading-none inline-flex items-baseline`}
        style={{ fontFamily: '"Plus Jakarta Sans", Inter, system-ui, sans-serif' }}
        aria-label="etra"
      >
        <span style={{ color: '#e53238' }}>e</span>
        <span style={{ color: darkBg ? '#3b82f6' : '#0064d2' }}>t</span>
        <span style={{ color: '#f5af02' }}>r</span>
        <span style={{ color: '#86b817' }}>a</span>
      </span>
      {showTagline && (
        <span
          className={`mt-1 text-[10px] font-semibold tracking-wide ${
            darkBg ? 'text-zinc-400' : 'text-slate-400'
          }`}
        >
          Nervos Fiber Rail
        </span>
      )}
    </div>
  );
};
