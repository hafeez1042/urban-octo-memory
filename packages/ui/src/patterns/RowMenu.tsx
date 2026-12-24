import { MoreHorizontalIcon } from "lucide-react";
import { Button } from "../primitives/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../primitives/dropdown-menu";

export interface IRowAction {
  label: string;
  onSelect: () => void;
}

export interface IRowMenuProps {
  /** Names the row for screen readers, e.g. the task title. */
  label: string;
  actions?: IRowAction[];
  destructive?: IRowAction;
}

/** Secondary actions of one row. The destructive one is always last. */
export const RowMenu = ({ label, actions = [], destructive }: IRowMenuProps) => (
  <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${label}`}>
        <MoreHorizontalIcon aria-hidden />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      {actions.map((action) => (
        <DropdownMenuItem key={action.label} onSelect={action.onSelect}>
          {action.label}
        </DropdownMenuItem>
      ))}
      {destructive && (
        <>
          {actions.length > 0 && <DropdownMenuSeparator />}
          <DropdownMenuItem variant="destructive" onSelect={destructive.onSelect}>
            {destructive.label}
          </DropdownMenuItem>
        </>
      )}
    </DropdownMenuContent>
  </DropdownMenu>
);
