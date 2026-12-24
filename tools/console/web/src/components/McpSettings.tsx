import { ConfirmDialog } from "@ui/patterns/ConfirmDialog";
import { DataState } from "@ui/patterns/DataState";
import { FormField } from "@ui/patterns/Form";
import { FormDialog } from "@ui/patterns/FormDialog";
import { RowMenu } from "@ui/patterns/RowMenu";
import { Button } from "@ui/primitives/button";
import { Input } from "@ui/primitives/input";
import { useState, type FormEvent } from "react";
import type { IMcpServer } from "../../../shared/types.ts";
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
          {(control) => (
            <Input {...control} name="target" required placeholder="https://… or npx -y package" />
          )}
        </FormField>
      </FormDialog>
    </>
  );
};

const Server = ({ name, target }: IMcpServer) => {
  const [isRemoving, setIsRemoving] = useState(false);
  const remove = useRemoveMcpServer(name);
  return (
    <li className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
      <div className="min-w-0">
        <p className="truncate font-medium">{name}</p>
        <p className="truncate text-muted-foreground">{target}</p>
      </div>
      <RowMenu label={name} destructive={{ label: "Remove", onSelect: () => setIsRemoving(true) }} />
      <ConfirmDialog
        open={isRemoving}
        title={`Remove “${name}”?`}
        description="Claude can no longer use it in this project."
        confirmLabel="Remove"
        pendingLabel="Removing…"
        isPending={remove.isPending}
        onConfirm={() => remove.mutate()}
        onClose={() => setIsRemoving(false)}
      />
    </li>
  );
};

export const McpSettings = () => {
  const { data: servers, isLoading, error, refetch } = useMcpServers();
  return (
    <DataState isLoading={isLoading} error={servers ? null : error} onRetry={() => void refetch()}>
      <div className="space-y-4">
        {servers && servers.length > 0 && (
          <ul className="divide-y rounded-lg border">
            {servers.map((server) => (
              <Server key={server.name} {...server} />
            ))}
          </ul>
        )}
        <AddServer />
      </div>
    </DataState>
  );
};
