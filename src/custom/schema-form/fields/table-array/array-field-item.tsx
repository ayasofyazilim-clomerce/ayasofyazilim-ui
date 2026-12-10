import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import { ButtonGroup } from "@ayasofyazilim-clomerce/ui/components/button-group";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@ayasofyazilim-clomerce/ui/components/popover";
import {
  TableCell,
  TableRow,
} from "@ayasofyazilim-clomerce/ui/components/table";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import {
  ArrayFieldItemTemplateProps,
  buttonId,
  FormContextType,
  GenericObjectType,
  RJSFSchema,
  StrictRJSFSchema,
} from "@rjsf/utils";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ClipboardCheck,
  MoreHorizontal,
  Trash2,
} from "lucide-react";
import { tableArrayLabels } from "./array-field-template";
import { useRowClassName } from "./row-class-name";

export function ArrayFieldItemTemplate<
  T = unknown,
  S extends StrictRJSFSchema = RJSFSchema,
  F extends FormContextType = GenericObjectType,
>(props: ArrayFieldItemTemplateProps<T, S, F>) {
  const { children, buttonsProps, hasToolbar, index, parentUiSchema, registry } =
    props;
  // The names come from the array's `ui:options.labels`, else the form's
  // translateString, so every icon-only button is named.
  const labels = tableArrayLabels(parentUiSchema, registry);
  const rowClassName = useRowClassName(index);
  const locked = buttonsProps.disabled || buttonsProps.readonly;
  const {
    hasCopy,
    hasMoveDown,
    hasMoveUp,
    hasRemove,
    onCopyItem,
    onMoveDownItem,
    onMoveUpItem,
    onRemoveItem,
  } = buttonsProps;
  // The ids RJSF's own item buttons carry (`root_rows_0__remove`), so a row's
  // buttons can be found by id, as the add button is.
  const idOf = (name: "copy" | "moveUp" | "moveDown" | "remove") =>
    buttonId(buttonsProps.fieldPathId, name);
  const isMultipleToolbar = hasRemove && (hasCopy || hasMoveDown || hasMoveUp);
  return (
    <TableRow
      className={cn("divide-x", props.className, rowClassName)}
      key={props.itemKey}
    >
      {children}
      <TableCell className="p-0">
        {hasToolbar && hasRemove && !isMultipleToolbar && (
          <Button
            id={idOf("remove")}
            variant="ghost"
            type="button"
            disabled={locked}
            onClick={buttonsProps.onRemoveItem}
            aria-label={labels.remove}
          >
            <Trash2 className="size-4" />
          </Button>
        )}
        {hasToolbar && isMultipleToolbar && (
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="ghost"
                type="button"
                className=""
                disabled={locked}
                aria-label={labels.actions}
              >
                <MoreHorizontal className="size-4" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="p-0 border-0 min-w-max">
              <ButtonGroup>
                {hasCopy && (
                  <Button
                    id={idOf("copy")}
                    variant="outline"
                    onClick={onCopyItem}
                    aria-label={labels.copy}
                  >
                    <ClipboardCheck className="size-4" />
                  </Button>
                )}
                {hasMoveUp && (
                  <Button
                    id={idOf("moveUp")}
                    variant="outline"
                    onClick={onMoveUpItem}
                    aria-label={labels.moveUp}
                  >
                    <ArrowUpIcon className="size-4" />
                  </Button>
                )}
                {hasRemove && (
                  <Button
                    id={idOf("remove")}
                    variant="outline"
                    onClick={onRemoveItem}
                    aria-label={labels.remove}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                )}
                {hasMoveDown && (
                  <Button
                    id={idOf("moveDown")}
                    variant="outline"
                    onClick={onMoveDownItem}
                    aria-label={labels.moveDown}
                  >
                    <ArrowDownIcon className="size-4" />
                  </Button>
                )}
              </ButtonGroup>
            </PopoverContent>
          </Popover>
        )}
      </TableCell>
    </TableRow>
  );
}
