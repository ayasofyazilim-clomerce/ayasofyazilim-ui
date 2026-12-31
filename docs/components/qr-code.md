# QrCode

`QrCode` from `@ayasofyazilim-clomerce/ui/custom/qr-code` shows a text as a QR code that a phone can scan. It is drawn in the browser, dark on white with a quiet zone of 4 modules, in light and in dark mode.

## When to use

- Setting up an authenticator app.
- Passing a link or a short text to a phone, with an optional logo and PNG download.

To read a code, use `custom/barcode-camera-scanner` or `custom/barcode-image-decoder`.

## Authenticator setup

Show the key as text next to the code, for people who cannot scan it (a blind user, or someone on the same phone). Show a skeleton until the text has arrived. Do not offer a download.

```tsx
import { Skeleton } from "@ayasofyazilim-clomerce/ui/components/skeleton";
import { CopyButton } from "@ayasofyazilim-clomerce/ui/custom/copy-button";
import { QrCode } from "@ayasofyazilim-clomerce/ui/custom/qr-code";

{setup ? (
  <>
    <QrCode
      value={setup.authenticatorUri}
      label={t.scanWithApp}
      errorText={t.qrCodeFailed}
    />
    <div className="flex items-center gap-2">
      <code className="break-all">{setup.sharedKey}</code>
      <CopyButton value={setup.sharedKey} labels={t.copy} />
    </div>
  </>
) : (
  <Skeleton className="size-48" />
)}
```

## A link, with a logo and a download

```tsx
<QrCode
  value="https://example.com/invite/abc123"
  label={t.inviteCode}
  size={256}
  color="#1d4ed8"
  logo="/logo-square.png"
  downloadName="invite"
  downloadLabel={t.download}
/>
```

## Props

| Prop | Default | Purpose |
| --- | --- | --- |
| `value` | required | The text to encode. Treated as a secret |
| `size` | `192` | Width and height in px. Gets smaller in a narrower parent and stays square |
| `label` | `"QR code"` | The accessible name (no tooltip) |
| `errorText` | `"The QR code can't be shown."` | Shown for an empty text, one that is too long, or one that is not valid Unicode |
| `color` | `"#000000"` | Colour of the squares, `#rgb` or `#rrggbb` |
| `logo` | none | Address of a square picture for the middle |
| `downloadName` | none | File name without its ending. Only with it is there a download button (PNG) |
| `downloadLabel` | `"Download"` | The button's text |
| `className` | none | On the outer element, also in the error case |

### Length

Up to 2,331 bytes (UTF-8), or 1,273 with a logo. Authenticator texts are about 120 bytes.

### Size

Use at least 128 px without a logo and 192 px with one: a logo needs more error correction, so the code has more modules (an authenticator text then has 65, not 53).

### Colour

The background is always white, on purpose: many scanners cannot read a light code on a dark ground. A `color` with less than 4.5:1 against white, or one that is not a hex colour (a name, `hsl()`, alpha, `var()`), gives black.

### Logo

- It covers a fifth of the width, and the code stays readable through error correction. The share is not a prop.
- Give a square picture: another shape is stretched. An SVG needs `width`, `height` and `viewBox`.
- It is decoration; the accessible name stays `label`.
- Use your app's own address or a data URL. Another host sees a request (never the text), and without CORS headers the logo is missing. A logo that does not load leaves the middle blank (Safari shows a placeholder there); the code still reads.
- With a Content Security Policy, a data URL needs `img-src data:`.

### Download

The PNG has at least 1,024 px a side and whole pixels per module. If the logo does not load within 5 seconds or cannot be drawn, the file has the code without it. The button is left out of print.

## Keeping a secret a secret

The text is not in the component's markup or in any message, and the component never logs it. The picture still is the secret:

- A screenshot, a session recording or `ScreenSnip` holds it. Show the code only while it is set up, and do not cache the page.
- Never set `downloadName` for an authenticator secret: the file stays on the disk.
- If a server component passes the text, it is also in the page's data.
- React's development build can print the props to the console on a hydration mismatch.

## Common mistakes

- Passing an empty string while the text loads: it shows `errorText`. Show a skeleton instead.
- Passing a theme token or a colour name as `color`: it gives black.
