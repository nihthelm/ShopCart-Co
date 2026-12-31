const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
export const money = (amount: number) => usd.format(amount);

/** Formats an amount given in the smallest unit, such as paise. */
export const charge = (amount: number, currency: string) =>
  new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", { style: "currency", currency }).format(amount / 100);

export const date = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
export const plural = (count: number, word: string) => `${count.toLocaleString()} ${word}${count === 1 ? "" : "s"}`;
export const titleCase = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
export const orderNumber = (id: string) => `#${id.slice(-8).toUpperCase()}`;

/** Asks Cloudinary for a smaller version. Other image addresses are returned as they are. */
export const imageUrl = (url: string, width: number) =>
  url.includes("res.cloudinary.com") ? url.replace("/upload/", `/upload/f_auto,q_auto,c_limit,w_${width}/`) : url;
