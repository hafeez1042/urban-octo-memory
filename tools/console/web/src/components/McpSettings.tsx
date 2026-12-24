import { ConfirmDialog } from "@repo/ui/patterns/ConfirmDialog";
import { FormField } from "@repo/ui/patterns/Form";
import { RowMenu } from "@repo/ui/patterns/RowMenu";
import { Button } from "@repo/ui/primitives/button";
import { Input } from "@repo/ui/primitives/input";
import { useState, type FormEvent } from "react";
import { useAddMcpServer, useRemoveMcpServer } from "../api/mutations";
import { useMcpServers } from "../api/queries";

export const McpSettings = () => {
  const { data: servers = [] } = useMcpServers();
  const [removing, setRemoving] = useState<string>();
  const add = useAddMcpServer();
  const remove = useRemoveMcpServer();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    add.mutate(
      { name: String(form.get("name")), target: String(form.get("target")) },
      { onSuccess: () => element.reset() },
    );
  };

  return (
    <div className="space-y-6">
      {servers.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {servers.map((server) => (
            <li key={server.name} className="flex items-center justify-between gap-4 p-3 text-sm">
              <div className="min-w-0">
                <p className="font-medium">{server.name}</p>
                <p className="truncate text-muted-foreground">{server.target}</p>
              </div>
              <RowMenu
                label={server.name}
                actions={[]}
                destructive={{ label: "Remove", onSelect: () => setRemoving(server.name) }}
              />
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={submit} className="space-y-4">
        <FormField label="Name">
          {(control) => <Input {...control} name="name" required pattern="[A-Za-z0-9_\-]{1,50}" />}
        </FormField>
        <FormField
          label="URL or command"
          hint="Saved in .mcp.json, which is committed. Write secrets as ${VARIABLE}."
        >
          {(control) => <Input {...control} name="target" required placeholder="https://… or npx -y package" />}
        </FormField>
        <div className="flex justify-end">
          <Button type="submit" variant="outline" disabled={add.isPending}>
            Add server
          </Button>
        </div>
      </form>
      <ConfirmDialog
        open={removing !== undefined}
        title={`Remove “${removing}”?`}
        description="Claude can no longer use it in this project."
        confirmLabel="Remove"
        onConfirm={() => removing && remove.mutate(removing)}
        onClose={() => setRemoving(undefined)}
      />
    </div>
  );
};
