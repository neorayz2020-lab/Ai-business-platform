import { ArrowLeft } from "lucide-react";
import { Image } from "@/components/ui/image";
import { oroImages } from "@/lib/oro-catalog";

export default function Hero({ onShop, onEditorial }) {
  return (
    <section className="o-hero">
      <div className="o-hero-copy">
        <p className="o-eyebrow">14K GOLD PLATED · ZIRCONIA</p>
        <h1>
          עדינות שנראית.
          <b>נוכחות שנשארת.</b>
        </h1>
        <p className="o-hero-sub">
          שרשראות יד, טבעות ועגילי שרשרת בזהב דק עם אבני קריסטל — תכשיטים שנשארים עלייך מהבוקר עד הלילה.
        </p>
        <div className="o-hero-cta">
          <button className="o-btn" onClick={onShop}>לגלות את הקולקציה <ArrowLeft size={16} /></button>
          <button className="o-btn ghost" onClick={onEditorial}>הסגנון על הגוף</button>
        </div>
        <div className="o-hero-note">QUIET LUXURY — 2026 EDITION</div>
      </div>
      <div className="o-hero-media">
        <Image
          src={oroImages.hero}
          alt="שרשרת יד בזהב עם אבני קריסטל על יד של דוגמנית"
          fittingType="fill"
          className="h-full w-full"
        />
        <div className="o-frame" />
        <div className="o-stamp"><b>ORVÈLE</b><small>TIMELESS<br />BY DESIGN</small></div>
        <div className="o-vertical">THE ART OF DETAILS</div>
      </div>
    </section>
  );
}