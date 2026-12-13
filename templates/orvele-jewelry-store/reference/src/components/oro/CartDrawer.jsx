import { X, Plus, Minus, ShoppingBag, ArrowLeft } from "lucide-react";
import { Image } from "@/components/ui/image";
import { oroMoney } from "@/lib/oro-catalog";

export default function CartDrawer({ cart, count, total, onClose, onQty, onCheckout, onShop }) {
  return (
    <div className="o-overlay" onClick={onClose}>
      <aside className="o-drawer" onClick={(e) => e.stopPropagation()}>
        <div className="o-drawer-head">
          <div>
            <p className="o-eyebrow" style={{ margin: 0 }}>YOUR SELECTION</p>
            <h2>סל הקניות <span>({count})</span></h2>
          </div>
          <button className="o-icon" onClick={onClose} aria-label="סגירת הסל"><X size={19} /></button>
        </div>

        {cart.length === 0 ? (
          <div className="o-empty-cart">
            <ShoppingBag size={30} />
            <h3>הסל שלך מחכה לפריט הנכון</h3>
            <p>הוסיפו פריטים מהקולקציה כדי להתחיל.</p>
            <button className="o-btn" onClick={onShop}>לגלות את הקולקציה</button>
          </div>
        ) : (
          <>
            <div className="o-cart-items">
              {cart.map((item) => (
                <div className="o-cart-item" key={item.id}>
                  <Image src={item.image} alt={item.name} fittingType="fill" className="h-full w-full" />
                  <div className="o-cart-copy">
                    <b>{item.name}</b>
                    <span>{oroMoney(item.price)}</span>
                    <div className="o-qty">
                      <button onClick={() => onQty(item.id, -1)} aria-label="הפחתת כמות"><Minus size={13} /></button>
                      <span>{item.qty}</span>
                      <button onClick={() => onQty(item.id, 1)} aria-label="הוספת כמות"><Plus size={13} /></button>
                    </div>
                  </div>
                  <button className="o-remove" onClick={() => onQty(item.id, -item.qty)}>הסרה</button>
                </div>
              ))}
            </div>
            <div className="o-summary">
              <div className="o-summary-row"><span>סכום ביניים</span><b>{oroMoney(total)}</b></div>
              <p className="o-ship">{total >= 249 ? "המשלוח עלינו!" : `עוד ${oroMoney(249 - total)} למשלוח חינם`}</p>
              <button className="o-btn o-full" onClick={onCheckout}>המשך לפרטים <ArrowLeft size={16} /></button>
              <small>השלמת ההזמנה בשלב זה היא הדגמה בלבד.</small>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}