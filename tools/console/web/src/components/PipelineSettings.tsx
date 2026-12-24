import { FormField } from "@repo/ui/patterns/Form";
import { Button } from "@repo/ui/primitives/button";
import { Input } from "@repo/ui/primitives/input";
import { Textarea } from "@repo/ui/primitives/textarea";
import type { FormEvent } from "react";
import { toast } from "sonner";
import type { ISettings } from "../../../shared/types.ts";
import { useSaveSettings } from "../api/mutations";

const MAX_PARALLEL = 6;

export const PipelineSettings = ({ settings }: { settings: ISettings }) => {
  const save = useSaveSettings();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const checks = String(form.get("checks")).split("\n").map((line) => line.trim()).filter(Boolean);
    save.mutate({ parallel: Number(form.get("parallel")), checks }, { onSuccess: () => toast.success("Saved") });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <FormField label="Tasks at the same time">
        {(control) => (
          <Input
            {...control}
            name="parallel"
            type="number"
            min={1}
            max={MAX_PARALLEL}
            required
            className="w-24"
            defaultValue={settings.parallel}
          />
        )}
      </FormField>
      <FormField label="Test commands" hint="One per line. All must pass before a task is done.">
        {(control) => (
          <Textarea
            {...control}
            name="checks"
            rows={5}
            required
            className="font-mono"
            defaultValue={settings.checks.join("\n")}
          />
        )}
      </FormField>
      <div className="flex justify-end">
        <Button type="submit" disabled={save.isPending}>
          Save
        </Button>
      </div>
    </form>
  );
};
