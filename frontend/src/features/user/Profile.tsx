import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent, type ReactNode } from "react";
import { Badge, Button, Failed, FormError, Input, PageTitle, PasswordInput, Skeleton } from "../../components/common/ui";
import { useToast } from "../../context/ToastContext";
import { api, errorMessage } from "../../lib/api";
import { date } from "../../lib/format";
import type { Address, Profile as ProfileData } from "../../lib/types";
import AddressForm from "./AddressForm";

const Section = ({ title, intro, children }: { title: string; intro: string; children: ReactNode }) => (
  <section className="grid gap-6 border-t border-line py-10 md:grid-cols-[16rem_1fr] md:gap-12">
    <div><h2 className="text-xl">{title}</h2><p className="mt-1.5 text-sm text-muted">{intro}</p></div>
    <div className="max-w-xl">{children}</div>
  </section>
);

const Addresses = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<Address | "new" | null>(null);
  const { data = [], isPending } = useQuery({ queryKey: ["addresses"], queryFn: async () => (await api.get<Address[]>("/users/me/addresses")).data });
  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/users/me/addresses/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["addresses"] }),
    onError: (e) => toast(errorMessage(e), "error"),
  });
  if (isPending) return <Skeleton className="h-24" />;
  if (editing) return <AddressForm address={editing === "new" ? undefined : editing} onSaved={() => setEditing(null)} onCancel={() => setEditing(null)} />;
  return (
    <div className="space-y-3">
      {data.map((a) => (
        <div key={a._id} className="flex items-start justify-between gap-4 rounded-md border border-line p-4 text-sm">
          <p><span className="mr-2 font-medium">{a.label}</span>{a.isDefault && <Badge tone="good">Default</Badge>}<br /><span className="text-muted">{a.street}, {a.city}, {a.state} {a.zip}, {a.country}</span></p>
          <p className="flex shrink-0 gap-3"><button onClick={() => setEditing(a)} className="underline">Edit</button><button onClick={() => remove.mutate(a._id)} disabled={remove.isPending} className="text-danger underline">Remove</button></p>
        </div>
      ))}
      <Button variant="outline" onClick={() => setEditing("new")}>Add an address</Button>
    </div>
  );
};

const Profile = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const profile = useQuery({ queryKey: ["profile"], queryFn: async () => (await api.get<ProfileData>("/users/me")).data });
  const update = (message: string) => ({
    mutationFn: (body: object) => api.put("/users/me", body),
    onSuccess: () => { toast(message, "success"); void queryClient.invalidateQueries({ queryKey: ["profile"] }); },
  });
  const details = useMutation(update("Your details are saved"));
  const password = useMutation(update("Password changed. Other devices are signed out."));

  if (profile.isPending) return <Skeleton className="h-96" />;
  if (profile.isError) return <Failed message={errorMessage(profile.error)} retry={() => void profile.refetch()} />;
  const submit = (mutate: (body: object, options?: { onSuccess: () => void }) => void, reset?: boolean) => (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    mutate(Object.fromEntries(new FormData(form)), reset ? { onSuccess: () => form.reset() } : undefined);
  };
  return (
    <>
      <PageTitle title="Your account"><p className="text-sm text-muted">{profile.data.username}, joined {date(profile.data.createdAt)}</p></PageTitle>
      {!profile.data.email && <p className="mb-8 rounded-md bg-warn-soft px-4 py-3 text-sm text-warn">Add an email so you can reset your password if you forget it.</p>}
      <Section title="Details" intro="Where we send order updates and password resets.">
        <form onSubmit={submit(details.mutate)} className="space-y-5">
          <FormError>{details.isError && errorMessage(details.error)}</FormError>
          <Input label="Full name" name="fullName" defaultValue={profile.data.fullName} autoComplete="name" maxLength={100} />
          <Input label="Email" name="email" type="email" defaultValue={profile.data.email} required autoComplete="email" />
          <Button type="submit" loading={details.isPending}>Save details</Button>
        </form>
      </Section>
      <Section title="Addresses" intro="Your default is chosen for you at checkout."><Addresses /></Section>
      <Section title="Password" intro="Changing it signs out your other devices.">
        <form onSubmit={submit(password.mutate, true)} className="space-y-5">
          <FormError>{password.isError && errorMessage(password.error)}</FormError>
          <PasswordInput label="Current password" name="currentPassword" required autoComplete="current-password" />
          <PasswordInput label="New password" name="newPassword" required minLength={8} maxLength={72} autoComplete="new-password" hint="At least 8 characters." />
          <Button type="submit" loading={password.isPending}>Change password</Button>
        </form>
      </Section>
    </>
  );
};

export default Profile;
