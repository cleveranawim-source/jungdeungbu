import { memo } from 'react';
import { qrDrawing } from '../lib/qr';
import { studentUrl } from './ShareLink';

export const QrCode = memo(function QrCode({ id, name }: { id: string; name: string }) {
  const { size, path } = qrDrawing(studentUrl(id));
  return (
    <svg role="img" aria-label={`${name}의 개인 링크 QR`} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges">
      <rect width={size} height={size} fill="var(--print-pure)" />
      <path d={path} fill="black" />
    </svg>
  );
});
