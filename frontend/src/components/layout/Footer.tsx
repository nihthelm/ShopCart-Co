import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../../lib/api";
import type { Category } from "../../lib/types";

const Footer = () => {
  const { data: categories = [] } = useQuery({ queryKey: ["categories"], queryFn: async () => (await api.get<Category[]>("/products/categories")).data });
  const item = "text-sm text-muted hover:text-ink";
  return (
    <footer className="mt-12 border-t border-line">
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-8 px-4 py-12 sm:px-6 md:grid-cols-4">
        <div className="col-span-2">
          <p className="font-display text-lg font-bold">ShopCart Co.</p>
          <p className="mt-2 max-w-xs text-sm text-muted">A demonstration shop. Payments run in test mode, so nothing is charged and nothing ships.</p>
        </div>
        <nav aria-label="Categories" className="flex flex-col gap-2.5">
          <Link to="/shop" className={item}>All products</Link>
          {categories.slice(0, 6).map((c) => <Link key={c.name} to={`/shop?${new URLSearchParams({ category: c.name })}`} className={item}>{c.name}</Link>)}
        </nav>
        <nav aria-label="Account" className="flex flex-col gap-2.5">
          <Link to="/profile" className={item}>Your account</Link>
          <Link to="/orders" className={item}>Your orders</Link>
          <Link to="/wishlist" className={item}>Wishlist</Link>
          <a href="https://github.com/nihthelm/ShopCart-Co" className={item}>Source code</a>
        </nav>
      </div>
    </footer>
  );
};

export default Footer;
