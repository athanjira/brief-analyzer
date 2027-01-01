"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
    animate,
    motion,
    steps,
    useMotionValue,
    useMotionValueEvent,
    useReducedMotion,
} from "motion/react";

const css = `
.pe-stage{position:relative;max-width:728px;margin:0 auto}
.pe-back,.pe-front{position:absolute;left:0;bottom:0;width:100%;display:block;pointer-events:none}
.pe-back{height:576px;z-index:0}
.pe-flap-wrap{position:absolute;left:0;bottom:0;width:100%;height:576px;pointer-events:none;transform-origin:50% 32.6389%;z-index:0}
.pe-flap{position:absolute;inset:0;width:100%;height:100%;display:block}
.pe-front{height:392px;z-index:2}
.pe-wrap{position:relative;z-index:1;width:82%;margin:0 auto 150px}
.pe-frame{background:#6b4a2a;padding:4px;clip-path:polygon(8px 0,calc(100% - 8px) 0,calc(100% - 8px) 8px,100% 8px,100% calc(100% - 8px),calc(100% - 8px) calc(100% - 8px),calc(100% - 8px) 100%,8px 100%,8px calc(100% - 8px),0 calc(100% - 8px),0 8px,8px 8px)}
.pe-paper{background:#FFFDF7;padding:40px 56px 416px;clip-path:polygon(4px 0,calc(100% - 4px) 0,calc(100% - 4px) 4px,100% 4px,100% calc(100% - 4px),calc(100% - 4px) calc(100% - 4px),calc(100% - 4px) 100%,4px 100%,4px calc(100% - 4px),0 calc(100% - 4px),0 4px,4px 4px)}
.pe-stamp{position:absolute;top:-24px;right:-24px;width:60px;height:60px;display:flex;align-items:center;justify-content:center;text-align:center;font-size:9px;line-height:1.2;font-weight:700;color:#0F1F38;background:#E8B85C;transform:rotate(12deg);clip-path:polygon(30% 0,70% 0,70% 10%,90% 10%,90% 30%,100% 30%,100% 70%,90% 70%,90% 90%,70% 90%,70% 100%,30% 100%,30% 90%,10% 90%,10% 70%,0 70%,0 30%,10% 30%,10% 10%,30% 10%)}
.pe-stage.pe-clipping{clip-path:inset(-200px -200px 0 -200px)}
@media (max-width:640px){.pe-stage{opacity:1!important;transform:none!important;clip-path:none!important}.pe-back,.pe-flap-wrap,.pe-front,.pe-stamp{display:none}.pe-wrap{width:100%;margin:0;transform:none!important}.pe-paper{padding:24px 16px}}
@media (prefers-reduced-motion:reduce){.pe-stage{opacity:1!important;transform:none!important;clip-path:none!important}.pe-flap-wrap{transform:none!important;z-index:0!important}.pe-flap-stripes{display:none!important}}
`;

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

const FLAP_CLOSED_SCALE_Y = -1.277;
const VIEWBOX_WIDTH = 728;
const LETTER_INSIDE_OFFSET = 136;
const INTRO_DURATION_MS = 2500;

export default function PixelEnvelope({
    children,
    animate: animateOnMount = false,
}: {
    children: ReactNode;
    animate?: boolean;
}) {
    const prefersReducedMotion = useReducedMotion();
    const stageRef = useRef<HTMLDivElement>(null);
    const wrapRef = useRef<HTMLDivElement>(null);
    const frontRef = useRef<SVGSVGElement>(null);
    const [flapClosed, setFlapClosed] = useState(animateOnMount);
    const [isAnimating, setIsAnimating] = useState(false);
    const [clipping, setClipping] = useState(false);

    const stageY = useMotionValue(0);
    const stageScale = useMotionValue(animateOnMount ? 0.97 : 1);
    const stageOpacity = useMotionValue(animateOnMount ? 0 : 1);
    const flapScaleY = useMotionValue(animateOnMount ? FLAP_CLOSED_SCALE_Y : 1);
    const letterY = useMotionValue(0);

    useMotionValueEvent(flapScaleY, "change", (latest) => {
        if (latest >= 0) setFlapClosed(false);
    });

    useIsomorphicLayoutEffect(() => {
        const stage = stageRef.current;
        const wrap = wrapRef.current;
        const front = frontRef.current;
        if (!stage || !wrap || !front) return;

        const finish = () => {
            stageOpacity.set(1);
            stageScale.set(1);
            stageY.set(0);
            flapScaleY.set(1);
            letterY.set(0);
            setFlapClosed(false);
            setIsAnimating(false);
            setClipping(false);
        };

        const isMobile = window.matchMedia("(max-width: 640px)").matches;
        if (!animateOnMount || prefersReducedMotion || isMobile) {
            finish();
            return;
        }

        const controls: ReturnType<typeof animate>[] = [];
        let cancelled = false;

        // Reset before measuring, in case the effect re-runs (e.g. Strict Mode).
        finish();
        stage.style.transform = "";
        wrap.style.transform = "";

        const distanceScale = Math.min(1, stage.clientWidth / VIEWBOX_WIDTH);
        const frontRect = front.getBoundingClientRect();
        const wrapRect = wrap.getBoundingClientRect();
        const envelopeBottom = frontRect.bottom;
        const centerY =
            window.innerHeight / 2 - (frontRect.top + frontRect.height / 2);
        const hiddenLetterY =
            envelopeBottom - LETTER_INSIDE_OFFSET * distanceScale - wrapRect.top;

        stageOpacity.set(0);
        stageScale.set(0.97);
        stageY.set(centerY);
        flapScaleY.set(FLAP_CLOSED_SCALE_Y);
        letterY.set(hiddenLetterY);
        setFlapClosed(true);
        setIsAnimating(true);
        setClipping(true);

        controls.push(
            animate(stageOpacity, 1, { duration: 0.5, ease: "linear" }),
            animate(stageScale, 1, { duration: 0.5 }),
            animate(flapScaleY, 1, { delay: 0.55, duration: 0.95, ease: steps(6) }),
            animate(stageY, 0, { delay: 1.15, duration: 1.35, ease: steps(10) }),
            animate(letterY, 0, { delay: 1.15, duration: 1.35, ease: steps(10) }),
        );

        const timeout = window.setTimeout(() => {
            if (cancelled) return;
            controls.forEach((control) => control.stop());
            finish();
        }, INTRO_DURATION_MS);

        return () => {
            cancelled = true;
            window.clearTimeout(timeout);
            controls.forEach((control) => control.stop());
        };
    }, [
        animateOnMount,
        prefersReducedMotion,
        flapScaleY,
        letterY,
        stageOpacity,
        stageScale,
        stageY,
    ]);

    return (
        <motion.div
            ref={stageRef}
            className={`pe-stage${clipping ? " pe-clipping" : ""}`}
            style={{ opacity: stageOpacity, scale: stageScale, y: stageY }}
        >
            <style>{css}</style>
<svg className="pe-back" viewBox="136 280 728 576" preserveAspectRatio="none" shapeRendering="crispEdges" aria-hidden="true">
      <path fill="#6b4a2a" d="M136 464h728v8h-728zM136 472h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 472h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 472h8v8h-8zM136 480h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 480h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 480h8v8h-8zM136 488h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 488h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 488h8v8h-8zM136 496h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 496h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 496h8v8h-8zM136 504h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 504h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 504h8v8h-8zM136 512h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 512h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 512h8v8h-8zM136 520h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 520h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 520h8v8h-8zM136 528h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 528h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 528h8v8h-8zM136 536h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 536h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 536h8v8h-8zM136 544h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 544h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 544h8v8h-8zM136 552h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 552h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 552h8v8h-8zM136 560h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 560h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 560h8v8h-8zM136 568h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 568h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 568h8v8h-8zM136 576h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 576h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 576h8v8h-8zM136 584h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 584h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 584h8v8h-8zM136 592h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 592h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 592h8v8h-8zM136 600h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 600h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 600h8v8h-8zM136 608h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 608h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 608h8v8h-8zM136 616h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 616h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 616h8v8h-8zM136 624h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 624h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 624h8v8h-8zM136 632h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 632h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 632h8v8h-8zM136 640h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 640h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 640h8v8h-8zM136 648h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 648h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 648h8v8h-8zM136 656h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 656h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 656h8v8h-8zM136 664h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 664h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 664h8v8h-8zM136 672h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 672h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 672h8v8h-8zM136 680h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 680h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 680h8v8h-8zM136 688h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 688h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 688h8v8h-8zM136 696h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 696h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 696h8v8h-8zM136 704h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 704h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 704h8v8h-8zM136 712h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 712h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 712h8v8h-8zM136 720h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 720h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 720h8v8h-8zM136 728h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 728h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 728h8v8h-8zM136 736h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 736h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 736h8v8h-8zM136 744h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 744h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 744h8v8h-8zM136 752h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 752h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 752h8v8h-8zM136 760h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 760h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 760h8v8h-8zM136 768h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 768h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 768h8v8h-8zM136 776h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 776h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 776h8v8h-8zM136 784h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 784h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 784h8v8h-8zM136 792h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 792h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 792h8v8h-8zM136 800h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 800h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 800h8v8h-8zM136 808h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 808h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 808h8v8h-8zM136 816h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 816h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 816h8v8h-8zM136 824h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 824h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 824h8v8h-8zM136 832h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 832h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 832h8v8h-8zM136 840h8v8h-8z"/>
      <path fill="#c9aa77" d="M144 840h712v8h-712z"/>
      <path fill="#6b4a2a" d="M856 840h8v8h-8zM136 848h728v8h-728z"/>
      <path fill="#6b4a2a" d="M136 464h728v8h-728z"/>
      </svg>
            <motion.div
                className="pe-flap-wrap"
                style={{ scaleY: flapScaleY, zIndex: flapClosed ? 3 : 0 }}
            >
                <svg
                    className="pe-flap"
                    viewBox="136 280 728 576"
                    preserveAspectRatio="none"
                    shapeRendering="crispEdges"
                    aria-hidden="true"
                >
      <path fill="#6b4a2a" d="M496 280h16v8h-16zM480 288h16v8h-16z"/>
      <path fill="#e9cc98" d="M496 288h16v8h-16z"/>
      <path fill="#6b4a2a" d="M512 288h16v8h-16zM464 296h16v8h-16z"/>
      <path fill="#e9cc98" d="M480 296h48v8h-48z"/>
      <path fill="#6b4a2a" d="M528 296h16v8h-16zM448 304h16v8h-16z"/>
      <path fill="#e9cc98" d="M464 304h80v8h-80z"/>
      <path fill="#6b4a2a" d="M544 304h16v8h-16zM432 312h16v8h-16z"/>
      <path fill="#e9cc98" d="M448 312h112v8h-112z"/>
      <path fill="#6b4a2a" d="M560 312h16v8h-16zM416 320h16v8h-16z"/>
      <path fill="#e9cc98" d="M432 320h144v8h-144z"/>
      <path fill="#6b4a2a" d="M576 320h16v8h-16zM400 328h16v8h-16z"/>
      <path fill="#e9cc98" d="M416 328h176v8h-176z"/>
      <path fill="#6b4a2a" d="M592 328h16v8h-16zM384 336h16v8h-16z"/>
      <path fill="#e9cc98" d="M400 336h208v8h-208z"/>
      <path fill="#6b4a2a" d="M608 336h16v8h-16zM368 344h16v8h-16z"/>
      <path fill="#e9cc98" d="M384 344h240v8h-240z"/>
      <path fill="#6b4a2a" d="M624 344h16v8h-16zM352 352h16v8h-16z"/>
      <path fill="#e9cc98" d="M368 352h272v8h-272z"/>
      <path fill="#6b4a2a" d="M640 352h16v8h-16zM336 360h16v8h-16z"/>
      <path fill="#e9cc98" d="M352 360h304v8h-304z"/>
      <path fill="#6b4a2a" d="M656 360h16v8h-16zM320 368h16v8h-16z"/>
      <path fill="#e9cc98" d="M336 368h336v8h-336z"/>
      <path fill="#6b4a2a" d="M672 368h8v8h-8zM304 376h16v8h-16z"/>
      <path fill="#e9cc98" d="M320 376h360v8h-360z"/>
      <path fill="#6b4a2a" d="M680 376h16v8h-16zM288 384h16v8h-16z"/>
      <path fill="#e9cc98" d="M304 384h392v8h-392z"/>
      <path fill="#6b4a2a" d="M696 384h16v8h-16zM272 392h16v8h-16z"/>
      <path fill="#e9cc98" d="M288 392h424v8h-424z"/>
      <path fill="#6b4a2a" d="M712 392h16v8h-16zM256 400h16v8h-16z"/>
      <path fill="#e9cc98" d="M272 400h456v8h-456z"/>
      <path fill="#6b4a2a" d="M728 400h16v8h-16zM240 408h16v8h-16z"/>
      <path fill="#e9cc98" d="M256 408h488v8h-488z"/>
      <path fill="#6b4a2a" d="M744 408h16v8h-16zM224 416h16v8h-16z"/>
      <path fill="#e9cc98" d="M240 416h520v8h-520z"/>
      <path fill="#6b4a2a" d="M760 416h16v8h-16zM208 424h16v8h-16z"/>
      <path fill="#e9cc98" d="M224 424h552v8h-552z"/>
      <path fill="#6b4a2a" d="M776 424h16v8h-16zM192 432h16v8h-16z"/>
      <path fill="#e9cc98" d="M208 432h584v8h-584z"/>
      <path fill="#6b4a2a" d="M792 432h16v8h-16zM176 440h16v8h-16z"/>
      <path fill="#e9cc98" d="M192 440h616v8h-616z"/>
      <path fill="#6b4a2a" d="M808 440h16v8h-16zM160 448h16v8h-16z"/>
      <path fill="#e9cc98" d="M176 448h648v8h-648z"/>
      <path fill="#6b4a2a" d="M824 448h16v8h-16zM144 456h16v8h-16z"/>
      <path fill="#e9cc98" d="M160 456h680v8h-680z"/>
      <path fill="#6b4a2a" d="M840 456h16v8h-16z"/>
                {flapClosed && (
                    <g className="pe-flap-stripes">
                        {Array.from({ length: 21 * 4 }, (_, k) => {
                            const i = Math.floor(k / 4);
                            const j = k % 4;
                            const x = 168 + i * 32;
                            return (
                                <rect
                                    key={k}
                                    x={x + 9 - j * 3}
                                    y={456 + j * 2.5}
                                    width={16}
                                    height={2.6}
                                    fill={i % 2 === 0 ? "#C8372D" : "#1F4E8C"}
                                />
                            );
                        })}
                    </g>
                )}
                </svg>
            </motion.div>
            <motion.div
                ref={wrapRef}
                className="pe-wrap"
                style={{ y: letterY }}
                inert={isAnimating ? true : undefined}
            >
                <div className="pe-frame">
                    <div className="pe-paper">
                        {children}
                    </div>
                </div>
                <div className="pe-stamp" aria-hidden="true">LETTER<br />ANALYZER</div>
            </motion.div>
<svg ref={frontRef} className="pe-front" viewBox="136 464 728 392" preserveAspectRatio="none" shapeRendering="crispEdges" aria-hidden="true">
      <path fill="#6b4a2a" d="M136 464h8v4h-8zM856 464h8v4h-8zM136 468h8v4h-8zM856 468h8v4h-8zM136 472h24v4h-24zM840 472h24v4h-24zM136 476h24v4h-24zM840 476h24v4h-24zM136 480h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 480h16v4h-16z"/>
      <path fill="#6b4a2a" d="M160 480h8v4h-8zM832 480h8v4h-8z"/>
      <path fill="#edd6a8" d="M840 480h16v4h-16z"/>
      <path fill="#6b4a2a" d="M856 480h8v4h-8zM136 484h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 484h16v4h-16z"/>
      <path fill="#6b4a2a" d="M160 484h8v4h-8zM832 484h8v4h-8z"/>
      <path fill="#edd6a8" d="M840 484h16v4h-16z"/>
      <path fill="#6b4a2a" d="M856 484h8v4h-8zM136 488h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 488h12v4h-12z"/>
      <path fill="#c8372d" d="M156 488h4v4h-4z"/>
      <path fill="#edd6a8" d="M160 488h8v4h-8z"/>
      <path fill="#6b4a2a" d="M168 488h16v4h-16zM816 488h16v4h-16z"/>
      <path fill="#edd6a8" d="M832 488h20v4h-20z"/>
      <path fill="#c8372d" d="M852 488h4v4h-4z"/>
      <path fill="#6b4a2a" d="M856 488h8v4h-8zM136 492h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 492h8v4h-8z"/>
      <path fill="#c8372d" d="M152 492h8v4h-8z"/>
      <path fill="#edd6a8" d="M160 492h8v4h-8z"/>
      <path fill="#6b4a2a" d="M168 492h16v4h-16zM816 492h16v4h-16z"/>
      <path fill="#edd6a8" d="M832 492h16v4h-16z"/>
      <path fill="#c8372d" d="M848 492h8v4h-8z"/>
      <path fill="#6b4a2a" d="M856 492h8v4h-8zM136 496h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 496h4v4h-4z"/>
      <path fill="#c8372d" d="M148 496h12v4h-12z"/>
      <path fill="#edd6a8" d="M160 496h24v4h-24z"/>
      <path fill="#6b4a2a" d="M184 496h16v4h-16zM800 496h16v4h-16z"/>
      <path fill="#edd6a8" d="M816 496h28v4h-28z"/>
      <path fill="#c8372d" d="M844 496h12v4h-12z"/>
      <path fill="#6b4a2a" d="M856 496h8v4h-8zM136 500h8v4h-8z"/>
      <path fill="#c8372d" d="M144 500h16v4h-16z"/>
      <path fill="#edd6a8" d="M160 500h24v4h-24z"/>
      <path fill="#6b4a2a" d="M184 500h16v4h-16zM800 500h16v4h-16z"/>
      <path fill="#edd6a8" d="M816 500h24v4h-24z"/>
      <path fill="#c8372d" d="M840 500h16v4h-16z"/>
      <path fill="#6b4a2a" d="M856 500h8v4h-8zM136 504h8v4h-8z"/>
      <path fill="#c8372d" d="M144 504h12v4h-12z"/>
      <path fill="#edd6a8" d="M156 504h44v4h-44z"/>
      <path fill="#6b4a2a" d="M200 504h8v4h-8zM792 504h8v4h-8z"/>
      <path fill="#edd6a8" d="M800 504h40v4h-40z"/>
      <path fill="#c8372d" d="M840 504h12v4h-12z"/>
      <path fill="#edd6a8" d="M852 504h4v4h-4z"/>
      <path fill="#6b4a2a" d="M856 504h8v4h-8zM136 508h8v4h-8z"/>
      <path fill="#c8372d" d="M144 508h8v4h-8z"/>
      <path fill="#edd6a8" d="M152 508h48v4h-48z"/>
      <path fill="#6b4a2a" d="M200 508h8v4h-8zM792 508h8v4h-8z"/>
      <path fill="#edd6a8" d="M800 508h40v4h-40z"/>
      <path fill="#c8372d" d="M840 508h8v4h-8z"/>
      <path fill="#edd6a8" d="M848 508h8v4h-8z"/>
      <path fill="#6b4a2a" d="M856 508h8v4h-8zM136 512h8v4h-8z"/>
      <path fill="#c8372d" d="M144 512h4v4h-4z"/>
      <path fill="#edd6a8" d="M148 512h60v4h-60z"/>
      <path fill="#6b4a2a" d="M208 512h16v4h-16zM776 512h16v4h-16z"/>
      <path fill="#edd6a8" d="M792 512h48v4h-48z"/>
      <path fill="#c8372d" d="M840 512h4v4h-4z"/>
      <path fill="#edd6a8" d="M844 512h12v4h-12z"/>
      <path fill="#6b4a2a" d="M856 512h8v4h-8zM136 516h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 516h64v4h-64z"/>
      <path fill="#6b4a2a" d="M208 516h16v4h-16zM776 516h16v4h-16z"/>
      <path fill="#edd6a8" d="M792 516h64v4h-64z"/>
      <path fill="#6b4a2a" d="M856 516h8v4h-8zM136 520h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 520h12v4h-12z"/>
      <path fill="#1f4e8c" d="M156 520h4v4h-4z"/>
      <path fill="#edd6a8" d="M160 520h64v4h-64z"/>
      <path fill="#6b4a2a" d="M224 520h8v4h-8zM768 520h8v4h-8z"/>
      <path fill="#edd6a8" d="M776 520h76v4h-76z"/>
      <path fill="#1f4e8c" d="M852 520h4v4h-4z"/>
      <path fill="#6b4a2a" d="M856 520h8v4h-8zM136 524h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 524h8v4h-8z"/>
      <path fill="#1f4e8c" d="M152 524h8v4h-8z"/>
      <path fill="#edd6a8" d="M160 524h64v4h-64z"/>
      <path fill="#6b4a2a" d="M224 524h8v4h-8zM768 524h8v4h-8z"/>
      <path fill="#edd6a8" d="M776 524h72v4h-72z"/>
      <path fill="#1f4e8c" d="M848 524h8v4h-8z"/>
      <path fill="#6b4a2a" d="M856 524h8v4h-8zM136 528h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 528h4v4h-4z"/>
      <path fill="#1f4e8c" d="M148 528h12v4h-12z"/>
      <path fill="#edd6a8" d="M160 528h72v4h-72z"/>
      <path fill="#6b4a2a" d="M232 528h16v4h-16zM752 528h16v4h-16z"/>
      <path fill="#edd6a8" d="M768 528h76v4h-76z"/>
      <path fill="#1f4e8c" d="M844 528h12v4h-12z"/>
      <path fill="#6b4a2a" d="M856 528h8v4h-8zM136 532h8v4h-8z"/>
      <path fill="#1f4e8c" d="M144 532h16v4h-16z"/>
      <path fill="#edd6a8" d="M160 532h72v4h-72z"/>
      <path fill="#6b4a2a" d="M232 532h16v4h-16zM752 532h16v4h-16z"/>
      <path fill="#edd6a8" d="M768 532h72v4h-72z"/>
      <path fill="#1f4e8c" d="M840 532h16v4h-16z"/>
      <path fill="#6b4a2a" d="M856 532h8v4h-8zM136 536h8v4h-8z"/>
      <path fill="#1f4e8c" d="M144 536h12v4h-12z"/>
      <path fill="#edd6a8" d="M156 536h92v4h-92z"/>
      <path fill="#6b4a2a" d="M248 536h16v4h-16zM744 536h8v4h-8z"/>
      <path fill="#edd6a8" d="M752 536h88v4h-88z"/>
      <path fill="#1f4e8c" d="M840 536h12v4h-12z"/>
      <path fill="#edd6a8" d="M852 536h4v4h-4z"/>
      <path fill="#6b4a2a" d="M856 536h8v4h-8zM136 540h8v4h-8z"/>
      <path fill="#1f4e8c" d="M144 540h8v4h-8z"/>
      <path fill="#edd6a8" d="M152 540h96v4h-96z"/>
      <path fill="#6b4a2a" d="M248 540h16v4h-16zM744 540h8v4h-8z"/>
      <path fill="#edd6a8" d="M752 540h88v4h-88z"/>
      <path fill="#1f4e8c" d="M840 540h8v4h-8z"/>
      <path fill="#edd6a8" d="M848 540h8v4h-8z"/>
      <path fill="#6b4a2a" d="M856 540h8v4h-8zM136 544h8v4h-8z"/>
      <path fill="#1f4e8c" d="M144 544h4v4h-4z"/>
      <path fill="#edd6a8" d="M148 544h116v4h-116z"/>
      <path fill="#6b4a2a" d="M264 544h8v4h-8zM728 544h16v4h-16z"/>
      <path fill="#edd6a8" d="M744 544h96v4h-96z"/>
      <path fill="#1f4e8c" d="M840 544h4v4h-4z"/>
      <path fill="#edd6a8" d="M844 544h12v4h-12z"/>
      <path fill="#6b4a2a" d="M856 544h8v4h-8zM136 548h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 548h120v4h-120z"/>
      <path fill="#6b4a2a" d="M264 548h8v4h-8zM728 548h16v4h-16z"/>
      <path fill="#edd6a8" d="M744 548h112v4h-112z"/>
      <path fill="#6b4a2a" d="M856 548h8v4h-8zM136 552h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 552h12v4h-12z"/>
      <path fill="#c8372d" d="M156 552h4v4h-4z"/>
      <path fill="#edd6a8" d="M160 552h112v4h-112z"/>
      <path fill="#6b4a2a" d="M272 552h16v4h-16zM720 552h8v4h-8z"/>
      <path fill="#edd6a8" d="M728 552h124v4h-124z"/>
      <path fill="#c8372d" d="M852 552h4v4h-4z"/>
      <path fill="#6b4a2a" d="M856 552h8v4h-8zM136 556h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 556h8v4h-8z"/>
      <path fill="#c8372d" d="M152 556h8v4h-8z"/>
      <path fill="#edd6a8" d="M160 556h112v4h-112z"/>
      <path fill="#6b4a2a" d="M272 556h16v4h-16zM720 556h8v4h-8z"/>
      <path fill="#edd6a8" d="M728 556h120v4h-120z"/>
      <path fill="#c8372d" d="M848 556h8v4h-8z"/>
      <path fill="#6b4a2a" d="M856 556h8v4h-8zM136 560h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 560h4v4h-4z"/>
      <path fill="#c8372d" d="M148 560h12v4h-12z"/>
      <path fill="#edd6a8" d="M160 560h128v4h-128z"/>
      <path fill="#6b4a2a" d="M288 560h8v4h-8zM704 560h16v4h-16z"/>
      <path fill="#edd6a8" d="M720 560h124v4h-124z"/>
      <path fill="#c8372d" d="M844 560h12v4h-12z"/>
      <path fill="#6b4a2a" d="M856 560h8v4h-8zM136 564h8v4h-8z"/>
      <path fill="#c8372d" d="M144 564h16v4h-16z"/>
      <path fill="#edd6a8" d="M160 564h128v4h-128z"/>
      <path fill="#6b4a2a" d="M288 564h8v4h-8zM704 564h16v4h-16z"/>
      <path fill="#edd6a8" d="M720 564h120v4h-120z"/>
      <path fill="#c8372d" d="M840 564h16v4h-16z"/>
      <path fill="#6b4a2a" d="M856 564h8v4h-8zM136 568h8v4h-8z"/>
      <path fill="#c8372d" d="M144 568h12v4h-12z"/>
      <path fill="#edd6a8" d="M156 568h140v4h-140z"/>
      <path fill="#6b4a2a" d="M296 568h16v4h-16zM688 568h16v4h-16z"/>
      <path fill="#edd6a8" d="M704 568h136v4h-136z"/>
      <path fill="#c8372d" d="M840 568h12v4h-12z"/>
      <path fill="#edd6a8" d="M852 568h4v4h-4z"/>
      <path fill="#6b4a2a" d="M856 568h8v4h-8zM136 572h8v4h-8z"/>
      <path fill="#c8372d" d="M144 572h8v4h-8z"/>
      <path fill="#edd6a8" d="M152 572h144v4h-144z"/>
      <path fill="#6b4a2a" d="M296 572h16v4h-16zM688 572h16v4h-16z"/>
      <path fill="#edd6a8" d="M704 572h136v4h-136z"/>
      <path fill="#c8372d" d="M840 572h8v4h-8z"/>
      <path fill="#edd6a8" d="M848 572h8v4h-8z"/>
      <path fill="#6b4a2a" d="M856 572h8v4h-8zM136 576h8v4h-8z"/>
      <path fill="#c8372d" d="M144 576h4v4h-4z"/>
      <path fill="#edd6a8" d="M148 576h164v4h-164z"/>
      <path fill="#6b4a2a" d="M312 576h16v4h-16zM680 576h8v4h-8z"/>
      <path fill="#edd6a8" d="M688 576h152v4h-152z"/>
      <path fill="#c8372d" d="M840 576h4v4h-4z"/>
      <path fill="#edd6a8" d="M844 576h12v4h-12z"/>
      <path fill="#6b4a2a" d="M856 576h8v4h-8zM136 580h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 580h168v4h-168z"/>
      <path fill="#6b4a2a" d="M312 580h16v4h-16zM680 580h8v4h-8z"/>
      <path fill="#edd6a8" d="M688 580h168v4h-168z"/>
      <path fill="#6b4a2a" d="M856 580h8v4h-8zM136 584h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 584h12v4h-12z"/>
      <path fill="#1f4e8c" d="M156 584h4v4h-4z"/>
      <path fill="#edd6a8" d="M160 584h168v4h-168z"/>
      <path fill="#6b4a2a" d="M328 584h8v4h-8zM664 584h16v4h-16z"/>
      <path fill="#edd6a8" d="M680 584h172v4h-172z"/>
      <path fill="#1f4e8c" d="M852 584h4v4h-4z"/>
      <path fill="#6b4a2a" d="M856 584h8v4h-8zM136 588h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 588h8v4h-8z"/>
      <path fill="#1f4e8c" d="M152 588h8v4h-8z"/>
      <path fill="#edd6a8" d="M160 588h168v4h-168z"/>
      <path fill="#6b4a2a" d="M328 588h8v4h-8zM664 588h16v4h-16z"/>
      <path fill="#edd6a8" d="M680 588h168v4h-168z"/>
      <path fill="#1f4e8c" d="M848 588h8v4h-8z"/>
      <path fill="#6b4a2a" d="M856 588h8v4h-8zM136 592h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 592h4v4h-4z"/>
      <path fill="#1f4e8c" d="M148 592h12v4h-12z"/>
      <path fill="#edd6a8" d="M160 592h176v4h-176z"/>
      <path fill="#6b4a2a" d="M336 592h16v4h-16zM656 592h8v4h-8z"/>
      <path fill="#edd6a8" d="M664 592h180v4h-180z"/>
      <path fill="#1f4e8c" d="M844 592h12v4h-12z"/>
      <path fill="#6b4a2a" d="M856 592h8v4h-8zM136 596h8v4h-8z"/>
      <path fill="#1f4e8c" d="M144 596h16v4h-16z"/>
      <path fill="#edd6a8" d="M160 596h176v4h-176z"/>
      <path fill="#6b4a2a" d="M336 596h16v4h-16zM656 596h8v4h-8z"/>
      <path fill="#edd6a8" d="M664 596h176v4h-176z"/>
      <path fill="#1f4e8c" d="M840 596h16v4h-16z"/>
      <path fill="#6b4a2a" d="M856 596h8v4h-8zM136 600h8v4h-8z"/>
      <path fill="#1f4e8c" d="M144 600h12v4h-12z"/>
      <path fill="#edd6a8" d="M156 600h196v4h-196z"/>
      <path fill="#6b4a2a" d="M352 600h8v4h-8zM640 600h16v4h-16z"/>
      <path fill="#edd6a8" d="M656 600h184v4h-184z"/>
      <path fill="#1f4e8c" d="M840 600h12v4h-12z"/>
      <path fill="#edd6a8" d="M852 600h4v4h-4z"/>
      <path fill="#6b4a2a" d="M856 600h8v4h-8zM136 604h8v4h-8z"/>
      <path fill="#1f4e8c" d="M144 604h8v4h-8z"/>
      <path fill="#edd6a8" d="M152 604h200v4h-200z"/>
      <path fill="#6b4a2a" d="M352 604h8v4h-8zM640 604h16v4h-16z"/>
      <path fill="#edd6a8" d="M656 604h184v4h-184z"/>
      <path fill="#1f4e8c" d="M840 604h8v4h-8z"/>
      <path fill="#edd6a8" d="M848 604h8v4h-8z"/>
      <path fill="#6b4a2a" d="M856 604h8v4h-8zM136 608h8v4h-8z"/>
      <path fill="#1f4e8c" d="M144 608h4v4h-4z"/>
      <path fill="#edd6a8" d="M148 608h212v4h-212z"/>
      <path fill="#6b4a2a" d="M360 608h16v4h-16zM632 608h8v4h-8z"/>
      <path fill="#edd6a8" d="M640 608h200v4h-200z"/>
      <path fill="#1f4e8c" d="M840 608h4v4h-4z"/>
      <path fill="#edd6a8" d="M844 608h12v4h-12z"/>
      <path fill="#6b4a2a" d="M856 608h8v4h-8zM136 612h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 612h216v4h-216z"/>
      <path fill="#6b4a2a" d="M360 612h16v4h-16zM632 612h8v4h-8z"/>
      <path fill="#edd6a8" d="M640 612h216v4h-216z"/>
      <path fill="#6b4a2a" d="M856 612h8v4h-8zM136 616h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 616h12v4h-12z"/>
      <path fill="#c8372d" d="M156 616h4v4h-4z"/>
      <path fill="#edd6a8" d="M160 616h216v4h-216z"/>
      <path fill="#6b4a2a" d="M376 616h16v4h-16zM616 616h16v4h-16z"/>
      <path fill="#edd6a8" d="M632 616h220v4h-220z"/>
      <path fill="#c8372d" d="M852 616h4v4h-4z"/>
      <path fill="#6b4a2a" d="M856 616h8v4h-8zM136 620h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 620h8v4h-8z"/>
      <path fill="#c8372d" d="M152 620h8v4h-8z"/>
      <path fill="#edd6a8" d="M160 620h216v4h-216z"/>
      <path fill="#6b4a2a" d="M376 620h16v4h-16zM616 620h16v4h-16z"/>
      <path fill="#edd6a8" d="M632 620h216v4h-216z"/>
      <path fill="#c8372d" d="M848 620h8v4h-8z"/>
      <path fill="#6b4a2a" d="M856 620h8v4h-8zM136 624h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 624h4v4h-4z"/>
      <path fill="#c8372d" d="M148 624h12v4h-12z"/>
      <path fill="#edd6a8" d="M160 624h232v4h-232z"/>
      <path fill="#6b4a2a" d="M392 624h8v4h-8zM608 624h8v4h-8z"/>
      <path fill="#edd6a8" d="M616 624h228v4h-228z"/>
      <path fill="#c8372d" d="M844 624h12v4h-12z"/>
      <path fill="#6b4a2a" d="M856 624h8v4h-8zM136 628h8v4h-8z"/>
      <path fill="#c8372d" d="M144 628h16v4h-16z"/>
      <path fill="#edd6a8" d="M160 628h232v4h-232z"/>
      <path fill="#6b4a2a" d="M392 628h8v4h-8zM608 628h8v4h-8z"/>
      <path fill="#edd6a8" d="M616 628h224v4h-224z"/>
      <path fill="#c8372d" d="M840 628h16v4h-16z"/>
      <path fill="#6b4a2a" d="M856 628h8v4h-8zM136 632h8v4h-8z"/>
      <path fill="#c8372d" d="M144 632h12v4h-12z"/>
      <path fill="#edd6a8" d="M156 632h244v4h-244z"/>
      <path fill="#6b4a2a" d="M400 632h16v4h-16zM592 632h16v4h-16z"/>
      <path fill="#edd6a8" d="M608 632h232v4h-232z"/>
      <path fill="#c8372d" d="M840 632h12v4h-12z"/>
      <path fill="#edd6a8" d="M852 632h4v4h-4z"/>
      <path fill="#6b4a2a" d="M856 632h8v4h-8zM136 636h8v4h-8z"/>
      <path fill="#c8372d" d="M144 636h8v4h-8z"/>
      <path fill="#edd6a8" d="M152 636h248v4h-248z"/>
      <path fill="#6b4a2a" d="M400 636h16v4h-16zM592 636h16v4h-16z"/>
      <path fill="#edd6a8" d="M608 636h232v4h-232z"/>
      <path fill="#c8372d" d="M840 636h8v4h-8z"/>
      <path fill="#edd6a8" d="M848 636h8v4h-8z"/>
      <path fill="#6b4a2a" d="M856 636h8v4h-8zM136 640h8v4h-8z"/>
      <path fill="#c8372d" d="M144 640h4v4h-4z"/>
      <path fill="#edd6a8" d="M148 640h268v4h-268z"/>
      <path fill="#6b4a2a" d="M416 640h8v4h-8zM576 640h16v4h-16z"/>
      <path fill="#edd6a8" d="M592 640h248v4h-248z"/>
      <path fill="#c8372d" d="M840 640h4v4h-4z"/>
      <path fill="#edd6a8" d="M844 640h12v4h-12z"/>
      <path fill="#6b4a2a" d="M856 640h8v4h-8zM136 644h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 644h272v4h-272z"/>
      <path fill="#6b4a2a" d="M416 644h8v4h-8zM576 644h16v4h-16z"/>
      <path fill="#edd6a8" d="M592 644h264v4h-264z"/>
      <path fill="#6b4a2a" d="M856 644h8v4h-8zM136 648h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 648h12v4h-12z"/>
      <path fill="#1f4e8c" d="M156 648h4v4h-4z"/>
      <path fill="#edd6a8" d="M160 648h264v4h-264z"/>
      <path fill="#6b4a2a" d="M424 648h16v4h-16zM568 648h8v4h-8z"/>
      <path fill="#edd6a8" d="M576 648h276v4h-276z"/>
      <path fill="#1f4e8c" d="M852 648h4v4h-4z"/>
      <path fill="#6b4a2a" d="M856 648h8v4h-8zM136 652h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 652h8v4h-8z"/>
      <path fill="#1f4e8c" d="M152 652h8v4h-8z"/>
      <path fill="#edd6a8" d="M160 652h264v4h-264z"/>
      <path fill="#6b4a2a" d="M424 652h16v4h-16zM568 652h8v4h-8z"/>
      <path fill="#edd6a8" d="M576 652h272v4h-272z"/>
      <path fill="#1f4e8c" d="M848 652h8v4h-8z"/>
      <path fill="#6b4a2a" d="M856 652h8v4h-8zM136 656h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 656h4v4h-4z"/>
      <path fill="#1f4e8c" d="M148 656h12v4h-12z"/>
      <path fill="#edd6a8" d="M160 656h280v4h-280z"/>
      <path fill="#6b4a2a" d="M440 656h16v4h-16zM552 656h16v4h-16z"/>
      <path fill="#edd6a8" d="M568 656h276v4h-276z"/>
      <path fill="#1f4e8c" d="M844 656h12v4h-12z"/>
      <path fill="#6b4a2a" d="M856 656h8v4h-8zM136 660h8v4h-8z"/>
      <path fill="#1f4e8c" d="M144 660h16v4h-16z"/>
      <path fill="#edd6a8" d="M160 660h280v4h-280z"/>
      <path fill="#6b4a2a" d="M440 660h16v4h-16zM552 660h16v4h-16z"/>
      <path fill="#edd6a8" d="M568 660h272v4h-272z"/>
      <path fill="#1f4e8c" d="M840 660h16v4h-16z"/>
      <path fill="#6b4a2a" d="M856 660h8v4h-8zM136 664h8v4h-8z"/>
      <path fill="#1f4e8c" d="M144 664h12v4h-12z"/>
      <path fill="#edd6a8" d="M156 664h300v4h-300z"/>
      <path fill="#6b4a2a" d="M456 664h8v4h-8zM480 664h48v4h-48zM544 664h8v4h-8z"/>
      <path fill="#edd6a8" d="M552 664h288v4h-288z"/>
      <path fill="#1f4e8c" d="M840 664h12v4h-12z"/>
      <path fill="#edd6a8" d="M852 664h4v4h-4z"/>
      <path fill="#6b4a2a" d="M856 664h8v4h-8zM136 668h8v4h-8z"/>
      <path fill="#1f4e8c" d="M144 668h8v4h-8z"/>
      <path fill="#edd6a8" d="M152 668h304v4h-304z"/>
      <path fill="#6b4a2a" d="M456 668h8v4h-8zM480 668h48v4h-48zM544 668h8v4h-8z"/>
      <path fill="#edd6a8" d="M552 668h288v4h-288z"/>
      <path fill="#1f4e8c" d="M840 668h8v4h-8z"/>
      <path fill="#edd6a8" d="M848 668h8v4h-8z"/>
      <path fill="#6b4a2a" d="M856 668h8v4h-8zM136 672h8v4h-8z"/>
      <path fill="#1f4e8c" d="M144 672h4v4h-4z"/>
      <path fill="#edd6a8" d="M148 672h316v4h-316z"/>
      <path fill="#6b4a2a" d="M464 672h16v4h-16z"/>
      <path fill="#f3e0b6" d="M480 672h48v4h-48z"/>
      <path fill="#6b4a2a" d="M528 672h16v4h-16z"/>
      <path fill="#edd6a8" d="M544 672h296v4h-296z"/>
      <path fill="#1f4e8c" d="M840 672h4v4h-4z"/>
      <path fill="#edd6a8" d="M844 672h12v4h-12z"/>
      <path fill="#6b4a2a" d="M856 672h8v4h-8zM136 676h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 676h320v4h-320z"/>
      <path fill="#6b4a2a" d="M464 676h16v4h-16z"/>
      <path fill="#f3e0b6" d="M480 676h48v4h-48z"/>
      <path fill="#6b4a2a" d="M528 676h16v4h-16z"/>
      <path fill="#edd6a8" d="M544 676h312v4h-312z"/>
      <path fill="#6b4a2a" d="M856 676h8v4h-8zM136 680h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 680h12v4h-12z"/>
      <path fill="#c8372d" d="M156 680h4v4h-4z"/>
      <path fill="#edd6a8" d="M160 680h288v4h-288z"/>
      <path fill="#6b4a2a" d="M448 680h16v4h-16z"/>
      <path fill="#f3e0b6" d="M464 680h80v4h-80z"/>
      <path fill="#6b4a2a" d="M544 680h16v4h-16z"/>
      <path fill="#edd6a8" d="M560 680h292v4h-292z"/>
      <path fill="#c8372d" d="M852 680h4v4h-4z"/>
      <path fill="#6b4a2a" d="M856 680h8v4h-8zM136 684h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 684h8v4h-8z"/>
      <path fill="#c8372d" d="M152 684h8v4h-8z"/>
      <path fill="#edd6a8" d="M160 684h288v4h-288z"/>
      <path fill="#6b4a2a" d="M448 684h16v4h-16z"/>
      <path fill="#f3e0b6" d="M464 684h80v4h-80z"/>
      <path fill="#6b4a2a" d="M544 684h16v4h-16z"/>
      <path fill="#edd6a8" d="M560 684h288v4h-288z"/>
      <path fill="#c8372d" d="M848 684h8v4h-8z"/>
      <path fill="#6b4a2a" d="M856 684h8v4h-8zM136 688h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 688h4v4h-4z"/>
      <path fill="#c8372d" d="M148 688h12v4h-12z"/>
      <path fill="#edd6a8" d="M160 688h272v4h-272z"/>
      <path fill="#6b4a2a" d="M432 688h16v4h-16z"/>
      <path fill="#f3e0b6" d="M448 688h112v4h-112z"/>
      <path fill="#6b4a2a" d="M560 688h16v4h-16z"/>
      <path fill="#edd6a8" d="M576 688h268v4h-268z"/>
      <path fill="#c8372d" d="M844 688h12v4h-12z"/>
      <path fill="#6b4a2a" d="M856 688h8v4h-8zM136 692h8v4h-8z"/>
      <path fill="#c8372d" d="M144 692h16v4h-16z"/>
      <path fill="#edd6a8" d="M160 692h272v4h-272z"/>
      <path fill="#6b4a2a" d="M432 692h16v4h-16z"/>
      <path fill="#f3e0b6" d="M448 692h112v4h-112z"/>
      <path fill="#6b4a2a" d="M560 692h16v4h-16z"/>
      <path fill="#edd6a8" d="M576 692h264v4h-264z"/>
      <path fill="#c8372d" d="M840 692h16v4h-16z"/>
      <path fill="#6b4a2a" d="M856 692h8v4h-8zM136 696h8v4h-8z"/>
      <path fill="#c8372d" d="M144 696h12v4h-12z"/>
      <path fill="#edd6a8" d="M156 696h260v4h-260z"/>
      <path fill="#6b4a2a" d="M416 696h16v4h-16z"/>
      <path fill="#f3e0b6" d="M432 696h144v4h-144z"/>
      <path fill="#6b4a2a" d="M576 696h16v4h-16z"/>
      <path fill="#edd6a8" d="M592 696h248v4h-248z"/>
      <path fill="#c8372d" d="M840 696h12v4h-12z"/>
      <path fill="#edd6a8" d="M852 696h4v4h-4z"/>
      <path fill="#6b4a2a" d="M856 696h8v4h-8zM136 700h8v4h-8z"/>
      <path fill="#c8372d" d="M144 700h8v4h-8z"/>
      <path fill="#edd6a8" d="M152 700h264v4h-264z"/>
      <path fill="#6b4a2a" d="M416 700h16v4h-16z"/>
      <path fill="#f3e0b6" d="M432 700h144v4h-144z"/>
      <path fill="#6b4a2a" d="M576 700h16v4h-16z"/>
      <path fill="#edd6a8" d="M592 700h248v4h-248z"/>
      <path fill="#c8372d" d="M840 700h8v4h-8z"/>
      <path fill="#edd6a8" d="M848 700h8v4h-8z"/>
      <path fill="#6b4a2a" d="M856 700h8v4h-8zM136 704h8v4h-8z"/>
      <path fill="#c8372d" d="M144 704h4v4h-4z"/>
      <path fill="#edd6a8" d="M148 704h252v4h-252z"/>
      <path fill="#6b4a2a" d="M400 704h16v4h-16z"/>
      <path fill="#f3e0b6" d="M416 704h176v4h-176z"/>
      <path fill="#6b4a2a" d="M592 704h16v4h-16z"/>
      <path fill="#edd6a8" d="M608 704h232v4h-232z"/>
      <path fill="#c8372d" d="M840 704h4v4h-4z"/>
      <path fill="#edd6a8" d="M844 704h12v4h-12z"/>
      <path fill="#6b4a2a" d="M856 704h8v4h-8zM136 708h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 708h256v4h-256z"/>
      <path fill="#6b4a2a" d="M400 708h16v4h-16z"/>
      <path fill="#f3e0b6" d="M416 708h176v4h-176z"/>
      <path fill="#6b4a2a" d="M592 708h16v4h-16z"/>
      <path fill="#edd6a8" d="M608 708h248v4h-248z"/>
      <path fill="#6b4a2a" d="M856 708h8v4h-8zM136 712h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 712h12v4h-12z"/>
      <path fill="#1f4e8c" d="M156 712h4v4h-4z"/>
      <path fill="#edd6a8" d="M160 712h224v4h-224z"/>
      <path fill="#6b4a2a" d="M384 712h16v4h-16z"/>
      <path fill="#f3e0b6" d="M400 712h208v4h-208z"/>
      <path fill="#6b4a2a" d="M608 712h8v4h-8z"/>
      <path fill="#edd6a8" d="M616 712h236v4h-236z"/>
      <path fill="#1f4e8c" d="M852 712h4v4h-4z"/>
      <path fill="#6b4a2a" d="M856 712h8v4h-8zM136 716h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 716h8v4h-8z"/>
      <path fill="#1f4e8c" d="M152 716h8v4h-8z"/>
      <path fill="#edd6a8" d="M160 716h224v4h-224z"/>
      <path fill="#6b4a2a" d="M384 716h16v4h-16z"/>
      <path fill="#f3e0b6" d="M400 716h208v4h-208z"/>
      <path fill="#6b4a2a" d="M608 716h8v4h-8z"/>
      <path fill="#edd6a8" d="M616 716h232v4h-232z"/>
      <path fill="#1f4e8c" d="M848 716h8v4h-8z"/>
      <path fill="#6b4a2a" d="M856 716h8v4h-8zM136 720h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 720h4v4h-4z"/>
      <path fill="#1f4e8c" d="M148 720h12v4h-12z"/>
      <path fill="#edd6a8" d="M160 720h208v4h-208z"/>
      <path fill="#6b4a2a" d="M368 720h16v4h-16z"/>
      <path fill="#f3e0b6" d="M384 720h232v4h-232z"/>
      <path fill="#6b4a2a" d="M616 720h16v4h-16z"/>
      <path fill="#edd6a8" d="M632 720h212v4h-212z"/>
      <path fill="#1f4e8c" d="M844 720h12v4h-12z"/>
      <path fill="#6b4a2a" d="M856 720h8v4h-8zM136 724h8v4h-8z"/>
      <path fill="#1f4e8c" d="M144 724h16v4h-16z"/>
      <path fill="#edd6a8" d="M160 724h208v4h-208z"/>
      <path fill="#6b4a2a" d="M368 724h16v4h-16z"/>
      <path fill="#f3e0b6" d="M384 724h232v4h-232z"/>
      <path fill="#6b4a2a" d="M616 724h16v4h-16z"/>
      <path fill="#edd6a8" d="M632 724h208v4h-208z"/>
      <path fill="#1f4e8c" d="M840 724h16v4h-16z"/>
      <path fill="#6b4a2a" d="M856 724h8v4h-8zM136 728h8v4h-8z"/>
      <path fill="#1f4e8c" d="M144 728h12v4h-12z"/>
      <path fill="#edd6a8" d="M156 728h204v4h-204z"/>
      <path fill="#6b4a2a" d="M360 728h8v4h-8z"/>
      <path fill="#f3e0b6" d="M368 728h264v4h-264z"/>
      <path fill="#6b4a2a" d="M632 728h16v4h-16z"/>
      <path fill="#edd6a8" d="M648 728h192v4h-192z"/>
      <path fill="#1f4e8c" d="M840 728h12v4h-12z"/>
      <path fill="#edd6a8" d="M852 728h4v4h-4z"/>
      <path fill="#6b4a2a" d="M856 728h8v4h-8zM136 732h8v4h-8z"/>
      <path fill="#1f4e8c" d="M144 732h8v4h-8z"/>
      <path fill="#edd6a8" d="M152 732h208v4h-208z"/>
      <path fill="#6b4a2a" d="M360 732h8v4h-8z"/>
      <path fill="#f3e0b6" d="M368 732h264v4h-264z"/>
      <path fill="#6b4a2a" d="M632 732h16v4h-16z"/>
      <path fill="#edd6a8" d="M648 732h192v4h-192z"/>
      <path fill="#1f4e8c" d="M840 732h8v4h-8z"/>
      <path fill="#edd6a8" d="M848 732h8v4h-8z"/>
      <path fill="#6b4a2a" d="M856 732h8v4h-8zM136 736h8v4h-8z"/>
      <path fill="#1f4e8c" d="M144 736h4v4h-4z"/>
      <path fill="#edd6a8" d="M148 736h196v4h-196z"/>
      <path fill="#6b4a2a" d="M344 736h16v4h-16z"/>
      <path fill="#f3e0b6" d="M360 736h288v4h-288z"/>
      <path fill="#6b4a2a" d="M648 736h16v4h-16z"/>
      <path fill="#edd6a8" d="M664 736h176v4h-176z"/>
      <path fill="#1f4e8c" d="M840 736h4v4h-4z"/>
      <path fill="#edd6a8" d="M844 736h12v4h-12z"/>
      <path fill="#6b4a2a" d="M856 736h8v4h-8zM136 740h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 740h200v4h-200z"/>
      <path fill="#6b4a2a" d="M344 740h16v4h-16z"/>
      <path fill="#f3e0b6" d="M360 740h288v4h-288z"/>
      <path fill="#6b4a2a" d="M648 740h16v4h-16z"/>
      <path fill="#edd6a8" d="M664 740h192v4h-192z"/>
      <path fill="#6b4a2a" d="M856 740h8v4h-8zM136 744h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 744h12v4h-12z"/>
      <path fill="#c8372d" d="M156 744h4v4h-4z"/>
      <path fill="#edd6a8" d="M160 744h168v4h-168z"/>
      <path fill="#6b4a2a" d="M328 744h16v4h-16z"/>
      <path fill="#f3e0b6" d="M344 744h320v4h-320z"/>
      <path fill="#6b4a2a" d="M664 744h16v4h-16z"/>
      <path fill="#edd6a8" d="M680 744h172v4h-172z"/>
      <path fill="#c8372d" d="M852 744h4v4h-4z"/>
      <path fill="#6b4a2a" d="M856 744h8v4h-8zM136 748h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 748h8v4h-8z"/>
      <path fill="#c8372d" d="M152 748h8v4h-8z"/>
      <path fill="#edd6a8" d="M160 748h168v4h-168z"/>
      <path fill="#6b4a2a" d="M328 748h16v4h-16z"/>
      <path fill="#f3e0b6" d="M344 748h320v4h-320z"/>
      <path fill="#6b4a2a" d="M664 748h16v4h-16z"/>
      <path fill="#edd6a8" d="M680 748h168v4h-168z"/>
      <path fill="#c8372d" d="M848 748h8v4h-8z"/>
      <path fill="#6b4a2a" d="M856 748h8v4h-8zM136 752h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 752h4v4h-4z"/>
      <path fill="#c8372d" d="M148 752h12v4h-12z"/>
      <path fill="#edd6a8" d="M160 752h152v4h-152z"/>
      <path fill="#6b4a2a" d="M312 752h16v4h-16z"/>
      <path fill="#f3e0b6" d="M328 752h352v4h-352z"/>
      <path fill="#6b4a2a" d="M680 752h8v4h-8z"/>
      <path fill="#edd6a8" d="M688 752h156v4h-156z"/>
      <path fill="#c8372d" d="M844 752h12v4h-12z"/>
      <path fill="#6b4a2a" d="M856 752h8v4h-8zM136 756h8v4h-8z"/>
      <path fill="#c8372d" d="M144 756h16v4h-16z"/>
      <path fill="#edd6a8" d="M160 756h152v4h-152z"/>
      <path fill="#6b4a2a" d="M312 756h16v4h-16z"/>
      <path fill="#f3e0b6" d="M328 756h352v4h-352z"/>
      <path fill="#6b4a2a" d="M680 756h8v4h-8z"/>
      <path fill="#edd6a8" d="M688 756h152v4h-152z"/>
      <path fill="#c8372d" d="M840 756h16v4h-16z"/>
      <path fill="#6b4a2a" d="M856 756h8v4h-8zM136 760h8v4h-8z"/>
      <path fill="#c8372d" d="M144 760h12v4h-12z"/>
      <path fill="#edd6a8" d="M156 760h140v4h-140z"/>
      <path fill="#6b4a2a" d="M296 760h16v4h-16z"/>
      <path fill="#f3e0b6" d="M312 760h376v4h-376z"/>
      <path fill="#6b4a2a" d="M688 760h16v4h-16z"/>
      <path fill="#edd6a8" d="M704 760h136v4h-136z"/>
      <path fill="#c8372d" d="M840 760h12v4h-12z"/>
      <path fill="#edd6a8" d="M852 760h4v4h-4z"/>
      <path fill="#6b4a2a" d="M856 760h8v4h-8zM136 764h8v4h-8z"/>
      <path fill="#c8372d" d="M144 764h8v4h-8z"/>
      <path fill="#edd6a8" d="M152 764h144v4h-144z"/>
      <path fill="#6b4a2a" d="M296 764h16v4h-16z"/>
      <path fill="#f3e0b6" d="M312 764h376v4h-376z"/>
      <path fill="#6b4a2a" d="M688 764h16v4h-16z"/>
      <path fill="#edd6a8" d="M704 764h136v4h-136z"/>
      <path fill="#c8372d" d="M840 764h8v4h-8z"/>
      <path fill="#edd6a8" d="M848 764h8v4h-8z"/>
      <path fill="#6b4a2a" d="M856 764h8v4h-8zM136 768h8v4h-8z"/>
      <path fill="#c8372d" d="M144 768h4v4h-4z"/>
      <path fill="#edd6a8" d="M148 768h132v4h-132z"/>
      <path fill="#6b4a2a" d="M280 768h16v4h-16z"/>
      <path fill="#f3e0b6" d="M296 768h408v4h-408z"/>
      <path fill="#6b4a2a" d="M704 768h16v4h-16z"/>
      <path fill="#edd6a8" d="M720 768h120v4h-120z"/>
      <path fill="#c8372d" d="M840 768h4v4h-4z"/>
      <path fill="#edd6a8" d="M844 768h12v4h-12z"/>
      <path fill="#6b4a2a" d="M856 768h8v4h-8zM136 772h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 772h136v4h-136z"/>
      <path fill="#6b4a2a" d="M280 772h16v4h-16z"/>
      <path fill="#f3e0b6" d="M296 772h408v4h-408z"/>
      <path fill="#6b4a2a" d="M704 772h16v4h-16z"/>
      <path fill="#edd6a8" d="M720 772h136v4h-136z"/>
      <path fill="#6b4a2a" d="M856 772h8v4h-8zM136 776h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 776h12v4h-12z"/>
      <path fill="#1f4e8c" d="M156 776h4v4h-4z"/>
      <path fill="#edd6a8" d="M160 776h104v4h-104z"/>
      <path fill="#6b4a2a" d="M264 776h16v4h-16z"/>
      <path fill="#f3e0b6" d="M280 776h440v4h-440z"/>
      <path fill="#6b4a2a" d="M720 776h16v4h-16z"/>
      <path fill="#edd6a8" d="M736 776h116v4h-116z"/>
      <path fill="#1f4e8c" d="M852 776h4v4h-4z"/>
      <path fill="#6b4a2a" d="M856 776h8v4h-8zM136 780h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 780h8v4h-8z"/>
      <path fill="#1f4e8c" d="M152 780h8v4h-8z"/>
      <path fill="#edd6a8" d="M160 780h104v4h-104z"/>
      <path fill="#6b4a2a" d="M264 780h16v4h-16z"/>
      <path fill="#f3e0b6" d="M280 780h440v4h-440z"/>
      <path fill="#6b4a2a" d="M720 780h16v4h-16z"/>
      <path fill="#edd6a8" d="M736 780h112v4h-112z"/>
      <path fill="#1f4e8c" d="M848 780h8v4h-8z"/>
      <path fill="#6b4a2a" d="M856 780h8v4h-8zM136 784h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 784h4v4h-4z"/>
      <path fill="#1f4e8c" d="M148 784h12v4h-12z"/>
      <path fill="#edd6a8" d="M160 784h96v4h-96z"/>
      <path fill="#6b4a2a" d="M256 784h8v4h-8z"/>
      <path fill="#f3e0b6" d="M264 784h472v4h-472z"/>
      <path fill="#6b4a2a" d="M736 784h16v4h-16z"/>
      <path fill="#edd6a8" d="M752 784h92v4h-92z"/>
      <path fill="#1f4e8c" d="M844 784h12v4h-12z"/>
      <path fill="#6b4a2a" d="M856 784h8v4h-8zM136 788h8v4h-8z"/>
      <path fill="#1f4e8c" d="M144 788h16v4h-16z"/>
      <path fill="#edd6a8" d="M160 788h96v4h-96z"/>
      <path fill="#6b4a2a" d="M256 788h8v4h-8z"/>
      <path fill="#f3e0b6" d="M264 788h472v4h-472z"/>
      <path fill="#6b4a2a" d="M736 788h16v4h-16z"/>
      <path fill="#edd6a8" d="M752 788h88v4h-88z"/>
      <path fill="#1f4e8c" d="M840 788h16v4h-16z"/>
      <path fill="#6b4a2a" d="M856 788h8v4h-8zM136 792h8v4h-8z"/>
      <path fill="#1f4e8c" d="M144 792h12v4h-12z"/>
      <path fill="#edd6a8" d="M156 792h84v4h-84z"/>
      <path fill="#6b4a2a" d="M240 792h16v4h-16z"/>
      <path fill="#f3e0b6" d="M256 792h496v4h-496z"/>
      <path fill="#6b4a2a" d="M752 792h16v4h-16z"/>
      <path fill="#edd6a8" d="M768 792h72v4h-72z"/>
      <path fill="#1f4e8c" d="M840 792h12v4h-12z"/>
      <path fill="#edd6a8" d="M852 792h4v4h-4z"/>
      <path fill="#6b4a2a" d="M856 792h8v4h-8zM136 796h8v4h-8z"/>
      <path fill="#1f4e8c" d="M144 796h8v4h-8z"/>
      <path fill="#edd6a8" d="M152 796h88v4h-88z"/>
      <path fill="#6b4a2a" d="M240 796h16v4h-16z"/>
      <path fill="#f3e0b6" d="M256 796h496v4h-496z"/>
      <path fill="#6b4a2a" d="M752 796h16v4h-16z"/>
      <path fill="#edd6a8" d="M768 796h72v4h-72z"/>
      <path fill="#1f4e8c" d="M840 796h8v4h-8z"/>
      <path fill="#edd6a8" d="M848 796h8v4h-8z"/>
      <path fill="#6b4a2a" d="M856 796h8v4h-8zM136 800h8v4h-8z"/>
      <path fill="#1f4e8c" d="M144 800h4v4h-4z"/>
      <path fill="#edd6a8" d="M148 800h76v4h-76z"/>
      <path fill="#6b4a2a" d="M224 800h16v4h-16z"/>
      <path fill="#f3e0b6" d="M240 800h528v4h-528z"/>
      <path fill="#6b4a2a" d="M768 800h8v4h-8z"/>
      <path fill="#edd6a8" d="M776 800h64v4h-64z"/>
      <path fill="#1f4e8c" d="M840 800h4v4h-4z"/>
      <path fill="#edd6a8" d="M844 800h12v4h-12z"/>
      <path fill="#6b4a2a" d="M856 800h8v4h-8zM136 804h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 804h80v4h-80z"/>
      <path fill="#6b4a2a" d="M224 804h16v4h-16z"/>
      <path fill="#f3e0b6" d="M240 804h528v4h-528z"/>
      <path fill="#6b4a2a" d="M768 804h8v4h-8z"/>
      <path fill="#edd6a8" d="M776 804h80v4h-80z"/>
      <path fill="#6b4a2a" d="M856 804h8v4h-8zM136 808h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 808h12v4h-12z"/>
      <path fill="#c8372d" d="M156 808h4v4h-4z"/>
      <path fill="#edd6a8" d="M160 808h48v4h-48z"/>
      <path fill="#6b4a2a" d="M208 808h16v4h-16z"/>
      <path fill="#f3e0b6" d="M224 808h552v4h-552z"/>
      <path fill="#6b4a2a" d="M776 808h16v4h-16z"/>
      <path fill="#edd6a8" d="M792 808h60v4h-60z"/>
      <path fill="#c8372d" d="M852 808h4v4h-4z"/>
      <path fill="#6b4a2a" d="M856 808h8v4h-8zM136 812h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 812h8v4h-8z"/>
      <path fill="#c8372d" d="M152 812h8v4h-8z"/>
      <path fill="#edd6a8" d="M160 812h48v4h-48z"/>
      <path fill="#6b4a2a" d="M208 812h16v4h-16z"/>
      <path fill="#f3e0b6" d="M224 812h552v4h-552z"/>
      <path fill="#6b4a2a" d="M776 812h16v4h-16z"/>
      <path fill="#edd6a8" d="M792 812h56v4h-56z"/>
      <path fill="#c8372d" d="M848 812h8v4h-8z"/>
      <path fill="#6b4a2a" d="M856 812h8v4h-8zM136 816h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 816h4v4h-4z"/>
      <path fill="#c8372d" d="M148 816h12v4h-12z"/>
      <path fill="#edd6a8" d="M160 816h32v4h-32z"/>
      <path fill="#6b4a2a" d="M192 816h16v4h-16z"/>
      <path fill="#f3e0b6" d="M208 816h584v4h-584z"/>
      <path fill="#6b4a2a" d="M792 816h16v4h-16z"/>
      <path fill="#edd6a8" d="M808 816h36v4h-36z"/>
      <path fill="#c8372d" d="M844 816h12v4h-12z"/>
      <path fill="#6b4a2a" d="M856 816h8v4h-8zM136 820h8v4h-8z"/>
      <path fill="#c8372d" d="M144 820h16v4h-16z"/>
      <path fill="#edd6a8" d="M160 820h32v4h-32z"/>
      <path fill="#6b4a2a" d="M192 820h16v4h-16z"/>
      <path fill="#f3e0b6" d="M208 820h584v4h-584z"/>
      <path fill="#6b4a2a" d="M792 820h16v4h-16z"/>
      <path fill="#edd6a8" d="M808 820h32v4h-32z"/>
      <path fill="#c8372d" d="M840 820h16v4h-16z"/>
      <path fill="#6b4a2a" d="M856 820h8v4h-8zM136 824h8v4h-8z"/>
      <path fill="#c8372d" d="M144 824h12v4h-12z"/>
      <path fill="#edd6a8" d="M156 824h20v4h-20z"/>
      <path fill="#6b4a2a" d="M176 824h16v4h-16z"/>
      <path fill="#f3e0b6" d="M192 824h616v4h-616z"/>
      <path fill="#6b4a2a" d="M808 824h16v4h-16z"/>
      <path fill="#edd6a8" d="M824 824h16v4h-16z"/>
      <path fill="#c8372d" d="M840 824h12v4h-12z"/>
      <path fill="#edd6a8" d="M852 824h4v4h-4z"/>
      <path fill="#6b4a2a" d="M856 824h8v4h-8zM136 828h8v4h-8z"/>
      <path fill="#c8372d" d="M144 828h8v4h-8z"/>
      <path fill="#edd6a8" d="M152 828h24v4h-24z"/>
      <path fill="#6b4a2a" d="M176 828h16v4h-16z"/>
      <path fill="#f3e0b6" d="M192 828h616v4h-616z"/>
      <path fill="#6b4a2a" d="M808 828h16v4h-16z"/>
      <path fill="#edd6a8" d="M824 828h16v4h-16z"/>
      <path fill="#c8372d" d="M840 828h8v4h-8z"/>
      <path fill="#edd6a8" d="M848 828h8v4h-8z"/>
      <path fill="#6b4a2a" d="M856 828h8v4h-8zM136 832h8v4h-8z"/>
      <path fill="#c8372d" d="M144 832h4v4h-4z"/>
      <path fill="#edd6a8" d="M148 832h8v4h-8z"/>
      <path fill="#c8372d" d="M156 832h4v4h-4z"/>
      <path fill="#6b4a2a" d="M160 832h16v4h-16z"/>
      <path fill="#f3e0b6" d="M176 832h12v4h-12z"/>
      <path fill="#1f4e8c" d="M188 832h16v4h-16z"/>
      <path fill="#f3e0b6" d="M204 832h16v4h-16z"/>
      <path fill="#c8372d" d="M220 832h16v4h-16z"/>
      <path fill="#f3e0b6" d="M236 832h16v4h-16z"/>
      <path fill="#1f4e8c" d="M252 832h16v4h-16z"/>
      <path fill="#f3e0b6" d="M268 832h16v4h-16z"/>
      <path fill="#c8372d" d="M284 832h16v4h-16z"/>
      <path fill="#f3e0b6" d="M300 832h16v4h-16z"/>
      <path fill="#1f4e8c" d="M316 832h16v4h-16z"/>
      <path fill="#f3e0b6" d="M332 832h16v4h-16z"/>
      <path fill="#c8372d" d="M348 832h16v4h-16z"/>
      <path fill="#f3e0b6" d="M364 832h16v4h-16z"/>
      <path fill="#1f4e8c" d="M380 832h16v4h-16z"/>
      <path fill="#f3e0b6" d="M396 832h16v4h-16z"/>
      <path fill="#c8372d" d="M412 832h16v4h-16z"/>
      <path fill="#f3e0b6" d="M428 832h16v4h-16z"/>
      <path fill="#1f4e8c" d="M444 832h16v4h-16z"/>
      <path fill="#f3e0b6" d="M460 832h16v4h-16z"/>
      <path fill="#c8372d" d="M476 832h16v4h-16z"/>
      <path fill="#f3e0b6" d="M492 832h16v4h-16z"/>
      <path fill="#1f4e8c" d="M508 832h16v4h-16z"/>
      <path fill="#f3e0b6" d="M524 832h16v4h-16z"/>
      <path fill="#c8372d" d="M540 832h16v4h-16z"/>
      <path fill="#f3e0b6" d="M556 832h16v4h-16z"/>
      <path fill="#1f4e8c" d="M572 832h16v4h-16z"/>
      <path fill="#f3e0b6" d="M588 832h16v4h-16z"/>
      <path fill="#c8372d" d="M604 832h16v4h-16z"/>
      <path fill="#f3e0b6" d="M620 832h16v4h-16z"/>
      <path fill="#1f4e8c" d="M636 832h16v4h-16z"/>
      <path fill="#f3e0b6" d="M652 832h16v4h-16z"/>
      <path fill="#c8372d" d="M668 832h16v4h-16z"/>
      <path fill="#f3e0b6" d="M684 832h16v4h-16z"/>
      <path fill="#1f4e8c" d="M700 832h16v4h-16z"/>
      <path fill="#f3e0b6" d="M716 832h16v4h-16z"/>
      <path fill="#c8372d" d="M732 832h16v4h-16z"/>
      <path fill="#f3e0b6" d="M748 832h16v4h-16z"/>
      <path fill="#1f4e8c" d="M764 832h16v4h-16z"/>
      <path fill="#f3e0b6" d="M780 832h16v4h-16z"/>
      <path fill="#c8372d" d="M796 832h16v4h-16z"/>
      <path fill="#f3e0b6" d="M812 832h12v4h-12z"/>
      <path fill="#6b4a2a" d="M824 832h16v4h-16z"/>
      <path fill="#1f4e8c" d="M840 832h4v4h-4z"/>
      <path fill="#edd6a8" d="M844 832h12v4h-12z"/>
      <path fill="#6b4a2a" d="M856 832h8v4h-8zM136 836h8v4h-8z"/>
      <path fill="#edd6a8" d="M144 836h8v4h-8z"/>
      <path fill="#c8372d" d="M152 836h8v4h-8z"/>
      <path fill="#6b4a2a" d="M160 836h16v4h-16z"/>
      <path fill="#f3e0b6" d="M176 836h8v4h-8z"/>
      <path fill="#1f4e8c" d="M184 836h16v4h-16z"/>
      <path fill="#f3e0b6" d="M200 836h16v4h-16z"/>
      <path fill="#c8372d" d="M216 836h16v4h-16z"/>
      <path fill="#f3e0b6" d="M232 836h16v4h-16z"/>
      <path fill="#1f4e8c" d="M248 836h16v4h-16z"/>
      <path fill="#f3e0b6" d="M264 836h16v4h-16z"/>
      <path fill="#c8372d" d="M280 836h16v4h-16z"/>
      <path fill="#f3e0b6" d="M296 836h16v4h-16z"/>
      <path fill="#1f4e8c" d="M312 836h16v4h-16z"/>
      <path fill="#f3e0b6" d="M328 836h16v4h-16z"/>
      <path fill="#c8372d" d="M344 836h16v4h-16z"/>
      <path fill="#f3e0b6" d="M360 836h16v4h-16z"/>
      <path fill="#1f4e8c" d="M376 836h16v4h-16z"/>
      <path fill="#f3e0b6" d="M392 836h16v4h-16z"/>
      <path fill="#c8372d" d="M408 836h16v4h-16z"/>
      <path fill="#f3e0b6" d="M424 836h16v4h-16z"/>
      <path fill="#1f4e8c" d="M440 836h16v4h-16z"/>
      <path fill="#f3e0b6" d="M456 836h16v4h-16z"/>
      <path fill="#c8372d" d="M472 836h16v4h-16z"/>
      <path fill="#f3e0b6" d="M488 836h16v4h-16z"/>
      <path fill="#1f4e8c" d="M504 836h16v4h-16z"/>
      <path fill="#f3e0b6" d="M520 836h16v4h-16z"/>
      <path fill="#c8372d" d="M536 836h16v4h-16z"/>
      <path fill="#f3e0b6" d="M552 836h16v4h-16z"/>
      <path fill="#1f4e8c" d="M568 836h16v4h-16z"/>
      <path fill="#f3e0b6" d="M584 836h16v4h-16z"/>
      <path fill="#c8372d" d="M600 836h16v4h-16z"/>
      <path fill="#f3e0b6" d="M616 836h16v4h-16z"/>
      <path fill="#1f4e8c" d="M632 836h16v4h-16z"/>
      <path fill="#f3e0b6" d="M648 836h16v4h-16z"/>
      <path fill="#c8372d" d="M664 836h16v4h-16z"/>
      <path fill="#f3e0b6" d="M680 836h16v4h-16z"/>
      <path fill="#1f4e8c" d="M696 836h16v4h-16z"/>
      <path fill="#f3e0b6" d="M712 836h16v4h-16z"/>
      <path fill="#c8372d" d="M728 836h16v4h-16z"/>
      <path fill="#f3e0b6" d="M744 836h16v4h-16z"/>
      <path fill="#1f4e8c" d="M760 836h16v4h-16z"/>
      <path fill="#f3e0b6" d="M776 836h16v4h-16z"/>
      <path fill="#c8372d" d="M792 836h16v4h-16z"/>
      <path fill="#f3e0b6" d="M808 836h16v4h-16z"/>
      <path fill="#6b4a2a" d="M824 836h16v4h-16z"/>
      <path fill="#edd6a8" d="M840 836h16v4h-16z"/>
      <path fill="#6b4a2a" d="M856 836h8v4h-8zM136 840h24v4h-24z"/>
      <path fill="#c8372d" d="M160 840h4v4h-4z"/>
      <path fill="#f3e0b6" d="M164 840h16v4h-16z"/>
      <path fill="#1f4e8c" d="M180 840h16v4h-16z"/>
      <path fill="#f3e0b6" d="M196 840h16v4h-16z"/>
      <path fill="#c8372d" d="M212 840h16v4h-16z"/>
      <path fill="#f3e0b6" d="M228 840h16v4h-16z"/>
      <path fill="#1f4e8c" d="M244 840h16v4h-16z"/>
      <path fill="#f3e0b6" d="M260 840h16v4h-16z"/>
      <path fill="#c8372d" d="M276 840h16v4h-16z"/>
      <path fill="#f3e0b6" d="M292 840h16v4h-16z"/>
      <path fill="#1f4e8c" d="M308 840h16v4h-16z"/>
      <path fill="#f3e0b6" d="M324 840h16v4h-16z"/>
      <path fill="#c8372d" d="M340 840h16v4h-16z"/>
      <path fill="#f3e0b6" d="M356 840h16v4h-16z"/>
      <path fill="#1f4e8c" d="M372 840h16v4h-16z"/>
      <path fill="#f3e0b6" d="M388 840h16v4h-16z"/>
      <path fill="#c8372d" d="M404 840h16v4h-16z"/>
      <path fill="#f3e0b6" d="M420 840h16v4h-16z"/>
      <path fill="#1f4e8c" d="M436 840h16v4h-16z"/>
      <path fill="#f3e0b6" d="M452 840h16v4h-16z"/>
      <path fill="#c8372d" d="M468 840h16v4h-16z"/>
      <path fill="#f3e0b6" d="M484 840h16v4h-16z"/>
      <path fill="#1f4e8c" d="M500 840h16v4h-16z"/>
      <path fill="#f3e0b6" d="M516 840h16v4h-16z"/>
      <path fill="#c8372d" d="M532 840h16v4h-16z"/>
      <path fill="#f3e0b6" d="M548 840h16v4h-16z"/>
      <path fill="#1f4e8c" d="M564 840h16v4h-16z"/>
      <path fill="#f3e0b6" d="M580 840h16v4h-16z"/>
      <path fill="#c8372d" d="M596 840h16v4h-16z"/>
      <path fill="#f3e0b6" d="M612 840h16v4h-16z"/>
      <path fill="#1f4e8c" d="M628 840h16v4h-16z"/>
      <path fill="#f3e0b6" d="M644 840h16v4h-16z"/>
      <path fill="#c8372d" d="M660 840h16v4h-16z"/>
      <path fill="#f3e0b6" d="M676 840h16v4h-16z"/>
      <path fill="#1f4e8c" d="M692 840h16v4h-16z"/>
      <path fill="#f3e0b6" d="M708 840h16v4h-16z"/>
      <path fill="#c8372d" d="M724 840h16v4h-16z"/>
      <path fill="#f3e0b6" d="M740 840h16v4h-16z"/>
      <path fill="#1f4e8c" d="M756 840h16v4h-16z"/>
      <path fill="#f3e0b6" d="M772 840h16v4h-16z"/>
      <path fill="#c8372d" d="M788 840h16v4h-16z"/>
      <path fill="#f3e0b6" d="M804 840h16v4h-16z"/>
      <path fill="#1f4e8c" d="M820 840h16v4h-16z"/>
      <path fill="#f3e0b6" d="M836 840h4v4h-4z"/>
      <path fill="#6b4a2a" d="M840 840h24v4h-24zM136 844h24v4h-24z"/>
      <path fill="#f3e0b6" d="M160 844h16v4h-16z"/>
      <path fill="#1f4e8c" d="M176 844h16v4h-16z"/>
      <path fill="#f3e0b6" d="M192 844h16v4h-16z"/>
      <path fill="#c8372d" d="M208 844h16v4h-16z"/>
      <path fill="#f3e0b6" d="M224 844h16v4h-16z"/>
      <path fill="#1f4e8c" d="M240 844h16v4h-16z"/>
      <path fill="#f3e0b6" d="M256 844h16v4h-16z"/>
      <path fill="#c8372d" d="M272 844h16v4h-16z"/>
      <path fill="#f3e0b6" d="M288 844h16v4h-16z"/>
      <path fill="#1f4e8c" d="M304 844h16v4h-16z"/>
      <path fill="#f3e0b6" d="M320 844h16v4h-16z"/>
      <path fill="#c8372d" d="M336 844h16v4h-16z"/>
      <path fill="#f3e0b6" d="M352 844h16v4h-16z"/>
      <path fill="#1f4e8c" d="M368 844h16v4h-16z"/>
      <path fill="#f3e0b6" d="M384 844h16v4h-16z"/>
      <path fill="#c8372d" d="M400 844h16v4h-16z"/>
      <path fill="#f3e0b6" d="M416 844h16v4h-16z"/>
      <path fill="#1f4e8c" d="M432 844h16v4h-16z"/>
      <path fill="#f3e0b6" d="M448 844h16v4h-16z"/>
      <path fill="#c8372d" d="M464 844h16v4h-16z"/>
      <path fill="#f3e0b6" d="M480 844h16v4h-16z"/>
      <path fill="#1f4e8c" d="M496 844h16v4h-16z"/>
      <path fill="#f3e0b6" d="M512 844h16v4h-16z"/>
      <path fill="#c8372d" d="M528 844h16v4h-16z"/>
      <path fill="#f3e0b6" d="M544 844h16v4h-16z"/>
      <path fill="#1f4e8c" d="M560 844h16v4h-16z"/>
      <path fill="#f3e0b6" d="M576 844h16v4h-16z"/>
      <path fill="#c8372d" d="M592 844h16v4h-16z"/>
      <path fill="#f3e0b6" d="M608 844h16v4h-16z"/>
      <path fill="#1f4e8c" d="M624 844h16v4h-16z"/>
      <path fill="#f3e0b6" d="M640 844h16v4h-16z"/>
      <path fill="#c8372d" d="M656 844h16v4h-16z"/>
      <path fill="#f3e0b6" d="M672 844h16v4h-16z"/>
      <path fill="#1f4e8c" d="M688 844h16v4h-16z"/>
      <path fill="#f3e0b6" d="M704 844h16v4h-16z"/>
      <path fill="#c8372d" d="M720 844h16v4h-16z"/>
      <path fill="#f3e0b6" d="M736 844h16v4h-16z"/>
      <path fill="#1f4e8c" d="M752 844h16v4h-16z"/>
      <path fill="#f3e0b6" d="M768 844h16v4h-16z"/>
      <path fill="#c8372d" d="M784 844h16v4h-16z"/>
      <path fill="#f3e0b6" d="M800 844h16v4h-16z"/>
      <path fill="#1f4e8c" d="M816 844h16v4h-16z"/>
      <path fill="#f3e0b6" d="M832 844h8v4h-8z"/>
      <path fill="#6b4a2a" d="M840 844h24v4h-24zM136 848h728v4h-728zM136 852h728v4h-728z"/>
      </svg>
        </motion.div>
    );
}
