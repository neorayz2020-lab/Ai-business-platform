import { Menu, X, Search, ShoppingBag } from "lucide-react";

export default function SiteHeader({ count, onCart, onSearch, menuOpen, setMenuOpen, onShopAll, onEditorial, onStory }) {
  const close = () => setMenuOpen(false);
  return (
    <>
      <div className="o-announce">
        <span>משלוח חינם בקנייה מעל ₪249</span>
        <i />
        <span>14K GOLD PLATED · ZIRCONIA</span>
      </div>
      <header className="o-header">
        <button className="o-icon o-burger" aria-label="פתיחת תפריט" onClick={() => setMenuOpen(!menuOpen)}>
          {menuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
        <nav className={menuOpen ? "o-nav open" : "o-nav"}>
          <button onClick={() => { onShopAll(); close(); }}>קולקציה</button>
          <button onClick={() => { onEditorial(); close(); }}>על הגוף</button>
          <button onClick={() => { onStory(); close(); }}>הסיפור</button>
          <a href="/admin">ניהול</a>
        </nav>
        <a className="o-brand" href="/" aria-label="ORVÈLE דף הבית">
          <i className="o-brand-mark">O</i>
          <div>ORVÈLE<span>JEWELRY STUDIO</span></div>
        </a>
        <div className="o-actions">
          <button className="o-icon" aria-label="חיפוש" onClick={onSearch}><Search size={19} /></button>
          <button className="o-icon" aria-label="סל קניות" onClick={onCart}>
            <ShoppingBag size={19} />
            {count > 0 && <span className="o-badge">{count}</span>}
          </button>
        </div>
      </header>
    </>
  );
}