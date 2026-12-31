import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { FormEvent } from "react";
import { Button, FormError, Input } from "../../components/common/ui";
import { api, errorMessage } from "../../lib/api";
import type { Address } from "../../lib/types";

/** Adds an address, or edits the one it's given. */
const AddressForm = ({ address, onSaved, onCancel }: { address?: Address; onSaved: (addresses: Address[]) => void; onCancel?: () => void }) => {
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: async (body: object) => (await (address ? api.put<Address[]>(`/users/me/addresses/${address._id}`, body) : api.post<Address[]>("/users/me/addresses", body))).data,
    onSuccess: (addresses) => { queryClient.setQueryData(["addresses"], addresses); onSaved(addresses); },
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const { isDefault, ...fields } = Object.fromEntries(new FormData(event.currentTarget));
    save.mutate({ ...fields, isDefault: isDefault === "on" });
  };
  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <Input label="Name this address" name="label" defaultValue={address?.label ?? "Home"} maxLength={40} />
      <Input label="Country" name="country" defaultValue={address?.country ?? "India"} required autoComplete="country-name" />
      <div className="sm:col-span-2"><Input label="Street address" name="street" defaultValue={address?.street} required autoComplete="street-address" /></div>
      <Input label="City" name="city" defaultValue={address?.city} required autoComplete="address-level2" />
      <Input label="State" name="state" defaultValue={address?.state} required autoComplete="address-level1" />
      <Input label="Postal code" name="zip" defaultValue={address?.zip} required autoComplete="postal-code" />
      <label className="flex items-center gap-2 self-end pb-3 text-sm"><input type="checkbox" name="isDefault" defaultChecked={address?.isDefault ?? true} className="size-4 accent-accent" />Use as my default</label>
      <div className="space-y-4 sm:col-span-2">
        <FormError>{save.isError && errorMessage(save.error)}</FormError>
        <div className="flex gap-3"><Button type="submit" loading={save.isPending}>Save address</Button>{onCancel && <Button variant="ghost" onClick={onCancel}>Cancel</Button>}</div>
      </div>
    </form>
  );
};

export default AddressForm;
