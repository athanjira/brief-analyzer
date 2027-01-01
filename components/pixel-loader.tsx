const css = `
.pl-root{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;width:100%;min-height:520px}
.pl-label{font-family:var(--font-silkscreen),var(--font-geist-sans),sans-serif;font-size:14px;line-height:1;color:#1D3557}
.pl-squares{display:flex;gap:4px}
.pl-square{display:block;width:12px;height:12px;background:#C9D3DF;animation:pl-square 1.5s steps(1) infinite}
.pl-line{opacity:0;animation:pl-line 2.5s linear infinite}
.pl-glass{animation:pl-glass 2.5s steps(1) infinite}
@keyframes pl-line{
  0%,20%{opacity:1}
  20.01%,100%{opacity:0}
}
@keyframes pl-glass{
  0%{transform:translate(8px,3px)}
  10%{transform:translate(17px,3px)}
  20%{transform:translate(8px,9px)}
  30%{transform:translate(22px,9px)}
  40%{transform:translate(8px,15px)}
  50%{transform:translate(20px,15px)}
  60%{transform:translate(8px,21px)}
  70%{transform:translate(22px,21px)}
  80%{transform:translate(8px,27px)}
  90%{transform:translate(14px,27px)}
  100%{transform:translate(8px,3px)}
}
@keyframes pl-square{
  0%{background-color:#C8372D}
  20%{background-color:#1F4E8C}
  40%,100%{background-color:#C9D3DF}
}
@media (prefers-reduced-motion:reduce){
  .pl-line{animation:none;opacity:0}
  .pl-glass{animation:none;transform:translate(18px,15px)}
  .pl-square{animation:none;background:#C9D3DF}
}
`;

const LETTER_LINES: Array<[number, number]> = [
    [8, 14],
    [14, 22],
    [20, 19],
    [26, 22],
    [32, 12],
];

export default function PixelLoader({ message = "Loading..." }: { message?: string }) {
    return (
        <div role="status" className="pl-root">
            <style>{css}</style>
            <svg
                viewBox="0 0 44 46"
                width={200}
                height={(200 * 46) / 44}
                shapeRendering="crispEdges"
                aria-hidden="true"
                style={{ display: "block" }}
            >
                {/* Little letter */}
                <rect x={5} y={2} width={30} height={40} fill="#6b4a2a" />
                <rect x={6} y={3} width={28} height={38} fill="#FFFDF7" />
                {LETTER_LINES.map(([y, width]) => (
                    <rect key={`line-${y}`} x={9} y={y} width={width} height={2} fill="#C9B48A" />
                ))}
                {LETTER_LINES.map(([y, width], index) => (
                    <rect
                        key={`glow-${y}`}
                        className="pl-line"
                        x={9}
                        y={y}
                        width={width}
                        height={2}
                        fill="#E8B85C"
                        style={{ animationDelay: `${index * 0.5}s` }}
                    />
                ))}

                {/* Magnifying glass */}
                <g className="pl-glass">
                    <rect x={2} y={2} width={8} height={8} fill="#DCE5EE" opacity={0.55} />
                    <g fill="#1D3557">
                        <rect x={3} y={0} width={6} height={2} />
                        <rect x={1} y={1} width={2} height={2} />
                        <rect x={9} y={1} width={2} height={2} />
                        <rect x={0} y={3} width={2} height={6} />
                        <rect x={10} y={3} width={2} height={6} />
                        <rect x={1} y={9} width={2} height={2} />
                        <rect x={9} y={9} width={2} height={2} />
                        <rect x={3} y={10} width={6} height={2} />
                        <rect x={10} y={10} width={3} height={3} />
                        <rect x={12} y={12} width={3} height={3} />
                        <rect x={14} y={14} width={3} height={3} />
                    </g>
                    <rect x={3} y={3} width={2} height={2} fill="#FFFFFF" />
                </g>
            </svg>

            <p className="pl-label">{message}</p>

            <div className="pl-squares" aria-hidden="true">
                {Array.from({ length: 10 }, (_, index) => (
                    <span
                        key={index}
                        className="pl-square"
                        style={{ animationDelay: `${index * 0.15}s` }}
                    />
                ))}
            </div>
        </div>
    );
}
