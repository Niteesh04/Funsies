import React from 'react';

interface WinWindowProps {
  title: string;
  active?: boolean;
  onFocus?: () => void;
  rightAction?: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}

export const WinWindow: React.FC<WinWindowProps> = ({
  title,
  active = true,
  onFocus,
  rightAction,
  className = '',
  bodyClassName = '',
  children,
}) => {
  return (
    <section
      onMouseDown={onFocus}
      aria-label={title}
      className={`flex flex-col border-2 border-black bg-[#AAAAAA] p-[2px] ${className}`}
    >
      {/* Classic Windows 1.0 / 2.0 Striped Title Bar */}
      <div
        className={`flex items-center justify-between border-b-2 border-black px-2 py-1 ${
          active ? 'win-titlebar-active' : 'win-titlebar-inactive'
        }`}
      >
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-flex h-4 w-4 items-center justify-center border-2 border-black bg-[#AAAAAA] text-[10px] font-bold leading-none text-black"
          >
            -
          </span>
        </div>
        <h2
          className={`mx-2 truncate px-2 text-xs font-bold tracking-wide ${
            active ? 'bg-[#00AAAA] text-black' : 'bg-[#AAAAAA] text-black'
          }`}
        >
          {title}
        </h2>
        <div className="flex items-center gap-1">
          {rightAction ? (
            rightAction
          ) : (
            <span
              aria-hidden="true"
              className="inline-flex h-4 w-4 items-center justify-center border-2 border-black bg-[#AAAAAA] text-[10px] font-bold leading-none text-black"
            >
              ^
            </span>
          )}
        </div>
      </div>

      {/* Pure White Workspace Pane */}
      <div className={`flex-1 overflow-auto border border-black bg-[#FFFFFF] text-black ${bodyClassName}`}>
        {children}
      </div>
    </section>
  );
};
