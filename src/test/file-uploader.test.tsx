import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "../components/sonner";
import { FileCard, FileUploader } from "../custom/file-uploader";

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
