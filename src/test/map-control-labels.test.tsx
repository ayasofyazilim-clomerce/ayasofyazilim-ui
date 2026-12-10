import React from "react";
import { act, render, screen } from "@testing-library/react";

const mockMap = {
  getZoom: () => 5,
  getMaxZoom: () => 18,
  getMinZoom: () => 0,
  on: () => {},
  off: () => {},
  locate: () => {},
  stopLocate: () => {},
  toggleFullscreen: () => {},
  zoomIn: () => {},
  zoomOut: () => {},
};

jest.mock("react-leaflet", () => ({
  __esModule: true,
  useMap: () => mockMap,
  useMapEvents: () => mockMap,
  FeatureGroup: () => null,
}));

jest.mock("leaflet", () => {
  class FullScreen {
    addTo() {
      return this;
    }
    getContainer() {
      return null;
    }
    remove() {}
  }
  const L = {
    DomEvent: {
      disableClickPropagation: () => {},
      disableScrollPropagation: () => {},
    },
    Control: { FullScreen },
    Draw: { Event: { CREATED: "c", EDITED: "e", DELETED: "d" } },
    Edit: {
      PolyVerticesEdit: { mergeOptions: () => {} },
      SimpleShape: { mergeOptions: () => {} },
    },
    drawLocal: { edit: { handlers: { edit: {}, remove: {} } } },
    divIcon: () => ({}),
  };
  return { __esModule: true, default: L };
});
jest.mock("leaflet.fullscreen", () => ({ __esModule: true, default: {} }));
jest.mock("leaflet-draw", () => ({ __esModule: true, default: {} }));

import {
  MapDrawCircle,
  MapDrawControl,
  MapDrawDelete,
  MapDrawEdit,
  MapDrawMarker,
  MapDrawPolygon,
  MapDrawPolyline,
  MapDrawRectangle,
  MapDrawUndo,
  MapFullscreenControl,
  MapLocateControl,
  MapZoomControl,
} from "../components/map";

async function settle() {
  // useLeaflet loads leaflet in an effect; let the dynamic imports resolve.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function DrawCase(props: {
  shapeLabels?: boolean;
  editLabel?: string;
  deleteLabel?: string;
  undoLabel?: string;
}) {
  const s = props.shapeLabels;
  return (
    <MapDrawControl>
      <MapDrawMarker label={s ? "İşaret çiz" : undefined} />
      <MapDrawPolyline label={s ? "Çizgi çiz" : undefined} />
      <MapDrawCircle label={s ? "Daire çiz" : undefined} />
      <MapDrawRectangle label={s ? "Dikdörtgen çiz" : undefined} />
      <MapDrawPolygon label={s ? "Çokgen çiz" : undefined} />
      <MapDrawEdit label={props.editLabel} />
      <MapDrawDelete label={props.deleteLabel} />
      <MapDrawUndo label={props.undoLabel} />
    </MapDrawControl>
  );
}

describe("map control labels: defaults keep today's English", () => {
  it("zoom, fullscreen and locate controls", async () => {
    render(
      <>
        <MapZoomControl />
        <MapFullscreenControl />
        <MapLocateControl />
      </>
    );
    await settle();
    expect(screen.getByRole("group", { name: "Zoom controls" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Zoom in" })).toHaveAttribute(
      "title",
      "Zoom in"
    );
    expect(screen.getByRole("button", { name: "Zoom out" })).toHaveAttribute(
      "title",
      "Zoom out"
    );
    expect(
      screen.getByRole("button", { name: "Enter fullscreen" })
    ).toHaveAttribute("title", "Enter fullscreen");
    expect(
      screen.getByRole("button", { name: "Start location tracking" })
    ).toHaveAttribute("title", "Track location");
  });
  it("draw controls", async () => {
    render(<DrawCase />);
    await settle();
    for (const name of [
      "Draw marker",
      "Draw polyline",
      "Draw circle",
      "Draw rectangle",
      "Draw polygon",
      "Edit shapes",
      "Remove shapes",
    ]) {
      expect(screen.getByRole("button", { name })).toHaveAttribute(
        "title",
        name
      );
    }
    // Before: "Undo null", built from the internal mode identifier.
    expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled();
  });
});

describe("map control labels: each label prop replaces its default", () => {
  it("zoom, fullscreen and locate controls", async () => {
    render(
      <>
        <MapZoomControl
          label="Yakınlaştırma"
          zoomInLabel="Yakınlaştır"
          zoomOutLabel="Uzaklaştır"
        />
        <MapFullscreenControl enterLabel="Tam ekran" exitLabel="Çık" />
        <MapLocateControl startLabel="Konumu izle" startTitle="İzle" />
      </>
    );
    await settle();
    expect(screen.getByRole("group", { name: "Yakınlaştırma" })).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Yakınlaştır" })
    ).toHaveAttribute("title", "Yakınlaştır");
    expect(screen.getByRole("button", { name: "Uzaklaştır" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Tam ekran" })).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Konumu izle" })
    ).toHaveAttribute("title", "İzle");
    expect(screen.queryByText(/Zoom|fullscreen|location/)).toBeNull();
  });
  it("draw controls", async () => {
    render(
      <DrawCase
        shapeLabels
        editLabel="Şekilleri düzenle"
        deleteLabel="Şekilleri sil"
        undoLabel="Geri al"
      />
    );
    await settle();
    for (const name of [
      "İşaret çiz",
      "Çizgi çiz",
      "Daire çiz",
      "Dikdörtgen çiz",
      "Çokgen çiz",
      "Şekilleri düzenle",
      "Şekilleri sil",
      "Geri al",
    ]) {
      expect(screen.getByRole("button", { name })).toHaveAttribute(
        "title",
        name
      );
    }
    expect(screen.queryByRole("button", { name: /Draw|shapes|Undo/ })).toBeNull();
  });
});
