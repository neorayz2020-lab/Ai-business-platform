const MEDIA = "https://media.base44.com/images/public/6b1ebdc47479177697fa8e1d/";

export const oroImages = {
  hero: `${MEDIA}539ce43706713aaa6500dbe3d04f7103_generated_image.png`,
  ear: `${MEDIA}1c5032b31273ed8ed92c6a477524755f_generated_image.png`,
  ringMacro: `${MEDIA}68723b1aed0e016f52361bb2055d0b86_generated_image.png`,
  portrait: `${MEDIA}d7d2dbbc522abd2eecf5282543271bc1_generated_image.png`,
  handChain: `${MEDIA}7c1002ee5bc9acf65ce5519127c9e080_generated_image.png`,
  czRing: `${MEDIA}e0f38d550373bb8f16b72cd81288c11b_generated_image.png`,
  necklace: `${MEDIA}5e8e4a4f206f1a6ac1036993df7c2613_generated_image.png`,
  bracelet: `${MEDIA}b5e1f06dc8cfbefdc1e51100769dcf11_generated_image.png`,
  hoops: `${MEDIA}3b2db6327f07c2b6b4d201ce91949622_generated_image.png`,
  stacking: `${MEDIA}26116a6b6b8cd51115bd92b7e62a7235_generated_image.png`,
};

export const oroCategories = ["הכול", "שרשראות", "צמידים", "טבעות", "עגילים"];

export const oroDemoProducts = [
  { id: 1, name: "שרשרת יד עם קריסטלים", category: "צמידים", audience: "נשים", price: 129, oldPrice: 169, image: oroImages.handChain, tag: "הקלאסיקה" },
  { id: 2, name: "טבעת זהב משובצת", category: "טבעות", audience: "נשים", price: 99, oldPrice: 129, image: oroImages.czRing, tag: "רב מכר" },
  { id: 3, name: "עגיל שרשרת זהב", category: "עגילים", audience: "נשים", price: 109, oldPrice: null, image: oroImages.ear, tag: "חדש" },
  { id: 4, name: "שרשרת תליון זעיר", category: "שרשראות", audience: "נשים", price: 119, oldPrice: null, image: oroImages.necklace, tag: "" },
  { id: 5, name: "צמיד חוליות עדין", category: "צמידים", audience: "נשים", price: 95, oldPrice: null, image: oroImages.bracelet, tag: "" },
  { id: 6, name: "עגילי חישוק זהב", category: "עגילים", audience: "נשים", price: 79, oldPrice: 99, image: oroImages.hoops, tag: "מחיר מיוחד" },
  { id: 7, name: "סט טבעות זהב", category: "טבעות", audience: "נשים", price: 139, oldPrice: null, image: oroImages.stacking, tag: "" },
  { id: 8, name: "טבעת מרקיזה", category: "טבעות", audience: "נשים", price: 89, oldPrice: null, image: oroImages.ringMacro, tag: "" },
];

export const oroMoney = (n) =>
  new Intl.NumberFormat("he-IL", { style: "currency", currency: "ILS", maximumFractionDigits: 0 }).format(Number(n) || 0);