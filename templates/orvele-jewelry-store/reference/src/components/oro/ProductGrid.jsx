import { Search, Plus } from "lucide-react";
import { Image } from "@/components/ui/image";
import { oroCategories, oroMoney } from "@/lib/oro-catalog";

export default function ProductGrid({ products, onAdd, category, setCategory, search, setSearch }) {
  return (
    <section className="o-section" id="catalog">
      <div className="o-section-head">
        <div>
          <p className="o-eyebrow">THE ORVÈLE EDIT</p>
          <h2>הקולקציה</h2>
          <p>זהב דק, קריסטלים קטנים ופריטים שנשארים עלייך כל היום.</p>
        </div>
        <div className="o-search">
          <Search size={16} />
          <input
            id="oro-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="חיפוש פריט"
            aria-label="חיפוש פריטים"
          />
        </div>
      </div>

      <div className="o-filters">
        {oroCategories.map((c) => (
          <button key={c} className={category === c ? "o-chip active" : "o-chip"} onClick={() => setCategory(c)}>
            {c}
          </button>
        ))}
      </div>

      <div className="o-grid">
        {products.map((p) => (
          <article className="o-card" key={p.id}>
            <div className="o-card-media">
              <Image src={p.image} alt={p.name} fittingType="fill" className="h-full w-full" />
              {p.tag && <span className="o-tag">{p.tag}</span>}
              <button className="o-quick" onClick={() => onAdd(p)} aria-label={`הוספה לסל: ${p.name}`}>
                <Plus size={17} />
              </button>
            </div>
            <div className="o-card-info">
              <div>
                <p className="o-card-cat">{p.category}</p>
                <h3>{p.name}</h3>
              </div>
              <div className="o-price">
                <b>{oroMoney(p.price)}</b>
                {p.oldPrice ? <del>{oroMoney(p.oldPrice)}</del> : null}
              </div>
            </div>
          </article>
        ))}
      </div>

      {products.length === 0 && <div className="o-empty">לא מצאנו פריטים מתאימים. נסי קטגוריה אחרת.</div>}

      <div className="o-count">
        <span>מציגים {products.length} פריטים</span>
        <i />
        <span>ORVÈLE · MADE TO BE WORN</span>
      </div>
    </section>
  );
}