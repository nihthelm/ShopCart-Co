import { useQuery } from "@tanstack/react-query";
import { ButtonLink, Empty, Failed, PageTitle } from "../../components/common/ui";
import { api, errorMessage } from "../../lib/api";
import type { Product } from "../../lib/types";
import ProductCard, { productGrid, ProductGridSkeleton } from "../products/ProductCard";

const Wishlist = () => {
  const { data, error, isPending, refetch } = useQuery({ queryKey: ["wishlist"], queryFn: async () => (await api.get<Product[]>("/users/me/wishlist")).data });
  return (
    <>
      <PageTitle title="Wishlist" />
      {isPending ? <ProductGridSkeleton count={4} />
        : error ? <Failed message={errorMessage(error)} retry={() => void refetch()} />
        : !data.length ? <Empty title="Nothing saved yet" action={<ButtonLink to="/shop">Browse the shop</ButtonLink>}>Tap the heart on a product to keep it here.</Empty>
        : <><h2 className="sr-only">Products</h2><div className={productGrid}>{data.map((p) => <ProductCard key={p._id} product={p} />)}</div></>}
    </>
  );
};

export default Wishlist;
