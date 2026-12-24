import { ConfirmDialog } from "@ui/patterns/ConfirmDialog";
import { RowMenu } from "@ui/patterns/RowMenu";
import { Button } from "@ui/primitives/button";
import { useState } from "react";
import { toast } from "sonner";
import type { ISettings } from "../../../shared/types.ts";
import { useDisconnectAzure, usePushBranch } from "../api/mutations";
import { AzureForm } from "./AzureForm";

const PushBranch = ({ branch }: Pick<ISettings, "branch">) => {
  const push = usePushBranch();
  const showResult = () => toast.success(`Pushed ${branch}`);
  return (
    <div className="flex justify-end">
      <Button
        variant="outline"
        disabled={push.isPending}
        className="max-w-full"
        onClick={() => push.mutate(undefined, { onSuccess: showResult })}
      >
        <span className="truncate">{push.isPending ? "Pushing…" : `Push ${branch}`}</span>
      </Button>
    </div>
  );
};

export const AzureSettings = ({ azure, branch }: Pick<ISettings, "azure" | "branch">) => {
  const [isEditing, setIsEditing] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const disconnect = useDisconnectAzure();

  if (!azure.hasToken || isEditing) return <AzureForm azure={azure} onClose={() => setIsEditing(false)} />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4 rounded-lg border px-4 py-3 text-sm">
        <div className="min-w-0">
          <p className="truncate font-medium">
            {azure.project} / {azure.repository}
          </p>
          <p className="truncate text-muted-foreground">{azure.organizationUrl}</p>
        </div>
        <RowMenu
          label="Azure DevOps"
          actions={[{ label: "Change", onSelect: () => setIsEditing(true) }]}
          destructive={{ label: "Disconnect", onSelect: () => setIsLeaving(true) }}
        />
      </div>
      {branch && <PushBranch branch={branch} />}
      <ConfirmDialog
        open={isLeaving}
        title="Disconnect Azure DevOps?"
        description="The saved access token is removed from this computer."
        confirmLabel="Disconnect"
        pendingLabel="Disconnecting…"
        isPending={disconnect.isPending}
        onConfirm={() => disconnect.mutate(undefined, { onSuccess: () => setIsLeaving(false) })}
        onClose={() => setIsLeaving(false)}
      />
    </div>
  );
};
