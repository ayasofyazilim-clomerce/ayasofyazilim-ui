import {
  HIDDEN_TEXT,
  accessibleName,
  isHiddenElement,
  isInValueHolder,
  isHiddenNode,
  isInsideValueHolder,
  isPrivate,
  readableLength,
  reading,
  roleOf,
  shownChildren,
  truncateText,
  visibleText,
} from "@ayasofyazilim-clomerce/ui/lib/accessible-name";

function page(html: string) {
  document.body.innerHTML = html;
  return (selector: string) => {
    const element = document.querySelector(selector);
    if (!element) throw new Error(`No element for ${selector}`);
    return element;
  };
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("roleOf", () => {
  it("takes the first token of an explicit role, in lower case, over the implicit one", () => {
    const get = page(
      '<button id="a" role=" Tab menuitem ">x</button><div id="b" role="">y</div>'
    );
    expect(roleOf(get("#a"))).toBe("tab");
    expect(roleOf(get("#b"))).toBeNull();
  });

  it("gives the implicit role of the common elements", () => {
    const get = page(`
      <button id="button">x</button>
      <a id="link" href="/x">x</a>
      <a id="anchor">x</a>
      <h3 id="heading">x</h3>
      <img id="img" alt="a" src="x.png">
      <nav id="nav"></nav><main id="main"></main><aside id="aside"></aside>
      <form id="form"></form><dialog id="dialog"></dialog>
      <ul id="ul"><li id="li">x</li></ul><ol id="ol"></ol>
      <details id="details"><summary id="summary">x</summary></details>
      <textarea id="textarea"></textarea>
    `);
    const roles = Object.fromEntries(
      [
        "button",
        "link",
        "anchor",
        "heading",
        "img",
        "nav",
        "main",
        "aside",
        "form",
        "dialog",
        "ul",
        "li",
        "ol",
        "details",
        "summary",
        "textarea",
      ].map((id) => [id, roleOf(get(`#${id}`))])
    );
    expect(roles).toEqual({
      button: "button",
      link: "link",
      anchor: null,
      heading: "heading",
      img: "img",
      nav: "navigation",
      main: "main",
      aside: "complementary",
      form: "form",
      dialog: "dialog",
      ul: "list",
      li: "listitem",
      ol: "list",
      details: "group",
      summary: "summary",
      textarea: "textbox",
    });
  });

  it("tells inputs apart by type, and a list makes a text field a combobox", () => {
    const get = page(`
      <input id="text"><input id="email" type="email"><input id="search" type="search">
      <input id="number" type="number"><input id="checkbox" type="checkbox"><input id="radio" type="radio">
      <input id="range" type="range"><input id="submit" type="submit"><input id="image" type="image">
      <input id="hidden" type="hidden"><input id="date" type="date"><input id="list" list="l">
      <select id="select"></select><select id="multiple" multiple></select><select id="size" size="4"></select>
    `);
    const role = (id: string) => roleOf(get(`#${id}`));
    expect(role("text")).toBe("textbox");
    expect(role("email")).toBe("textbox");
    expect(role("search")).toBe("searchbox");
    expect(role("number")).toBe("spinbutton");
    expect(role("checkbox")).toBe("checkbox");
    expect(role("radio")).toBe("radio");
    expect(role("range")).toBe("slider");
    expect(role("submit")).toBe("button");
    expect(role("image")).toBe("button");
    expect(role("hidden")).toBeNull();
    expect(role("date")).toBeNull();
    expect(role("list")).toBe("combobox");
    expect(role("select")).toBe("combobox");
    expect(role("multiple")).toBe("listbox");
    expect(role("size")).toBe("listbox");
  });

  it("treats an image with an empty alt as presentational", () => {
    const get = page('<img id="a" alt="" src="x.png"><img id="b" src="x.png">');
    expect(roleOf(get("#a"))).toBe("presentation");
    expect(roleOf(get("#b"))).toBe("img");
  });

  it("makes a header or footer a banner or contentinfo only outside article, section, main, nav and aside", () => {
    const get = page(`
      <header id="top"></header>
      <footer id="bottom"></footer>
      <article><header id="in-article"></header></article>
      <section><footer id="in-section"></footer></section>
      <main><header id="in-main"></header></main>
    `);
    expect(roleOf(get("#top"))).toBe("banner");
    expect(roleOf(get("#bottom"))).toBe("contentinfo");
    expect(roleOf(get("#in-article"))).toBeNull();
    expect(roleOf(get("#in-section"))).toBeNull();
    expect(roleOf(get("#in-main"))).toBeNull();
  });

  it("makes a section a region only when it has a name", () => {
    const get = page(`
      <section id="plain"></section>
      <section id="labelled" aria-label="Open orders"></section>
      <section id="titled" title="Late"></section>
    `);
    expect(roleOf(get("#plain"))).toBeNull();
    expect(roleOf(get("#labelled"))).toBe("region");
    expect(roleOf(get("#titled"))).toBe("region");
  });

  it("gives table parts their roles, cells in a grid are gridcells", () => {
    const get = page(`
      <table id="table">
        <thead id="head"><tr id="headrow"><th id="col">Due</th><th id="scoped" scope="row">x</th></tr></thead>
        <tbody>
          <tr id="row"><th id="rowhead">Order 1</th><td id="cell">29 Dec</td></tr>
        </tbody>
      </table>
      <table role="grid"><tr><td id="gridcell">x</td></tr></table>
    `);
    expect(roleOf(get("#table"))).toBe("table");
    expect(roleOf(get("#head"))).toBe("rowgroup");
    expect(roleOf(get("#row"))).toBe("row");
    expect(roleOf(get("#col"))).toBe("columnheader");
    expect(roleOf(get("#scoped"))).toBe("rowheader");
    expect(roleOf(get("#rowhead"))).toBe("rowheader");
    expect(roleOf(get("#cell"))).toBe("cell");
    expect(roleOf(get("#gridcell"))).toBe("gridcell");
  });

  it("returns null for an element with no role", () => {
    const get = page('<div id="a"></div><span id="b"></span>');
    expect(roleOf(get("#a"))).toBeNull();
    expect(roleOf(get("#b"))).toBeNull();
  });
});

describe("accessibleName: where the name comes from", () => {
  it("reads aria-labelledby first, over aria-label, in the order of the ids, and uses hidden targets", () => {
    const get = page(`
      <span id="b">Second</span><span id="a">First</span>
      <span id="gone" hidden>Hidden</span>
      <button id="target" aria-label="Ignored" aria-labelledby="a b gone missing">x</button>
    `);
    expect(accessibleName(get("#target"))).toBe("First Second Hidden");
  });

  it("falls back to aria-label when aria-labelledby gives nothing", () => {
    const get = page(
      '<button id="a" aria-labelledby="nothing" aria-label="Close">x</button>'
    );
    expect(accessibleName(get("#a"))).toBe("Close");
  });

  it("uses aria-label over the content", () => {
    const get = page('<button id="a" aria-label="Close">Content</button>');
    expect(accessibleName(get("#a"))).toBe("Close");
  });

  it("names a field by label[for] and by a wrapping label", () => {
    const get = page(`
      <label for="one">Due date</label><input id="one" value="2026-12-29">
      <label>Customer <input id="two" value="typed"></label>
      <label for="three">First</label><label for="three">Second</label><textarea id="three"></textarea>
    `);
    expect(accessibleName(get("#one"))).toBe("Due date");
    expect(accessibleName(get("#two"))).toBe("Customer");
    expect(accessibleName(get("#three"))).toBe("First Second");
  });

  it("uses alt for images and image inputs, and the value of button inputs only", () => {
    const get = page(`
      <img id="img" alt="Company logo" src="x.png">
      <input id="image" type="image" alt="Search">
      <map><area id="area" href="/a" alt="Region"></map>
      <input id="submit" type="submit" value="Save order">
      <input id="button" type="button" value="Go">
      <input id="reset" type="reset" value="Clear">
    `);
    expect(accessibleName(get("#img"))).toBe("Company logo");
    expect(accessibleName(get("#image"))).toBe("Search");
    expect(accessibleName(get("#area"))).toBe("Region");
    expect(accessibleName(get("#submit"))).toBe("Save order");
    expect(accessibleName(get("#button"))).toBe("Go");
    expect(accessibleName(get("#reset"))).toBe("Clear");
  });

  it("names a fieldset by its legend, a table by its caption, a figure by its caption and an svg by its title", () => {
    const get = page(`
      <fieldset id="fieldset"><legend>Delivery</legend><input></fieldset>
      <table id="table"><caption>Orders</caption><tr><td>x</td></tr></table>
      <figure id="figure"><img alt="" src="x.png"><figcaption>Chart of orders</figcaption></figure>
      <svg id="svg"><title>Warning sign</title></svg>
    `);
    expect(accessibleName(get("#fieldset"))).toBe("Delivery");
    expect(accessibleName(get("#table"))).toBe("Orders");
    expect(accessibleName(get("#figure"))).toBe("Chart of orders");
    expect(accessibleName(get("#svg"))).toBe("Warning sign");
  });

  it("names from content for buttons, links, headings, cells, list items and tabs", () => {
    const get = page(`
      <button id="button">Save</button>
      <a id="link" href="/x">Open order</a>
      <h2 id="heading">Open orders</h2>
      <table><tr><td id="cell">29 Dec 2026</td></tr></table>
      <ul><li id="item">Invoice 12</li></ul>
      <div id="tab" role="tab">Details</div>
    `);
    expect(accessibleName(get("#button"))).toBe("Save");
    expect(accessibleName(get("#link"))).toBe("Open order");
    expect(accessibleName(get("#heading"))).toBe("Open orders");
    expect(accessibleName(get("#cell"))).toBe("29 Dec 2026");
    expect(accessibleName(get("#item"))).toBe("Invoice 12");
    expect(accessibleName(get("#tab"))).toBe("Details");
  });

  it("does not name a plain container from its content", () => {
    const get = page('<div id="a"><p>Some text</p></div><nav id="b">Menu</nav>');
    expect(accessibleName(get("#a"))).toBe("");
    expect(accessibleName(get("#b"))).toBe("");
  });

  it("uses the title last, and the placeholder only when nothing else names a field", () => {
    const get = page(`
      <div id="div" title="Tooltip"></div>
      <button id="button" title="Tooltip">  </button>
      <input id="placeholder" placeholder="Search orders">
      <label for="labelled">Name</label><input id="labelled" placeholder="Search orders">
      <input id="titled" title="Hint" placeholder="Search orders">
    `);
    expect(accessibleName(get("#div"))).toBe("Tooltip");
    expect(accessibleName(get("#button"))).toBe("Tooltip");
    expect(accessibleName(get("#placeholder"))).toBe("Search orders");
    expect(accessibleName(get("#labelled"))).toBe("Name");
    expect(accessibleName(get("#titled"))).toBe("Hint");
  });

  it("uses the text alternative of an embedded element: its aria-label, or the alt of an image", () => {
    const get = page(`
      <a id="a" href="/x"><svg aria-label="Warning"></svg> Overdue</a>
      <button id="b"><img alt="Edit" src="x.png"></button>
    `);
    expect(accessibleName(get("#a"))).toBe("Warning Overdue");
    expect(accessibleName(get("#b"))).toBe("Edit");
  });
});

describe("accessibleName: the text itself", () => {
  it("collapses white space, non-breaking spaces included", () => {
    const get = page(
      '<button id="a">\n   Save\u00a0\u00a0 and\n close  </button>'
    );
    expect(accessibleName(get("#a"))).toBe("Save and close");
  });

  it("joins inline elements without a space and block elements with one", () => {
    const get = page(`
      <button id="inline"><b>Va</b>lid</button>
      <button id="block"><div>Open</div><div>3</div></button>
      <button id="br">Line<br>break</button>
    `);
    expect(accessibleName(get("#inline"))).toBe("Valid");
    expect(accessibleName(get("#block"))).toBe("Open 3");
    expect(accessibleName(get("#br"))).toBe("Line break");
  });

  it("cuts at 80 characters by default, with an ellipsis, and at the length given", () => {
    const long = "word ".repeat(40);
    const get = page(`<button id="a">${long}</button>`);
    const name = accessibleName(get("#a"));
    expect(name).toHaveLength(80);
    expect(name.endsWith("…")).toBe(true);
    expect(accessibleName(get("#a"), { maxLength: 10 })).toBe("word word…");
  });

  it("leaves a short name alone", () => {
    const get = page('<button id="a">Save</button>');
    expect(accessibleName(get("#a"), { maxLength: 4 })).toBe("Save");
  });

  it("does not cut a surrogate pair in half", () => {
    expect(truncateText("ab😀cd", 4)).toBe("ab…");
    expect(truncateText("abcdef", 4)).toBe("abc…");
  });
});

describe("never the value of a field", () => {
  it("does not give the value of a text input, however it is named", () => {
    const get = page(`
      <input id="bare" value="secret-1">
      <input id="pass" type="password" value="secret-2">
      <label for="named">Account</label><input id="named" value="secret-3">
      <input id="aria" aria-label="Account number" value="secret-4">
    `);
    expect(accessibleName(get("#bare"))).toBe("");
    expect(accessibleName(get("#pass"))).toBe("");
    expect(accessibleName(get("#named"))).toBe("Account");
    expect(accessibleName(get("#aria"))).toBe("Account number");
  });

  it("does not give a text area's text, which is a child node of the element", () => {
    const get = page(`
      <textarea id="bare">Typed secret</textarea>
      <label for="named">Comment</label><textarea id="named">Typed secret</textarea>
    `);
    expect(accessibleName(get("#bare"))).toBe("");
    expect(accessibleName(get("#named"))).toBe("Comment");
    expect(visibleText(get("#bare"))).toBe("");
  });

  it("does not give a select's options, selected or not", () => {
    const get = page(`
      <select id="bare"><option selected>Secret option</option><option>Other</option></select>
      <label for="named">Country</label><select id="named"><option selected>Secret option</option></select>
    `);
    expect(accessibleName(get("#bare"))).toBe("");
    expect(accessibleName(get("#named"))).toBe("Country");
    expect(visibleText(get("#bare"))).toBe("");
  });

  it("does not give the text of a content-editable region or of a custom textbox", () => {
    const get = page(`
      <div id="edit" contenteditable="true">Typed secret</div>
      <div id="edit-empty" contenteditable>Typed secret</div>
      <div id="role" role="textbox">Typed secret</div>
      <div id="combo" role="combobox">Selected secret</div>
      <div id="off" contenteditable="false">Plain text</div>
    `);
    expect(accessibleName(get("#edit"))).toBe("");
    expect(accessibleName(get("#edit-empty"))).toBe("");
    expect(accessibleName(get("#role"))).toBe("");
    expect(accessibleName(get("#combo"))).toBe("");
    expect(visibleText(get("#edit"))).toBe("");
    expect(visibleText(get("#role"))).toBe("");
    expect(visibleText(get("#off"))).toBe("Plain text");
  });

  it("leaves a field's value out of a label that wraps it", () => {
    const get = page(`
      <label id="label">Country <select id="select"><option selected>Secret option</option></select></label>
      <label id="two">Notes <textarea id="textarea">Typed secret</textarea> <input value="typed"></label>
    `);
    expect(accessibleName(get("#select"))).toBe("Country");
    expect(accessibleName(get("#label"))).toBe("Country");
    expect(accessibleName(get("#textarea"))).toBe("Notes");
    expect(visibleText(get("#two"))).toBe("Notes");
  });

  it("leaves a field's value out of a name that aria-labelledby takes from a container", () => {
    const get = page(`
      <div id="box">Shipping <textarea>Typed secret</textarea> <div contenteditable>More secret</div></div>
      <button id="target" aria-labelledby="box">x</button>
      <input id="field" value="secret" aria-labelledby="box">
    `);
    expect(accessibleName(get("#target"))).toBe("Shipping");
    expect(accessibleName(get("#field"))).toBe("Shipping");
  });

  it("reads no value when aria-labelledby points at a field, and goes on to the next source", () => {
    const get = page(`
      <input id="source" value="secret">
      <button id="target" aria-labelledby="source">Fallback is not used when the id exists</button>
    `);
    expect(accessibleName(get("#target"))).toBe(
      "Fallback is not used when the id exists"
    );
  });

  it("reads the value of a button input, which is its text, and nothing else", () => {
    const get = page('<input id="a" type="submit" value="Send">');
    expect(accessibleName(get("#a"))).toBe("Send");
    expect(isInValueHolder(get("#a"))).toBe(true);
  });
});

describe("hidden elements", () => {
  it("skips the text of hidden, aria-hidden and display:none elements", () => {
    const get = page(`
      <button id="a">Visible
        <span hidden>by attribute</span>
        <span aria-hidden="true">by aria</span>
        <span style="display:none">by style</span>
        <span style="display: none"><b>nested by style</b></span>
        text
      </button>
    `);
    expect(accessibleName(get("#a"))).toBe("Visible text");
    expect(visibleText(get("#a"))).toBe("Visible text");
  });

  it("checks the ancestors, because display:none is not inherited", () => {
    const get = page(`
      <div style="display:none"><div><span id="deep">x</span></div></div>
      <div hidden><span id="by-attribute">x</span></div>
      <div aria-hidden="true"><span id="by-aria">x</span></div>
      <span id="shown">x</span>
    `);
    expect(isHiddenElement(get("#deep"))).toBe(true);
    expect(isHiddenElement(get("#by-attribute"))).toBe(true);
    expect(isHiddenElement(get("#by-aria"))).toBe(true);
    expect(isHiddenElement(get("#by-aria"), { aria: false })).toBe(false);
    expect(isHiddenElement(get("#shown"))).toBe(false);
  });
});

describe("private regions", () => {
  it("names an element inside a private region as [hidden], whatever its attributes say", () => {
    const get = page(`
      <div data-feedback-private>
        <button id="a" aria-label="Call Sample Customer">Sample Customer</button>
        <img id="b" alt="Sample Customer" src="x.png">
        <a id="c" href="/x" title="Sample Customer">Sample</a>
        <span id="d">Sample Customer</span>
      </div>
    `);
    for (const id of ["a", "b", "c", "d"]) {
      expect(accessibleName(get(`#${id}`))).toBe(HIDDEN_TEXT);
      expect(visibleText(get(`#${id}`))).toBe(HIDDEN_TEXT);
      expect(isPrivate(get(`#${id}`))).toBe(true);
    }
  });

  it("names the region element itself as [hidden] too", () => {
    const get = page('<section id="a" data-feedback-private aria-label="Sample Customer">Sample</section>');
    expect(accessibleName(get("#a"))).toBe(HIDDEN_TEXT);
  });

  it("replaces a private region inside an element with [hidden], once, and keeps the rest", () => {
    const get = page(`
      <button id="a">Pay <span data-feedback-private>Sample <b>Customer</b></span> now</button>
      <li id="b">Order <span data-feedback-private aria-label="Sample">Sample</span> is <span data-feedback-private>Customer</span></li>
    `);
    expect(accessibleName(get("#a"))).toBe(`Pay ${HIDDEN_TEXT} now`);
    expect(visibleText(get("#b"))).toBe(`Order ${HIDDEN_TEXT} is ${HIDDEN_TEXT}`);
  });

  it("gives [hidden] when aria-labelledby or a label points into a private region", () => {
    const get = page(`
      <span id="name" data-feedback-private aria-label="Sample Customer">Sample Customer</span>
      <button id="a" aria-labelledby="name">x</button>
      <label for="field" data-feedback-private>Sample Customer</label><input id="field">
    `);
    expect(accessibleName(get("#a"))).toBe(HIDDEN_TEXT);
    expect(accessibleName(get("#field"))).toBe(HIDDEN_TEXT);
  });

  it("leaves what is outside a private region alone", () => {
    const get = page(
      '<div data-feedback-private>x</div><button id="a">Save</button>'
    );
    expect(accessibleName(get("#a"))).toBe("Save");
    expect(isPrivate(get("#a"))).toBe(false);
  });
});

describe("visibleText", () => {
  it("is at most 120 characters by default and as long as asked", () => {
    const get = page(`<p id="a">${"abc ".repeat(100)}</p>`);
    expect(visibleText(get("#a"))).toHaveLength(120);
    expect(visibleText(get("#a"), { maxLength: 20 })).toHaveLength(20);
    expect(visibleText(get("#a"), { maxLength: 20 }).endsWith("…")).toBe(true);
  });

  it("collapses white space and separates blocks", () => {
    const get = page("<div id='a'><p>One   two</p><p>three</p></div>");
    expect(visibleText(get("#a"))).toBe("One two three");
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// What is inside a field is not read by any attribute either
// ---------------------------------------------------------------------------------------------------------------------

describe("inside a field", () => {
  const FIELD = `
    <div contenteditable id="edit">
      <img id="i" alt="Secret alt" src="x.png">
      <a id="l" href="#" title="Secret title">x</a>
      <span id="s" aria-label="Secret label">y</span>
      <h2 id="h" aria-label="Secret heading">z</h2>
      <button id="b" data-testid="Secret-testid">q</button>
    </div>
    <div role="textbox" id="rt"><span id="rs" aria-label="Secret rt label">w</span></div>
    <p id="after">after</p>`;

  it("names what is strictly inside a field by nothing: no alt, title or aria-label", () => {
    const get = page(FIELD);
    for (const id of ["#i", "#l", "#s", "#h", "#b", "#rs"]) {
      expect(accessibleName(get(id))).toBe("");
    }
    expect(accessibleName(get("#after"))).toBe("");
    expect(visibleText(get("#after"))).toBe("after");
  });

  it("says what is strictly inside a field, and not the field itself or what is next to it", () => {
    const get = page(FIELD);
    expect(isInsideValueHolder(get("#i"))).toBe(true);
    expect(isInsideValueHolder(get("#rs"))).toBe(true);
    expect(isInsideValueHolder(get("#edit"))).toBe(false);
    expect(isInsideValueHolder(get("#rt"))).toBe(false);
    expect(isInsideValueHolder(get("#after"))).toBe(false);
    expect(isInsideValueHolder(get("#edit").firstChild)).toBe(true);
    expect(isInsideValueHolder(null)).toBe(false);
  });

  it("keeps the name of the field itself, from its label", () => {
    const get = page(`
      <div id="edit" contenteditable aria-label="Address"><span aria-label="Secret">x</span></div>
      <label for="f">Notes</label><input id="f" value="Typed secret">`);
    expect(accessibleName(get("#edit"))).toBe("Address");
    expect(accessibleName(get("#f"))).toBe("Notes");
  });

  it("does not take a label from an element inside a field when aria-labelledby points at it", () => {
    const get = page(`
      <div contenteditable><span id="t" aria-label="Secret label">x</span><b id="u">Secret text</b></div>
      <button id="target" aria-labelledby="t u">Save</button>`);
    expect(accessibleName(get("#target"))).toBe("Save");
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Shadow trees: a private region or a field counts for what is in it, and for what is slotted into it
// ---------------------------------------------------------------------------------------------------------------------

describe("shadow trees", () => {
  function host(html: string, shadowHtml: string, hostTag = "x-card") {
    document.body.innerHTML = html;
    const element = document.querySelector(hostTag) as HTMLElement;
    const root = element.attachShadow({ mode: "open" });
    root.innerHTML = shadowHtml;
    return { element, root };
  }

  const SECRET_BUTTON =
    '<button id="inner" aria-label="Secret shadow label">Secret shadow text</button>';

  it("treats what is in a shadow tree inside a private region as private", () => {
    const { root } = host(
      '<div data-feedback-private><x-card></x-card></div>',
      SECRET_BUTTON
    );
    const inner = root.getElementById("inner") as Element;
    expect(isPrivate(inner)).toBe(true);
    expect(accessibleName(inner)).toBe(HIDDEN_TEXT);
    expect(visibleText(inner)).toBe(HIDDEN_TEXT);
  });

  it("treats what is in a shadow tree inside a field as a field's inside", () => {
    const { root } = host("<div contenteditable><x-card></x-card></div>", SECRET_BUTTON);
    const inner = root.getElementById("inner") as Element;
    expect(isInValueHolder(inner)).toBe(true);
    expect(isInsideValueHolder(inner)).toBe(true);
    expect(accessibleName(inner)).toBe("");
    expect(visibleText(inner)).toBe("");
  });

  it("treats a light child slotted into a private region in the shadow tree as private", () => {
    host(
      '<div id="outer">Before <x-wrap><button id="b">Secret slotted text</button> <b id="t"></b></x-wrap> after</div>',
      "<div data-feedback-private><slot></slot></div>",
      "x-wrap"
    );
    const button = document.getElementById("b") as Element;
    expect(isPrivate(button)).toBe(true);
    expect(accessibleName(button)).toBe(HIDDEN_TEXT);
    expect(visibleText(button)).toBe(HIDDEN_TEXT);
    const outer = visibleText(document.getElementById("outer") as Element);
    expect(outer).not.toContain("Secret");
    expect(outer).toContain(HIDDEN_TEXT);
  });

  it("treats a light text node slotted into a private region as private, when reading from the host's parent", () => {
    host(
      '<div id="outer"><x-wrap>Secret slotted words</x-wrap></div>',
      "<div data-feedback-private><slot></slot></div>",
      "x-wrap"
    );
    const outer = visibleText(document.getElementById("outer") as Element);
    expect(outer).not.toContain("Secret");
    expect(outer).toBe(HIDDEN_TEXT);
  });

  it("treats a light child slotted into a field in the shadow tree as a field's inside", () => {
    host(
      '<div id="outer">Start <x-wrap><span id="s" aria-label="Secret label">Secret typed</span></x-wrap></div>',
      "<div contenteditable><slot></slot></div>",
      "x-wrap"
    );
    const span = document.getElementById("s") as Element;
    expect(isInValueHolder(span)).toBe(true);
    expect(accessibleName(span)).toBe("");
    expect(visibleText(span)).toBe("");
    expect(visibleText(document.getElementById("outer") as Element)).toBe("Start");
  });

  it("follows a slot that is itself slotted", () => {
    document.body.innerHTML =
      '<x-outer><x-inner><span id="deep">Secret deep</span></x-inner></x-outer>';
    const outer = document.querySelector("x-outer") as HTMLElement;
    const inner = document.querySelector("x-inner") as HTMLElement;
    outer.attachShadow({ mode: "open" }).innerHTML =
      "<div data-feedback-private><slot></slot></div>";
    inner.attachShadow({ mode: "open" }).innerHTML = "<p><slot></slot></p>";
    expect(isPrivate(document.getElementById("deep"))).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Text that is not visible is not read
// ---------------------------------------------------------------------------------------------------------------------

describe("text that is not shown", () => {
  const MIXED = `<div id="d">Start <details><summary>Sum</summary>Secret closed details</details> <canvas>Secret canvas fallback</canvas> <svg><desc>Secret desc</desc><title>Chart</title><text>Svg text</text></svg> <output>out</output></div>`;

  it("leaves out the content of a closed details (the summary stays), a canvas fallback and an svg description", () => {
    const get = page(MIXED);
    const text = visibleText(get("#d"));
    expect(text).not.toContain("Secret");
    expect(text).toContain("Start");
    expect(text).toContain("Sum");
    expect(text).toContain("Svg text");
    expect(text).toContain("out");
  });

  it("reads an open details whole", () => {
    const get = page(
      '<div id="d"><details open><summary>Sum</summary>Open content</details></div>'
    );
    expect(visibleText(get("#d"))).toBe("Sum Open content");
  });

  it("names a summary from its own text, whether or not the details is open", () => {
    const get = page(
      '<details id="a"><summary id="s">Sum</summary>Body</details>'
    );
    expect(accessibleName(get("#s"))).toBe("Sum");
    expect(visibleText(get("#a"))).toBe("Sum");
  });

  it("still names an svg by its title, not by its description", () => {
    const get = page(
      '<svg id="v"><title>Chart title</title><desc>Secret desc</desc></svg>'
    );
    expect(accessibleName(get("#v"))).toBe("Chart title");
    expect(visibleText(get("#v"))).toBe("");
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Direction controls and very long text
// ---------------------------------------------------------------------------------------------------------------------

describe("direction controls and long text", () => {
  it("strips the bidirectional embeddings, overrides and isolates from text and names, and keeps the marks", () => {
    const get = page(
      '<p id="p">ab\u202acd\u202bef\u202cgh\u202dij\u202ekl\u2066mn\u2067op\u2068qr\u2069st\u200euv\u200fwx</p>' +
        '<button id="b" aria-label="Pay\u202e now\u2066">x</button>'
    );
    expect(visibleText(get("#p"))).toBe("abcdefghijklmnopqrst\u200euv\u200fwx");
    expect(accessibleName(get("#b"))).toBe("Pay now");
  });

  it("keeps right-to-left text itself", () => {
    const get = page('<p id="p">שלום עולם</p>');
    expect(visibleText(get("#p"))).toBe("שלום עולם");
  });

  it("reads at most 10,000 characters of one text node", () => {
    const get = page('<p id="p"></p>');
    get("#p").append(
      document.createTextNode(`${"a".repeat(10_000)}MARKER${"b".repeat(100)}`)
    );
    const text = visibleText(get("#p"), { maxLength: 50_000 });
    expect(text.length).toBe(10_000);
    expect(text).not.toContain("MARKER");
  });
});

describe("reading", () => {
  it("remembers what it learns about a node until it returns", () => {
    const get = page('<div id="a"><p id="b">x</p></div>');
    const inner = get("#b");
    const [first, second] = reading(() => {
      const before = isPrivate(inner);
      get("#a").setAttribute("data-feedback-private", "");
      return [before, isPrivate(inner)];
    });
    expect(first).toBe(false);
    expect(second).toBe(false);
    expect(isPrivate(inner)).toBe(true);
  });

  it("remembers roles, and is shared by a reading inside a reading", () => {
    const get = page('<div id="a" role="textbox">x</div>');
    const element = get("#a");
    const seen = reading(() => {
      const role = roleOf(element);
      const holder = isInValueHolder(element);
      element.setAttribute("role", "button");
      return [role, roleOf(element), holder, isInValueHolder(element), reading(() => roleOf(element))];
    });
    expect(seen).toEqual(["textbox", "textbox", true, true, "textbox"]);
    expect(roleOf(element)).toBe("button");
    expect(isInValueHolder(element)).toBe(false);
  });

  it("returns what the read returns, and forgets when the read throws", () => {
    const get = page('<p id="a">x</p>');
    const element = get("#a");
    expect(reading(() => 42)).toBe(42);
    expect(() =>
      reading(() => {
        isPrivate(element);
        throw new Error("stop");
      })
    ).toThrow("stop");
    element.setAttribute("data-feedback-private", "");
    expect(isPrivate(element)).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// What is not drawn is not read: the same rule for names, text and the headings above an element
// ---------------------------------------------------------------------------------------------------------------------

describe("what is not drawn", () => {
  it("counts a closed details body, but not its first summary, as hidden", () => {
    const get = page(
      '<details id="d"><summary id="s">S</summary><h2 id="h">SECRET</h2></details><details id="o" open><summary>S</summary><h2 id="oh">Open</h2></details>'
    );
    expect(isHiddenElement(get("#h"))).toBe(true);
    expect(isHiddenElement(get("#s"))).toBe(false);
    expect(isHiddenElement(get("#oh"))).toBe(false);
  });

  it("counts visibility: hidden and visibility: collapse as not drawn, and an element that sets visibility: visible again as drawn", () => {
    const get = page(`
      <p id="hidden" style="visibility:hidden">x</p>
      <p id="collapsed" style="visibility:collapse">x</p>
      <div id="outer" style="visibility:hidden"><span id="back" style="visibility:visible">shown</span></div>
      <p id="plain" style="visibility:visible">x</p>
    `);
    expect(isHiddenElement(get("#hidden"))).toBe(true);
    expect(isHiddenElement(get("#collapsed"))).toBe(true);
    expect(isHiddenElement(get("#outer"))).toBe(true);
    // Hidden above does not hide what is drawn again: `visibility` is the one thing a child can switch back on.
    expect(isHiddenElement(get("#back"))).toBe(false);
    expect(isHiddenElement(get("#back"), { aria: false })).toBe(false);
    expect(isHiddenElement(get("#plain"))).toBe(false);
  });

  it("counts an element with the hidden attribute as not drawn, whatever its display says", () => {
    const get = page(`
      <p id="plain" hidden>x</p>
      <p id="shown-by-style" hidden style="display:block">x</p>
      <p id="until" hidden="until-found" style="display:block">x</p>
      <button id="b">Pay <span hidden style="display:inline">SECRET</span>now</button>
    `);
    expect(isHiddenElement(get("#plain"))).toBe(true);
    expect(isHiddenElement(get("#shown-by-style"))).toBe(true);
    expect(isHiddenElement(get("#shown-by-style"), { aria: false })).toBe(true);
    expect(isHiddenElement(get("#until"))).toBe(true);
    expect(accessibleName(get("#b"))).toBe("Pay now");
  });

  it("counts the fallback of a canvas as hidden", () => {
    const get = page('<canvas id="c"><h2 id="h">SECRET</h2></canvas>');
    expect(isHiddenElement(get("#h"))).toBe(true);
    expect(isHiddenElement(get("#c"))).toBe(false);
  });

  it("does not read what is under content-visibility: hidden, but the element itself is drawn", () => {
    const get = page(
      '<div id="p">Start <div id="c" style="content-visibility:hidden">SECRET <b id="b">inner</b></div> end</div><button id="btn" style="content-visibility:hidden">Label</button>'
    );
    expect(visibleText(get("#p"))).toBe("Start end");
    expect(isHiddenElement(get("#b"))).toBe(true);
    expect(isHiddenElement(get("#c"))).toBe(false);
    expect(visibleText(get("#c"))).toBe("");
    expect(accessibleName(get("#btn"))).toBe("");
  });

  it("does not read a light child of a host that draws a shadow tree without a slot for it", () => {
    const get = page('<div id="p">Before <div id="host">LIGHT unslotted</div> after</div>');
    get("#host").attachShadow({ mode: "open" }).innerHTML = "<span>shadow</span>";
    expect(visibleText(get("#p"))).toBe("Before after");
  });

  it("reads a light child that a slot draws", () => {
    const get = page('<div id="p">Before <div id="host">LIGHT slotted</div> after</div>');
    get("#host").attachShadow({ mode: "open" }).innerHTML = "<slot></slot>";
    expect(visibleText(get("#p"))).toBe("Before LIGHT slotted after");
  });

  it("does not read the fallback of a slot that has light nodes assigned, and reads them instead", () => {
    const get = page('<div id="host">Assigned text</div>');
    const root = get("#host").attachShadow({ mode: "open" });
    root.innerHTML = '<div id="inner">Shell <slot>FALLBACK</slot></div>';
    const inner = root.getElementById("inner") as Element;
    expect(visibleText(inner)).toBe("Shell Assigned text");
  });

  it("reads the fallback of a slot that has nothing assigned", () => {
    const get = page('<div id="host"></div>');
    const root = get("#host").attachShadow({ mode: "open" });
    root.innerHTML = '<div id="inner">Shell <slot>FALLBACK</slot></div>';
    expect(visibleText(root.getElementById("inner") as Element)).toBe("Shell FALLBACK");
  });

  it("counts an element in the fallback of a slot as hidden only when nodes are assigned to the slot", () => {
    const get = page('<div id="host">Assigned</div><div id="empty"></div>');
    const assigned = get("#host").attachShadow({ mode: "open" });
    assigned.innerHTML = "<slot><b id=\"fb\">FALLBACK</b></slot>";
    expect(isHiddenElement(assigned.getElementById("fb") as Element)).toBe(true);
    const unassigned = get("#empty").attachShadow({ mode: "open" });
    unassigned.innerHTML = "<slot><b id=\"fb2\">FALLBACK</b></slot>";
    expect(isHiddenElement(unassigned.getElementById("fb2") as Element)).toBe(false);
  });

  it("names the nodes shownChildren gives: none for a canvas or content-visibility: hidden, the summary of a closed details", () => {
    const get = page(
      '<canvas id="c"><b>x</b></canvas><div id="v" style="content-visibility:hidden"><b>x</b></div><details id="d"><summary id="s">S</summary><b>x</b></details><details id="o" open><summary>S</summary><b>x</b></details>'
    );
    expect(shownChildren(get("#c"))).toEqual([]);
    expect(shownChildren(get("#v"))).toEqual([]);
    expect(shownChildren(get("#d"))).toEqual([get("#s")]);
    expect(shownChildren(get("#o"))).toHaveLength(2);
  });
});

describe("readableLength", () => {
  it("is the whole text up to the limit, and never half a surrogate pair at it", () => {
    expect(readableLength("short")).toBe(5);
    expect(readableLength("x".repeat(10_000))).toBe(10_000);
    expect(readableLength(`${"x".repeat(10_001)}`)).toBe(10_000);
    expect(readableLength(`${"x".repeat(9_999)}😀y`)).toBe(9_999);
    expect(readableLength(`${"x".repeat(9_998)}😀y`)).toBe(10_000);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Light content that a shadow tree does not draw is not read, whatever wraps its slot (round 4: F6)
// ---------------------------------------------------------------------------------------------------------------------

describe("light content slotted into a wrapper that is not drawn", () => {
  const WRAPPERS: [string, string][] = [
    ["a hidden div", "<div hidden><slot></slot></div>"],
    ["a div with display: none", '<div style="display:none"><slot></slot></div>'],
    ["a closed details", "<details><slot></slot></details>"],
    ["a content-visibility: hidden div", '<div style="content-visibility:hidden"><slot></slot></div>'],
    ["a hidden div two levels up", "<section hidden><div><slot></slot></div></section>"],
  ];

  function withShadow(html: string, shadow: string) {
    const get = page(html);
    for (const host of Array.from(document.querySelectorAll("[data-host]"))) {
      host.attachShadow({ mode: "open" }).innerHTML = shadow;
    }
    return get;
  }

  it.each(WRAPPERS)("does not read the text of a span slotted into %s", (_, shadow) => {
    const get = withShadow(
      '<p id="p">Before <span data-host><b>SECRET</b></span> after</p>',
      shadow
    );
    expect(visibleText(get("#p"))).toBe("Before after");
    expect(visibleText(document.body)).toBe("Before after");
  });

  it.each(WRAPPERS)("counts an element slotted into %s as hidden, and its text nodes", (_, shadow) => {
    const get = withShadow('<div data-host><h2 id="h">SECRET</h2></div>', shadow);
    expect(isHiddenElement(get("#h"))).toBe(true);
    expect(isHiddenElement(get("#h"), { aria: false })).toBe(true);
    expect(isHiddenNode(get("#h").firstChild as Node)).toBe(true);
  });

  it.each(WRAPPERS)("does not read text slotted directly, with no element around it, into %s", (_, shadow) => {
    const get = withShadow('<p id="p">Before <span data-host>SECRET</span> after</p>', shadow);
    expect(visibleText(get("#p"))).toBe("Before after");
    expect(visibleText(document.body)).toBe("Before after");
    expect(isHiddenNode(get("[data-host]").firstChild as Node)).toBe(true);
  });

  it("reads light content slotted into a wrapper that is drawn", () => {
    const get = withShadow(
      '<p id="p">Before <span data-host><b>Shown</b></span> after</p>',
      "<div><slot></slot></div>"
    );
    expect(visibleText(get("#p"))).toBe("Before Shown after");
    expect(isHiddenElement(get("b"))).toBe(false);
  });

  it("reads light content slotted into an open details, not a closed one", () => {
    const open = withShadow('<div data-host><b id="b">Shown</b></div>', "<details open><slot></slot></details>");
    expect(isHiddenElement(open("#b"))).toBe(false);
    expect(visibleText(document.body)).toBe("Shown");
  });

  it("does not read what is slotted into a wrapper two shadow hosts up", () => {
    const get = page('<div id="outer"><div id="inner"><b id="b">SECRET</b></div></div>');
    get("#inner").attachShadow({ mode: "open" }).innerHTML = "<slot></slot>";
    get("#outer").attachShadow({ mode: "open" }).innerHTML = "<div hidden><slot></slot></div>";
    expect(isHiddenElement(get("#b"))).toBe(true);
    expect(visibleText(document.body)).toBe("");
  });

  it("does not read what a hidden light parent holds around a host", () => {
    const get = page('<div hidden><div id="host"><b id="b">SECRET</b></div></div>');
    get("#host").attachShadow({ mode: "open" }).innerHTML = "<slot></slot>";
    expect(isHiddenElement(get("#b"))).toBe(true);
    expect(visibleText(document.body)).toBe("");
  });

  it("does not take a heading in a hidden wrapper as an element's place, or a name from it", () => {
    const get = withShadow(
      '<div data-host><h2>SECRET</h2></div><button id="btn">Go</button>',
      "<div hidden><slot></slot></div>"
    );
    expect(accessibleName(get("#btn"))).toBe("Go");
    expect(visibleText(document.body)).toBe("Go");
  });

  it("gives the same answers inside a reading, where each node is remembered", () => {
    const get = withShadow(
      '<p id="p">Before <span data-host><b id="b">SECRET</b></span> after</p>',
      "<div hidden><slot></slot></div>"
    );
    const [text, hidden, again] = reading(() => [
      visibleText(get("#p")),
      isHiddenElement(get("#b")),
      visibleText(get("#p")),
    ]);
    expect(text).toBe("Before after");
    expect(hidden).toBe(true);
    expect(again).toBe("Before after");
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Labels in one pass (round 4: F11)
// ---------------------------------------------------------------------------------------------------------------------

describe("the label of a control", () => {
  it("is the same inside a reading as outside one, for a label with for, around it, and for one that names another", () => {
    const get = page(
      '<label for="a">First</label><input id="a"><label>Second <input id="b"></label>' +
        '<label for="c">Third<input id="d"></label><input id="c"><button id="e">Plain</button>'
    );
    const outside = ["#a", "#b", "#c", "#d", "#e"].map((selector) => accessibleName(get(selector)));
    const inside = reading(() => ["#a", "#b", "#c", "#d", "#e"].map((selector) => accessibleName(get(selector))));
    expect(inside).toEqual(outside);
    expect(inside.slice(0, 3)).toEqual(["First", "Second", "Third"]);
    // A label with `for` labels the element it names, not the control inside it.
    expect(inside[3]).not.toContain("Third");
  });

  it("reads the labels of a shadow tree in that tree, not the document's", () => {
    const get = page('<label for="x">Outer</label><div id="host"></div>');
    const root = get("#host").attachShadow({ mode: "open" });
    root.innerHTML = '<label for="x">Inner</label><input id="x">';
    const input = root.getElementById("x") as Element;
    expect(reading(() => accessibleName(input))).toBe("Inner");
    expect(accessibleName(input)).toBe("Inner");
  });

  it("looks through the labels of a page once for all the controls in it, not once for each", () => {
    page(
      `<label for="b0">Zero</label>${Array.from({ length: 300 }, (_, index) => `<button id="b${index}">Edit</button>`).join("")}`
    );
    const buttons = Array.from(document.querySelectorAll("button"));
    const labelQueries = jest.spyOn(Document.prototype, "querySelectorAll");
    const labelsOf = jest.spyOn(HTMLButtonElement.prototype, "labels", "get");
    try {
      const names = reading(() => buttons.map((button) => accessibleName(button)));
      expect(names[0]).toBe("Zero");
      expect(names[1]).toBe("Edit");
      expect(labelQueries.mock.calls.filter(([selector]) => selector === "label")).toHaveLength(1);
      expect(labelsOf).not.toHaveBeenCalled();
    } finally {
      labelQueries.mockRestore();
      labelsOf.mockRestore();
    }
  });

  it("does not look through the page's labels for a control that has no id and is in no label", () => {
    page('<button id="x">One</button><button>Two</button><label for="x">Zero</label>');
    const queries = jest.spyOn(Document.prototype, "querySelectorAll");
    try {
      expect(accessibleName(document.querySelectorAll("button")[1] as Element)).toBe("Two");
      expect(queries.mock.calls.filter(([selector]) => selector === "label")).toHaveLength(0);
      expect(accessibleName(document.querySelectorAll("button")[0] as Element)).toBe("Zero");
      expect(queries.mock.calls.filter(([selector]) => selector === "label")).toHaveLength(1);
    } finally {
      queries.mockRestore();
    }
  });

  it("does not take a label for an element that cannot be labelled, whatever its for says", () => {
    const get = page('<label for="s">Label</label><span id="s" role="button">Inner</span>');
    expect(accessibleName(get("#s"))).toBe("Inner");
    expect(reading(() => accessibleName(get("#s")))).toBe("Inner");
  });
});

// A label, a legend, a caption and a figcaption that are not drawn

describe("a label, a legend, a caption and a figcaption that are not drawn name nothing", () => {
  it.each([
    ["a label that is display: none", '<label for="a" style="display:none">SECRETLABEL</label><input id="a">'],
    ["a label with the hidden attribute", '<label for="a" hidden>SECRETLABEL</label><input id="a">'],
    ["a label that is visibility: hidden", '<label for="a" style="visibility:hidden">SECRETLABEL</label><input id="a">'],
    ["a label with aria-hidden", '<label for="a" aria-hidden="true">SECRETLABEL</label><input id="a">'],
    ["a label inside a hidden container", '<div hidden><label for="a">SECRETLABEL</label></div><input id="a">'],
    ["a label inside a container that is display: none", '<div style="display:none"><label for="a">SECRETLABEL</label></div><input id="a">'],
    ["a label that wraps the field", '<label style="display:none">SECRETLABEL <input id="a"></label>'],
    ["a label of a field that is a button", '<label for="a" hidden>SECRETLABEL</label><button id="a"></button>'],
  ])("is not read for the field it labels: %s", (_, html) => {
    const get = page(html);
    expect(accessibleName(get("#a"))).toBe("");
  });

  it.each([
    ["a legend with the hidden attribute", '<fieldset id="a"><legend hidden>SECRETLEGEND</legend><p>x</p></fieldset>'],
    ["a legend that is display: none", '<fieldset id="a"><legend style="display:none">SECRETLEGEND</legend><p>x</p></fieldset>'],
    ["a caption that is display: none", '<table id="a"><caption style="display:none">SECRETCAP</caption><tbody><tr><td>c</td></tr></tbody></table>'],
    ["a caption that is visibility: hidden", '<table id="a"><caption style="visibility:hidden">SECRETCAP</caption><tbody><tr><td>c</td></tr></tbody></table>'],
    ["a caption of a table inside a hidden container, hidden itself", '<table id="a"><caption hidden>SECRETCAP</caption><tbody><tr><td>c</td></tr></tbody></table>'],
    ["a figcaption with the hidden attribute", '<figure id="a"><figcaption hidden>SECRETFIG</figcaption><p>y</p></figure>'],
    ["a figcaption with aria-hidden", '<figure id="a"><figcaption aria-hidden="true">SECRETFIG</figcaption><p>y</p></figure>'],
  ])("is not read for the group, table or figure it names: %s", (_, html) => {
    const get = page(html);
    expect(accessibleName(get("#a"))).toBe("");
  });

  it("is not read when a hidden label and a shown one label the same field: the shown one names it", () => {
    const get = page('<label for="a" hidden>SECRETLABEL</label><label for="a">Shown label</label><input id="a">');
    expect(accessibleName(get("#a"))).toBe("Shown label");
  });

  it("goes on to the sources after it: the title, the placeholder, the value of a button", () => {
    const get = page(`
      <label for="a" hidden>SECRETLABEL</label><input id="a" placeholder="Search orders">
      <label for="b" hidden>SECRETLABEL</label><input id="b" title="Tooltip">
      <label for="c" hidden>SECRETLABEL</label><input id="c" type="submit" value="Send">
      <fieldset id="d" title="Group tip"><legend hidden>SECRETLEGEND</legend></fieldset>
    `);
    expect(accessibleName(get("#a"))).toBe("Search orders");
    expect(accessibleName(get("#b"))).toBe("Tooltip");
    expect(accessibleName(get("#c"))).toBe("Send");
    expect(accessibleName(get("#d"))).toBe("Group tip");
  });

  it("still names what it names when it is drawn, even if it sets visibility: visible inside something hidden", () => {
    const get = page(`
      <label for="a">Shown label</label><input id="a">
      <fieldset id="b"><legend>Shown legend</legend></fieldset>
      <table id="c"><caption>Shown caption</caption><tbody><tr><td>c</td></tr></tbody></table>
      <figure id="d"><figcaption>Shown figure</figcaption></figure>
      <div style="visibility:hidden"><label for="e" style="visibility:visible">Drawn again</label></div><input id="e">
    `);
    expect(accessibleName(get("#a"))).toBe("Shown label");
    expect(accessibleName(get("#b"))).toBe("Shown legend");
    expect(accessibleName(get("#c"))).toBe("Shown caption");
    expect(accessibleName(get("#d"))).toBe("Shown figure");
    expect(accessibleName(get("#e"))).toBe("Drawn again");
  });

  it("is still read when aria-labelledby points at it: that is the one place a hidden label is read", () => {
    const get = page(`
      <label id="l" for="a" hidden>Referenced label</label><input id="a" aria-labelledby="l">
      <fieldset id="b" aria-labelledby="g"><legend id="g" hidden>Referenced legend</legend></fieldset>
    `);
    expect(accessibleName(get("#a"))).toBe("Referenced label");
    expect(accessibleName(get("#b"))).toBe("Referenced legend");
  });

  it("leaves the title of an svg alone: it is never drawn, and it is the name of the svg", () => {
    const get = page('<svg id="s" role="img"><title>Chart of orders</title></svg>');
    expect(accessibleName(get("#s"))).toBe("Chart of orders");
  });
});
