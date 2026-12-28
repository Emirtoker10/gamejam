import type { ReactNode } from "react";

/** Ana sayfanın açılış resmi: karşılıklı kod yazan iki kişi, üstlerinde yazdıkları oyunun gölgeleri. Elle çizilmiş SVG'dir. */
type At = { x: number; y: number; scale: number };

const Tree = ({ x, y, scale }: At) => (
  <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <path d="M-6 0C-2-22-14-34-4-58L4-56C0-38 12-26 8 0z" fill="#3b2a2c" />
    <path d="M-52-62c-8-22 14-34 24-32 4-20 40-24 48-4 22-4 36 16 26 32 4 18-22 24-34 16-14 12-34 8-38-2-14 6-28 0-26-10z" fill="#24584f" />
    <path d="M-28-94c4-20 40-24 48-4 16-3 28 7 29 18-14-6-24 2-34-2-16-6-30 6-43-12z" fill="#3a7566" />
    </g>
);

const Tent = ({ x, y, scale, front, side }: At & { front: string; side: string }) => (
  <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <ellipse cx="150" cy="4" rx="230" ry="12" fill="#0b2b30" opacity=".45" />
    <path d="M0-190H232L330 0H98z" fill={side} />
    <path d="M150-130h44l22 42h-44z" fill="#ffd37a" />
    <path d="M172-130h6l22 42h-6zM160-111h44l3 6h-44z" fill={side} />
    <path d="M0-190L98 0H-98z" fill={front} />
    <path d="M0-150L46 0H-46z" fill="#ffd37a" />
    <path d="M0-150L18 0H-20z" fill="#fff0c2" />
    <path d="M0-150L46 0H64C40-40 14-100 0-150zM0-150L-46 0H-64C-40-40-14-100 0-150z" fill={side} />
    <path d="M0-190H232" stroke="#fff3df" strokeWidth="3" />
    <path d="M-98 0L-128 8M330 0L356 8" stroke="#fff3df" strokeWidth="2" />
    </g>
);

type Look = { chair: string; trousers: string; trousersShade: string; shirt: string; shirtShade: string; skin: string; skinShade: string; hair: ReactNode };
/** Sağa bakan, sandalyede oturan kişi; karşısındaki aynı çizimin aynalanmışıdır. */
const Coder = ({ chair, trousers, trousersShade, shirt, shirtShade, skin, skinShade, hair }: Look) => (
  <>
    <ellipse cx="30" cy="94" rx="105" ry="8" fill="#0b2b30" opacity=".5" />
    <path d="M-46-78L-34 8H34M-34 8L22 92M34 8L-34 92" fill="none" stroke="#d9b48f" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M-52-82L-34-86-22 8H-40z" fill={chair} />
    <path d="M-8-8L70-6 66 78" fill="none" stroke={trousersShade} strokeWidth="28" strokeLinejoin="round" />
    <path d="M-6-4L58-2 50 78" fill="none" stroke={trousers} strokeWidth="30" strokeLinejoin="round" />
    <path d="M36 74h32c16 2 24 8 24 18H34z" fill="#fff3df" />
    <path d="M34 88h59v5H34z" fill={shirt} />
    <path d="M-32 10C-40-44-34-104-6-120 22-130 42-106 40-70L36 10z" fill={shirt} />
    <path d="M-32 10C-40-44-34-104-6-120-14-80-14-40-8 10z" fill={shirtShade} />
    <path d="M4-138L30-134 28-108C18-100 4-104-2-114z" fill={skinShade} />
    <path d="M-8-176C-6-200 44-204 48-172L58-154 48-150C48-136 42-126 28-126 8-126-10-140-8-176z" fill={skin} />{hair}<path d="M37-168v8" stroke="#2a1a20" strokeWidth="5" strokeLinecap="round" />
    <path d="M34-141c5 3 9 2 12-2" stroke="#2a1a20" strokeWidth="3" fill="none" strokeLinecap="round" />
    <path d="M8-96C6-66 12-50 28-50L94-76" fill="none" stroke={shirtShade} strokeWidth="27" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M8-98C6-68 12-54 28-54L88-78" fill="none" stroke={shirt} strokeWidth="21" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M92-84c12-6 24-4 28 4l-4 5-22 1z" fill={skin} />
  </>
);

const Laptop = () => (
  <>
    <path d="M154-134L52-196 58-118 142-80z" fill="#fff0c2" opacity=".3" />
    <path d="M86-74h66l4 8H84z" fill="#e9eef0" />
    <path d="M84-66h72v4H84z" fill="#9fb0b5" />
    <path d="M146-70L160-140l10 2-14 70z" fill="#c9d4d8" />
    <path d="M146-70L160-140l3 1-13 69z" fill="#fff6d6" />
  </>
);

const shortHair = (
  <>
    <path d="M-14-150C-26-196-2-220 26-214 48-216 56-196 48-182 34-190 20-188 14-180 16-168 6-160 2-162 0-152-6-146-14-150z" fill="#2a1a20" />
    <path d="M-4-168C-8-206 28-216 34-204" fill="none" stroke="#fff3df" strokeWidth="7" />
    <rect x="-14" y="-176" width="20" height="28" rx="9" fill="#e4483b" />
  </>
);
const longHair = (
  <>
    <path d="M-2-152C-4-120-14-96-34-86-44-110-34-196-6-210 20-222 52-208 49-180 36-184 22-190 12-184 14-168 6-158-2-152z" fill="#7a3322" />
    <path d="M-6-210C20-222 52-208 49-180 36-184 22-190 12-184 2-190-4-198-6-210z" fill="#96442c" />
  </>
);

const Knight = () => (
  <g transform="translate(850 338) scale(.8)">
    <g mask="url(#kamp-k1)">
    <path d="M-30-112C-88-70-92 30-138 104-96 92-66 108-24 66z" fill="#8d4a62" />
    <g fill="#5a2348">
    <path d="M-90-176L-70-316-56-300-68-172z" />
    <path d="M-108-184l58 8-2 12-58-8z" />
    <path d="M-84-170h12l-4 34h-12z" />
    <path d="M-54-104L-94-110-96-150-68-152-66-134-30-116z" />
    <path d="M-28-150C-32-196 32-198 36-154L42-130 22-112H-20z" />
    <path d="M4-188C-12-226-54-222-62-188-44-200-26-190-16-176z" />
    <path d="M-44-108C-20-122 25-122 44-106L36-40 30-8H-30L-38-40z" />
    <ellipse cx="-42" cy="-98" rx="26" ry="20" />
    <ellipse cx="42" cy="-96" rx="24" ry="19" />
    <path d="M-32-10H32L48 40 18 32 0 48-18 32-48 40z" />
    <path d="M4 26L42 34 62 92 62 138 92 152H36L30 94z" />
    <path d="M-4 26L-42 34-62 92-76 136-104 152H-44L-30 96z" />
    </g>
    <path d="M44-112C62-124 98-124 116-110 122-48 106 0 80 30 50 0 38-48 44-112z" fill="#6d3057" />
    <g stroke="#ffd2a6" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" opacity=".8">
    <path d="M52-104C68-114 94-114 108-103 112-50 100-8 80 16 58-8 47-50 52-104zM80-108V12M50-66H110" />
    <path d="M6-152H38M14-140v14M24-140v14M32-140v14" />
    <path d="M-72-300L-80-184" />
    <path d="M-34-40H34M0-112V-42M-30-10H30M-62-100C-54-88-34-86-22-96" />
    <path d="M34 92H60M-60 94L-34 98" />
    </g>
    </g>
    </g>
);

const Dragon = () => (
  <g transform="translate(1268 334) scale(1.02)">
    <g mask="url(#kamp-k2)">
    <path d="M0 0C10-120 40-190 96-226 98-186 120-160 150-150 118-140 104-116 110-84 80-90 58-60 50-10z" fill="#8d4a62" />
    <g fill="#5a2348">
    <path d="M4-10C40-96 90-138 160-150 148-116 154-88 172-62 138-64 120-44 122-12 96-24 76-6 70 26 50 12 28 16 6 36z" />
    <path d="M12-168C52-152 58-108 34-74 10-42-12-18 4 18 22 56 66 60 66 100 66 142 10 152-34 134-10 128 12 120 6 100-6 72-68 58-72 4-74-46-34-66-30-98-30-110-40-114-52-112z" />
    <path d="M14-172C-6-202-48-202-74-186L-128-172C-144-168-144-152-133-149L-126-134-116-149-105-136-95-148-83-134-73-146C-58-142-50-134-48-124L-62-112-71-124-82-107-93-117-104-98-120-104C-126-88-114-78-100-77L-50-84C-14-86 24-108 26-142z" />
    <path d="M-12-188C8-222 42-234 74-230 52-214 36-192 18-166z" />
    <path d="M12-168C32-190 54-194 74-190 58-180 46-164 30-148z" />
    <path d="M44-134l24-6-18 24zM42-98l24 2-24 18zM22-62l24 8-28 12z" />
    <path d="M-62-18C-94-34-118-22-126 0L-138 6-124 8-130 22-114 12-110 26-102 8C-94 2-82 8-66 18z" />
    </g>
    <path d="M-66-172L-42-166-58-158z" fill="#ffe08a" />
    <path d="M-124-162l8-3" stroke="#ffd2a6" strokeWidth="4" strokeLinecap="round" opacity=".8" />
    <g stroke="#ffd2a6" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" opacity=".8">
    <path d="M8 4C50-70 96-118 152-142M20 8C60-36 100-60 160-66M34 10C60-16 86-26 114-18" />
    <path d="M-22-92C-12-88-2-88 8-92M-38-60C-26-54-14-54-2-60M-58-26C-44-18-30-18-14-24M-62 8C-46 16-28 14-8 6M-44 42C-28 44-12 38 2 28" />
    </g>
    </g>
    </g>
);

/** Ekranlardan yükselen kod parçaları */
const CODE: [number, number, string, number, number][] = [[958, 500, "{ }", 28, 0.9], [1008, 452, "if", 24, 0.8], [962, 396, "</>", 24, 0.65], [1106, 500, "( )", 28, 0.9], [1086, 440, "++", 24, 0.8], [1132, 398, "01", 24, 0.65]];
const LEFT = "translate(820 690) scale(1.2)", RIGHT = "translate(1300 690) scale(-1.2 1.2)";

export const CampScene = () => (
  <svg className="campscene" viewBox="0 0 1440 860" preserveAspectRatio="xMaxYMax slice" role="img" aria-label="Kamp masasında karşılıklı kod yazan iki kişi; birinin üstünde kılıçlı bir şövalye, diğerinin üstünde ağzı açık bir ejderha gölgesi yükseliyor">
    <defs>
    <linearGradient id="kamp-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffc58f" />
    <stop offset="1" stopColor="#3f9a9c" />
    </linearGradient>
    <linearGradient id="kamp-m1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ee9c80" />
    <stop offset="1" stopColor="#f6b08a" />
    </linearGradient>
    <linearGradient id="kamp-m2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#c0707a" />
    <stop offset="1" stopColor="#d98a7c" />
    </linearGradient>
    <linearGradient id="kamp-k1g" gradientUnits="userSpaceOnUse" x1="0" y1="-316" x2="0" y2="156"><stop offset="0" stopColor="#fff" stopOpacity=".86" />
    <stop offset=".62" stopColor="#fff" stopOpacity=".74" />
    <stop offset="1" stopColor="#fff" stopOpacity=".12" />
    </linearGradient>
    <mask id="kamp-k1" maskUnits="userSpaceOnUse" x="-200" y="-340" width="420" height="520"><rect x="-200" y="-340" width="420" height="520" fill="url(#kamp-k1g)" />
    </mask>
    <linearGradient id="kamp-k2g" gradientUnits="userSpaceOnUse" x1="0" y1="-230" x2="0" y2="150"><stop offset="0" stopColor="#fff" stopOpacity=".86" />
    <stop offset=".62" stopColor="#fff" stopOpacity=".74" />
    <stop offset="1" stopColor="#fff" stopOpacity=".12" />
    </linearGradient>
    <mask id="kamp-k2" maskUnits="userSpaceOnUse" x="-200" y="-340" width="420" height="520"><rect x="-200" y="-340" width="420" height="520" fill="url(#kamp-k2g)" />
    </mask>
    <linearGradient id="kamp-w" gradientUnits="userSpaceOnUse" x1="0" y1="395" x2="0" y2="570"><stop offset="0" stopColor="#7a3350" stopOpacity="0" />
    <stop offset=".55" stopColor="#a04a5c" stopOpacity=".4" />
    <stop offset="1" stopColor="#fff0c2" stopOpacity=".9" />
    </linearGradient>
    </defs>
    <circle cx="1060" cy="372" r="190" fill="#fff1c9" opacity=".28" />
    <circle cx="1060" cy="372" r="138" fill="#fff1c9" />
    <path d="M0 520C160 496 260 470 400 486 560 500 640 452 780 462 920 470 1000 500 1110 488 1220 474 1320 430 1440 440V600H0z" fill="url(#kamp-m1)" />
    <path d="M0 552C200 528 340 548 520 536 700 524 860 548 1020 534 1180 520 1300 500 1440 506V610H0z" fill="url(#kamp-m2)" />
    <path d="M0 570H1440V740H0z" fill="url(#kamp-sea)" />
    <path d="M980 584h160M1000 602h112M960 622h196M300 640h90M340 658h60" stroke="#fff1c9" strokeWidth="6" strokeLinecap="round" opacity=".85" />
    <path d="M500 604h96l-12 18h-72zM546 538v60h-34zM552 550l32 48h-32z" fill="#fff3df" />
    <path d="M0 690C160 650 300 662 440 676 600 692 760 690 900 672 1080 650 1280 660 1440 640V860H0z" fill="#2f6f66" />
    <Tree x={60} y={700} scale={0.8} /><Tree x={640} y={700} scale={0.62} /><Tree x={1405} y={668} scale={0.9} />
    <path d="M0 780C200 740 420 764 640 768 880 772 1080 744 1440 752V860H0z" fill="#12383d" />
    <Tent x={400} y={776} scale={0.66} front="#f4a62a" side="#d47f1c" /><Tent x={150} y={800} scale={0.84} front="#e4483b" side="#b92f34" />
    <path d="M1008 566C1012 520 976 516 984 478 992 440 950 440 944 390H780C776 440 838 440 848 476 860 520 940 520 1008 566z" fill="url(#kamp-w)" />
    <path d="M1112 566C1108 520 1144 516 1136 478 1128 440 1184 440 1190 390H1350C1354 440 1282 440 1272 476 1260 520 1180 520 1112 566z" fill="url(#kamp-w)" />
    <g className="shade"><Knight /></g>
    <g className="shade late"><Dragon /><g className="flame">
    <path d="M1150 224C1120 206 1100 214 1078 196 1080 214 1062 214 1040 208 1052 224 1038 232 1016 236 1040 244 1044 254 1036 268 1060 256 1074 262 1082 276 1092 256 1122 256 1152 238z" fill="#e4483b" opacity=".6" />
    <path d="M1148 228C1122 216 1106 222 1088 214 1090 226 1076 230 1062 232 1080 238 1084 244 1082 254 1100 244 1124 246 1150 235z" fill="#ffd37a" opacity=".9" />
    </g></g>
    {CODE.map(([x, y, text, size, opacity]) => <text key={text} x={x} y={y} fontFamily="ui-monospace, Consolas, monospace" fontWeight="700" fontSize={size} fill="#5a2348" opacity={opacity}>{text}</text>)}
    <g transform={LEFT}><Coder chair="#2f7f86" trousers="#24405e" trousersShade="#182d45" shirt="#f4a62a" shirtShade="#cf7f1c" skin="#e9a883" skinShade="#c9805f" hair={shortHair} /></g>
    <g transform={RIGHT}><Coder chair="#f4a62a" trousers="#5a2b45" trousersShade="#3f1c31" shirt="#e4483b" shirtShade="#b92f34" skin="#f6c6a0" skinShade="#d99a75" hair={longHair} /></g>
    <path d="M930 618l-26 186M1190 618l26 186M944 716H1176" stroke="#8a5a3e" strokeWidth="11" strokeLinecap="round" /><path d="M898 612H1222v14H898z" fill="#f0cfa4" /><path d="M898 626H1222v7H898z" fill="#a8714c" />
    <g transform={LEFT}><Laptop /></g><g transform={RIGHT}><Laptop /></g>
    <path d="M1049 590h22l-2 22h-18z" fill="#fff3df" /><path d="M1071 595c11-1 11 12-1 12" fill="none" stroke="#fff3df" strokeWidth="4" />
  </svg>
);
