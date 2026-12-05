import React from 'react';

export interface StatusTelemetry {
  opName: string;
  elapsedUs: number;
  encoding: string;
  byteLength: number;
}

interface WinStatusBarProps {
  telemetry: StatusTelemetry;
  caseCount: number;
}

export const WinStatusBar: React.FC<WinStatusBarProps> = ({ telemetry, caseCount }) => {
  return (
    <footer
      aria-label="Operation Status Bar"
      className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-black bg-[#AAAAAA] px-2 py-1 text-xs font-bold text-black"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="border border-black bg-[#FFFFFF] px-2 py-0.5">
          OP: {telemetry.opName}
        </span>
        <span className="border border-black bg-[#FFFF55] px-2 py-0.5">
          TIME: {telemetry.elapsedUs.toLocaleString()} µs
        </span>
        <span className="border border-black bg-[#FFFFFF] px-2 py-0.5">
          ENC: {telemetry.encoding}
        </span>
        <span className="border border-black bg-[#FFFFFF] px-2 py-0.5">
          INPUT: {telemetry.byteLength.toLocaleString()} bytes
        </span>
      </div>
      <div className="flex items-center gap-2">
        <span className="border border-black bg-[#FFFFFF] px-2 py-0.5">
          LOCAL DB: {caseCount} SAVED
        </span>
      </div>
    </footer>
  );
};
