/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';

export const LaptopBrandArt: React.FC<{ brand: string; color?: string; className?: string }> = ({
  brand,
  color = '#10b981',
  className = 'w-11 h-11 shrink-0',
}) => {
  const shortCode =
    brand === 'Apple'
      ? 'APL'
      : brand === 'Microsoft'
      ? 'MS'
      : brand.slice(0, 3).toUpperCase();

  return (
    <svg viewBox="0 0 48 48" className={className} aria-label={`${brand} Laptop`}>
      <defs>
        <linearGradient id={`lap_${brand.replace(/\W/g, '')}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={color} stopOpacity="0.9" />
          <stop offset="100%" stopColor="#09090b" stopOpacity="0.95" />
        </linearGradient>
      </defs>
      {/* Screen lid */}
      <rect
        x="7"
        y="8"
        width="34"
        height="22"
        rx="3"
        fill={`url(#lap_${brand.replace(/\W/g, '')})`}
        stroke={color}
        strokeWidth="1.6"
      />
      {/* Bezel screen */}
      <rect x="10" y="11" width="28" height="16" rx="1.5" fill="#09090b" fillOpacity="0.82" />
      {/* Base deck */}
      <path d="M4 32h40l-2 6H6l-2-6z" fill="#27272a" stroke={color} strokeWidth="1.2" />
      <rect x="20" y="34" width="8" height="1.8" rx="0.9" fill={color} fillOpacity="0.7" />
      {/* Brand emblem on screen */}
      <text
        x="24"
        y="21.5"
        textAnchor="middle"
        fill="#f8fafc"
        fontSize="7.2"
        fontWeight="900"
        fontFamily="monospace"
      >
        {shortCode}
      </text>
    </svg>
  );
};
