import { errorMessage } from "../errors.ts";

/**
 * A form's request: busy while it's under way, and the message of the error it
 * failed with. After a success it stays busy, as the form hands over to whatever
 * comes next, like another page.
 */
export class Submission {
  busy = $state(false);
  error = $state("");

  async run<T>(send: () => Promise<T>, onsent: (result: T) => void): Promise<void> {
    this.busy = true;
    this.error = "";
    try {
      onsent(await send());
    } catch (e) {
      this.error = errorMessage(e);
      this.busy = false;
    }
  }
}
