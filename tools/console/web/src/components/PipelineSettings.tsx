import { FormField } from "@ui/patterns/Form";
import { Button } from "@ui/primitives/button";
import { Input } from "@ui/primitives/input";
import { Textarea } from "@ui/primitives/textarea";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import type { ISettings } from "../../../shared/types.ts";
import { useSaveSettings } from "../api/mutations";

const MAX_PARALLEL = 6;
const toLines = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

export const PipelineSettings = ({ settings }: { settings: ISettings }) => {
  const save = useSaveSettings();
  const inUse = settings.checks.join("\n");
  const [typed, setTyped] = useState<string>();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parallel = Number(new FormData(event.currentTarget).get("parallel"));
    const checks = toLines(typed ?? inUse);
    // Left as they were, they go on following the project.
    const areChanged = checks.join("\n") !== inUse;
    const showInUse = () => {
      setTyped(undefined);
      toast.success("Saved");
    };
    save.mutate({ parallel, ...(areChanged && { checks }) }, { onSuccess: showInUse });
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
            rows={5}
            className="font-mono"
            value={typed ?? inUse}
            onChange={(event) => setTyped(event.target.value)}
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
