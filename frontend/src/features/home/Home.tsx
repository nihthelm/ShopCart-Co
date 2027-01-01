import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ButtonLink, Failed, Photo, Skeleton, WakingUp } from "../../components/common/ui";
import { api, errorMessage } from "../../lib/api";
import { money } from "../../lib/format";
import type { Category, ProductPage } from "../../lib/types";
import ProductCard, { productGrid, ProductGridSkeleton } from "../products/ProductCard";

const useProducts = (sort: string, limit: number) =>
  useQuery({
    queryKey: ["products", { sort, limit, inStock: true }],
    queryFn: async () => (await api.get<ProductPage>("/products", { params: { sort, limit, inStock: true } })).data.products,
  });

const Section = ({ title, to, link, children }: { title: string; to: string; link: string; children: ReactNode }) => (
  <section className="mt-16 sm:mt-24">
    <div className="mb-6 flex items-baseline justify-between gap-4">
      <h2 className="text-2xl sm:text-3xl">{title}</h2>
      <Link to={to} className="flex shrink-0 items-center gap-1 text-sm font-medium hover:underline">{link}<ArrowRight className="size-4" aria-hidden /></Link>
    </div>
    {children}
  </section>
);

const Home = () => {
  const top = useProducts("rating", 5);
  const newest = useProducts("newest", 4);
  const categories = useQuery({ queryKey: ["categories"], queryFn: async () => (await api.get<Category[]>("/products/categories")).data });
  const hero = top.data?.[0];

  if (top.isError) return <Failed message={errorMessage(top.error)} retry={() => void top.refetch()} />;
  return (
    <>
      <title>ShopCart Co. | Well-made things for home, work and outdoors</title>
      {top.isPending && <WakingUp />}
      <section className="grid items-center gap-8 md:grid-cols-[5fr_7fr] md:gap-14">
        <div>
          <h1 className="text-4xl leading-[1.05] sm:text-5xl lg:text-6xl">Everyday things, chosen well.</h1>
          <p className="mt-5 max-w-md text-lg text-muted">A small shop of useful, lasting things for your home, your desk and the days you spend outside.</p>
          <ButtonLink to="/shop" size="lg" className="mt-8">Shop everything</ButtonLink>
        </div>
        {hero ? (
          <Link to={`/products/${hero._id}`} className="group block">
            <Photo src={hero.images[0]} alt="" width={900} sizes="(min-width: 768px) 55vw, 100vw" ratio="5:4" eager className="aspect-5/4 rounded-lg" />
            <p className="mt-3 flex justify-between text-sm"><span className="font-medium group-hover:underline">{hero.name}</span><span className="tabular-nums text-muted">{money(hero.price)}</span></p>
          </Link>
        ) : <Skeleton className="aspect-5/4 rounded-lg" />}
      </section>

      <Section title="Good places to start" to="/shop?sort=rating" link="See all">
        {top.data ? <div className={productGrid}>{top.data.slice(1).map((p) => <ProductCard key={p._id} product={p} />)}</div> : <ProductGridSkeleton count={4} />}
      </Section>

      {categories.data && categories.data.length > 1 && (
        <Section title="Shop by category" to="/shop" link="All products">
          <ul className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-3">
            {categories.data.slice(0, 6).map((c) => (
              <li key={c.name}>
                <Link to={`/shop?${new URLSearchParams({ category: c.name })}`} className="group block">
                  <Photo src={c.image} alt="" width={640} sizes="(min-width: 1024px) 352px, 50vw" ratio="3:2" className="aspect-3/2 rounded-md" />
                  <p className="mt-2.5 text-sm"><span className="font-medium group-hover:underline">{c.name}</span> <span className="text-muted">{c.count}</span></p>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title="Just in" to="/shop" link="See what's new">
        {newest.data ? <div className={productGrid}>{newest.data.map((p) => <ProductCard key={p._id} product={p} />)}</div> : <ProductGridSkeleton count={4} />}
      </Section>
    </>
  );
};

export default Home;
