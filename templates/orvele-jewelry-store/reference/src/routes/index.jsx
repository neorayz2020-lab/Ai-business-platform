import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Truck, ShieldCheck, RotateCcw, Sparkles } from "lucide-react";
import { oroDemoProducts } from "@/lib/oro-catalog";
import SiteHeader from "@/components/oro/SiteHeader";
import Hero from "@/components/oro/Hero";
import ProductGrid from "@/components/oro/ProductGrid";
import EditorialSection from "@/components/oro/EditorialSection";
import StorySection from "@/components/oro/StorySection";
import NewsletterSection from "@/components/oro/NewsletterSection";
import SiteFooter from "@/components/oro/SiteFooter";
import CartDrawer from "@/components/oro/CartDrawer";
import CheckoutModal from "@/components/oro/CheckoutModal";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "ORVÈLE — תכשיטי זהב עדינים" },
      { name: "description", content: "שרשראות יד, טבעות ועגילי שרשרת בזהב דק עם אבני קריסטל. קולקציה נבחרת של ORVÈLE Jewelry Studio." },
      { name: "robots", content: "index, follow" },
    ],
  }),
  component: Storefront,
});

function Storefront() {
  const [category, setCategory] = useState("הכול");
  const [search, setSearch] = useState("");
  const [products, setProducts] = useState(oroDemoProducts);
  const [isDemoCatalog, setIsDemoCatalog] = useState(true);
  const [cart, setCart] = useState([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let mounted = true;
    base44.entities.Product.filter({ active: true }, { sort: "sortOrder", limit: 100 })
      .then((result) => {
        const rows = result?.items ?? result ?? [];
        if (!mounted) return;
        if (rows.length) {
          setProducts(rows.map((p) => ({ ...p, oldPrice: p.compareAtPrice, image: p.imageUrl })));
          setIsDemoCatalog(false);
        } else {
          setProducts(oroDemoProducts);
          setIsDemoCatalog(true);
        }
      })
      .catch(() => {
        if (!mounted) return;
        setProducts(oroDemoProducts);
        setIsDemoCatalog(true);
      });
    return () => { mounted = false; };
  }, []);

  const filtered = useMemo(
    () =>
      products.filter((p) => {
        const term = search.trim();
        return (category === "הכול" || p.category === category) &&
          (!term || p.name.includes(term) || p.category.includes(term));
      }),
    [products, category, search]
  );

  const count = cart.reduce((n, item) => n + item.qty, 0);
  const total = cart.reduce((n, item) => n + item.price * item.qty, 0);

  const flash = (message) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 2400);
  };

  const add = (product) => {
    setCart((old) => {
      const found = old.find((item) => item.id === product.id);
      return found
        ? old.map((item) => (item.id === product.id ? { ...item, qty: item.qty + 1 } : item))
        : [...old, { ...product, qty: 1 }];
    });
    flash("נוסף לסל בהצלחה");
  };

  const changeQty = (id, delta) =>
    setCart((old) => old.map((item) => (item.id === id ? { ...item, qty: item.qty + delta } : item)).filter((item) => item.qty > 0));

  const goTo = (id) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });

  return (
    <div dir="rtl" className="oro2">
      <SiteHeader
        count={count}
        onCart={() => setCartOpen(true)}
        onSearch={() => { goTo("catalog"); document.getElementById("oro-search")?.focus(); }}
        menuOpen={menuOpen}
        setMenuOpen={setMenuOpen}
        onShopAll={() => goTo("catalog")}
        onEditorial={() => goTo("on-body")}
        onStory={() => goTo("story")}
      />

      {isDemoCatalog && (
        <div className="o-demo-note" role="status">
          מצב הדגמה: הפריטים והמחירים מוצגים להמחשה בלבד. להוספת מלאי אמיתי — <a href="/admin">ניהול החנות</a>.
        </div>
      )}

      <main>
        <Hero onShop={() => goTo("catalog")} onEditorial={() => goTo("on-body")} />

        <section className="o-promise">
          <div><Truck size={18} /><span><b>משלוח לכל הארץ</b><small>באריזה מוקפדת</small></span></div>
          <div><ShieldCheck size={18} /><span><b>קנייה בראש שקט</b><small>שירות אישי וזמין</small></span></div>
          <div><RotateCcw size={18} /><span><b>החלפה פשוטה</b><small>בכפוף למדיניות החנות</small></span></div>
          <div><Sparkles size={18} /><span><b>נבחר בקפידה</b><small>פריטים לכל יום</small></span></div>
        </section>

        <ProductGrid
          products={filtered}
          onAdd={add}
          category={category}
          setCategory={setCategory}
          search={search}
          setSearch={setSearch}
        />

        <EditorialSection onShop={() => goTo("catalog")} />
        <StorySection onShop={() => goTo("catalog")} />
        <NewsletterSection onSubscribe={() => flash("תודה! ההרשמה נקלטה.")} />
      </main>

      <SiteFooter />

      {notice && <div className="o-toast" role="status">{notice}</div>}

      {cartOpen && (
        <CartDrawer
          cart={cart}
          count={count}
          total={total}
          onClose={() => setCartOpen(false)}
          onQty={changeQty}
          onShop={() => { setCartOpen(false); goTo("catalog"); }}
          onCheckout={() => { setCartOpen(false); setCheckoutOpen(true); }}
        />
      )}

      {checkoutOpen && (
        <CheckoutModal
          total={total}
          onClose={() => setCheckoutOpen(false)}
          onComplete={() => { setCheckoutOpen(false); setCart([]); }}
        />
      )}
    </div>
  );
}