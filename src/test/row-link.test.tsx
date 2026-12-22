import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RowLink } from "../custom/master-data-grid/components/helpers/row-link";

const classTokens = (el: Element) =>
  (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);

const LOOK = [
  "text-link",
  "font-medium",
  "underline-offset-4",
  "hover:underline",
  "focus-visible:underline",
];

describe("RowLink as a link", () => {
  it("reads as a link: medium weight, underlined on hover and keyboard focus", () => {
    render(<RowLink href="/x" label="Record" />);
    const link = screen.getByRole("link", { name: "Record" });
    expect(classTokens(link)).toEqual(expect.arrayContaining(LOOK));
    expect(link.getAttribute("href")).toBe("/x");
    expect(link.querySelector("svg")).not.toBeNull();
  });

  it("lets className override the weight and the underline", () => {
    render(
      <RowLink
        href="/x"
        label="Record"
        className="font-normal hover:no-underline focus-visible:no-underline"
      />,
    );
    const tokens = classTokens(screen.getByRole("link"));
    expect(tokens).toContain("font-normal");
    expect(tokens).not.toContain("font-medium");
    expect(tokens).not.toContain("hover:underline");
    expect(tokens).not.toContain("focus-visible:underline");
  });

  it("stays plain text when linkCondition is false, with href or onClick", () => {
    const { container } = render(
      <>
        <RowLink href="/x" label="First" linkCondition={false} />
        <RowLink onClick={() => {}} label="Second" linkCondition={false} />
      </>,
    );
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    for (const plain of Array.from(container.children)) {
      expect(plain.tagName).toBe("DIV");
      expect(plain.getAttribute("class")).toBe("inline-flex gap-1 items-center");
    }
  });
});

describe("RowLink as a link: what it passes on", () => {
  it("calls onClick and sets data-testid", async () => {
    const user = userEvent.setup();
    const onClick = jest.fn((event: React.MouseEvent) => event.preventDefault());
    render(
      <RowLink
        href="/x"
        label="Record"
        onClick={onClick}
        data-testid="record"
      />,
    );
    await user.click(screen.getByTestId("record"));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("draws its children after the label, in both forms and as plain text", () => {
    render(
      <>
        <RowLink href="/x" label="First">
          <span> one</span>
        </RowLink>
        <RowLink onClick={() => {}} label="Second">
          <span> two</span>
        </RowLink>
        <RowLink href="/x" label="Third" linkCondition={false}>
          <span data-testid="plain-child"> three</span>
        </RowLink>
      </>,
    );
    expect(screen.getByRole("link").textContent).toBe("First one");
    expect(screen.getByRole("button").textContent).toBe("Second two");
    expect(screen.getByTestId("plain-child").parentElement?.textContent).toBe(
      "Third three",
    );
  });

  it("stays a link with an empty href, arrow included", () => {
    const { container } = render(<RowLink href="" label="Record" />);
    expect(container.querySelector("a svg")).not.toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("draws no arrow for icon={null}", () => {
    const { container } = render(
      <RowLink href="/x" label="Record" icon={null as never} />,
    );
    expect(container.querySelector("svg")).toBeNull();
    expect(container.querySelector("a span")).toBeNull();
  });
});

describe("RowLink as a button", () => {
  it("renders a button of type button with the link look and no arrow", () => {
    render(
      <RowLink onClick={() => {}} label="Record" data-testid="open-record" />,
    );
    const button = screen.getByRole("button", { name: "Record" });
    expect(button.getAttribute("type")).toBe("button");
    expect(button.getAttribute("data-testid")).toBe("open-record");
    expect(classTokens(button)).toEqual(
      expect.arrayContaining([...LOOK, "text-start", "cursor-pointer"]),
    );
    expect(button.querySelector("svg")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("lets className override the look", () => {
    render(
      <RowLink onClick={() => {}} label="Record" className="font-normal" />,
    );
    const tokens = classTokens(screen.getByRole("button"));
    expect(tokens).toContain("font-normal");
    expect(tokens).not.toContain("font-medium");
  });

  it("draws the icon it is given", () => {
    const Icon = () => <svg data-testid="panel-icon" />;
    render(<RowLink onClick={() => {}} label="Record" icon={Icon as never} />);
    expect(screen.getByTestId("panel-icon")).toBeTruthy();
  });

  it("is reached with Tab and pressed with Enter and Space, without submitting a form", async () => {
    const user = userEvent.setup();
    const onClick = jest.fn();
    const onSubmit = jest.fn((event: { preventDefault: () => void }) =>
      event.preventDefault(),
    );
    render(
      <form onSubmit={onSubmit}>
        <RowLink onClick={onClick} label="Record" />
      </form>,
    );
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button"));
    await user.keyboard("{Enter}");
    await user.keyboard(" ");
    expect(onClick).toHaveBeenCalledTimes(2);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("passes the panel's aria attributes to the button", () => {
    render(
      <RowLink
        onClick={() => {}}
        label="Record"
        aria-haspopup="dialog"
        aria-expanded={false}
        aria-controls="panel"
      />,
    );
    const button = screen.getByRole("button");
    expect(button.getAttribute("aria-haspopup")).toBe("dialog");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(button.getAttribute("aria-controls")).toBe("panel");
  });
});

/** Type-level checks of wrappers around `RowLink`, run by `pnpm type-check`; never rendered. */
type Props = React.ComponentProps<typeof RowLink>;

function Spread({ href, ...rest }: Props) {
  return <RowLink href={href} {...rest} />;
}
function OneByOne({ href, label, onClick }: Props) {
  return <RowLink href={href} label={label} onClick={onClick} />;
}
function OwnProps(props: {
  href: Props["href"];
  onClick?: Props["onClick"];
}) {
  return <RowLink href={props.href} label="a" onClick={props.onClick} />;
}
interface PickedProps extends Pick<Props, "href" | "label"> {
  extra?: boolean;
}
function Picked({ href, label }: PickedProps) {
  return <RowLink href={href} label={label} />;
}
/** A value that is "href or onClick" passes on as it is. */
function Either(
  props: { label: string } & (
    | { href: string; onClick?: never }
    | {
        href?: never;
        onClick: (event: React.MouseEvent<HTMLButtonElement>) => void;
      }
  ),
) {
  return <RowLink {...props} />;
}
export function rowLinkWrapperTypes(props: Props) {
  const href: string = props.href;
  return [Spread, OneByOne, OwnProps, Picked, Either, href];
}

/** Type-level checks of the two forms, run by `pnpm type-check`; never rendered. */
export function rowLinkTypes(flag: boolean) {
  return (
    <>
      <RowLink href="/x" label="a" />
      {/* The link's handler keeps its anchor event, inferred. */}
      <RowLink
        href="/x"
        label="a"
        onClick={(event) => {
          const anchor: HTMLAnchorElement = event.currentTarget;
          return anchor;
        }}
      />
      <RowLink href="/x" label="a" linkCondition={flag} />
      <RowLink
        label="a"
        onClick={(event) => {
          const button: HTMLButtonElement = event.currentTarget;
          return button;
        }}
      />
      <RowLink label="a" linkCondition={flag} onClick={() => {}} />
      <RowLink
        label="a"
        aria-haspopup="dialog"
        aria-expanded={flag}
        aria-controls="panel"
        onClick={(event) => {
          const button: HTMLButtonElement = event.currentTarget;
          return button;
        }}
      />
      {/* @ts-expect-error neither href nor onClick */}
      <RowLink label="a" />
      {/* @ts-expect-error the panel's aria attributes belong to the button */}
      <RowLink href="/x" label="a" aria-expanded={flag} />
    </>
  );
}
