import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { ArrowRight, Package, ShoppingBag, Plus, Save, RefreshCw, LogOut, Eye, EyeOff } from "lucide-react";

export const Route = createFileRoute("/admin")({
  ssr: false,
  head: () => ({ meta: [{ title: "ניהול חנות | ORVÈLE" }] }),
  component: AdminPage,
});

const emptyProduct = {name:"",description:"",category:"שרשראות",audience:"יוניסקס",price:"",compareAtPrice:"",imageUrl:"",sku:"",stock:"0",active:true,featured:false,sortOrder:100};

function AdminPage() {
  const { user, isAuthenticated, isLoadingAuth, navigateToLogin, logout } = useAuth();
  const [products,setProducts] = useState([]);
  const [orders,setOrders] = useState([]);
  const [form,setForm] = useState(emptyProduct);
  const [editing,setEditing] = useState(null);
  const [tab,setTab] = useState("products");
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState(false);
  const [message,setMessage] = useState("");
  const [error,setError] = useState("");

  const refresh = async () => {
    setLoading(true); setError("");
    try {
      const [p,o] = await Promise.all([
        base44.entities.Product.list({sort:"-created_date",limit:200}),
        base44.entities.Order.list({sort:"-created_date",limit:100})
      ]);
      setProducts(p.items ?? p ?? []);
      setOrders(o.items ?? o ?? []);
    } catch(e) {
      setError("לא ניתן לטעון נתונים. ודא שהתחברת לחשבון מנהל של החנות.");
    } finally { setLoading(false); }
  };

  useEffect(() => {
    if (!isLoadingAuth && isAuthenticated && user?.role === "admin") refresh();
  }, [isLoadingAuth,isAuthenticated,user?.role]);

  if (isLoadingAuth) return <div className="admin-loading">טוען סביבת ניהול…</div>;
  if (!isAuthenticated) return <div className="admin-gate" dir="rtl"><div className="admin-brand">ORVÈLE <span>ADMIN</span></div><h1>ניהול החנות</h1><p>יש להתחבר לחשבון המורשה לניהול ORVÈLE.</p><button className="admin-primary" onClick={navigateToLogin}>התחברות מאובטחת</button><a href="/">חזרה לחנות</a></div>;
  if (user?.role !== "admin") return <div className="admin-gate" dir="rtl"><h1>אין הרשאה</h1><p>העמוד הזה מיועד למנהלי החנות בלבד.</p><button className="admin-primary" onClick={()=>window.location.href="/"}>חזרה לחנות</button></div>;

  const resetForm = () => { setForm(emptyProduct); setEditing(null); };
  const saveProduct = async (e) => {
    e.preventDefault(); setSaving(true); setMessage(""); setError("");
    const payload = {...form,price:Number(form.price),compareAtPrice:form.compareAtPrice?Number(form.compareAtPrice):undefined,stock:Number(form.stock),sortOrder:Number(form.sortOrder)};
    try {
      if (editing) await base44.entities.Product.update(editing,payload);
      else await base44.entities.Product.create(payload);
      setMessage(editing?"המוצר עודכן בהצלחה.":"המוצר נוסף לקטלוג.");
      resetForm(); await refresh();
    } catch(err) { setError("שמירת המוצר נכשלה. בדוק שכל השדות תקינים ושההרשאות פעילות."); }
    finally { setSaving(false); }
  };
  const startEdit = p => { setEditing(p.id); setForm({...emptyProduct,...p,price:String(p.price),compareAtPrice:p.compareAtPrice?String(p.compareAtPrice):"",stock:String(p.stock),sortOrder:String(p.sortOrder??100)}); window.scrollTo({top:0,behavior:"smooth"}); };
  const toggleActive = async p => { try { await base44.entities.Product.update(p.id,{active:!p.active}); await refresh(); } catch(e) {setError("לא ניתן לעדכן את מצב המוצר.");} };
  const money = n => new Intl.NumberFormat("he-IL",{style:"currency",currency:"ILS",maximumFractionDigits:0}).format(n||0);

  return <div className="admin-shell" dir="rtl">
    <header className="admin-top"><a href="/" className="admin-brand">ORVÈLE <span>JEWELRY STUDIO</span></a><div><span className="admin-user">{user.full_name||user.email}</span><button className="admin-logout" onClick={()=>logout("/") }><LogOut size={16}/> יציאה</button></div></header>
    <main className="admin-main">
      <div className="admin-title-row"><div><p className="admin-eyebrow">ORVÈLE STORE MANAGEMENT</p><h1>ניהול החנות</h1><p>קטלוג, מלאי והזמנות במקום אחד.</p></div><button className="admin-refresh" onClick={refresh}><RefreshCw size={16}/> רענון</button></div>
      <div className="admin-stats"><div><span>מוצרים בקטלוג</span><b>{products.length}</b></div><div><span>מוצרים פעילים</span><b>{products.filter(p=>p.active).length}</b></div><div><span>בקשות הזמנה</span><b>{orders.length}</b></div><div><span>בקשות שטרם טופלו</span><b>{orders.filter(o=>o.status==="חדש").length}</b></div></div>
      <div className="admin-tabs"><button className={tab==="products"?"selected":""} onClick={()=>setTab("products")}><Package size={17}/> מוצרים ומלאי</button><button className={tab==="orders"?"selected":""} onClick={()=>setTab("orders")}><ShoppingBag size={17}/> הזמנות ({orders.length})</button></div>
      {message&&<div className="admin-success">{message}</div>}{error&&<div className="admin-error">{error}</div>}
      {tab==="products"? <div className="admin-columns">
        <section className="admin-panel"><div className="admin-panel-heading"><h2>{editing?"עריכת מוצר":"הוספת מוצר"}</h2><span>פרטי מוצר</span></div><form className="admin-product-form" onSubmit={saveProduct}>
          <label>שם המוצר<input required maxLength={140} value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="לדוגמה: שרשרת חוליות"/></label>
          <label>תיאור<textarea value={form.description} maxLength={1500} onChange={e=>setForm({...form,description:e.target.value})} placeholder="חומר, מידות ופרטים חשובים"/></label>
          <div className="admin-form-row"><label>קטגוריה<select value={form.category} onChange={e=>setForm({...form,category:e.target.value})}>{["שרשראות","צמידים","טבעות","עגילים","אחר"].map(x=><option key={x}>{x}</option>)}</select></label><label>קהל יעד<select value={form.audience} onChange={e=>setForm({...form,audience:e.target.value})}>{["נשים","גברים","יוניסקס"].map(x=><option key={x}>{x}</option>)}</select></label></div>
          <div className="admin-form-row"><label>מחיר (₪)<input type="number" required min="0" step="1" value={form.price} onChange={e=>setForm({...form,price:e.target.value})}/></label><label>מחיר קודם (₪)<input type="number" min="0" value={form.compareAtPrice} onChange={e=>setForm({...form,compareAtPrice:e.target.value})}/></label></div>
          <div className="admin-form-row"><label>כמות במלאי<input type="number" min="0" step="1" required value={form.stock} onChange={e=>setForm({...form,stock:e.target.value})}/></label><label>מק״ט<input required maxLength={80} value={form.sku} onChange={e=>setForm({...form,sku:e.target.value})} placeholder="ORV-001"/></label></div>
          <label>קישור לתמונת מוצר<input type="url" required value={form.imageUrl} onChange={e=>setForm({...form,imageUrl:e.target.value})} placeholder="https://..."/></label>
          <label>סדר הצגה<input type="number" value={form.sortOrder} onChange={e=>setForm({...form,sortOrder:e.target.value})}/></label>
          <label className="admin-check"><input type="checkbox" checked={form.active} onChange={e=>setForm({...form,active:e.target.checked})}/> הצג באתר</label>
          <label className="admin-check"><input type="checkbox" checked={form.featured} onChange={e=>setForm({...form,featured:e.target.checked})}/> מוצר מומלץ</label>
          <div className="admin-form-actions"><button className="admin-primary" disabled={saving}>{saving?"שומר…":<><Save size={16}/> {editing?"שמירת שינויים":"הוספת מוצר"}</>}</button>{editing&&<button type="button" className="admin-secondary" onClick={resetForm}>ביטול</button>}</div>
        </form></section>
        <section className="admin-panel"><div className="admin-panel-heading"><h2>הקטלוג שלך</h2><span>{products.length} מוצרים</span></div>{loading?<p className="admin-muted">טוען מוצרים…</p>:products.length===0?<div className="admin-empty"><Package size={28}/><h3>עדיין אין מוצרים אמיתיים</h3><p>הוסף מוצר ראשון באמצעות הטופס. רק מוצרים פעילים יופיעו בחנות.</p></div>:<div className="admin-product-list">{products.map(p=><div className="admin-product-row" key={p.id}><img src={p.imageUrl} alt="" onError={e=>{e.currentTarget.style.visibility="hidden"}}/><div className="admin-product-details"><b>{p.name}</b><span>{p.category} · {p.sku}</span><strong>{money(p.price)} <small>· מלאי: {p.stock}</small></strong><span className={p.active?"status-active":"status-inactive"}>{p.active?"פעיל באתר":"מוסתר מהאתר"}</span></div><div className="admin-product-actions"><button title="עריכת מוצר" onClick={()=>startEdit(p)}><Save size={15}/></button><button title={p.active?"הסתר מוצר":"הצג מוצר"} onClick={()=>toggleActive(p)}>{p.active?<EyeOff size={15}/>:<Eye size={15}/>}</button></div></div>)}</div>}</section>
      </div>:<section className="admin-panel"><div className="admin-panel-heading"><h2>הזמנות</h2><span>מוצגות רק הזמנות שנשמרו במערכת</span></div>{loading?<p className="admin-muted">טוען הזמנות…</p>:orders.length===0?<div className="admin-empty"><ShoppingBag size={28}/><h3>אין הזמנות שמורות</h3><p>הזמנות לא יישמרו עד שנחבר תהליך יצירת הזמנה מאובטח.</p></div>:<div className="admin-order-list">{orders.map(o=><article className="admin-order" key={o.id}><div><b>{o.orderCode}</b><span>{o.customerName} · {o.phone}</span><span>{o.email}</span><small>{o.shippingAddress}</small></div><div><b>{money(o.total)}</b><span>{o.items?.length||0} פריטים</span><span>{o.paymentStatus}</span></div><select aria-label="סטטוס הזמנה" value={o.status} onChange={async e=>{try{await base44.entities.Order.update(o.id,{status:e.target.value});await refresh()}catch(err){setError("עדכון סטטוס ההזמנה נכשל.")}}}>{["חדש","בטיפול","נשלח","הושלם","בוטל"].map(s=><option key={s}>{s}</option>)}</select></article>)}</div>}</section>}
      <div className="admin-note"><b>לפני השקה:</b> קטלוג ומלאי נשמרים במסד הנתונים. אין עדיין סליקה, יצירת הזמנה מאובטחת או משלוח אוטומטי; אין לקבל תשלום דרך הגרסה הנוכחית.</div>
      <a href="/" className="admin-back"><ArrowRight size={16}/> חזרה לחנות</a>
    </main>
  </div>;
}