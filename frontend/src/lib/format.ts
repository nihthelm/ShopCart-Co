const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
export const money = (amount: number) => usd.format(amount);

/** Formats an amount given in the smallest unit, such as paise. */
export const charge = (amount: number, currency: string) =>
  new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", { style: "currency", currency }).format(amount / 100);

export const date = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
export const plural = (count: number, word: string) => `${count.toLocaleString()} ${word}${count === 1 ? "" : "s"}`;
export const titleCase = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
export const orderNumber = (id: string) => `#${id.slice(-8).toUpperCase()}`;

/** Asks Cloudinary for a smaller version, cropped when there is a `ratio` such as "4:5". Other image addresses are returned as they are. */
export const imageUrl = (url: string, width: number, ratio?: string) =>
  url.includes("res.cloudinary.com") ? url.replace("/upload/", `/upload/f_auto,q_auto,${ratio ? `c_lfill,ar_${ratio}` : "c_limit"},w_${width}/`) : url;

/** The same photo in several widths, so a phone can pick a small one. */
export const imageSizes = (url: string, widest: number, ratio?: string) =>
  url.includes("res.cloudinary.com") ? [320, 400, 480, 640, 900].filter((w) => w <= widest).map((w) => `${imageUrl(url, w, ratio)} ${w}w`).join(", ") : undefined;
