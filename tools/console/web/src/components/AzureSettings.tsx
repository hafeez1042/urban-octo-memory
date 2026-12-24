import { FormField } from "@repo/ui/patterns/Form";
import { Button } from "@repo/ui/primitives/button";
import { Input } from "@repo/ui/primitives/input";
import type { FormEvent } from "react";
import { toast } from "sonner";
import type { ISettings } from "../../../shared/types.ts";
import { usePushBranch, useSaveSettings, useTestAzure } from "../api/mutations";

export const AzureSettings = ({ azure }: { azure: ISettings["azure"] }) => {
  const save = useSaveSettings();
  const test = useTestAzure();
  const push = usePushBranch();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const element = event.currentTarget;
    const form = Object.fromEntries(new FormData(element)) as Record<string, string>;
    const { token, ...connection } = form;
    const patch = { azure: token ? { ...connection, token } : connection };
    const showResult = ({ repository }: { repository: string }) => toast.success(`Connected to ${repository}`);
    save.mutate(patch, {
      onSuccess: () => {
        element.querySelector<HTMLInputElement>("[name=token]")!.value = "";
        test.mutate(undefined, { onSuccess: showResult });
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
          <Button
            type="button"
            variant="outline"
            disabled={push.isPending}
            onClick={() => push.mutate(undefined, { onSuccess: ({ branch }) => toast.success(`Pushed ${branch}`) })}
          >
            {push.isPending ? "Pushing…" : "Push current branch"}
          </Button>
        )}
        <Button type="submit" disabled={save.isPending || test.isPending}>
          {save.isPending || test.isPending ? "Connecting…" : "Connect"}
        </Button>
      </div>
    </form>
  );
};
