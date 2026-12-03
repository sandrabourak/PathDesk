type LogoProps = {
  variant?: "horizontal" | "cell" | "wordmark" | "stacked";
  dark?: boolean;
  decorative?: boolean;
};

export function Logo({ variant = "horizontal", dark = false, decorative = false }: LogoProps) {
  return <span className={`pathodesk-logo pathodesk-logo--${variant}${dark ? " pathodesk-logo--dark" : ""}`}
    role={decorative ? undefined : "img"} aria-label={decorative ? undefined : "PathoDesk"}
    aria-hidden={decorative || undefined}>
    {variant !== "wordmark" && <img className="pathodesk-logo__cell" src="/brand/logo-cell.svg" alt="" />}
    {variant !== "cell" && <span aria-hidden="true">Patho<span className="pathodesk-logo__desk">Desk</span></span>}
  </span>;
}
