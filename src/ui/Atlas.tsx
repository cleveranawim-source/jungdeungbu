import s from './Atlas.module.css';

interface Landmark {
  x: number;
  y: number;
  scale?: number;
}
export function Pine({ x, y, scale = 1 }: Landmark) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <ellipse cy="1" rx="10" ry="4" fill="var(--map-contour)" />
      <path d="M0 1v-16" stroke="var(--map-tree-shadow)" strokeWidth="3" />
      <path d="m0-37-10 17h4l-7 12h25l-7-12h5z" fill="var(--map-tree)" />
      <path d="M0-37v29h12l-7-12h5z" fill="var(--map-tree-shadow)" />
    </g>
  );
}

export function Chapel({ x, y, scale = 1 }: Landmark) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="m-47 14 59 17 57-25-52-13z" fill="var(--map-contour)" />
      <path d="m-38-20 47 13v29l-47-15z" fill="var(--map-wall)" />
      <path d="M9-7 50-27V4L9 22z" fill="var(--map-wall-side)" />
      <path d="m-42-19 21-29L25-34 9-5z" fill="var(--map-roof)" />
      <path d="m-21-48 46 14 30 10-38-15z" fill="var(--map-roof-side)" />
      <path d="m9-5 17-29 29 10-5 3-23-8-14 25z" fill="var(--map-roof-side)" />
      <path d="m-45-9 0-38 13-18 13 23v38z" fill="var(--map-wall)" />
      <path d="m-47-46 15-26 16 31-16-10z" fill="var(--map-roof)" />
      <path d="m-32-72 0-13m-5 6h10" stroke="var(--map-tree-shadow)" strokeWidth="2.8" />
      <path d="M-38-10v-14q6-8 11 2v16z" fill="var(--map-window)" />
      <g fill="var(--map-window)">
        <path d="m-11-11 6 2v10l-6-2zM-1-8l6 2v10l-6-2zM20-8l7-4v11l-7 4zM35-15l7-4v11l-7 4z" />
      </g>
    </g>
  );
}

const trees = [
  [28, 166, 0.72],
  [45, 171, 0.5],
  [71, 155, 0.6],
  [116, 204, 0.58],
  [138, 210, 0.8],
  [213, 163, 0.68],
  [226, 169, 0.47],
  [348, 158, 0.5],
  [375, 154, 0.8],
  [25, 366, 0.96],
  [50, 374, 0.7],
  [80, 386, 0.82],
  [249, 367, 0.8],
  [268, 361, 0.62],
  [365, 307, 0.7],
  [381, 314, 0.82],
  [175, 460, 0.52],
  [186, 462, 0.67],
];
const views = {
  home: '0 28 420 392',
  weekday: '8 128 315 305',
  cover: '0 48 420 385',
  entry: '14 38 390 230',
  chapel: '158 60 223 127',
  sunset: '0 0 420 220',
  hills: '0 95 420 130',
  bridge: '114 207 174 113',
  grove: '0 299 150 101',
  courtyard: '198 100 177 126',
  bank: '0 220 420 115',
};

export type AtlasScene = keyof typeof views;

export function Atlas({ scene, panoramic = false }: { scene: AtlasScene; panoramic?: boolean }) {
  if (!panoramic) return <MapDetail scene={scene} />;
  return (
    <span className={s.responsive} aria-hidden="true">
      <span className={s.detail}><MapDetail scene={scene} /></span>
      <svg className={s.panorama} viewBox="0 0 1080 320"
        preserveAspectRatio={scene === 'bank' ? 'xMidYMax slice' : 'xMidYMid slice'}>
        <rect width="1080" height="320" fill="var(--map-sky)" />
        <circle className={s.day} cx="844" cy="60" r="40" fill="var(--map-disk)" />
        <path className={s.night} d="M848 20a40 40 0 1 0 34 59 36 36 0 0 1-34-59Z" fill="var(--map-disk)" />
        <path d="M0 112Q120 40 235 93t226 6Q598 18 737 85t343-29v264H0" fill="var(--map-ridge)" />
        <path d="M0 152q96-62 219-21t233-5q158-81 291-18t337-27v239H0" fill="var(--map-far)" />
        <path d="M0 170q125-46 248-9t250-24q140-52 251-12t331-29v224H0" fill="var(--map-field)" />
        {Array.from({ length: 11 }, (_, i) => (
          <path key={i} d={`M-28 ${200+i*17}q137-68 264-29t264-17q136-62 250-24t361-44`} fill="none" stroke="var(--map-contour)" />
        ))}
        <path d="M-30 330q200-104 358-76t297-16q148-67 249-55t233-37" fill="none" stroke="var(--map-bank)" strokeWidth="29" />
        <path d="M-30 330q200-104 358-76t297-16q148-67 249-55t233-37" fill="none" stroke="var(--map-water)" strokeWidth="20" />
        <path d="M374 346q79-48 171-58t35-52q-28-26 82-41t77-45" fill="none" stroke="var(--map-trail)" strokeWidth="18" />
        <path d="M374 346q79-48 171-58t35-52q-28-26 82-41t77-45" fill="none" stroke="var(--map-track)" strokeWidth="2" strokeDasharray="4 7" />
        <g transform="translate(579 242) rotate(-31)"><path d="M-12-15h24v31h-24z" fill="var(--map-timber)" /><path d="M-11-9h22m-22 7h22m-22 7h22m-22 7h22" stroke="var(--map-light)" strokeWidth="2" /></g>
        {[[65,211,.92],[91,218,.66],[234,171,.64],[255,173,.4],[392,220,.84],[416,218,.62],[650,154,.54],[932,219,1.12],[955,225,.74],[1035,139,.7]].map(([x,y,scale]) => <Pine key={x} x={x} y={y} scale={scale} />)}
        <Chapel x={768} y={142} scale={1.15} />
      </svg>
    </span>
  );
}

function MapDetail({ scene }: { scene: AtlasScene }) {
  if (scene === 'sunset')
    return (
      <svg className={s.map} aria-hidden="true">
        <svg width="100%" height="100%" viewBox="0 0 420 245" preserveAspectRatio="xMaxYMin meet">
          <circle className={s.day} cx="330" cy="67" r="42" fill="var(--map-disk)" />
          <path className={s.night} d="M336 27a41 41 0 1 0 35 61 37 37 0 0 1-35-61Z" fill="var(--map-disk)" />
        </svg>
        <svg width="100%" height="100%" viewBox="0 0 420 245" preserveAspectRatio="none">
        <path d="M0 194Q82 137 180 149q115 17 240-64v160H0" fill="var(--map-far)" />
        <path d="M0 207q74-43 158-21t144-19q55-32 118-28v106H0" fill="var(--community-bg)" />
        {Array.from({length: 5}, (_, i) => <path key={i} d={`M0 ${199+i*7}q80-43 159-20t144-19q55-32 117-28`} fill="none" stroke="var(--map-contour)" />)}
        </svg>
      </svg>
    );
  if (scene === 'hills')
    return (
      <svg
        className={s.map}
        aria-hidden="true"
        viewBox="0 0 420 124"
        preserveAspectRatio="xMidYMid slice"
      >
        <rect width="420" height="124" fill="var(--map-sky)" />
        <circle className={s.day} cx="296" cy="39" r="24" fill="var(--map-disk)" />
        <path
          className={s.night}
          d="M298 15a24 24 0 1 0 21 33 21 21 0 0 1-21-33Z"
          fill="var(--map-disk)"
        />
        <path d="M0 60q66-40 126-4t104-4q32-34 94-7t96-6v85H0" fill="var(--map-ridge)" />
        <path d="M0 79q62-36 118-5t132-10q40-33 91-8t79 2v66H0" fill="var(--map-far)" />
        <path d="M0 100q67-35 118-9t117-6q62-37 115-7t70-3v49H0" fill="var(--map-field)" />
        <Pine x={54} y={105} scale={0.65} />
        <Pine x={76} y={98} scale={0.45} />
        <path
          d="M238 124q63-21 31-32t45-18"
          fill="none"
          stroke="var(--map-trail)"
          strokeWidth="7"
        />
      </svg>
    );
  return (
    <svg
      className={s.map}
      aria-hidden="true"
      viewBox={views[scene]}
      preserveAspectRatio="xMidYMin slice"
    >
      <rect width="420" height="495" fill="var(--map-sky)" />
      <circle className={s.day} cx="319" cy="69" r="39" fill="var(--map-disk)" />
      <path
        className={s.night}
        d="M335 36a33 33 0 1 0 22 50 29 29 0 0 1-22-50Z"
        fill="var(--map-disk)"
      />
      <path
        d="M-10 123Q65 53 119 87q38 28 68 6 52-51 113-7t129-24v129H-10Z"
        fill="var(--map-ridge)"
      />
      <path d="M-8 151q62-56 117-33t116 2q55-42 111-18t93-13v101H-8" fill="var(--map-far)" />
      <path d="M-2 162q49-36 98-22t135-3q55-28 113-12t85-10v390H-2" fill="var(--map-field)" />
      {Array.from({ length: 18 }, (_, i) => (
        <path
          key={i}
          d={`M-38 ${207 + i * 15}q69-74 142-48t133-2q71-62 209-48`}
          fill="none"
          stroke="var(--map-contour)"
          strokeWidth=".9"
        />
      ))}
      <path
        d="M438 181q-47 24-84 20t-59 19q-28 29-72 37t-79 34q-15 17-52 20t-105 44"
        fill="none"
        stroke="var(--map-bank)"
        strokeWidth="34"
      />
      <path
        d="M438 181q-47 24-84 20t-59 19q-28 29-72 37t-79 34q-15 17-52 20t-105 44"
        fill="none"
        stroke="var(--map-water)"
        strokeWidth="24"
      />
      <path
        d="M62 496q20-57 70-65t47-41q-1-21 34-39t-19-47q-61-35-3-63t48-34q7-18 44-26"
        fill="none"
        stroke="var(--map-trail)"
        strokeWidth="21"
      />
      <path
        d="M62 496q20-57 70-65t47-41q-1-21 34-39t-19-47q-61-35-3-63t48-34q7-18 44-26"
        fill="none"
        stroke="var(--map-track)"
        strokeWidth="2.5"
        strokeDasharray="5 7"
      />
      <g transform="translate(181 272) rotate(-28)">
        <path d="M-13-18h27v42h-27z" fill="var(--map-timber)" stroke="var(--map-track)" />
        <path d="M-12-12h25m-25 8h25m-25 8h25m-25 8h25" stroke="var(--map-light)" strokeWidth="2" />
      </g>
      {trees.map(([x, y, scale]) => (
        <Pine key={x} x={x} y={y} scale={scale} />
      ))}
      <Chapel x={285} y={168} scale={0.92} />
      <g fill="var(--map-light)" stroke="var(--map-roof-side)" strokeWidth="1">
        {[
          [88, 237],
          [103, 241],
          [90, 248],
          [302, 405],
          [313, 408],
          [328, 400],
        ].map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="3" />
        ))}
      </g>
      <path d="m42 242 8-4 8 4v15h-16z" fill="var(--map-wall)" />
      <path d="m38 243 12-15 13 14-13-4z" fill="var(--map-roof)" />
      <path d="M105 0v495M211 0v495M316 0v495" fill="none" stroke="var(--map-wall)" opacity=".38" />
      <path d="M106 0v495M317 0v495" stroke="var(--map-tree-shadow)" opacity=".18" />
    </svg>
  );
}
