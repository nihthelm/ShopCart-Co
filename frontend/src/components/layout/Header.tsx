import { Menu, Search, ShoppingBag, User, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, NavLink, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useCart } from "../../hooks/useCart";

const link = ({ isActive }: { isActive: boolean }) =>
  `block py-3 text-base md:py-0 md:text-sm ${isActive ? "font-semibold text-ink" : "text-muted hover:text-ink"}`;

const SearchBox = ({ onDone }: { onDone?: () => void }) => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const search = String(new FormData(event.currentTarget).get("search")).trim();
    navigate(search ? `/shop?${new URLSearchParams({ search })}` : "/shop");
    onDone?.();
  };
  return (
    <form role="search" onSubmit={submit} className="relative w-full md:w-60">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
      <input key={params.get("search")} name="search" type="search" defaultValue={params.get("search") ?? ""} aria-label="Search products" placeholder="Search products"
        className="h-10 w-full rounded-md bg-paper pl-9 pr-3 text-sm placeholder:text-muted focus:outline-2 focus:outline-accent" />
    </form>
  );
};

const Header = () => {
  const { user, seesAdmin, checking, logout } = useAuth();
  const { count } = useCart();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  const links = (
    <>
      <NavLink to="/shop" className={link} onClick={close}>Shop</NavLink>
      {user && <NavLink to="/orders" className={link} onClick={close}>Orders</NavLink>}
      {user && <NavLink to="/wishlist" className={link} onClick={close}>Wishlist</NavLink>}
      {seesAdmin && <NavLink to="/admin" className={link} onClick={close}>Admin</NavLink>}
    </>
  );
  const signOut = <button onClick={() => { close(); void logout().then(() => navigate("/")); }} className="py-3 text-left text-base text-muted hover:text-ink md:py-0 md:text-sm">Sign out</button>;

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-6 md:gap-8">
        <button onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="menu" aria-label={open ? "Close menu" : "Open menu"} className="-ml-2 p-2 md:hidden">
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
        <Link to="/" onClick={close} className="font-display text-xl font-bold tracking-tight">ShopCart Co.</Link>
        <nav aria-label="Main" className="hidden items-center gap-6 md:flex">{links}</nav>
        <div className="ml-auto flex items-center gap-1 md:gap-5">
          <div className="hidden md:block"><SearchBox /></div>
          {user
            ? <><Link to="/profile" aria-label={`Your account, ${user.username}`} className="p-2 md:p-0"><User className="size-5" /></Link><span className="hidden md:block">{signOut}</span></>
            : !checking && <Link to="/login" className="px-2 text-sm font-medium hover:underline">Sign in</Link>}
          <Link to="/cart" onClick={close} aria-label={`Cart, ${count} item${count === 1 ? "" : "s"}`} className="relative p-2 md:p-0">
            <ShoppingBag className="size-5" />
            {count > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-accent px-1 text-[11px] font-semibold text-white md:-right-2.5 md:-top-2">{count}</span>}
          </Link>
        </div>
      </div>
      {open && (
        <nav id="menu" aria-label="Main" className="border-t border-line px-4 pb-6 pt-4 md:hidden">
          <SearchBox onDone={close} />
          <div className="mt-3 flex flex-col divide-y divide-line">{links}{user && signOut}</div>
        </nav>
      )}
    </header>
  );
};

export default Header;
