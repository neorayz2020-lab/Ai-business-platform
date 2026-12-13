import { useState } from "react";
import { X, Sparkles, ArrowLeft } from "lucide-react";
import { oroMoney } from "@/lib/oro-catalog";

export default function CheckoutModal({ total, onClose, onComplete }) {
  const [customer, setCustomer] = useState({ name: "", phone: "", email: "", address: "" });
  const [submitted, setSubmitted] = useState(false);
  const field = (key) => ({
    value: customer[key],
    onChange: (e) => setCustomer({ ...customer, [key]: e.target.value }),
  });

  return (
    <div className="o-overlay" onClick={onClose}>
      <section className="o-modal" onClick={(e) => e.stopPropagation()}>
        <div className="o-drawer-head">
          <div>
            <p className="o-eyebrow" style={{ margin: 0 }}>ALMOST YOURS</p>
            <h2>פרטי הזמנה</h2>
          </div>
          <button className="o-icon" onClick={onClose} aria-label="סגירה"><X size={19} /></button>
        </div>

        {submitted ? (
          <div className="o-success">
            <Sparkles size={30} />
            <h3>תודה, {customer.name}!</h3>
            <p>הדגמת ההזמנה הושלמה. לא נוצרה הזמנה אמיתית ולא בוצע חיוב.</p>
            <button className="o-btn" onClick={onComplete}>חזרה לחנות</button>
          </div>
        ) : (
          <form
            className="o-form"
            onSubmit={(e) => {
              e.preventDefault();
              setSubmitted(true);
            }}
          >
            <label>שם מלא<input required {...field("name")} placeholder="שם ושם משפחה" /></label>
            <label>טלפון<input required type="tel" {...field("phone")} placeholder="05X-XXXXXXX" /></label>
            <label>אימייל<input required type="email" {...field("email")} placeholder="name@email.com" /></label>
            <label>כתובת למשלוח<input required {...field("address")} placeholder="רחוב, מספר, עיר" /></label>
            <div className="o-total"><span>סה״כ לתשלום בהדגמה</span><b>{oroMoney(total)}</b></div>
            <button className="o-btn o-full" type="submit">הצגת אישור הדגמה <ArrowLeft size={16} /></button>
            <p className="o-disclaimer">לא יבוצע חיוב ולא יישלחו פרטים. לפני השקה יש לחבר סליקה מאובטחת והזמנות אמיתיות.</p>
          </form>
        )}
      </section>
    </div>
  );
}