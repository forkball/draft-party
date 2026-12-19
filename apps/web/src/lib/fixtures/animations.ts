import { beforeAll } from "vitest";

/**
 * jsdom has no Web Animations, which Svelte's transitions run on. Call in a test
 * file to have them finish at once. It stays for the rest of the file, since an
 * outro can still be finishing after the last test, and each file has its own jsdom.
 */
export function finishAnimationsAtOnce(): void {
  beforeAll(() => {
    Element.prototype.animate = function () {
      const animation = {
        playState: "running",
        effect: null,
        cancel() {},
        set onfinish(done: () => void) {
          setTimeout(done);
        },
      };
      return animation as unknown as Animation;
    };
  });
}
