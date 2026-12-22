import { zone } from "./zone";

it("runs in the zone the process started in, not the previous file's", () => {
  expect(zone()).toBe(process.env.EXPECTED_ZONE);
});
