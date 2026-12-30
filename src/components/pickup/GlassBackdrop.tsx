import React from 'react';

// Fine contours remain visible through the clear centre of each glass surface.
export const GlassBackdrop = React.memo(function GlassBackdrop() {
    return (
        <svg className="pk-ribbons" viewBox="0 0 1440 900" preserveAspectRatio="none" aria-hidden="true">
            <defs>
                <linearGradient id="pk-silk" x1="0" x2="1" y1="0.2" y2="0.1">
                    <stop stopColor="var(--silk-rose)" stopOpacity=".08" />
                    <stop offset=".24" stopColor="var(--silk-rose)" stopOpacity=".39" />
                    <stop offset=".48" stopColor="var(--silk-blue)" stopOpacity=".13" />
                    <stop offset=".7" stopColor="var(--silk-cyan)" stopOpacity=".5" />
                    <stop offset="1" stopColor="var(--silk-blue)" stopOpacity=".12" />
                </linearGradient>
                <linearGradient id="pk-fold" x1="0.18" y1="0" x2=".6" y2="1">
                    <stop stopColor="var(--silk-rose)" stopOpacity="0" />
                    <stop offset=".4" stopColor="var(--silk-blue)" stopOpacity=".07" />
                    <stop offset=".69" stopColor="var(--silk-blue)" stopOpacity=".39" />
                    <stop offset="1" stopColor="var(--silk-cyan)" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="pk-thread">
                    <stop stopColor="white" stopOpacity="0" />
                    <stop offset=".29" stopColor="var(--silk-glint)" stopOpacity=".62" />
                    <stop offset=".47" stopColor="white" stopOpacity=".04" />
                    <stop offset=".73" stopColor="var(--silk-glint)" stopOpacity=".72" />
                    <stop offset=".96" stopColor="white" stopOpacity=".03" />
                </linearGradient>
            </defs>
            <path className="pk-silk-haze" fill="url(#pk-fold)" d="M-80 50 C230 590 465 270 762 107 S1130 26 1470 210 L1470 -10 H-80Z" />
            <path fill="url(#pk-silk)" d="M-80 348 C312 438 438 -93 828 154 S1260 126 1500 -64 C1212 130 1126 209 842 123 S388 -58 -80 348Z" />
            <path className="pk-silk-soft" fill="url(#pk-fold)" d="M-30 476 C484 410 358 -24 819 144 S1315 180 1500 -42 C1290 343 1141 367 815 171 S379 617 -30 476Z" />
            <path fill="none" stroke="url(#pk-thread)" strokeWidth="1.4" d="M-80 348 C312 438 438 -93 828 154 S1260 126 1500 -64" />
            <path fill="none" stroke="url(#pk-thread)" opacity=".62" d="M-20 421 C400 312 350 -32 820 148 S1260 297 1480 12" />
            <path fill="url(#pk-silk)" className="pk-silk-soft" opacity=".4" d="M-80 1010 C480 268 942 1360 1510 450 L1510 300 C1080 1320 460 119 -80 990Z" />
            <path fill="none" stroke="url(#pk-thread)" opacity=".32" d="M-80 1010 C480 268 942 1360 1510 450" />
        </svg>
    );
});
