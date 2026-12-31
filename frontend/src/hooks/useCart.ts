import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { api, errorMessage } from "../lib/api";
import { guestCart, saveGuestCart, useGuestCart, type CartItem, type CartProduct } from "../lib/guestCart";
import type { Quote } from "../lib/types";

const fetchCart = async (): Promise<CartItem[]> => {
  const { data } = await api.get<{ items: { productId: CartProduct; qty: number }[] }>("/cart");
  return data.items.map(({ productId, qty }) => ({ product: productId, qty }));
};

/** One cart for the whole site: saved to the account when signed in, to this browser when not. */
export const useCart = () => {
  const { user, seesAdmin, isAdmin, checking } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const guestItems = useGuestCart();
  const saved = useQuery({ queryKey: ["cart"], queryFn: fetchCart, enabled: Boolean(user) });
  const items = user ? (saved.data ?? []) : guestItems;

  /** Sets a product's quantity. Zero removes it. */
  const change = useMutation({
    mutationFn: async ({ product, qty }: { product: CartProduct; qty: number }) => {
      if (seesAdmin && !isAdmin) throw new Error("demo");
      if (user) {
        const inCart = items.some((i) => i.product._id === product._id);
        if (qty === 0) await api.delete(`/cart/${product._id}`);
        else await (inCart ? api.put : api.post)("/cart", { productId: product._id, qty });
        await queryClient.invalidateQueries({ queryKey: ["cart"] });
        return;
      }
      const others = guestCart().filter((i) => i.product._id !== product._id);
      const { _id, name, price, images, stock } = product;
      const at = guestCart().findIndex((i) => i.product._id === _id);
      if (qty > 0) others.splice(at < 0 ? others.length : at, 0, { product: { _id, name, price, images: images.slice(0, 1), stock }, qty });
      saveGuestCart(others);
    },
    onError: (error) => toast(error.message === "demo" ? "The demo account is read-only" : errorMessage(error), "error"),
  });

  const quantityOf = (id: string) => items.find((i) => i.product._id === id)?.qty ?? 0;
  return {
    items,
    count: items.reduce((sum, i) => sum + i.qty, 0),
    loading: checking || (Boolean(user) && saved.isPending),
    busy: change.isPending,
    quantityOf,
    setQty: (product: CartProduct, qty: number) => change.mutate({ product, qty }),
    add: (product: CartProduct, qty = 1) =>
      change.mutateAsync({ product, qty: Math.min(quantityOf(product._id) + qty, product.stock) })
        .then(() => toast(`${product.name} added to your cart`, "success"), () => { /* onError has shown it */ }),
  };
};

/** Totals always come from the API, so every page and the final charge agree. */
export const useQuote = (items: CartItem[], couponCode?: string) => {
  const { user } = useAuth();
  const lines = items.map(({ product, qty }) => ({ productId: product._id, qty }));
  return useQuery({
    queryKey: ["quote", user?.username ?? "guest", lines, couponCode],
    queryFn: async () => (await api.post<Quote>("/checkout/quote", { couponCode, ...(user ? {} : { items: lines }) })).data,
    enabled: lines.length > 0,
    retry: false,
    placeholderData: (previous) => previous,
  });
};
