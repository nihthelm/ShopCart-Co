import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { FormEvent } from "react";
import { Button, Dialog, FormError, Input, Textarea } from "../../components/common/ui";
import { useToast } from "../../context/ToastContext";
import { api, errorMessage } from "../../lib/api";
import type { Product } from "../../lib/types";

const ProductForm = ({ product, onClose }: { product?: Product; onClose: () => void }) => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const save = useMutation({
    mutationFn: (form: FormData) => (product ? api.put(`/products/admin/${product._id}`, form) : api.post("/products/admin", form)),
    onSuccess: async () => { toast(product ? "Product saved" : "Product added", "success"); await queryClient.invalidateQueries(); onClose(); },
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    // An empty file field still sends one empty file
    const images = form.getAll("images").filter((f): f is File => f instanceof File && f.size > 0);
    form.delete("images");
    images.forEach((image) => form.append("images", image));
    save.mutate(form);
  };
  return (
    <Dialog title={product ? "Edit product" : "Add a product"} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><Input label="Name" name="name" defaultValue={product?.name} required maxLength={200} /></div>
        <Input label="Price in USD" name="price" type="number" min="0" step="0.01" defaultValue={product?.price} required />
        <Input label="Stock" name="stock" type="number" min="0" step="1" defaultValue={product?.stock ?? 0} required />
        <Input label="Category" name="category" defaultValue={product?.category} maxLength={60} />
        <Input label="Tags" name="tags" defaultValue={product?.tags.join(", ")} hint="Separate with commas" />
        <div className="sm:col-span-2"><Textarea label="Description" name="description" defaultValue={product?.description} maxLength={5000} /></div>
        <div className="sm:col-span-2"><Input label="Photos" name="images" type="file" accept="image/jpeg,image/png,image/webp" multiple className="py-2" hint={`Up to 5, 5 MB each.${product?.images.length ? " New photos replace the current ones." : ""}`} /></div>
        <div className="sm:col-span-2"><FormError>{save.isError && errorMessage(save.error)}</FormError></div>
        <div className="flex justify-end gap-3 sm:col-span-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" loading={save.isPending}>Save product</Button></div>
      </form>
    </Dialog>
  );
};

export default ProductForm;
