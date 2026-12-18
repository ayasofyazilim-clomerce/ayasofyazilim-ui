import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "../components/sonner";
import {
  FileCard,
  FileUploader,
  getRejectionReason,
} from "../custom/file-uploader";

jest.mock("../components/sonner", () => ({
  toast: Object.assign(jest.fn(), { error: jest.fn(), promise: jest.fn() }),
}));

const jsonFile = (name = "bundle.json") =>
  new File(["{}"], name, { type: "application/json" });

const pngFile = (name: string) =>
  new File(["png"], name, { type: "image/png" });

/** The loading, success and error texts of the last upload toast. */
async function lastUploadToast() {
  const promise = toast.promise as unknown as jest.Mock;
  await waitFor(() => expect(promise).toHaveBeenCalled());
  const [, data] = promise.mock.calls.at(-1) as [
    unknown,
    { loading: string; success: () => string; error: string },
  ];
  return {
    loading: data.loading,
    success: data.success(),
    error: data.error,
  };
}

function fileInput(container: HTMLElement) {
  const input = container.querySelector<HTMLInputElement>(
    'input[type="file"]'
  );
  if (!input) throw new Error("No file input");
  return input;
}

beforeEach(() => {
  jest.clearAllMocks();
  URL.createObjectURL = jest.fn(() => "blob:x");
  URL.revokeObjectURL = jest.fn();
});

describe("FileUploader", () => {
  describe("with a single file", () => {
    it("lets the user remove the file it holds", async () => {
      const onValueChange = jest.fn();
      render(
        <FileUploader
          variant="dropzone"
          value={[jsonFile()]}
          onValueChange={onValueChange}
        />
      );
      const remove = screen.getByRole("button", {
        name: "Remove bundle.json",
      });
      expect(remove).toBeEnabled();
      await userEvent.click(remove);
      expect(onValueChange).toHaveBeenLastCalledWith([]);
    });

    it("keeps removal off while the whole uploader is disabled", () => {
      render(<FileUploader variant="dropzone" value={[jsonFile()]} disabled />);
      expect(
        screen.getByRole("button", { name: "Remove bundle.json" })
      ).toBeDisabled();
    });

    it("states its limit without a stray placeholder", () => {
      render(<FileUploader variant="dropzone" />);
      expect(
        screen.getByText("You can upload one file (up to 2 MB)")
      ).toBeInTheDocument();
      expect(screen.queryByText(/\{\d\}/)).not.toBeInTheDocument();
    });

    it("states its limit in the caller's words", () => {
      render(
        <FileUploader
          variant="dropzone"
          t={{ "FileUploader.CanUploadSingle": "Tek dosya ({0})" }}
        />
      );
      expect(screen.getByText("Tek dosya (2 MB)")).toBeInTheDocument();
    });

    it("counts one uploaded file in the singular", async () => {
      const onUpload = jest.fn(() => Promise.resolve());
      const { container } = render(
        <FileUploader variant="dropzone" onUpload={onUpload} />
      );
      await userEvent.upload(fileInput(container), pngFile("a.png"));
      expect(await lastUploadToast()).toEqual({
        loading: "Uploading 1 file...",
        success: "1 file uploaded",
        error: "Failed to upload 1 file",
      });
    });

    it("counts the upload in the caller's words", async () => {
      const onUpload = jest.fn(() => Promise.resolve());
      const { container } = render(
        <FileUploader
          variant="dropzone"
          onUpload={onUpload}
          t={{
            "FileUploader.OneFile": "1 dosya",
            "FileUploader.{0}Uploaded": "{0} yüklendi",
          }}
        />
      );
      await userEvent.upload(fileInput(container), pngFile("a.png"));
      expect((await lastUploadToast()).success).toBe("1 dosya yüklendi");
    });

    it("names the remove button and the size in the caller's words", () => {
      render(
        <FileUploader
          variant="dropzone"
          value={[jsonFile()]}
          t={{
            "FileUploader.Remove{0}": "{0} dosyasını kaldır",
            "FileUploader.Bytes": "Bayt",
          }}
        />
      );
      expect(
        screen.getByRole("button", { name: "bundle.json dosyasını kaldır" })
      ).toBeInTheDocument();
      expect(screen.getByText("2 Bayt")).toBeInTheDocument();
    });
  });

  describe("with multiple files", () => {
    it("still opens its file list once it is full, so a file can be removed", () => {
      render(
        <FileUploader
          variant="dropzone"
          maxFileCount={2}
          value={[jsonFile("a.json"), jsonFile("b.json")]}
        />
      );
      expect(screen.getByRole("button", { name: "Files" })).toBeEnabled();
    });

    it("states its limit with both the count and the size", () => {
      render(<FileUploader variant="dropzone" maxFileCount={3} />);
      expect(
        screen.getByText("You can upload 3 files (up to 2 MB each)")
      ).toBeInTheDocument();
    });

    it("counts several uploaded files in the plural", async () => {
      const onUpload = jest.fn(() => Promise.resolve());
      const { container } = render(
        <FileUploader variant="dropzone" maxFileCount={3} onUpload={onUpload} />
      );
      await userEvent.upload(fileInput(container), [
        pngFile("a.png"),
        pngFile("b.png"),
      ]);
      expect((await lastUploadToast()).success).toBe("2 files uploaded");
    });

  });

  describe("rejected files", () => {
    const textFile = (name = "notes.txt") =>
      new File(["text"], name, { type: "text/plain" });

    /** The input filters by `accept` by default; a rejection test needs the file to get through. */
    const uploadAnything = userEvent.setup({ applyAccept: false });

    const rejectionToasts = () =>
      (toast.error as unknown as jest.Mock).mock.calls.map(([text]) => text);

    it("says why a file's type is not accepted, in English by default", async () => {
      const { container } = render(<FileUploader variant="dropzone" />);
      await uploadAnything.upload(fileInput(container), textFile());
      await waitFor(() =>
        expect(rejectionToasts()).toEqual([
          "File notes.txt was rejected: File type must be one of image/*",
        ])
      );
    });

    it("lists the accepted extensions in the reason", async () => {
      const { container } = render(
        <FileUploader
          variant="dropzone"
          accept={{ "image/png": [".png"], "image/jpeg": [".jpeg", ".jpg"] }}
        />
      );
      await uploadAnything.upload(fileInput(container), textFile());
      await waitFor(() =>
        expect(rejectionToasts()).toEqual([
          "File notes.txt was rejected: File type must be one of .png, .jpeg, .jpg",
        ])
      );
    });

    it("says why a file's type is not accepted in the caller's words", async () => {
      const { container } = render(
        <FileUploader
          variant="dropzone"
          accept={{ "image/png": [".png"] }}
          t={{
            "FileUploader.RejectedFile{0}": "Dosya {0} reddedildi: {1}",
            "FileUploader.Error.FileInvalidType{0}":
              "Dosya türü şunlardan biri olmalı: {0}",
          }}
        />
      );
      await uploadAnything.upload(fileInput(container), textFile());
      await waitFor(() =>
        expect(rejectionToasts()).toEqual([
          "Dosya notes.txt reddedildi: Dosya türü şunlardan biri olmalı: .png",
        ])
      );
    });

    it("says how large a file may be, in English by default", async () => {
      const { container } = render(
        <FileUploader variant="dropzone" maxSize={10} />
      );
      await uploadAnything.upload(
        fileInput(container),
        new File(["x".repeat(50)], "big.png", { type: "image/png" })
      );
      await waitFor(() =>
        expect(rejectionToasts()).toEqual([
          "File big.png was rejected: File is larger than 10 Bytes",
        ])
      );
    });

    it("says how large a file may be in the caller's words and size units", async () => {
      const { container } = render(
        <FileUploader
          variant="dropzone"
          maxSize={10}
          t={{
            "FileUploader.Error.FileTooLarge{0}": "Dosya {0} sınırını aşıyor",
            "FileUploader.Bytes": "Bayt",
          }}
        />
      );
      await uploadAnything.upload(
        fileInput(container),
        new File(["x".repeat(50)], "big.png", { type: "image/png" })
      );
      await waitFor(() =>
        expect(rejectionToasts()).toEqual([
          "File big.png was rejected: Dosya 10 Bayt sınırını aşıyor",
        ])
      );
    });

    it("gives both reasons when a file is of the wrong type and too large", async () => {
      const { container } = render(
        <FileUploader variant="dropzone" maxSize={2} />
      );
      await uploadAnything.upload(fileInput(container), textFile());
      await waitFor(() =>
        expect(rejectionToasts()).toEqual([
          "File notes.txt was rejected: File type must be one of image/*, File is larger than 2 Bytes",
        ])
      );
    });

    it("reuses the upload limit texts when too many files are dropped", async () => {
      const { container } = render(
        <FileUploader
          variant="dropzone"
          maxFileCount={2}
          t={{ "FileUploader.CannotUploadMoreThan{0}": "En fazla {0} dosya" }}
        />
      );
      await uploadAnything.upload(fileInput(container), [
        pngFile("a.png"),
        pngFile("b.png"),
        pngFile("c.png"),
      ]);
      await waitFor(() => expect(rejectionToasts()).toHaveLength(3));
      expect(rejectionToasts()).toEqual([
        "File a.png was rejected: En fazla 2 dosya",
        "File b.png was rejected: En fazla 2 dosya",
        "File c.png was rejected: En fazla 2 dosya",
      ]);
    });

    it("says one file at a time when the limit is one and several are dropped", async () => {
      const { container } = render(
        <FileUploader variant="dropzone" multiple />
      );
      await uploadAnything.upload(fileInput(container), [
        pngFile("a.png"),
        pngFile("b.png"),
      ]);
      await waitFor(() => expect(rejectionToasts()).toHaveLength(2));
      expect(rejectionToasts()[0]).toBe(
        "File a.png was rejected: Cannot upload more than 1 file at a time"
      );
    });
  });

  describe("getRejectionReason", () => {
    it("falls back to the message for a code it does not know", () => {
      expect(
        getRejectionReason([
          { code: "name-too-long", message: "Name is too long" },
        ])
      ).toBe("Name is too long");
    });

    it("falls back to the message for a size that is too small", () => {
      expect(
        getRejectionReason([
          { code: "file-too-small", message: "File is smaller than 5 bytes" },
        ])
      ).toBe("File is smaller than 5 bytes");
    });

    it("translates the codes it knows and keeps the message of the rest", () => {
      expect(
        getRejectionReason(
          [
            { code: "file-too-large", message: "File is larger than 10 bytes" },
            { code: "name-too-long", message: "Name is too long" },
          ],
          {
            maxSize: 10,
            t: { "FileUploader.Error.FileTooLarge{0}": "Over {0}" },
          }
        )
      ).toBe("Over 10 Bytes, Name is too long");
    });

    it("names the accepted types by extension, a type without one by its MIME type, each once", () => {
      expect(
        getRejectionReason(
          [{ code: "file-invalid-type", message: "File type must be ..." }],
          {
            accept: {
              "application/pdf": [".pdf"],
              "image/jpeg": [".jpg", ".jpeg"],
              "image/pjpeg": [".jpg"],
              "application/x-custom": [],
            },
          }
        )
      ).toBe("File type must be one of .pdf, .jpg, .jpeg, application/x-custom");
    });

    it("keeps a wildcard type's MIME name next to its extensions", () => {
      expect(
        getRejectionReason(
          [{ code: "file-invalid-type", message: "File type must be ..." }],
          { accept: { "image/*": [".heic"], "application/pdf": [".pdf"] } }
        )
      ).toBe("File type must be one of image/*, .heic, .pdf");
    });
  });

  describe("FileCard on its own", () => {
    it("names its remove button after its file", () => {
      render(
        <>
          <FileCard file={jsonFile("a.json")} onRemove={jest.fn()} />
          <FileCard file={jsonFile("b.json")} onRemove={jest.fn()} />
        </>
      );
      expect(
        screen.getByRole("button", { name: "Remove a.json" })
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Remove b.json" })
      ).toBeInTheDocument();
    });

    it("takes the uploader's translations", () => {
      render(
        <FileCard
          file={jsonFile("a.json")}
          onRemove={jest.fn()}
          t={{ "FileUploader.Remove{0}": "{0} kaldır" }}
        />
      );
      expect(
        screen.getByRole("button", { name: "a.json kaldır" })
      ).toBeInTheDocument();
    });
  });
});
