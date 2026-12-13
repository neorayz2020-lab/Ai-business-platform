export default function SiteFooter() {
  return (
    <footer className="o-footer">
      <a className="o-brand" href="/" aria-label="ORVÈLE">
        <i className="o-brand-mark">O</i>
        <div>ORVÈLE<span>JEWELRY STUDIO</span></div>
      </a>
      <p>פרטים קטנים. נוכחות גדולה.</p>
      <div className="o-footer-links">
        <a href="#catalog">קולקציה</a>
        <a href="#on-body">על הגוף</a>
        <a href="#story">אודות</a>
        <a href="mailto:hello@oro-jewelry.example">יצירת קשר</a>
        <a href="/admin">ניהול החנות</a>
      </div>
      <small>© 2026 ORVÈLE Jewelry Studio · התמונות והמוצרים להמחשה</small>
    </footer>
  );
}