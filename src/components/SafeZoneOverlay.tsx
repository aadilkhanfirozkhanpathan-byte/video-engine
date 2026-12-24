import React from 'react';

export const SafeZoneOverlay: React.FC = () => {
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 50,
        pointerEvents: 'none',
      }}
    >
      {/* Top platform UI zone (Shorts/Reels header) */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 150,
          backgroundColor: 'rgba(239, 68, 68, 0.16)',
          borderBottom: '2px dashed rgba(239, 68, 68, 0.7)',
        }}
      />
      {/* Bottom caption/CTA zone */}
      <div
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: 360,
          backgroundColor: 'rgba(239, 68, 68, 0.16)',
          borderTop: '2px dashed rgba(239, 68, 68, 0.7)',
        }}
      />
      {/* Right action icons zone */}
      <div
        style={{
          position: 'absolute',
          top: 680,
          bottom: 360,
          right: 0,
          width: 140,
          backgroundColor: 'rgba(245, 158, 11, 0.16)',
          borderLeft: '2px dashed rgba(245, 158, 11, 0.7)',
        }}
      />
    </div>
  );
};
