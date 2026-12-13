import { ArrowLeft } from "lucide-react";
import { Image } from "@/components/ui/image";
import { oroImages } from "@/lib/oro-catalog";

const looks = [
  { key: "ear", src: oroImages.ear, title: "עגיל שרשרת", caption: "EAR CHAIN", shape: "square", alt: "עגיל שרשרת זהב על אוזן דוגמנית" },
  { key: "hand", src: oroImages.hero, title: "שרשרת יד", caption: "HAND CHAIN", shape: "tall", alt: "שרשרת יד זהב עם קריסטלים על יד דוגמנית" },
  { key: "ring", src: oroImages.ringMacro, title: "טבעת משובצת", caption: "STONE RING", shape: "square", alt: "טבעת זהב משובצת בקריסטלים בין אצבעות" },
];

export default function EditorialSection({ onShop }) {
  return (
    <section className="o-section o-editorial" id="on-body">
      <div className="o-section-head">
        <div>
          <p className="o-eyebrow">WORN, NOT DISPLAYED</p>
          <h2>על הגוף</h2>
          <p>איך שהתכשיטים נראים באמת — על היד, באוזן, ביום יום.</p>
        </div>
        <button className="o-link" onClick={onShop}>לכל הפריטים <ArrowLeft size={15} /></button>
      </div>
      <div className="o-edit-grid">
        {looks.map((look) => (
          <figure className={`o-edit-item ${look.shape}`} key={look.key}>
            <Image src={look.src} alt={look.alt} fittingType="fill" className="h-full w-full" />
            <figcaption className="o-cap">
              <b>{look.title}</b>
              <span>{look.caption}</span>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}