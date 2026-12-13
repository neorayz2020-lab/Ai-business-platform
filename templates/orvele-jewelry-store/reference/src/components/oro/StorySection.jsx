import { ArrowLeft } from "lucide-react";
import { Image } from "@/components/ui/image";
import { oroImages } from "@/lib/oro-catalog";

export default function StorySection({ onShop }) {
  return (
    <section className="o-story" id="story">
      <div className="o-story-media">
        <Image
          src={oroImages.portrait}
          alt="דוגמנית עם שרשראות זהב עדינות ועגיל שרשרת"
          fittingType="fill"
          className="h-full w-full"
        />
      </div>
      <div className="o-story-copy">
        <p className="o-eyebrow">LESS, BUT BETTER</p>
        <h2>
          לא צריך הרבה.
          <b>רק את הנכון.</b>
        </h2>
        <p>
          אנחנו מאמינים שתכשיט טוב לא צריך לצעוק כדי שישימו לב אליו. הוא צריך להרגיש נכון, להשתלב בסגנון שלך
          ולהפוך לחלק מהסיפור האישי שלך.
        </p>
        <button className="o-link" onClick={onShop}>למצוא את הפריט שלי <ArrowLeft size={15} /></button>
      </div>
    </section>
  );
}