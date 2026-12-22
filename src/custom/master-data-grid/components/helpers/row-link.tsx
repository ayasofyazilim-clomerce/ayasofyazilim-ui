import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import { ArrowRight, LucideIcon } from "lucide-react";
import Link, { LinkProps } from "next/link";

interface BaseRowLinkProps {
  label: string | null | undefined;
  className?: string;
  iconClassName?: string;
  children?: React.ReactNode;
  "data-testid"?: string;
}
/** A link to the record. */
interface AnchorRowLinkProps extends BaseRowLinkProps {
  href: string;
  onClick?: LinkProps["onClick"];
  "aria-haspopup"?: never;
  "aria-expanded"?: never;
  "aria-controls"?: never;
}
/** A button that looks like the link, for a row that opens a side panel. */
interface ButtonRowLinkProps extends BaseRowLinkProps {
  href?: never;
  onClick: (event: React.MouseEvent<HTMLButtonElement>) => void;
  "aria-haspopup"?: React.AriaAttributes["aria-haspopup"];
  "aria-expanded"?: React.AriaAttributes["aria-expanded"];
  "aria-controls"?: string;
}
interface ConditionalRowLinkProps {
  linkCondition: boolean;
  icon?: never;
}
interface UnconditionalRowLinkProps {
  linkCondition?: never;
  icon?: LucideIcon;
}
type ConditionProps = ConditionalRowLinkProps | UnconditionalRowLinkProps;
type RowLinkProps = (AnchorRowLinkProps | ButtonRowLinkProps) & ConditionProps;

/** The underline is on hover and keyboard focus; it draws under the text, not under the arrow or the gap before it. */
const LOOK =
  "text-link inline-flex gap-1 items-center group/link font-medium underline-offset-4 hover:underline focus-visible:underline";

// Two signatures, the link's last: `React.ComponentProps<typeof RowLink>` reads the last one, so a wrapper typed with
// it keeps a required `href: string`, as before the button form.
export function RowLink(
  props: ButtonRowLinkProps & ConditionProps
): React.JSX.Element;
export function RowLink(
  props: AnchorRowLinkProps & ConditionProps
): React.JSX.Element;
export function RowLink(props: RowLinkProps) {
  const {
    label,
    className,
    iconClassName,
    icon,
    children,
    linkCondition,
    "data-testid": dataTestId,
  } = props;

  if (linkCondition === false) {
    return (
      <div className={cn("inline-flex gap-1 items-center", className)}>
        {label}
        {children}
      </div>
    );
  }

  // An arrow says "goes elsewhere", so the button has one only when the caller passes it.
  // `icon={null}` draws none, so only `undefined` takes the default.
  const Icon =
    icon === undefined && props.href !== undefined ? ArrowRight : icon;
  const content = (
    <>
      {label}
      {children}
      {Icon && (
        <span className="w-4 relative inline-flex items-center">
          <Icon
            className={cn(
              "absolute -left-4 w-0 opacity-0 transition-all group-hover/link:opacity-100 group-hover/link:w-4 group-hover/link:left-0",
              iconClassName
            )}
          />
        </span>
      )}
    </>
  );

  if (props.href === undefined) {
    return (
      <button
        type="button"
        className={cn(LOOK, "text-start cursor-pointer", className)}
        onClick={props.onClick}
        aria-haspopup={props["aria-haspopup"]}
        aria-expanded={props["aria-expanded"]}
        aria-controls={props["aria-controls"]}
        data-testid={dataTestId}
      >
        {content}
      </button>
    );
  }
  return (
    <Link
      href={props.href}
      className={cn(LOOK, className)}
      onClick={props.onClick}
      data-testid={dataTestId}
    >
      {content}
    </Link>
  );
}
