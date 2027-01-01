import { useIsMutating, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { api, errorMessage } from "../lib/api";
import { guestCart, saveGuestCart, useGuestCart, type CartItem, type CartProduct } from "../lib/guestCart";
import type { Quote } from "../lib/types";

const CART = ["cart"];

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

  // One at a time and in order, so quick clicks can't overtake each other
  const save = useMutation({
    mutationKey: CART,
    scope: { id: "cart" },
    mutationFn: ({ id, qty, isNew }: { id: string; qty: number; isNew: boolean }) =>
      qty === 0 ? api.delete(`/cart/${id}`) : (isNew ? api.post : api.put)("/cart", { productId: id, qty }),
    onError: (error) => toast(errorMessage(error), "error"),
    // Only after the last click, so an older reply can't undo what's on screen
    onSettled: () => (queryClient.isMutating({ mutationKey: CART }) === 1 ? queryClient.invalidateQueries({ queryKey: CART }) : undefined),
  });

  /** Adds to (or takes from) a product's quantity and shows it straight away. Reaching zero removes it. Resolves to whether it worked. */
  const change = async (product: CartProduct, by: number) => {
    if (seesAdmin && !isAdmin) { toast("The demo account is read-only", "error"); return false; }
    if (user) await queryClient.cancelQueries({ queryKey: CART });
    // Read now rather than from the last render, so every quick click counts
    const current = user ? (queryClient.getQueryData<CartItem[]>(CART) ?? []) : guestCart();
    const { _id, name, price, images, stock } = product;
    const at = current.findIndex((i) => i.product._id === _id);
    const qty = Math.max(0, Math.min((current[at]?.qty ?? 0) + by, stock));
    const next = current.filter((i) => i.product._id !== _id);
    if (qty > 0) next.splice(at < 0 ? next.length : at, 0, { product: { _id, name, price, images: images.slice(0, 1), stock }, qty });
    if (!user) { saveGuestCart(next); return true; }
    queryClient.setQueryData<CartItem[]>(CART, (loaded) => loaded && next);
    return save.mutateAsync({ id: _id, qty, isNew: at < 0 }).then(() => true, () => false);
  };

  const quantityOf = (id: string) => items.find((i) => i.product._id === id)?.qty ?? 0;
  return {
    items,
    count: items.reduce((sum, i) => sum + i.qty, 0),
    loading: checking || (Boolean(user) && saved.isPending),
    busy: save.isPending,
    quantityOf,
    change: (product: CartProduct, by: number) => void change(product, by),
    remove: (product: CartProduct) => void change(product, -Infinity),
    add: async (product: CartProduct, qty = 1) => {
      if (await change(product, qty)) toast(`${product.name} added to your cart`, "success");
    },
  };
};

/** Totals always come from the API, so every page and the final charge agree. */
export const useQuote = (items: CartItem[], couponCode?: string) => {
  const { user } = useAuth();
  const saving = useIsMutating({ mutationKey: CART }) > 0;
  const lines = items.map(({ product, qty }) => ({ productId: product._id, qty }));
  return useQuery({
    queryKey: ["quote", user?.username ?? "guest", lines, couponCode],
    queryFn: async () => (await api.post<Quote>("/checkout/quote", { couponCode, ...(user ? {} : { items: lines }) })).data,
    // The API prices the saved cart, so wait until the latest change is in it
    enabled: lines.length > 0 && !saving,
    retry: false,
    placeholderData: (previous) => previous,
  });
};
