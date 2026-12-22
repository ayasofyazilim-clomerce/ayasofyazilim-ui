// Runs the fixture files in name order, so the one with the pragma goes first.
module.exports = class ByName {
  sort(tests) {
    return [...tests].sort((a, b) => a.path.localeCompare(b.path));
  }

  cacheResults() {}
};
