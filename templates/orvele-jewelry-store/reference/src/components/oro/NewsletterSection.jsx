import { ArrowLeft } from "lucide-react";

export default function NewsletterSection({ onSubscribe }) {
  return (
    <section className="o-news">
      <p className="o-eyebrow" style={{ justifyContent: "center" }}>A LITTLE GOLD IN YOUR INBOX</p>
      <h2>להישאר בעניינים.</h2>
      <p>קולקציות חדשות, פריטים נבחרים והטבות מיוחדות.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubscribe();
          e.target.reset();
        }}
      >
        <input type="email" required placeholder="כתובת האימייל שלך" aria-label="כתובת אימייל" />
        <button type="submit">אני בפנים <ArrowLeft size={15} /></button>
      </form>
      <small>בהרשמה, אתם מסכימים לקבל עדכונים מהחנות.</small>
    </section>
  );
}