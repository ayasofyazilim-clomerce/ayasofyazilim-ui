# ErrorComponent

`ErrorComponent` from `@ayasofyazilim-clomerce/ui/custom/error-component` fills a page area with an error: an icon, a title, the message, "Try again" and "Go home". With `signOut` it becomes a "session expired" view that signs the user out as soon as it is shown. It is a client component built on `Empty`, `Badge` and `Button`, and uses `next/link` and `next/navigation`.

## When to use

- A page or layout could not load what it needs (a request failed): return `<ErrorComponent message={…} />` instead of the page.
- A request answered 401, or the backend ended the session: pass `signOut` so the user is signed out and sent to log in again.
- Not for form validation or a failed action inside a working page; use an `Alert` or a toast there.
- Not for a record that does not exist; use [`NotFoundComponent`](not-found-component.md).

## Minimal example

```tsx
import { ErrorComponent } from "@ayasofyazilim-clomerce/ui/custom/error-component";

// In a server component (page or layout):
if (response.type !== "success") {
  return <ErrorComponent message={response.message} />;
}
```

The session-expired view, with a server action that ends the session:

```tsx
import { ErrorComponent } from "@ayasofyazilim-clomerce/ui/custom/error-component";
import { signOut } from "@/auth/actions"; // "use server"

return (
  <ErrorComponent
    message={response.message}
    // Only a 401 ends the session; any other failure offers "Try again".
    signOut={response.status === 401 ? signOut : undefined}
    loginHref={`/${lang}/login`}
    homeHref={`/${lang}`}
  />
);
```

With the error's code and the id of the failed request, so a user can hand them to support:

```tsx
<ErrorComponent
  message={response.message}
  reference={{ code: response.code, requestId: response.requestId }}
/>
```

Translated, with the app's routes. An app usually wraps this once and uses its wrapper everywhere:

```tsx
"use client";
import {
  ErrorComponent,
  type ErrorComponentProps,
} from "@ayasofyazilim-clomerce/ui/custom/error-component";
import { useParams } from "next/navigation";
import { useTranslations } from "@/i18n"; // the app's own texts

export function AppError(
  props: Pick<
    ErrorComponentProps,
    "message" | "signOut" | "showHomeButton" | "missingPolicies" | "reference"
  >
) {
  const { lang } = useParams<{ lang: string }>();
  const t = useTranslations();
  return (
    <ErrorComponent
      {...props}
      homeHref={`/${lang}`}
      loginHref={`/${lang}/login`}
      signOutHref={`/${lang}/logout`}
      labels={{
        title: t.SomethingWentWrong,
        unknownError: t.UnknownError,
        tryAgain: t.TryAgain,
        goHome: t.GoHome,
        signOut: t.SignOut,
        // Not shown: the missing-permissions list's name for screen readers.
        missingPolicies: t.MissingPermissions,
        sessionExpiredTitle: t["SessionExpired.Title"],
        sessionExpiredDescription: t["SessionExpired.Description"],
        logIn: t.LogInAgain,
        requestId: t.RequestId,
        // The copy button's name, before and right after copying.
        copyRequestId: t.CopyRequestId,
        copyCode: t.CopyErrorCode,
        copied: t.Copied,
      }}
    />
  );
}
```

## Moving from the template's components

For an app that kept its own copy of this view, as the app template did:

- The sign-out link is opt-in: it shows only with `signOutHref`. The template's view showed it by default, so pass `signOutHref` to keep it.
- A label falls back to English only when it is `undefined`; an empty string stays empty.
- The routes default to `homeHref="/"` and `loginHref="/login"`. An app with a language segment passes its own, such as `` homeHref={`/${lang}`} `` and `` loginHref={`/${lang}/login`} ``.
- "Log in again" is now a link to `loginHref`, not a `router.push`.
- `labels.missingPolicies` is new: pass a translation, or screen readers read the list's name in English.

## Props

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `message` | `string` | none | Shown under the title. Without it, `labels.unknownError` is shown. Ignored in the session-expired view. |
| `labels` | `ErrorComponentLabels` | English | See below. A label passed as `undefined` keeps its default. |
| `signOut` | `(options: { redirectTo: string }) => Promise<unknown>` | none | When given, the view is the session-expired view. Called once on mount with `{ redirectTo: loginHref }`; a server action fits. |
| `onRetry` | `() => void` | `router.refresh()` | Runs on "Try again". A server component cannot pass a function other than a server action, so it leaves this out. |
| `homeHref` | `string` | `"/"` | The "Go home" link. |
| `showHomeButton` | `boolean` | `true` | Shows the "Go home" link. |
| `loginHref` | `string` | `"/login"` | Where the session-expired view sends the user. |
| `signOutHref` | `string` | none | When given, a "Sign out" link to it is shown under the buttons (not in the session-expired view). |
| `missingPolicies` | `string[]` | none | Permissions the user lacks, as a list of badges. |
| `reference` | `{ code?: string \| null; requestId?: string \| null }` | none | One line under the buttons: the code, then "Request ID" and the id, and a copy button. Nothing when both are empty, or in the session-expired view. |
| `className` | `string` | none | Merged onto the outer `section`. |

`DEFAULT_ERROR_COMPONENT_LABELS` holds the defaults:

| Label | Default |
| --- | --- |
| `title` | Something went wrong |
| `unknownError` | An unknown error occurred. |
| `tryAgain` | Try again |
| `goHome` | Go home |
| `signOut` | Sign out |
| `missingPolicies` | Missing permissions (the list's accessible name) |
| `sessionExpiredTitle` | Your session has expired |
| `sessionExpiredDescription` | For your security, you have been signed out. Log in again to continue. |
| `logIn` | Log in again |
| `requestId` | Request ID |
| `copyRequestId` | Copy request ID (the copy button's accessible name) |
| `copyCode` | Copy error code (the same, when there is no request id) |
| `copied` | Copied (its name right after copying) |

## Behaviour

- Session expired: on mount it calls `signOut({ redirectTo: loginHref })` once (a ref keeps StrictMode's second effect run from repeating it), then `router.replace(loginHref)` whether the call resolved or failed, for a `signOut` that returns instead of redirecting. "Log in again" is a link to `loginHref`. "Go home" calls `signOut({ redirectTo: homeHref })` instead of following the link, and goes to `homeHref` if that fails.
- Other errors: "Try again" runs `onRetry`, or `router.refresh()`, which re-runs the server components of the current route.
- The reference line: the button copies the request id alone, ready to paste into a log search. With a code and no id, the line is the code and the button copies that. A long id or code wraps, so it stays readable in full on a phone. The session-expired view leaves the line out: it is no fault to report, and the view is on its way to the login page.
- The outer `section` has `role="alert"`. The buttons keep stable `data-testid`s for end-to-end tests: `error-component-try-again`, `error-component-go-home`, `error-component-sign-out`, `error-component-login-now`, `error-component-reference`.

## Common mistakes

- Passing `signOut` for every error. Any error other than an ended session should keep the user signed in: pass it only for a 401 (or a session the backend ended).
- Building `signOut` as an inline closure in a server component. Only a server action can cross to the client; pass the action itself.
- Expecting the `[lang]` segment to be found. The component knows no routes: pass `homeHref`, `loginHref` and `signOutHref`.
