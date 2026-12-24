import { FormField } from "@repo/ui/patterns/Form";
import { Button } from "@repo/ui/primitives/button";
import { Input } from "@repo/ui/primitives/input";
import type { FormEvent } from "react";
import { toast } from "sonner";
import type { ISettings } from "../../../shared/types.ts";
import { useConnectAzure, type IAzureInput } from "../api/mutations";

export interface IAzureFormProps {
  azure: ISettings["azure"];
  onClose: () => void;
}

export const AzureForm = ({ azure, onClose }: IAzureFormProps) => {
  const connect = useConnectAzure();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const { token, ...rest } = Object.fromEntries(new FormData(event.currentTarget)) as unknown as IAzureInput;
    connect.mutate(token ? { ...rest, token } : rest, {
      onSuccess: ({ repository }) => {
        toast.success(`Connected to ${repository}`);
        onClose();
      },
    });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <FormField label="Organization URL">
        {(control) => (
          <Input
            {...control}
            name="organizationUrl"
            type="url"
            required
            placeholder="https://dev.azure.com/your-organization"
            defaultValue={azure.organizationUrl}
          />
        )}
      </FormField>
      <FormField label="Project">
        {(control) => <Input {...control} name="project" required defaultValue={azure.project} />}
      </FormField>
      <FormField label="Repository">
        {(control) => <Input {...control} name="repository" required defaultValue={azure.repository} />}
      </FormField>
      <FormField label="Personal access token" hint="Needs Code (read and write) and Work items (read).">
        {(control) => (
          <Input
            {...control}
            name="token"
            type="password"
            autoComplete="off"
            required={!azure.hasToken}
            placeholder={azure.hasToken ? "Saved. Type to replace." : undefined}
          />
        )}
      </FormField>
      <div className="flex justify-end gap-2">
        {azure.hasToken && (
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={connect.isPending}>
          {connect.isPending ? "Connecting…" : "Connect"}
        </Button>
      </div>
    </form>
  );
};
