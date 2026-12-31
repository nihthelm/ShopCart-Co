import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button, Confirm, Failed, PageTitle, Pagination, Photo, Skeleton } from "../../components/common/ui";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { api, errorMessage } from "../../lib/api";
import { money } from "../../lib/format";
import type { Product, ProductPage } from "../../lib/types";
import ProductForm from "./ProductForm";
import Table from "./Table";

const AdminProducts = () => {
  const { isAdmin } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Product | "new" | null>(null);
  const [removing, setRemoving] = useState<Product | null>(null);
  const products = useQuery({ queryKey: ["products", "admin", page], queryFn: async () => (await api.get<ProductPage>("/products", { params: { page, limit: 20 } })).data, placeholderData: (p) => p });
  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/products/admin/${id}`),
    onSuccess: async () => { toast("Product removed from the shop", "success"); await queryClient.invalidateQueries(); },
    onError: (e) => toast(errorMessage(e), "error"),
    onSettled: () => setRemoving(null),
  });
  return (
    <>
      <PageTitle title="Products">{isAdmin && <Button onClick={() => setEditing("new")}>Add a product</Button>}</PageTitle>
      {products.isPending ? <Skeleton className="h-96" /> : products.isError ? <Failed message={errorMessage(products.error)} retry={() => void products.refetch()} /> : (
        <>
          <Table label="Products" head={["Product", "Category", "Price", "Stock", ""]}>
            {products.data.products.map((p) => (
              <tr key={p._id}>
                <td><span className="flex items-center gap-3 font-medium"><Photo src={p.images[0]} alt="" width={100} className="h-12 w-10 shrink-0 rounded" />{p.name}</span></td>
                <td className="text-muted">{p.category}</td>
                <td className="tabular-nums">{money(p.price)}</td>
                <td className={p.stock === 0 ? "font-medium text-danger" : p.stock <= 10 ? "font-medium text-warn" : ""}>{p.stock || "Sold out"}</td>
                <td className="whitespace-nowrap text-right">{isAdmin && <><button onClick={() => setEditing(p)} className="p-1 underline">Edit</button> <button onClick={() => setRemoving(p)} className="p-1 text-danger underline">Remove</button></>}</td>
              </tr>
            ))}
          </Table>
          <Pagination page={page} totalPages={products.data.totalPages} onChange={setPage} />
        </>
      )}
      {editing && <ProductForm product={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
      {removing && <Confirm title={`Remove ${removing.name}?`} action="Remove" loading={remove.isPending} onConfirm={() => remove.mutate(removing._id)} onClose={() => setRemoving(null)}>Shoppers won't see it any more. Past orders keep it.</Confirm>}
    </>
  );
};

export default AdminProducts;
