import { ConfirmDialog } from "@repo/ui/patterns/ConfirmDialog";
import { DataState } from "@repo/ui/patterns/DataState";
import { FormField } from "@repo/ui/patterns/Form";
import { FormDialog } from "@repo/ui/patterns/FormDialog";
import { RowMenu } from "@repo/ui/patterns/RowMenu";
import { Button } from "@repo/ui/primitives/button";
import { Input } from "@repo/ui/primitives/input";
import { useState, type FormEvent } from "react";
import { useAddMcpServer, useRemoveMcpServer } from "../api/mutations";
import { useMcpServers } from "../api/queries";

const AddServer = () => {
  const [isOpen, setIsOpen] = useState(false);
  const add = useAddMcpServer();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    add.mutate(
      { name: String(form.get("name")), target: String(form.get("target")) },
      { onSuccess: () => setIsOpen(false) },
    );
  };

  return (
    <>
      <div className="flex justify-end">
        <Button variant="outline" onClick={() => setIsOpen(true)}>
          Add server
        </Button>
      </div>
      <FormDialog
        open={isOpen}
        title="Add MCP server"
        submitLabel="Add server"
        pendingLabel="Adding…"
        isPending={add.isPending}
        onSubmit={submit}
        onClose={() => setIsOpen(false)}
      >
        <FormField label="Name">
          {(control) => <Input {...control} name="name" required pattern="[A-Za-z0-9_\-]{1,50}" />}
        </FormField>
        <FormField
          label="URL or command"
          hint="Saved in .mcp.json, which is committed. Write secrets as ${VARIABLE}."
        >
          {(control) => <Input {...control} name="target" required placeholder="https://… or npx -y package" />}
        </FormField>
      </FormDialog>
    </>
  );
};

export const McpSettings = () => {
  const { data: servers, isLoading, error, refetch } = useMcpServers();
  const [removing, setRemoving] = useState<string>();
  const remove = useRemoveMcpServer();

  return (
    <DataState isLoading={isLoading} error={servers ? null : error} onRetry={() => void refetch()}>
      <div className="space-y-4">
        {servers && servers.length > 0 && (
          <ul className="divide-y rounded-lg border">
            {servers.map((server) => (
              <li key={server.name} className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium">{server.name}</p>
                  <p className="truncate text-muted-foreground">{server.target}</p>
                </div>
                <RowMenu
                  label={server.name}
                  destructive={{ label: "Remove", onSelect: () => setRemoving(server.name) }}
                />
              </li>
            ))}
          </ul>
        )}
        <AddServer />
        <ConfirmDialog
          open={removing !== undefined}
          title={`Remove “${removing}”?`}
          description="Claude can no longer use it in this project."
          confirmLabel="Remove"
          onConfirm={() => removing && remove.mutate(removing)}
          onClose={() => setRemoving(undefined)}
        />
      </div>
    </DataState>
  );
};
