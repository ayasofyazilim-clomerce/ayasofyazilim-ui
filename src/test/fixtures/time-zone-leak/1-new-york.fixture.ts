/**
 * @time-zone America/New_York
 */
import { zone } from "./zone";

it("runs in America/New_York", () => {
  expect(zone()).toBe("America/New_York 300 240");
});
